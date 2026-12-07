import { POSES, type Pose, SPRITES, type Species } from "./sprites";

/*
 * Custom pets: any character, drawn as tiny pixel art, behaving like a PawPal.
 *
 * Rows of characters, facing right, feet on the bottom row:
 *   "."      transparent
 *   "a".."h" palette[0]..palette[7]
 *
 * Only `sit` is required. Missing poses are derived: stand = sit, run = stand bobbing,
 * sleep = sit with closed eyes, wag frames = their pose. Mark the eye color (`eye`) and
 * the pet can blink and squint.
 */

export const CUSTOM_MAX = 24;
export const CUSTOM_COLORS = 12;
const LETTERS = "abcdefghijkl";
const HEX = /^#[0-9a-f]{6}$/i;

export interface CustomSprite {
	palette: string[];
	/** Palette index of the eyes. */
	eye?: number;
	poses: Partial<Record<Pose, string[]>> & { sit: string[] };
}

/** Pad every pose to one size (feet stay on the bottom row) and drop anything invalid. */
export function normalizeCustom(input: unknown): CustomSprite | null {
	if (!input || typeof input !== "object") return null;
	const raw = input as Record<string, unknown>;
	const palette = (Array.isArray(raw.palette) ? raw.palette : [])
		.map((c) => String(c).trim().toLowerCase())
		.map((c) =>
			/^#?[0-9a-f]{3}$/.test(c) ? `#${[...c.replace("#", "")].map((x) => x + x).join("")}` : c,
		)
		.map((c) => (c.startsWith("#") ? c : `#${c}`))
		.filter((c) => HEX.test(c))
		.slice(0, CUSTOM_COLORS);
	if (!palette.length) return null;
	const allowed = LETTERS.slice(0, palette.length);
	const src = (raw.poses && typeof raw.poses === "object" ? raw.poses : raw) as Record<
		string,
		unknown
	>;
	const poses: Partial<Record<Pose, string[]>> = {};
	for (const pose of POSES) {
		const rows = src[pose];
		if (!Array.isArray(rows) || !rows.length) continue;
		poses[pose] = rows.slice(-CUSTOM_MAX).map((r) =>
			[...String(r)]
				.slice(0, CUSTOM_MAX)
				.map((ch) => (allowed.includes(ch.toLowerCase()) ? ch.toLowerCase() : "."))
				.join(""),
		);
	}
	if (!poses.sit) return null;
	const all = Object.values(poses) as string[][];
	const w = Math.max(...all.flatMap((rows) => rows.map((r) => r.length)));
	let h = Math.max(...all.map((rows) => rows.length));
	// A derived run bobs up a pixel: leave it a free row on top.
	const stand = poses.stand ?? poses.sit;
	if (!poses.run && h < CUSTOM_MAX && stand.length === h && /[^.]/.test(stand[0])) h++;
	if (!w || !all.some((rows) => rows.some((r) => /[^.]/.test(r)))) return null;
	for (const pose of Object.keys(poses) as Pose[]) {
		const rows = poses[pose] as string[];
		poses[pose] = [
			...Array.from({ length: h - rows.length }, () => ".".repeat(w)),
			...rows.map((r) => r.padEnd(w, ".")),
		];
	}
	const eye = Number(raw.eye);
	const eyeIndex =
		typeof raw.eye === "string" && LETTERS.includes(raw.eye)
			? LETTERS.indexOf(raw.eye)
			: Number.isInteger(eye) && eye >= 0 && eye < palette.length
				? eye
				: undefined;
	return { palette, eye: eyeIndex, poses: poses as CustomSprite["poses"] };
}

/** One frame up (or down, if the head touches the top) for a trotting bob. */
function bob(rows: string[]): string[] {
	const blank = ".".repeat(rows[0].length);
	if (!/[^.]/.test(rows[0])) return [...rows.slice(1), blank];
	if (!/[^.]/.test(rows[rows.length - 1])) return [blank, ...rows.slice(0, -1)];
	return rows;
}

export function customRows(cs: CustomSprite, pose: Pose): string[] {
	const p = cs.poses;
	const stand = p.stand ?? p.sit;
	switch (pose) {
		case "sit":
			return p.sit;
		case "sitWag":
			return p.sitWag ?? p.sit;
		case "stand":
			return stand;
		case "standWag":
			return p.standWag ?? stand;
		case "run":
			return p.run ?? bob(stand);
		case "sleep":
			return p.sleep ?? p.sit;
	}
}

const mix = (a: string, b: string) => {
	const n = (h: string, i: number) => Number.parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
	return `#${[0, 1, 2]
		.map((i) =>
			Math.round((n(a, i) + n(b, i)) / 2)
				.toString(16)
				.padStart(2, "0"),
		)
		.join("")}`;
};

/** Cells to draw: closed eyes become a line (or a faded dot). */
export function customCells(
	cs: CustomSprite,
	pose: Pose,
	blink: boolean,
): { w: number; h: number; cells: [number, number, string][] } {
	const rows = customRows(cs, pose);
	const eye = cs.eye === undefined ? "" : LETTERS[cs.eye];
	const closed = blink || (pose === "sleep" && !cs.poses.sleep);
	const at = (x: number, y: number) => rows[y]?.[x] ?? ".";
	const color = (ch: string) => cs.palette[LETTERS.indexOf(ch)];
	const cells = new Map<string, [number, number, string]>();
	const put = (x: number, y: number, fill: string) => cells.set(`${x},${y}`, [x, y, fill]);
	const solid = (ch: string) => ch !== "." && ch !== eye;
	/** The skin around an eye: the most common color touching it. */
	const skin = (x: number, y: number) => {
		const n = [at(x - 1, y), at(x + 1, y), at(x, y + 1), at(x, y - 1)].filter(solid);
		const top = n.sort(
			(a, b) => n.filter((c) => c === b).length - n.filter((c) => c === a).length,
		)[0];
		return top ? color(top) : cs.palette[0];
	};
	rows.forEach((row, y) => {
		[...row].forEach((ch, x) => {
			if (ch === ".") return;
			if (!eye || ch !== eye || !closed) {
				put(x, y, color(ch));
				return;
			}
			const bottom = at(x, y + 1) !== eye;
			const tall = at(x, y - 1) === eye;
			if (!bottom) {
				// The upper part of a tall eye closes: only a line is left.
				let sy = y;
				while (at(x, sy) === eye) sy++;
				put(x, y, skin(x, sy - 1));
				return;
			}
			put(x, y, tall ? color(ch) : mix(color(ch), skin(x, y)));
		});
	});
	return { w: rows[0].length, h: rows.length, cells: [...cells.values()] };
}

/* ---------- share code ---------- */

const rle = (s: string) => s.replace(/(.)\1{2,}/g, (run, ch) => `${ch}${run.length}`);
const unrle = (s: string) =>
	s.replace(/([.a-l])(\d+)/g, (_, ch, n) =>
		ch.repeat(Math.min(CUSTOM_MAX * CUSTOM_MAX, Number(n))),
	);

/** palette~eye~width~<pose index><rle rows>~… */
export function encodeCustom(cs: CustomSprite): string {
	const w = cs.poses.sit[0].length;
	const poses = POSES.map((pose, i) => {
		const rows = cs.poses[pose];
		return rows ? `${i}${rle(rows.join(""))}` : "";
	}).filter(Boolean);
	return [cs.palette.map((c) => c.slice(1)).join(""), cs.eye ?? "", w, ...poses].join("~");
}

export function decodeCustom(code: unknown): CustomSprite | null {
	if (typeof code !== "string" || code.length > 6000) return null;
	const [pal, eye, width, ...frames] = code.split("~");
	const w = Number(width);
	if (!pal || !w || w > CUSTOM_MAX) return null;
	const palette = pal.match(/[0-9a-f]{6}/gi)?.map((c) => `#${c}`) ?? [];
	const poses: Record<string, string[]> = {};
	for (const f of frames) {
		const pose = POSES[Number(f[0])];
		const flat = unrle(f.slice(1));
		if (!pose || flat.length % w) continue;
		poses[pose] = flat.match(new RegExp(`.{${w}}`, "g")) ?? [];
	}
	return normalizeCustom({ palette, eye: eye === "" ? undefined : Number(eye), poses });
}

/* ---------- from a built-in pet ---------- */

/** A built-in pet as a custom sprite, so you can start editing from it. */
export function customFrom(
	species: Species,
	palette: { body: string; belly: string; ear: string; eye: string; nose: string },
): CustomSprite {
	const map: Record<string, string> = { b: "a", t: "a", w: "b", e: "c", k: "d", n: "e", c: "c" };
	const poses: Partial<Record<Pose, string[]>> = {};
	for (const pose of POSES) {
		poses[pose] = SPRITES[species][pose].map((r) => [...r].map((ch) => map[ch] ?? ".").join(""));
	}
	return {
		palette: [palette.body, palette.belly, palette.ear, palette.eye, palette.nose],
		eye: 3,
		poses: poses as CustomSprite["poses"],
	};
}

/* ---------- from an AI's answer ---------- */

/** Finds the JSON object in a pasted answer (code fences, prose around it, trailing commas). */
export function parseCustom(text: string): CustomSprite | null {
	const start = text.indexOf("{");
	const end = text.lastIndexOf("}");
	if (start < 0 || end <= start) return null;
	const json = text
		.slice(start, end + 1)
		.replace(/,\s*([}\]])/g, "$1")
		.replace(/[“”]/g, '"');
	try {
		return normalizeCustom(JSON.parse(json));
	} catch {
		return null;
	}
}
