import { CUSTOM_COLORS, CUSTOM_MAX, type CustomSprite, normalizeCustom } from "./custom";

const LETTERS = "abcdefghijkl";

type RGB = [number, number, number];

const dist2 = (a: RGB, b: RGB) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

const toHex = ([r, g, b]: RGB) =>
	`#${[r, g, b]
		.map((v) =>
			Math.max(0, Math.min(255, Math.round(v)))
				.toString(16)
				.padStart(2, "0"),
		)
		.join("")}`;

/** Flood-fill transparent from image borders when the corners share a solid background color. */
export function stripBorderBg(
	rgba: Uint8ClampedArray,
	w: number,
	h: number,
	mask: Uint8Array,
	tolerance: number,
) {
	const at = (x: number, y: number): RGB => {
		const i = (y * w + x) * 4;
		return [rgba[i], rgba[i + 1], rgba[i + 2]];
	};
	const corners = [
		[0, 0],
		[w - 1, 0],
		[0, h - 1],
		[w - 1, h - 1],
	].filter(([x, y]) => mask[y * w + x]);
	if (corners.length < 2) return;

	// Pick the corner color that matches the most other corners.
	const samples = corners.map(([x, y]) => at(x, y));
	let bg: RGB | null = null;
	let bestCount = 0;
	for (const s of samples) {
		const count = samples.filter((o) => dist2(s, o) <= 45 ** 2).length;
		if (count >= 2 && count > bestCount) {
			bestCount = count;
			bg = s;
		}
	}
	if (!bg) return;

	const tol2 = tolerance ** 2;
	const seen = new Uint8Array(w * h);
	const queue: number[] = [];
	const push = (x: number, y: number) => {
		const idx = y * w + x;
		if (seen[idx] || !mask[idx]) return;
		if (dist2(at(x, y), bg) > tol2) return;
		seen[idx] = 1;
		mask[idx] = 0;
		queue.push(idx);
	};
	for (let x = 0; x < w; x++) {
		push(x, 0);
		push(x, h - 1);
	}
	for (let y = 1; y < h - 1; y++) {
		push(0, y);
		push(w - 1, y);
	}
	for (let head = 0; head < queue.length; head++) {
		const idx = queue[head];
		const x = idx % w;
		const y = Math.floor(idx / w);
		if (x > 0) push(x - 1, y);
		if (x + 1 < w) push(x + 1, y);
		if (y > 0) push(x, y - 1);
		if (y + 1 < h) push(x, y + 1);
	}
}

/** Deterministic RGB k-means quantization for a small pixel grid. */
export function quantizeColors(pixels: RGB[], k: number): RGB[] {
	if (!pixels.length) return [];
	const unique = new Map<string, { rgb: RGB; count: number }>();
	for (const p of pixels) {
		const key = `${p[0]},${p[1]},${p[2]}`;
		const hit = unique.get(key);
		if (hit) hit.count++;
		else unique.set(key, { rgb: p, count: 1 });
	}
	const sorted = [...unique.values()].sort((a, b) => b.count - a.count);
	if (sorted.length <= k) return sorted.map((u) => u.rgb);

	// Farthest-point initialization starting from the most common color.
	const centers: RGB[] = [[...sorted[0].rgb]];
	while (centers.length < k) {
		let best: RGB = sorted[0].rgb;
		let bestScore = -1;
		for (const u of sorted) {
			let minD = Number.POSITIVE_INFINITY;
			for (const c of centers) minD = Math.min(minD, dist2(u.rgb, c));
			const score = minD * Math.sqrt(u.count);
			if (score > bestScore) {
				bestScore = score;
				best = u.rgb;
			}
		}
		centers.push([...best]);
	}

	// Refine with weighted k-means iterations.
	for (let iter = 0; iter < 8; iter++) {
		const sums = centers.map(() => [0, 0, 0, 0]);
		for (const u of sorted) {
			let best = 0;
			let bestD = Number.POSITIVE_INFINITY;
			for (let i = 0; i < centers.length; i++) {
				const d = dist2(u.rgb, centers[i]);
				if (d < bestD) {
					bestD = d;
					best = i;
				}
			}
			sums[best][0] += u.rgb[0] * u.count;
			sums[best][1] += u.rgb[1] * u.count;
			sums[best][2] += u.rgb[2] * u.count;
			sums[best][3] += u.count;
		}
		for (let i = 0; i < centers.length; i++) {
			const n = sums[i][3];
			if (n > 0) centers[i] = [sums[i][0] / n, sums[i][1] / n, sums[i][2] / n];
		}
	}
	return centers;
}

export interface PixelizeOptions {
	/** Max palette colors (2–8). */
	colors?: number;
	/** Flood-fill away a solid border background. */
	removeBg?: boolean;
	/** RGB distance threshold for border background removal (default 48). */
	bgTolerance?: number;
}

/** Convert a small RGBA buffer (≤20×20) into a normalized CustomSprite. */
export function quantizePixels(
	rgba: Uint8ClampedArray,
	w: number,
	h: number,
	opts: PixelizeOptions = {},
): CustomSprite | null {
	if (w < 1 || h < 1 || rgba.length < w * h * 4) return null;
	const maxColors = Math.min(CUSTOM_COLORS, Math.max(2, Math.round(opts.colors ?? 6)));
	const mask = new Uint8Array(w * h);
	for (let i = 0; i < w * h; i++) mask[i] = rgba[i * 4 + 3] >= 128 ? 1 : 0;

	if (opts.removeBg) stripBorderBg(rgba, w, h, mask, opts.bgTolerance ?? 48);

	// Tight bounding box so the pet fills the frame and feet sit on the bottom row.
	let minX = w;
	let maxX = -1;
	let minY = h;
	let maxY = -1;
	const solid: RGB[] = [];
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const idx = y * w + x;
			if (!mask[idx]) continue;
			minX = Math.min(minX, x);
			maxX = Math.max(maxX, x);
			minY = Math.min(minY, y);
			maxY = Math.max(maxY, y);
			solid.push([rgba[idx * 4], rgba[idx * 4 + 1], rgba[idx * 4 + 2]]);
		}
	}
	if (!solid.length) return null;

	const centers = quantizeColors(solid, maxColors);
	const palette = centers.map(toHex);
	const rows: string[] = [];
	for (let y = minY; y <= maxY; y++) {
		let row = "";
		for (let x = minX; x <= maxX; x++) {
			const idx = y * w + x;
			if (!mask[idx]) {
				row += ".";
				continue;
			}
			const rgb: RGB = [rgba[idx * 4], rgba[idx * 4 + 1], rgba[idx * 4 + 2]];
			let best = 0;
			let bestD = Number.POSITIVE_INFINITY;
			for (let i = 0; i < centers.length; i++) {
				const d = dist2(rgb, centers[i]);
				if (d < bestD) {
					bestD = d;
					best = i;
				}
			}
			row += LETTERS[best];
		}
		rows.push(row);
	}
	return normalizeCustom({ palette, sit: rows });
}

/** Downsample an HTMLImageElement onto a tiny canvas (≤20×20) and quantize into a CustomSprite. */
export function pixelizeImage(
	img: HTMLImageElement,
	opts: PixelizeOptions & { size?: number } = {},
): CustomSprite | null {
	const maxDim = Math.min(CUSTOM_MAX, Math.max(8, Math.round(opts.size ?? 16)));
	const nw = img.naturalWidth || img.width;
	const nh = img.naturalHeight || img.height;
	if (!nw || !nh) return null;
	const scale = Math.min(maxDim / nw, maxDim / nh);
	const w = Math.max(1, Math.round(nw * scale));
	const h = Math.max(1, Math.round(nh * scale));
	const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
	const ctx = canvas.getContext("2d", { willReadFrequently: true });
	if (!ctx) return null;
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = "medium";
	ctx.drawImage(img, 0, 0, w, h);
	const { data } = ctx.getImageData(0, 0, w, h);
	return quantizePixels(data, w, h, opts);
}
