export type Material = "wood" | "glass" | "stone" | "spring";

export interface BlockSpec {
	/** Offset from tower anchor X (center of block). */
	x: number;
	/** Height of block's bottom above ground (positive = upward). */
	bottom: number;
	w: number;
	h: number;
	material: Material;
}

export interface StarSpec {
	x: number;
	/** Center height above ground. */
	height: number;
}

export interface LevelDef {
	id: number;
	name: [zh: string, en: string];
	shots: number;
	blocks: BlockSpec[];
	stars: StarSpec[];
}

export const MATERIAL_PROPS: Record<
	Material,
	{ hp: number; mass: number; bounce: number; color: string; shade: string; hi: string }
> = {
	wood: {
		hp: 58,
		mass: 1.4,
		bounce: 0.22,
		color: "#d49a60",
		shade: "#a66e38",
		hi: "#edc08c",
	},
	glass: {
		hp: 22,
		mass: 0.75,
		bounce: 0.18,
		color: "#9be0f7",
		shade: "#5ab4d8",
		hi: "#dcf5ff",
	},
	stone: {
		hp: 135,
		mass: 3.2,
		bounce: 0.12,
		color: "#8f98a6",
		shade: "#636b78",
		hi: "#bcc3ce",
	},
	spring: {
		hp: 9999,
		mass: 99,
		bounce: 1.18,
		color: "#ff6b6b",
		shade: "#d64545",
		hi: "#ffa3a3",
	},
};

export const HAND_LEVELS: LevelDef[] = [
	{
		id: 1,
		name: ["积木小屋", "Timber Gate"],
		shots: 4,
		blocks: [
			{ x: -46, bottom: 0, w: 20, h: 72, material: "wood" },
			{ x: 46, bottom: 0, w: 20, h: 72, material: "wood" },
			{ x: 0, bottom: 72, w: 120, h: 18, material: "wood" },
			{ x: -28, bottom: 90, w: 16, h: 52, material: "glass" },
			{ x: 28, bottom: 90, w: 16, h: 52, material: "glass" },
			{ x: 0, bottom: 142, w: 80, h: 16, material: "wood" },
		],
		stars: [
			{ x: 0, height: 34 },
			{ x: 0, height: 114 },
		],
	},
	{
		id: 2,
		name: ["玻璃高塔", "Glass Tower"],
		shots: 4,
		blocks: [
			{ x: -38, bottom: 0, w: 18, h: 64, material: "glass" },
			{ x: 38, bottom: 0, w: 18, h: 64, material: "glass" },
			{ x: 0, bottom: 64, w: 102, h: 16, material: "wood" },
			{ x: -30, bottom: 80, w: 16, h: 60, material: "glass" },
			{ x: 30, bottom: 80, w: 16, h: 60, material: "glass" },
			{ x: 0, bottom: 140, w: 86, h: 16, material: "wood" },
			{ x: -20, bottom: 156, w: 16, h: 48, material: "glass" },
			{ x: 20, bottom: 156, w: 16, h: 48, material: "glass" },
			{ x: 0, bottom: 204, w: 64, h: 14, material: "wood" },
		],
		stars: [
			{ x: 0, height: 30 },
			{ x: 0, height: 108 },
			{ x: 0, height: 178 },
		],
	},
	{
		id: 3,
		name: ["双塔要塞", "Twin Forts"],
		shots: 5,
		blocks: [
			// Front shield wall
			{ x: -92, bottom: 0, w: 22, h: 92, material: "stone" },
			{ x: -92, bottom: 92, w: 22, h: 42, material: "glass" },
			// Main wooden fort
			{ x: -12, bottom: 0, w: 20, h: 72, material: "wood" },
			{ x: 64, bottom: 0, w: 20, h: 72, material: "wood" },
			{ x: 26, bottom: 72, w: 104, h: 18, material: "wood" },
			{ x: 26, bottom: 90, w: 20, h: 52, material: "glass" },
		],
		stars: [
			{ x: -50, height: 30 },
			{ x: 26, height: 34 },
			{ x: 26, height: 164 },
		],
	},
	{
		id: 4,
		name: ["弹跳乐园", "Bumper Yard"],
		shots: 5,
		blocks: [
			{ x: -95, bottom: 0, w: 48, h: 18, material: "spring" },
			{ x: -20, bottom: 0, w: 22, h: 86, material: "stone" },
			{ x: 58, bottom: 0, w: 20, h: 86, material: "wood" },
			{ x: 19, bottom: 86, w: 108, h: 18, material: "wood" },
			{ x: -4, bottom: 104, w: 16, h: 54, material: "glass" },
			{ x: 42, bottom: 104, w: 16, h: 54, material: "glass" },
			{ x: 19, bottom: 158, w: 72, h: 16, material: "wood" },
		],
		stars: [
			{ x: -95, height: 118 },
			{ x: 19, height: 40 },
			{ x: 19, height: 130 },
		],
	},
	{
		id: 5,
		name: ["石顶堡垒", "Stone Citadel"],
		shots: 5,
		blocks: [
			{ x: -54, bottom: 0, w: 22, h: 76, material: "stone" },
			{ x: 54, bottom: 0, w: 22, h: 76, material: "stone" },
			{ x: 0, bottom: 76, w: 136, h: 20, material: "stone" },
			{ x: -34, bottom: 96, w: 18, h: 56, material: "wood" },
			{ x: 34, bottom: 96, w: 18, h: 56, material: "wood" },
			{ x: 0, bottom: 152, w: 94, h: 16, material: "glass" },
		],
		stars: [
			{ x: -22, height: 32 },
			{ x: 22, height: 32 },
			{ x: 0, height: 122 },
		],
	},
	{
		id: 6,
		name: ["多米诺长廊", "Domino Row"],
		shots: 4,
		blocks: [
			{ x: -96, bottom: 0, w: 18, h: 96, material: "wood" },
			{ x: -46, bottom: 0, w: 18, h: 106, material: "wood" },
			{ x: 4, bottom: 0, w: 18, h: 116, material: "wood" },
			{ x: 54, bottom: 0, w: 18, h: 126, material: "wood" },
			{ x: 96, bottom: 0, w: 22, h: 64, material: "glass" },
		],
		stars: [
			{ x: -71, height: 34 },
			{ x: -21, height: 34 },
			{ x: 29, height: 34 },
			{ x: 96, height: 90 },
		],
	},
];

/** Return hand-crafted levels 1..6, then deterministic endless procedural towers for 7+. */
export function getLevel(levelNumber: number): LevelDef {
	if (levelNumber >= 1 && levelNumber <= HAND_LEVELS.length) {
		return HAND_LEVELS[levelNumber - 1];
	}
	// Deterministic seeded generator so level N is always reproducible.
	let seed = levelNumber * 2654435761;
	const rand = () => {
		seed = (seed ^ (seed << 13)) >>> 0;
		seed = (seed ^ (seed >>> 17)) >>> 0;
		seed = (seed ^ (seed << 5)) >>> 0;
		return seed / 4294967296;
	};
	const mats: Material[] = ["wood", "glass", "stone"];
	const pickMat = () => mats[Math.floor(rand() * (rand() < 0.7 ? 2 : 3))];
	const stories = 2 + (levelNumber % 2);
	const blocks: BlockSpec[] = [];
	const stars: StarSpec[] = [];

	let y = 0;
	let halfW = 52;
	for (let s = 0; s < stories; s++) {
		const h = 58 + Math.floor(rand() * 16);
		const m = pickMat();
		blocks.push({ x: -halfW, bottom: y, w: 18, h, material: m });
		blocks.push({ x: halfW, bottom: y, w: 18, h, material: m });
		blocks.push({ x: 0, bottom: y + h, w: halfW * 2 + 24, h: 16, material: "wood" });
		stars.push({ x: 0, height: y + h * 0.48 });
		y += h + 16;
		halfW = Math.max(26, halfW - 12);
	}
	if (rand() > 0.45) {
		blocks.push({ x: -108, bottom: 0, w: 42, h: 16, material: "spring" });
	}
	return {
		id: levelNumber,
		name: [`随机塔 #${levelNumber}`, `Tower #${levelNumber}`],
		shots: 4 + (stories > 2 ? 1 : 0),
		blocks,
		stars,
	};
}
