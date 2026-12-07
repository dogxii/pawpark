import { GALLERY } from "./gallery";
import { DEFAULT_CONFIG, decodeConfig, type PetConfig, PRESETS } from "./model";
import { parsePackFile } from "./pack";

export type Ability = "smash" | "dash" | "jump" | "bounce";

export interface PetPreset {
	id: string;
	name: [zh: string, en: string];
	ability: Ability;
	config: PetConfig;
}

export const ABILITY_INFO: Record<Ability, { name: [string, string]; desc: [string, string] }> = {
	smash: {
		name: ["重砸", "Smash"],
		desc: ["空中点击向下猛砸，压碎石块", "Tap mid-air to slam straight down through stone"],
	},
	dash: {
		name: ["冲刺", "Dash"],
		desc: ["空中点击向前加速，冲穿木板与玻璃", "Tap mid-air to boost forward through wood & glass"],
	},
	jump: {
		name: ["二段跳", "Air Hop"],
		desc: ["空中点击再次跃起，翻越高墙", "Tap mid-air for a second hop over tall walls"],
	},
	bounce: {
		name: ["弹力波", "Super Boing"],
		desc: ["空中点击弹性膨胀，震开周围积木", "Tap mid-air to puff up and blast nearby blocks"],
	},
};

export function abilityForPet(c: PetConfig): Ability {
	if (c.pack || c.custom) return "bounce";
	if (c.species === "cat") return "dash";
	if (c.species === "bunny") return "jump";
	return "smash";
}

const BUILTIN_PRESETS: PetPreset[] = [
	{
		id: "shiba",
		name: ["柴犬", "Shiba"],
		ability: "smash",
		config: { ...DEFAULT_CONFIG, species: "dog", palette: PRESETS.dog.shiba, name: "柴柴" },
	},
	{
		id: "ginger",
		name: ["橘猫", "Ginger"],
		ability: "dash",
		config: { ...DEFAULT_CONFIG, species: "cat", palette: PRESETS.cat.ginger, name: "大橘" },
	},
	{
		id: "cotton",
		name: ["棉兔", "Cotton"],
		ability: "jump",
		config: { ...DEFAULT_CONFIG, species: "bunny", palette: PRESETS.bunny.cotton, name: "团子" },
	},
	{
		id: "midnight",
		name: ["黑猫", "Midnight"],
		ability: "dash",
		config: {
			...DEFAULT_CONFIG,
			species: "cat",
			palette: PRESETS.cat.midnight,
			accessory: "crown",
			name: "煤球",
		},
	},
	{
		id: "husky",
		name: ["哈士奇", "Husky"],
		ability: "smash",
		config: {
			...DEFAULT_CONFIG,
			species: "dog",
			palette: PRESETS.dog.husky,
			accessory: "glasses",
			name: "二哈",
		},
	},
];

const GALLERY_PRESETS: PetPreset[] = GALLERY.map((item) => ({
	id: item.id,
	name: item.name,
	ability: "bounce",
	config: {
		...DEFAULT_CONFIG,
		name: item.name[0],
		bark: item.bark[0],
		custom: item.sprite,
	},
}));

export const PET_CATALOG: PetPreset[] = [...BUILTIN_PRESETS, ...GALLERY_PRESETS];

/** Parse a PawPal share link (`?p=CODE`), raw share code, or `.pawpal.json` text into a PetConfig. */
export function parsePawPalInput(raw: string): PetConfig | null {
	const text = raw.trim();
	if (!text) return null;

	// 1. Try `.pawpal.json` pack JSON
	if (text.startsWith("{")) {
		try {
			const parsed = parsePackFile(JSON.parse(text));
			if (parsed) return { ...DEFAULT_CONFIG, ...parsed };
		} catch {}
	}

	// 2. Try URL containing `?p=...` or `data-pet="..."`
	const attrMatch = text.match(/data-pet=["']([^"']+)["']/i);
	if (attrMatch) {
		const decoded = decodeConfig(attrMatch[1]);
		if (decoded) return decoded;
	}
	try {
		const url = new URL(text);
		const p = url.searchParams.get("p");
		if (p) {
			const decoded = decodeConfig(p);
			if (decoded) return decoded;
		}
	} catch {}

	// 3. Try raw share code directly
	return decodeConfig(text);
}
