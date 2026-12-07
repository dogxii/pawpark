import { type PetConfig, spritePaths } from "./model";
import { packDisplayHeight, packFrame } from "./pack";
import type { Pose } from "./sprites";

const packImages = new Map<string, HTMLImageElement>();
const pathCache = new Map<string, Path2D>();

function getCachedPath(d: string): Path2D {
	let path = pathCache.get(d);
	if (!path) {
		if (pathCache.size > 400) pathCache.clear();
		path = new Path2D(d);
		pathCache.set(d, path);
	}
	return path;
}

function getPackImage(src: string): HTMLImageElement | null {
	let img = packImages.get(src);
	if (!img) {
		img = new Image();
		img.crossOrigin = "anonymous";
		img.src = src;
		packImages.set(src, img);
	}
	return img.complete && img.naturalWidth > 0 ? img : null;
}

/** Logical pixel bounding size of a pet in world coordinates. */
export function petWorldSize(cfg: PetConfig, unitScale = 3.2): { w: number; h: number } {
	if (cfg.pack) {
		const w = Math.min(76, Math.max(44, cfg.pack.displayWidth));
		return { w, h: packDisplayHeight(cfg.pack, w) };
	}
	const r = spritePaths(cfg, "sit");
	// Normalize tall custom sprites (e.g. 24×24) so they match built-in pets cleanly in the yard.
	const scale = Math.min(unitScale, 54 / Math.max(r.width, r.height));
	return { w: r.width * scale, h: r.height * scale };
}

/**
 * Draw any PawPal pet onto a 2D canvas anchored at its bottom-center (feet at `cx, bottomY`).
 * Supports squishy spring scaling (`sx, sy`), rotation, horizontal flip, and blinking.
 */
export function drawPetOnCanvas(
	ctx: CanvasRenderingContext2D,
	cfg: PetConfig,
	opts: {
		cx: number;
		bottomY: number;
		pose: Pose;
		blink: boolean;
		flip: boolean;
		sx: number;
		sy: number;
		rot: number;
		unitScale?: number;
	},
) {
	const { cx, bottomY, pose, blink, flip, sx, sy, rot, unitScale = 3.2 } = opts;
	const { w, h } = petWorldSize(cfg, unitScale);

	ctx.save();
	ctx.translate(cx, bottomY);
	if (rot) {
		ctx.translate(0, -h * 0.5);
		ctx.rotate(rot);
		ctx.translate(0, h * 0.5);
	}
	ctx.scale((flip ? -1 : 1) * sx, sy);

	if (cfg.pack) {
		const img = getPackImage(cfg.pack.sheet);
		if (img) {
			const frame = packFrame(cfg.pack, pose, blink);
			ctx.imageSmoothingEnabled = !cfg.pack.pixelated;
			ctx.drawImage(
				img,
				frame * cfg.pack.frameWidth,
				0,
				cfg.pack.frameWidth,
				cfg.pack.frameHeight,
				-w / 2,
				-h,
				w,
				h,
			);
		}
		ctx.restore();
		return;
	}

	const r = spritePaths(cfg, pose, blink);
	const px = w / r.width;
	ctx.translate(-w / 2, -h + r.top * px);
	ctx.scale(px, px);
	for (const p of r.paths) {
		ctx.fillStyle = p.fill;
		ctx.fill(getCachedPath(p.d));
	}
	ctx.restore();
}
