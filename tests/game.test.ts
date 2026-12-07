import { describe, expect, it } from "bun:test";
import { getLevel, HAND_LEVELS } from "../src/game/levels";
import {
	collideCircleBlock,
	makeSpring,
	spawnLevelBlocks,
	squish,
	stepBlocks,
	stepSpring,
} from "../src/game/physics";
import { weatherFromClock } from "../src/game/storage";
import { ABILITY_INFO, abilityForPet, PET_CATALOG, parsePawPalInput } from "../src/pets/catalog";
import { DEFAULT_CONFIG, encodeConfig, PRESETS } from "../src/pets/model";

describe("PawPark catalog & PawPal import", () => {
	it("includes built-in pets and curated gallery presets with valid abilities", () => {
		expect(PET_CATALOG.length).toBeGreaterThanOrEqual(16);
		const blueHammy = PET_CATALOG.find((p) => p.id === "blue-hammy");
		expect(blueHammy).toBeDefined();
		expect(blueHammy?.ability).toBe("bounce");
		for (const p of PET_CATALOG) {
			expect(ABILITY_INFO[p.ability]).toBeDefined();
			expect(abilityForPet(p.config)).toBe(p.ability);
		}
	});

	it("parses raw PawPal share codes, URLs, embed tags, and .pawpal.json files", () => {
		const sample = {
			...DEFAULT_CONFIG,
			species: "cat" as const,
			palette: PRESETS.cat.ginger,
			name: "Marmalade",
		};
		const code = encodeConfig(sample);

		const fromRaw = parsePawPalInput(code);
		expect(fromRaw?.species).toBe("cat");
		expect(fromRaw?.name).toBe("Marmalade");

		const fromUrl = parsePawPalInput(`https://pet.dogxi.me/?p=${code}`);
		expect(fromUrl?.species).toBe("cat");
		expect(fromUrl?.name).toBe("Marmalade");

		const fromEmbed = parsePawPalInput(
			`<script src="https://pet.dogxi.me/embed.js" data-pet="${code}" defer></script>`,
		);
		expect(fromEmbed?.species).toBe("cat");

		const packJson = JSON.stringify({
			version: 1,
			name: "TinyPack",
			bark: "squeak",
			sheet: "data:image/png;base64,iVBORw0KGgo=",
			frameWidth: 32,
			frameHeight: 32,
			frames: 2,
			pixelated: true,
			poses: { sit: 0, stand: 1 },
		});
		const fromPack = parsePawPalInput(packJson);
		expect(fromPack?.name).toBe("TinyPack");
		expect(fromPack?.pack?.frameWidth).toBe(32);

		expect(parsePawPalInput("")).toBeNull();
		expect(parsePawPalInput("not-valid-anything")).toBeNull();
	});
});

describe("Spring squash-and-stretch", () => {
	it("overshoots and settles back to (1, 1)", () => {
		const s = makeSpring();
		squish(s, 1.35, 0.72);
		let overshotBelowOne = false;
		for (let i = 0; i < 180; i++) {
			stepSpring(s, 1 / 60);
			if (s.sx < 0.99) overshotBelowOne = true;
		}
		expect(overshotBelowOne).toBe(true);
		expect(Math.abs(s.sx - 1)).toBeLessThan(0.01);
		expect(Math.abs(s.sy - 1)).toBeLessThan(0.01);
	});
});

describe("Slingshot physics & levels", () => {
	it("returns 6 hand-crafted levels and deterministic endless towers beyond 6", () => {
		expect(HAND_LEVELS.length).toBe(6);
		for (let i = 1; i <= 6; i++) {
			const lv = getLevel(i);
			expect(lv.blocks.length).toBeGreaterThan(0);
			expect(lv.stars.length).toBeGreaterThan(0);
		}
		const lv7a = getLevel(7);
		const lv7b = getLevel(7);
		expect(lv7a).toEqual(lv7b);
		expect(lv7a.blocks.length).toBeGreaterThan(0);
		expect(lv7a.stars.length).toBeGreaterThan(0);
	});

	it("keeps untouched level towers sleeping and breaks fragile glass on fast impact", () => {
		const lv = getLevel(1);
		const blocks = spawnLevelBlocks(lv.blocks, 650, 500);
		expect(blocks.every((b) => b.asleep)).toBe(true);

		// Untouched tower stays asleep with zero jitter
		for (let i = 0; i < 30; i++) stepBlocks(blocks, 500, 960, 1 / 60);
		expect(blocks.every((b) => b.asleep && !b.broken)).toBe(true);

		// Fast projectile shatters a glass pillar
		const glass = blocks.find((b) => b.material === "glass");
		expect(glass).toBeDefined();
		if (glass) {
			const hit = collideCircleBlock(
				{ x: glass.x - glass.w / 2 - 10, y: glass.y, r: 20, vx: 650, vy: 0, mass: 1.5 },
				glass,
			);
			expect(hit).not.toBeNull();
			expect(glass.broken).toBe(true);
		}
	});
});

describe("Auto time-of-day weather", () => {
	it("maps morning/afternoon to day, dusk to sunset, and late evening to night", () => {
		expect(weatherFromClock(new Date(2026, 5, 1, 10, 0))).toBe("day");
		expect(weatherFromClock(new Date(2026, 5, 1, 17, 45))).toBe("sunset");
		expect(weatherFromClock(new Date(2026, 5, 1, 21, 0))).toBe("night");
		expect(weatherFromClock(new Date(2026, 5, 1, 4, 30))).toBe("night");
	});
});
