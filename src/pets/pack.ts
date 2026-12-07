import { quantizeColors, stripBorderBg } from "./pixelize";
import type { Pose } from "./sprites";

/*
 * High-resolution pet packs (.pawpal.json):
 * Supports 32 / 64 / 128 / 256 (up to 512px) transparent PNG/WebP sprite sheets.
 * Zero backend: self-host the JSON (with an embedded data-URL PNG or a sibling PNG)
 * and load it via `<script src=".../embed.js" data-src="/pet.pawpal.json" defer></script>`.
 */

export const PACK_POSES = ["sit", "sitBlink", "stand", "standWag", "run", "sleep"] as const;
export type PackPoseKey = (typeof PACK_POSES)[number];

export interface PetPack {
	version: 1;
	/** Horizontal sprite sheet (data:image/png;base64,… or safe http(s)/relative image URL). */
	sheet: string;
	frameWidth: number;
	frameHeight: number;
	frames: number;
	/** Rendered width on screen in CSS px (24–160). */
	displayWidth: number;
	/** True for crisp nearest-neighbor pixel art; false for smooth illustrated sprites. */
	pixelated: boolean;
	poses: {
		sit: number;
		sitBlink?: number;
		stand?: number;
		standWag?: number;
		run?: number;
		sleep?: number;
	};
}

export interface PackFile {
	version: 1;
	name?: string;
	bark?: string;
	follow?: boolean;
	displayWidth?: number;
	pixelated?: boolean;
	sheet: string;
	frameWidth: number;
	frameHeight: number;
	frames?: number;
	poses: PetPack["poses"];
}

export interface ParsedPack {
	pack: PetPack;
	name: string;
	bark: string;
	follow: boolean;
}

const DATA_IMAGE = /^data:image\/(?:png|webp|gif|jpeg|avif);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_PATH = /^(?:https?:\/\/|\/|\.\.?\/)/i;

function resolveSheet(raw: unknown, baseUrl?: string): string | null {
	if (typeof raw !== "string") return null;
	const s = raw.trim();
	if (!s || s.length > 4_000_000) return null;
	if (DATA_IMAGE.test(s)) return s;
	if (!SAFE_PATH.test(s) && !baseUrl) return null;
	if (baseUrl) {
		try {
			const u = new URL(s, baseUrl);
			if (u.protocol !== "https:" && u.protocol !== "http:") return null;
			return u.href;
		} catch {
			return null;
		}
	}
	return s;
}

const clampInt = (n: unknown, min: number, max: number, fallback: number) => {
	const v = Number(n);
	return Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;
};

/** Validate and normalize a parsed JSON object from a `.pawpal.json` file. */
export function parsePackFile(input: unknown, baseUrl?: string): ParsedPack | null {
	if (!input || typeof input !== "object") return null;
	const r = input as Record<string, unknown>;
	if (r.version !== undefined && r.version !== 1) return null;
	const sheet = resolveSheet(r.sheet, baseUrl);
	if (!sheet) return null;

	const frameWidth = clampInt(r.frameWidth, 8, 512, 0);
	const frameHeight = clampInt(r.frameHeight, 8, 512, 0);
	if (!frameWidth || !frameHeight) return null;

	const rawPoses = r.poses;
	if (!rawPoses || typeof rawPoses !== "object") return null;
	const p = rawPoses as Record<string, unknown>;
	const idx = (k: PackPoseKey): number | undefined => {
		const v = p[k];
		return typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 64 ? v : undefined;
	};
	const sit = idx("sit");
	if (sit === undefined) return null;

	const poses: PetPack["poses"] = { sit };
	let maxIdx = sit;
	for (const k of PACK_POSES) {
		if (k === "sit") continue;
		const v = idx(k);
		if (v !== undefined) {
			poses[k] = v;
			maxIdx = Math.max(maxIdx, v);
		}
	}
	const frames = Math.max(maxIdx + 1, clampInt(r.frames, 1, 64, maxIdx + 1));
	const displayWidth = clampInt(r.displayWidth, 24, 160, 64);
	const pixelated = r.pixelated !== false;

	return {
		pack: {
			version: 1,
			sheet,
			frameWidth,
			frameHeight,
			frames,
			displayWidth,
			pixelated,
			poses,
		},
		name: String(r.name ?? "").slice(0, 24),
		bark: String(r.bark ?? "").slice(0, 24),
		follow: r.follow === true,
	};
}

/** Pick the frame index to display for a given engine pose and blink state. */
export function packFrame(pack: PetPack, pose: Pose, blink: boolean): number {
	const p = pack.poses;
	const stand = p.stand ?? p.sit;
	switch (pose) {
		case "sit":
		case "sitWag":
			return blink ? (p.sitBlink ?? p.sit) : p.sit;
		case "stand":
			return blink ? (p.sitBlink ?? stand) : stand;
		case "standWag":
			return p.standWag ?? stand;
		case "run":
			return p.run ?? stand;
		case "sleep":
			return p.sleep ?? p.sitBlink ?? p.sit;
	}
}

export function packDisplayHeight(pack: PetPack, width = pack.displayWidth): number {
	return Math.max(1, Math.round(width * (pack.frameHeight / pack.frameWidth)));
}

export function serializePackFile(cfg: {
	name: string;
	bark: string;
	follow: boolean;
	pack: PetPack;
}): string {
	const out: PackFile = {
		version: 1,
		...(cfg.name ? { name: cfg.name } : {}),
		...(cfg.bark ? { bark: cfg.bark } : {}),
		...(cfg.follow ? { follow: true } : {}),
		displayWidth: cfg.pack.displayWidth,
		pixelated: cfg.pack.pixelated,
		frameWidth: cfg.pack.frameWidth,
		frameHeight: cfg.pack.frameHeight,
		frames: cfg.pack.frames,
		poses: cfg.pack.poses,
		sheet: cfg.pack.sheet,
	};
	return `${JSON.stringify(out, null, 2)}\n`;
}

export type FrameSource = HTMLImageElement | HTMLCanvasElement;

/** Stitch uploaded per-pose images into a single horizontal PNG sprite sheet (bottom-aligned). */
export function buildPackFromImages(
	images: Partial<Record<PackPoseKey, FrameSource>>,
	opts: { frameSize: number; displayWidth: number; pixelated: boolean },
): PetPack | null {
	if (!images.sit) return null;
	const size = clampInt(opts.frameSize, 16, 512, 64);
	const unique: FrameSource[] = [];
	const poses: PetPack["poses"] = { sit: 0 };

	for (const k of PACK_POSES) {
		const img = images[k];
		if (!img) continue;
		let i = unique.indexOf(img);
		if (i < 0) {
			i = unique.length;
			unique.push(img);
		}
		poses[k] = i;
	}

	const canvas = Object.assign(document.createElement("canvas"), {
		width: size * unique.length,
		height: size,
	});
	const ctx = canvas.getContext("2d");
	if (!ctx) return null;
	ctx.imageSmoothingEnabled = !opts.pixelated;
	if (!opts.pixelated) ctx.imageSmoothingQuality = "high";

	unique.forEach((img, i) => {
		const nw = img instanceof HTMLImageElement ? img.naturalWidth || img.width : img.width;
		const nh = img instanceof HTMLImageElement ? img.naturalHeight || img.height : img.height;
		if (!nw || !nh) return;
		const scale = Math.min(size / nw, size / nh);
		const dw = Math.max(1, Math.round(nw * scale));
		const dh = Math.max(1, Math.round(nh * scale));
		const dx = i * size + Math.round((size - dw) / 2);
		const dy = size - dh; // keep feet anchored on the bottom edge
		ctx.drawImage(img, dx, dy, dw, dh);
	});

	return {
		version: 1,
		sheet: canvas.toDataURL("image/png"),
		frameWidth: size,
		frameHeight: size,
		frames: unique.length,
		displayWidth: clampInt(opts.displayWidth, 24, 160, 64),
		pixelated: opts.pixelated,
		poses,
	};
}

export function posesForFrameCount(frames: number): PetPack["poses"] {
	return frames <= 1
		? { sit: 0 }
		: frames === 2
			? { sit: 0, stand: 1 }
			: frames === 3
				? { sit: 0, stand: 1, run: 2 }
				: frames === 4
					? { sit: 0, stand: 1, run: 2, sleep: 3 }
					: frames === 5
						? { sit: 0, sitBlink: 1, stand: 2, run: 3, sleep: 4 }
						: { sit: 0, sitBlink: 1, stand: 2, standWag: 3, run: 4, sleep: 5 };
}

/**
 * Turn an image (single photo or horizontal 2/4/6-frame AI sprite sheet) into a PetPack:
 * optionally strips solid border backgrounds per frame, crops & bottom-aligns feet,
 * resizes to `frameSize`, and quantizes into a shared crisp palette when `pixelize` is enabled.
 */
export function processImageToPack(
	img: HTMLImageElement,
	opts: {
		frames?: number;
		frameSize?: number;
		displayWidth?: number;
		removeBg?: boolean;
		bgTolerance?: number;
		pixelize?: boolean;
		colors?: number;
		pixelated?: boolean;
	} = {},
): PetPack | null {
	const nw = img.naturalWidth || img.width;
	const nh = img.naturalHeight || img.height;
	if (!nw || !nh) return null;

	const frames = clampInt(opts.frames, 1, 8, 1);
	const frameSize = clampInt(opts.frameSize, 16, 256, 64);
	const displayWidth = clampInt(opts.displayWidth, 24, 160, 64);
	const removeBg = opts.removeBg !== false;
	const tolerance = opts.bgTolerance ?? 52;
	const pixelize = opts.pixelize ?? false;
	const maxColors = clampInt(opts.colors, 4, 24, 12);
	const pixelated = opts.pixelated ?? pixelize;

	const out = Object.assign(document.createElement("canvas"), {
		width: frameSize * frames,
		height: frameSize,
	});
	const outCtx = out.getContext("2d", { willReadFrequently: true });
	if (!outCtx) return null;

	let hasAnyPixel = false;

	for (let i = 0; i < frames; i++) {
		const sx = Math.round((i * nw) / frames);
		const sw = Math.max(1, Math.round(((i + 1) * nw) / frames) - sx);
		const workScale = Math.min(1, 256 / Math.max(sw, nh));
		const ww = Math.max(1, Math.round(sw * workScale));
		const wh = Math.max(1, Math.round(nh * workScale));

		const work = Object.assign(document.createElement("canvas"), { width: ww, height: wh });
		const wCtx = work.getContext("2d", { willReadFrequently: true });
		if (!wCtx) continue;
		wCtx.drawImage(img, sx, 0, sw, nh, 0, 0, ww, wh);
		const imgData = wCtx.getImageData(0, 0, ww, wh);
		const { data } = imgData;

		const mask = new Uint8Array(ww * wh);
		for (let p = 0; p < ww * wh; p++) mask[p] = data[p * 4 + 3] >= 96 ? 1 : 0;
		if (removeBg) stripBorderBg(data, ww, wh, mask, tolerance);

		let minX = ww;
		let maxX = -1;
		let minY = wh;
		let maxY = -1;
		for (let y = 0; y < wh; y++) {
			for (let x = 0; x < ww; x++) {
				const idx = y * ww + x;
				if (!mask[idx]) {
					data[idx * 4 + 3] = 0;
					continue;
				}
				minX = Math.min(minX, x);
				maxX = Math.max(maxX, x);
				minY = Math.min(minY, y);
				maxY = Math.max(maxY, y);
			}
		}
		if (maxX < minX || maxY < minY) continue;
		hasAnyPixel = true;
		wCtx.putImageData(imgData, 0, 0);

		const cw = maxX - minX + 1;
		const ch = maxY - minY + 1;
		const fit = Math.min(frameSize / cw, frameSize / ch);
		const dw = Math.max(1, Math.round(cw * fit));
		const dh = Math.max(1, Math.round(ch * fit));
		const dx = i * frameSize + Math.round((frameSize - dw) / 2);
		const dy = frameSize - dh;

		outCtx.imageSmoothingEnabled = !pixelize;
		if (!pixelize) outCtx.imageSmoothingQuality = "high";
		outCtx.drawImage(work, minX, minY, cw, ch, dx, dy, dw, dh);
	}

	if (!hasAnyPixel) return null;

	// Optional shared color quantization across all frames for crisp cohesive pixel art.
	if (pixelize) {
		const sheetData = outCtx.getImageData(0, 0, out.width, out.height);
		const d = sheetData.data;
		const pixels: [number, number, number][] = [];
		for (let p = 0; p < d.length; p += 4) {
			if (d[p + 3] >= 128) {
				d[p + 3] = 255;
				pixels.push([d[p], d[p + 1], d[p + 2]]);
			} else {
				d[p + 3] = 0;
			}
		}
		const palette = quantizeColors(pixels, maxColors);
		if (palette.length) {
			for (let p = 0; p < d.length; p += 4) {
				if (d[p + 3] === 0) continue;
				let best = palette[0];
				let bestD = Number.POSITIVE_INFINITY;
				for (const c of palette) {
					const dist = (d[p] - c[0]) ** 2 + (d[p + 1] - c[1]) ** 2 + (d[p + 2] - c[2]) ** 2;
					if (dist < bestD) {
						bestD = dist;
						best = c;
					}
				}
				d[p] = Math.round(best[0]);
				d[p + 1] = Math.round(best[1]);
				d[p + 2] = Math.round(best[2]);
			}
			outCtx.putImageData(sheetData, 0, 0);
		}
	}

	return {
		version: 1,
		sheet: out.toDataURL("image/png"),
		frameWidth: frameSize,
		frameHeight: frameSize,
		frames,
		displayWidth,
		pixelated,
		poses: posesForFrameCount(frames),
	};
}

/** Wrap a pre-made horizontal sprite sheet image (e.g. from Aseprite) into a PetPack. */
export function packFromSpriteSheet(
	img: HTMLImageElement,
	opts: { frames: number; displayWidth: number; pixelated: boolean },
): PetPack | null {
	const nw = img.naturalWidth || img.width;
	const nh = img.naturalHeight || img.height;
	const frames = clampInt(opts.frames, 1, 16, 4);
	if (!nw || !nh) return null;

	const frameWidth = Math.max(8, Math.min(512, Math.round(nw / frames)));
	const frameHeight = Math.max(8, Math.min(512, nh));
	const canvas = Object.assign(document.createElement("canvas"), {
		width: frameWidth * frames,
		height: frameHeight,
	});
	const ctx = canvas.getContext("2d");
	if (!ctx) return null;
	ctx.imageSmoothingEnabled = !opts.pixelated;
	ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

	return {
		version: 1,
		sheet: canvas.toDataURL("image/png"),
		frameWidth,
		frameHeight,
		frames,
		displayWidth: clampInt(opts.displayWidth, 24, 160, 64),
		pixelated: opts.pixelated,
		poses: posesForFrameCount(frames),
	};
}
