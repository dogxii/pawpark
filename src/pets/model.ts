import { type CustomSprite, customCells, customRows, decodeCustom, encodeCustom } from "./custom";
import type { PetPack } from "./pack";
import { POSES, type Pose, SPRITES, type Species } from "./sprites";

export type { CustomSprite } from "./custom";
export type { PetPack } from "./pack";

export interface Palette {
	body: string;
	belly: string;
	ear: string;
	eye: string;
	nose: string;
}

export const ACCESSORIES = ["none", "hat", "crown", "bow", "flower", "glasses"] as const;
export type Accessory = (typeof ACCESSORIES)[number];

export interface PetConfig {
	species: Species;
	palette: Palette;
	accessory: Accessory;
	name: string;
	bark: string;
	follow: boolean;
	/** Pixel scale. 3 → 48px wide. */
	size: number;
	/** Any character, drawn by hand or by an AI. Replaces species/palette/accessory when set. */
	custom?: CustomSprite | null;
	/** High-resolution PNG sprite-sheet pack (.pawpal.json). Replaces grid sprites when set. */
	pack?: PetPack | null;
}

/** What it takes to draw a pet. */
export type Look = Pick<PetConfig, "species" | "palette" | "accessory" | "custom" | "pack">;

export const PRESETS: Record<Species, Record<string, Palette>> = {
	dog: {
		shiba: { body: "#e9a867", belly: "#fff4e6", ear: "#c9783c", eye: "#2b2420", nose: "#2b2420" },
		cream: { body: "#f1d7ae", belly: "#fffaf0", ear: "#dcb27c", eye: "#3a2e26", nose: "#3a2e26" },
		cocoa: { body: "#8b5e3c", belly: "#f1d9bd", ear: "#6b4429", eye: "#1d1410", nose: "#1d1410" },
		husky: { body: "#8c95a1", belly: "#f4f6f8", ear: "#5e6670", eye: "#1f2937", nose: "#1f2937" },
		ink: { body: "#3d3a40", belly: "#e9e4dc", ear: "#29262b", eye: "#f5c542", nose: "#1d1b1f" },
	},
	cat: {
		ginger: { body: "#f39c4a", belly: "#fff1df", ear: "#d9762a", eye: "#3b2a1a", nose: "#f19ab0" },
		midnight: {
			body: "#3d3a40",
			belly: "#e9e4dc",
			ear: "#29262b",
			eye: "#f5c542",
			nose: "#f19ab0",
		},
		snow: { body: "#e8e4de", belly: "#ffffff", ear: "#f3b8c4", eye: "#5aa1e3", nose: "#f19ab0" },
		gray: { body: "#9aa0a6", belly: "#eef0f2", ear: "#7b8187", eye: "#7cc46b", nose: "#e98ea4" },
		calico: { body: "#e4c59f", belly: "#ffffff", ear: "#6b4a33", eye: "#2c2118", nose: "#f19ab0" },
	},
	bunny: {
		cotton: { body: "#e9e3da", belly: "#ffffff", ear: "#f6b6c4", eye: "#3a2e33", nose: "#f19ab0" },
		mocha: { body: "#b08463", belly: "#f3e6d8", ear: "#e8a3a8", eye: "#24170f", nose: "#e78f9d" },
		lop: { body: "#d8c3a5", belly: "#fbf5ec", ear: "#c49a74", eye: "#2a211b", nose: "#e78f9d" },
		smoke: { body: "#7f8590", belly: "#e6e8ec", ear: "#c9a3ad", eye: "#16181c", nose: "#d98a99" },
		sakura: { body: "#f7c6d3", belly: "#fff3f6", ear: "#f08aa4", eye: "#43303a", nose: "#e2708e" },
	},
};

export const DEFAULT_BARK: Record<Species, { zh: string; en: string }> = {
	dog: { zh: "汪!", en: "Woof!" },
	cat: { zh: "喵~", en: "Meow~" },
	bunny: { zh: "噗噗", en: "Boop" },
};

/** What it says when you poke it and it has no line of its own. */
export function defaultBark(
	c: Pick<PetConfig, "species" | "custom" | "pack">,
	lang: "zh" | "en",
): string {
	return c.custom || c.pack ? (lang === "zh" ? "嗨~" : "Hi!") : DEFAULT_BARK[c.species][lang];
}

export const DEFAULT_CONFIG: PetConfig = {
	species: "dog",
	palette: PRESETS.dog.shiba,
	accessory: "none",
	name: "",
	bark: "",
	follow: false,
	size: 3,
	custom: null,
	pack: null,
};

/* ---------- accessories ---------- */

/* Accessory pixels are drawn relative to the head: `c` = middle of the ears, `top` = ear tips.
   Glasses are relative to the eye. Letters map to ACCENT below. */
const ACCENT: Record<string, string> = {
	H: "#4f8ff7",
	S: "#ffffff",
	O: "#f5c542",
	Y: "#f5c542",
	R: "#e5484d",
	P: "#f472b6",
	Q: "#be3a7c",
	F: "#ffffff",
	C: "#f5c542",
	G: "#141414",
	L: "#6b7280",
};

type Cell = [x: number, y: number, ch: string];

function stamp(rows: string[], x0: number, y0: number): Cell[] {
	const out: Cell[] = [];
	rows.forEach((row, dy) => {
		[...row].forEach((ch, dx) => {
			if (ch !== ".") out.push([x0 + dx, y0 + dy, ch]);
		});
	});
	return out;
}

interface Anchors {
	c: number;
	top: number;
	earR: number;
	eyeL: number;
	eyeR: number;
	eyeY: number;
}

const anchorCache = new Map<string, Anchors>();

function anchors(species: Species, pose: Pose): Anchors {
	const key = `${species}:${pose}`;
	const hit = anchorCache.get(key);
	if (hit) return hit;
	const rows = SPRITES[species][pose];
	let eMin = 99;
	let eMax = -1;
	let eyeL = 99;
	let eyeR = -1;
	let eyeY = 0;
	rows.forEach((row, y) => {
		[...row].forEach((ch, x) => {
			if (ch === "e") {
				eMin = Math.min(eMin, x);
				eMax = Math.max(eMax, x);
			}
			if (ch === "k" || ch === "c") {
				eyeL = Math.min(eyeL, x);
				eyeR = Math.max(eyeR, x);
				eyeY = y;
			}
		});
	});
	// Ears may be outlined in body color (bunny): widen to the solid pixels around them.
	let top = 99;
	let earR = eMax;
	rows.forEach((row, y) => {
		for (let x = eMin - 1; x <= eMax + 1; x++) {
			if (row[x] && row[x] !== "." && y < eyeY) {
				top = Math.min(top, y);
				if (y <= top + 1) earR = Math.max(earR, x);
			}
		}
	});
	const a = { c: Math.round((eMin + eMax) / 2), top, earR, eyeL, eyeR, eyeY };
	anchorCache.set(key, a);
	return a;
}

function accessoryCells(acc: Accessory, species: Species, pose: Pose): Cell[] {
	if (acc === "none") return [];
	const a = anchors(species, pose);
	switch (acc) {
		case "hat":
			return stamp(["..O..", "..H..", ".HSH.", "HSHSH"], a.c - 2, a.top - 4);
		case "crown":
			return stamp(["Y.Y.Y", "YYRYY"], a.c - 2, a.top - 2);
		case "bow":
			return stamp(["P.P", "PQP"], a.earR - 1, a.top - 1);
		case "flower":
			return stamp([".F.", "FCF", ".F."], a.c - 1, a.top - 2);
		case "glasses":
			return [
				...stamp(["L"], a.eyeL - 2, a.eyeY),
				...stamp(["GGG", ".GG"], a.eyeL - 1, a.eyeY),
			].concat(a.eyeR > a.eyeL ? stamp(["G"], a.eyeR + 1, a.eyeY) : []);
	}
}

/* ---------- rendering ---------- */

export const GRID_W = 16;
export const GRID_H = 11;

/** How many rows of headroom a config needs above the sprite (for hats). Same for every pose. */
export function headroom(c: Pick<PetConfig, "species" | "accessory" | "custom">): number {
	if (c.custom) return 0;
	let min = 0;
	for (const pose of POSES) {
		for (const [, y] of accessoryCells(c.accessory, c.species, pose)) min = Math.min(min, y);
	}
	return -min;
}

export interface Paths {
	width: number;
	height: number;
	top: number;
	paths: { fill: string; d: string }[];
}

/** Eyes: open (default) or shut (a blink / dizzy). */
export type Face = boolean;

export function spritePaths(c: Look, pose: Pose, blink: Face = false): Paths {
	if (c.custom) {
		const r = customCells(c.custom, pose, blink);
		return { width: r.w, height: r.h, top: 0, paths: toPaths(r.cells) };
	}
	const p = c.palette;
	const colors: Record<string, string> = {
		b: p.body,
		t: p.body,
		w: p.belly,
		e: p.ear,
		k: p.eye,
		n: p.nose,
		c: c.species === "bunny" ? p.body : p.ear,
	};
	const cells = new Map<string, string>();
	SPRITES[c.species][pose].forEach((row, y) => {
		[...row].forEach((ch, x) => {
			if (ch === ".") return;
			cells.set(`${x},${y}`, colors[blink && ch === "k" ? "c" : ch]);
		});
	});
	for (const [x, y, ch] of accessoryCells(c.accessory, c.species, pose)) {
		if (x < 0 || x >= GRID_W) continue;
		cells.set(`${x},${y}`, ACCENT[ch]);
	}
	const top = headroom(c);
	return {
		width: GRID_W,
		height: GRID_H + top,
		top,
		paths: toPaths(
			[...cells].map(([k, fill]) => [...(k.split(",").map(Number) as [number, number]), fill]),
		),
	};
}

/** One path per color: no seams between pixels when scaled or rotated. */
function toPaths(cells: [number, number, string][]): Paths["paths"] {
	const byColor = new Map<string, string>();
	for (const [x, y, fill] of cells)
		byColor.set(fill, `${byColor.get(fill) ?? ""}M${x} ${y}h1v1h-1z`);
	return [...byColor].map(([fill, d]) => ({ fill, d }));
}

/** The sprite's rows for a pose, "." for empty. */
export function spriteRows(c: Look, pose: Pose): readonly string[] {
	return c.custom ? customRows(c.custom, pose) : SPRITES[c.species][pose];
}

export function spriteSVG(
	c: Look,
	pose: Pose,
	opts: { scale?: number; blink?: boolean } = {},
): string {
	const s = opts.scale ?? 1;
	const r = spritePaths(c, pose, opts.blink);
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${r.width * s}" height="${r.height * s}" viewBox="0 ${-r.top} ${r.width} ${r.height}" shape-rendering="crispEdges">${r.paths
		.map((p) => `<path fill="${p.fill}" d="${p.d}"/>`)
		.join("")}</svg>`;
}

/* ---------- share codes ---------- */

const HEX = /^#[0-9a-f]{6}$/i;

export function encodeConfig(c: PetConfig): string {
	const p = c.palette;
	const arr = [
		SPECIES_INDEX[c.species],
		[p.body, p.belly, p.ear, p.eye, p.nose].map((h) => h.slice(1)).join(""),
		ACCESSORIES.indexOf(c.accessory),
		c.size,
		c.follow ? 1 : 0,
		c.name,
		c.bark,
		...(c.custom ? [encodeCustom(c.custom)] : []),
	];
	const bytes = new TextEncoder().encode(JSON.stringify(arr));
	let bin = "";
	for (const b of bytes) bin += String.fromCharCode(b);
	return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const SPECIES_INDEX: Record<Species, number> = { dog: 0, cat: 1, bunny: 2 };
const SPECIES_LIST: Species[] = ["dog", "cat", "bunny"];

export function decodeConfig(code: string | null | undefined): PetConfig | null {
	if (!code) return null;
	try {
		const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
		const arr = JSON.parse(
			new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0))),
		);
		const [s, hex, acc, size, follow, name, bark, custom] = arr;
		const species = SPECIES_LIST[s] ?? "dog";
		const h = (i: number) => `#${String(hex).slice(i * 6, i * 6 + 6)}`;
		const palette = { body: h(0), belly: h(1), ear: h(2), eye: h(3), nose: h(4) };
		if (!Object.values(palette).every((v) => HEX.test(v))) return null;
		return {
			species,
			palette,
			accessory: ACCESSORIES[acc] ?? "none",
			size: Math.min(6, Math.max(2, Number(size) || 3)),
			follow: follow === 1,
			name: String(name ?? "").slice(0, 24),
			bark: String(bark ?? "").slice(0, 24),
			custom: decodeCustom(custom),
			pack: null,
		};
	} catch {
		return null;
	}
}
