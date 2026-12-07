import { drawPetOnCanvas, petWorldSize } from "@/pets/canvas";
import { type Ability, abilityForPet, PET_CATALOG } from "@/pets/catalog";
import { defaultBark, type PetConfig } from "@/pets/model";
import type { Pose } from "@/pets/sprites";
import { getLevel, type LevelDef, MATERIAL_PROPS } from "./levels";
import {
	type BlockBody,
	collideCircleBlock,
	GRAVITY,
	makeSpring,
	type SpringScale,
	spawnLevelBlocks,
	squish,
	stepBlocks,
	stepSpring,
} from "./physics";
import {
	drawBackdrop,
	drawBlock,
	drawBoxFront,
	drawFlightTrail,
	drawSlingshotBack,
	drawSlingshotFront,
	drawSlingshotHint,
	drawStar,
	drawTrajectory,
	drawWeatherFx,
	drawYardProps,
	type Weather,
} from "./scene";
import { playSfx } from "./sound";
import {
	loadYardAsync,
	loadYardSync,
	saveYardPets,
	type WeatherMode,
	weatherFromClock,
} from "./storage";

export type GameMode = "park" | "slingshot";
export type ParkTool = "hand" | "treat" | "ball" | "laser";

export interface ParkPet {
	id: string;
	config: PetConfig;
	ability: Ability;
	x: number;
	y: number;
	vx: number;
	vy: number;
	rot: number;
	vrot: number;
	flip: boolean;
	spring: SpringScale;
	mood: "idle" | "walk" | "sleep" | "air" | "drag" | "box";
	targetX: number;
	timer: number;
	blink: boolean;
	blinkTimer: number;
	wag: boolean;
	wagTimer: number;
	stride: boolean;
	strideTimer: number;
	bubble: { text: string; ttl: number } | null;
	strokeFlips: number[];
	strokeDir: number;
	strokeLastX: number;
	lastHeart: number;
}

interface Treat {
	x: number;
	y: number;
	vx: number;
	vy: number;
	kind: "fish" | "bone" | "berry";
}

interface Ball {
	x: number;
	y: number;
	vx: number;
	vy: number;
	r: number;
	color: string;
	rot: number;
}

interface Particle {
	x: number;
	y: number;
	vx: number;
	vy: number;
	size: number;
	color: string;
	life: number;
	maxLife: number;
	kind: "pixel" | "heart" | "ring" | "z";
}

interface StarTarget {
	x: number;
	y: number;
	collected: boolean;
}

export interface WorldSnapshot {
	mode: GameMode;
	weather: Weather;
	weatherMode: WeatherMode;
	tool: ParkTool;
	pets: { id: string; config: PetConfig; ability: Ability }[];
	slingshotPetId: string;
	level: number;
	maxLevel: number;
	levelName: [string, string];
	shotsLeft: number;
	starsLeft: number;
	totalStars: number;
	levelState: "playing" | "won" | "lost";
	score: number;
	bestScore: number;
	canUseAbility: boolean;
	abilityUsed: boolean;
	hasInteracted: boolean;
}

const MAX_PETS = 48;
const MAX_PULL = 132;
const LAUNCH_POWER = 10.6;
const PROJECTILE_GRAVITY = 980;
const GRAB_RADIUS = 96;
const MIN_WORLD_W = 780;
const STORE_WEATHER = "pawpark-weather";
const STORE_PROGRESS = "pawpark-progress";

const STARTER_IDS = ["shiba", "blue-hammy", "ginger"] as const;

let uid = 1;
const nextId = () => `p${uid++}`;

export class ParkWorld {
	private canvas: HTMLCanvasElement | null = null;
	private ctx: CanvasRenderingContext2D | null = null;
	private raf = 0;
	private lastT = 0;
	private time = 0;
	private width = 960;
	private height = 600;
	private viewScale = 1;
	private groundY = 500;
	private lang: "zh" | "en" = "zh";
	private hasInteracted = false;
	private hasPulled = false;

	private mode: GameMode = "park";
	private weatherMode: WeatherMode = "auto";
	private weather: Weather = weatherFromClock();
	private clockTimer = 0;
	private yardDirty = false;
	private tool: ParkTool = "hand";

	private pets: ParkPet[] = [];
	private treats: Treat[] = [];
	private balls: Ball[] = [];
	private particles: Particle[] = [];
	private laser: { x: number; y: number; active: boolean } = { x: 0, y: 0, active: false };

	// Yard props (positions computed from viewport width)
	private trampoline = { x: 300, w: 76, dip: 0, vdip: 0 };
	private bed = { x: 150, w: 84 };
	private box = { x: 640, w: 66, h: 42 };

	// Dragging in park mode
	private dragPet: {
		pet: ParkPet;
		dx: number;
		dy: number;
		sx: number;
		sy: number;
		moved: boolean;
		trail: { x: number; y: number; t: number }[];
	} | null = null;

	// Slingshot mode state
	private slingshotPetId = "";
	private level = 1;
	private maxLevel = 1;
	private levelDef: LevelDef = getLevel(1);
	private shotsLeft = 4;
	private score = 0;
	private bestScore = 0;
	private levelState: "playing" | "won" | "lost" = "playing";
	private blocks: BlockBody[] = [];
	private stars: StarTarget[] = [];
	private slingAnchor = { x: 180, y: 390 };
	private pulling = false;
	private pullPos = { x: 180, y: 390 };
	private flightTrail: { x: number; y: number }[] = [];
	private trailAccum = 0;
	private projectile: {
		pet: ParkPet;
		x: number;
		y: number;
		vx: number;
		vy: number;
		r: number;
		rot: number;
		vrot: number;
		spring: SpringScale;
		flying: boolean;
		abilityUsed: boolean;
		settleTimer: number;
		mass: number;
		bounceBonus: number;
	} | null = null;
	private hitStop = 0;
	private shake = 0;

	private listeners = new Set<() => void>();
	private snapshot: WorldSnapshot;

	constructor() {
		this.restoreState();
		if (this.pets.length === 0) {
			this.seedStarterPets();
		}
		this.slingshotPetId = this.pets[0]?.id ?? "";
		this.snapshot = this.buildSnapshot();
	}

	private seedStarterPets() {
		this.pets = [];
		for (const id of STARTER_IDS) {
			const preset = PET_CATALOG.find((p) => p.id === id);
			if (preset) this.pets.push(this.createPet(preset.config, 260 + this.pets.length * 160));
		}
	}

	private restoreState() {
		if (typeof localStorage === "undefined") return;
		try {
			const w = localStorage.getItem(STORE_WEATHER);
			if (w === "auto" || w === "day" || w === "sunset" || w === "night" || w === "rain") {
				this.weatherMode = w;
			}
			this.weather = this.weatherMode === "auto" ? weatherFromClock() : this.weatherMode;
			const prog = JSON.parse(localStorage.getItem(STORE_PROGRESS) ?? "null");
			if (prog && typeof prog === "object") {
				if (typeof prog.bestScore === "number" && Number.isFinite(prog.bestScore)) {
					this.bestScore = Math.max(0, Math.round(prog.bestScore));
				}
				if (typeof prog.maxLevel === "number" && Number.isFinite(prog.maxLevel)) {
					this.maxLevel = Math.max(1, Math.round(prog.maxLevel));
				}
			}
			const savedYard = loadYardSync();
			if (savedYard) {
				for (const item of savedYard.slice(0, MAX_PETS)) {
					this.pets.push(this.createPet(item, 180 + (this.pets.length % 7) * 96));
				}
			}
		} catch {}
	}

	private saveYard() {
		this.yardDirty = true;
		saveYardPets(this.pets.map((p) => p.config));
	}

	private saveProgress() {
		if (typeof localStorage === "undefined") return;
		try {
			localStorage.setItem(
				STORE_PROGRESS,
				JSON.stringify({ bestScore: this.bestScore, maxLevel: this.maxLevel }),
			);
		} catch {}
	}

	private createPet(config: PetConfig, x: number): ParkPet {
		return {
			id: nextId(),
			config,
			ability: abilityForPet(config),
			x,
			y: this.groundY,
			vx: 0,
			vy: 0,
			rot: 0,
			vrot: 0,
			flip: Math.random() < 0.5,
			spring: makeSpring(),
			mood: "idle",
			targetX: x,
			timer: 1 + Math.random() * 3,
			blink: false,
			blinkTimer: 2 + Math.random() * 3,
			wag: false,
			wagTimer: 0,
			stride: false,
			strideTimer: 0,
			bubble: null,
			strokeFlips: [],
			strokeDir: 0,
			strokeLastX: 0,
			lastHeart: 0,
		};
	}

	private emit() {
		this.snapshot = this.buildSnapshot();
		for (const l of this.listeners) l();
	}

	private buildSnapshot(): WorldSnapshot {
		const starsLeft = this.stars.filter((s) => !s.collected).length;
		return {
			mode: this.mode,
			weather: this.weather,
			weatherMode: this.weatherMode,
			tool: this.tool,
			pets: this.pets.map((p) => ({ id: p.id, config: p.config, ability: p.ability })),
			slingshotPetId: this.slingshotPetId,
			level: this.level,
			maxLevel: this.maxLevel,
			levelName: this.levelDef.name,
			shotsLeft: this.shotsLeft,
			starsLeft,
			totalStars: this.stars.length,
			levelState: this.levelState,
			score: this.score,
			bestScore: this.bestScore,
			canUseAbility: Boolean(this.projectile?.flying && !this.projectile.abilityUsed),
			abilityUsed: Boolean(this.projectile?.abilityUsed),
			hasInteracted: this.hasInteracted,
		};
	}

	subscribe = (cb: () => void) => {
		this.listeners.add(cb);
		return () => {
			this.listeners.delete(cb);
		};
	};

	getSnapshot = () => this.snapshot;

	setLang(lang: "zh" | "en") {
		this.lang = lang;
	}

	mount(canvas: HTMLCanvasElement) {
		this.canvas = canvas;
		this.ctx = canvas.getContext("2d");
		this.resize();
		window.addEventListener("resize", this.resize);
		canvas.addEventListener("pointerdown", this.onPointerDown);
		window.addEventListener("pointermove", this.onPointerMove);
		window.addEventListener("pointerup", this.onPointerUp);
		window.addEventListener("pointercancel", this.onPointerUp);

		// Hydrate full yard from IndexedDB (preserves large `.pawpal.json` packs across refreshes)
		void loadYardAsync().then((saved) => {
			if (!saved || saved.length === 0 || this.yardDirty || !this.canvas) return;
			this.pets = saved.slice(0, MAX_PETS).map((cfg, i) => {
				const x = Math.min(this.width - 56, Math.max(56, 120 + (i % 8) * 92));
				return this.createPet(cfg, x);
			});
			this.slingshotPetId = this.pets[0]?.id ?? "";
			if (this.mode === "slingshot" && !this.projectile?.flying) this.reloadProjectile();
			this.emit();
		});

		// Refresh sky automatically every 30s when in "auto" time-of-day mode
		this.clockTimer = window.setInterval(() => {
			if (this.weatherMode !== "auto") return;
			const next = weatherFromClock();
			if (next !== this.weather) {
				this.weather = next;
				this.emit();
			}
		}, 30_000);

		this.lastT = performance.now();
		this.loop(this.lastT);
	}

	destroy() {
		cancelAnimationFrame(this.raf);
		clearInterval(this.clockTimer);
		window.removeEventListener("resize", this.resize);
		this.canvas?.removeEventListener("pointerdown", this.onPointerDown);
		window.removeEventListener("pointermove", this.onPointerMove);
		window.removeEventListener("pointerup", this.onPointerUp);
		window.removeEventListener("pointercancel", this.onPointerUp);
		this.canvas = null;
		this.ctx = null;
	}

	private resize = () => {
		if (!this.canvas) return;
		const dpr = Math.min(2, window.devicePixelRatio || 1);
		const vw = window.innerWidth;
		const vh = window.innerHeight;
		// Keep a comfortable logical world width on phones so slingshot + tall towers never clip.
		this.viewScale = vw < MIN_WORLD_W ? vw / MIN_WORLD_W : 1;
		this.width = vw / this.viewScale;
		this.height = vh / this.viewScale;
		this.canvas.width = Math.round(vw * dpr);
		this.canvas.height = Math.round(vh * dpr);
		const totalScale = dpr * this.viewScale;
		this.ctx?.setTransform(totalScale, 0, 0, totalScale, 0, 0);

		const prevGround = this.groundY;
		this.groundY = Math.round(this.height - Math.max(96, this.height * 0.18));
		this.bed.x = Math.round(Math.max(84, this.width * 0.16));
		this.trampoline.x = Math.round(this.width * 0.48);
		this.box.x = Math.round(Math.min(this.width - 84, this.width * 0.78));
		const span = this.slingshotSpan();
		this.slingAnchor = {
			x: Math.round(Math.max(140, (this.width - span) * 0.42)),
			y: this.groundY - 122,
		};
		if (!this.pulling) this.pullPos = { ...this.slingAnchor };

		// Keep pets anchored on ground after resize
		for (const p of this.pets) {
			p.x = Math.min(this.width - 40, Math.max(40, p.x));
			if (p.mood !== "air" && p.mood !== "drag") p.y = this.groundY;
		}
		if (this.mode === "slingshot" && Math.abs(prevGround - this.groundY) > 4) {
			this.loadLevel(this.level);
		}
	};

	/* ---------- Public Actions ---------- */

	setMode(mode: GameMode) {
		if (this.mode === mode) return;
		this.mode = mode;
		this.laser.active = false;
		this.dragPet = null;
		if (mode === "slingshot") {
			this.loadLevel(this.level);
		} else {
			this.projectile = null;
			this.pulling = false;
			for (const p of this.pets) {
				p.y = this.groundY;
				p.vx = 0;
				p.vy = 0;
				p.rot = 0;
				p.mood = "idle";
			}
		}
		this.emit();
	}

	private slingshotSpan() {
		// Consistent playable distance between slingshot and tower on phones, laptops, and ultrawides
		return Math.min(600, Math.max(400, Math.round(this.width * 0.48)));
	}

	setWeather(mode: WeatherMode) {
		this.weatherMode = mode;
		this.weather = mode === "auto" ? weatherFromClock() : mode;
		try {
			localStorage.setItem(STORE_WEATHER, mode);
		} catch {}
		this.emit();
	}

	setTool(tool: ParkTool) {
		this.tool = tool;
		this.laser.active = false;
		if (this.canvas) this.canvas.style.cursor = tool === "laser" ? "crosshair" : "default";
		this.emit();
	}

	addPet(config: PetConfig, selectForSlingshot = false): boolean {
		if (this.pets.length >= MAX_PETS) {
			// Replace oldest pet when full so importing a custom pet always succeeds!
			this.pets.shift();
		}
		const x = Math.round(this.width * (0.28 + Math.random() * 0.44));
		const pet = this.createPet(config, x);
		pet.y = this.groundY - 110;
		pet.vy = -80;
		pet.mood = "air";
		squish(pet.spring, 0.82, 1.24);
		this.pets.push(pet);
		if (selectForSlingshot || !this.slingshotPetId) {
			this.slingshotPetId = pet.id;
			if (this.mode === "slingshot" && !this.projectile?.flying) this.reloadProjectile();
		}
		this.saveYard();
		this.burst(x, this.groundY - 80, "#ffe066", 10, "pixel");
		playSfx("pop");
		this.emit();
		return true;
	}

	removePet(id: string) {
		if (this.pets.length <= 1) return;
		this.pets = this.pets.filter((p) => p.id !== id);
		if (this.slingshotPetId === id) {
			this.slingshotPetId = this.pets[0].id;
			if (this.mode === "slingshot" && !this.projectile?.flying) this.reloadProjectile();
		}
		this.saveYard();
		this.emit();
	}

	resetYard() {
		this.seedStarterPets();
		for (const p of this.pets) p.y = this.groundY;
		this.slingshotPetId = this.pets[0]?.id ?? "";
		if (this.mode === "slingshot") this.reloadProjectile();
		this.saveYard();
		playSfx("pop");
		this.emit();
	}

	selectSlingshotPet(id: string) {
		if (!this.pets.some((p) => p.id === id)) return;
		this.slingshotPetId = id;
		if (this.mode === "slingshot" && !this.projectile?.flying) this.reloadProjectile();
		playSfx("pop");
		this.emit();
	}

	loadLevel(num: number) {
		this.level = Math.max(1, num);
		this.levelDef = getLevel(this.level);
		this.shotsLeft = this.levelDef.shots;
		this.levelState = "playing";
		this.flightTrail = [];
		const towerX = Math.round(
			Math.min(this.width - 132, this.slingAnchor.x + this.slingshotSpan()),
		);
		this.blocks = spawnLevelBlocks(this.levelDef.blocks, towerX, this.groundY);
		this.stars = this.levelDef.stars.map((s) => ({
			x: towerX + s.x,
			y: this.groundY - s.height,
			collected: false,
		}));
		this.reloadProjectile();
		this.emit();
	}

	prevLevel() {
		if (this.level > 1) this.loadLevel(this.level - 1);
	}

	nextLevel() {
		this.loadLevel(this.level + 1);
	}

	restartLevel() {
		this.loadLevel(this.level);
	}

	activateAbility() {
		if (this.mode === "slingshot" && this.levelState === "playing") {
			this.triggerAbility();
		}
	}

	private reloadProjectile() {
		const pet = this.pets.find((p) => p.id === this.slingshotPetId) ?? this.pets[0];
		if (!pet) return;
		const { w, h } = petWorldSize(pet.config, 3.2);
		this.pulling = false;
		this.pullPos = { ...this.slingAnchor };
		this.projectile = {
			pet,
			x: this.slingAnchor.x,
			y: this.slingAnchor.y,
			vx: 0,
			vy: 0,
			r: Math.max(18, Math.min(26, Math.max(w, h) * 0.42)),
			rot: 0,
			vrot: 0,
			spring: makeSpring(),
			flying: false,
			abilityUsed: false,
			settleTimer: 0,
			mass: pet.ability === "smash" ? 1.55 : 1.25,
			bounceBonus: 0,
		};
		squish(this.projectile.spring, 1.18, 0.85);
	}

	/* ---------- Pointer Input ---------- */

	private pt(e: PointerEvent) {
		const r = this.canvas?.getBoundingClientRect();
		const x = r ? e.clientX - r.left : e.clientX;
		const y = r ? e.clientY - r.top : e.clientY;
		return { x: x / this.viewScale, y: y / this.viewScale };
	}

	private markInteracted() {
		if (this.hasInteracted) return;
		this.hasInteracted = true;
		this.emit();
	}

	private setCursor(cursor: string) {
		if (this.canvas && this.canvas.style.cursor !== cursor) {
			this.canvas.style.cursor = cursor;
		}
	}

	private hitPet(x: number, y: number): ParkPet | null {
		for (let i = this.pets.length - 1; i >= 0; i--) {
			const p = this.pets[i];
			const { w, h } = petWorldSize(p.config, 3.2);
			if (x >= p.x - w * 0.65 && x <= p.x + w * 0.65 && y >= p.y - h - 10 && y <= p.y + 8) {
				return p;
			}
		}
		return null;
	}

	private onPointerDown = (e: PointerEvent) => {
		if (e.button !== 0) return;
		this.markInteracted();
		const pos = this.pt(e);

		if (this.mode === "slingshot") {
			if (this.levelState !== "playing") return;
			// Mid-air tap triggers the pet's special ability!
			if (this.projectile?.flying && !this.projectile.abilityUsed) {
				this.triggerAbility();
				return;
			}
			// If projectile is still rolling slowly and user taps near slingshot, hurry next shot
			if (this.projectile?.flying && this.shotsLeft > 0) {
				if (Math.hypot(pos.x - this.slingAnchor.x, pos.y - this.slingAnchor.y) < 72) {
					this.reloadProjectile();
					this.emit();
				}
				return;
			}
			// Grab slingshot pouch
			if (
				this.projectile &&
				!this.projectile.flying &&
				Math.hypot(pos.x - this.pullPos.x, pos.y - this.pullPos.y) < GRAB_RADIUS
			) {
				this.pulling = true;
				this.hasPulled = true;
				this.setCursor("grabbing");
				this.updatePull(pos.x, pos.y);
			}
			return;
		}

		// Sandbox Park mode
		if (this.tool === "treat") {
			const kinds: Treat["kind"][] = ["fish", "bone", "berry"];
			this.treats.push({
				x: pos.x,
				y: Math.min(pos.y, this.groundY - 12),
				vx: (Math.random() - 0.5) * 90,
				vy: -140,
				kind: kinds[Math.floor(Math.random() * kinds.length)],
			});
			if (this.treats.length > 10) this.treats.shift();
			playSfx("pop");
			return;
		}
		if (this.tool === "ball") {
			const colors = ["#ff6b6b", "#4dabf7", "#ffd43b", "#69db7c", "#cc5de8"];
			this.balls.push({
				x: pos.x,
				y: Math.min(pos.y, this.groundY - 16),
				vx: (Math.random() - 0.5) * 320,
				vy: -260,
				r: 13,
				color: colors[Math.floor(Math.random() * colors.length)],
				rot: 0,
			});
			if (this.balls.length > 4) this.balls.shift();
			playSfx("boing");
			return;
		}
		if (this.tool === "laser") {
			this.laser = { x: pos.x, y: Math.min(pos.y, this.groundY), active: true };
			return;
		}

		// Hand tool: grab pet or poke trampoline
		const hit = this.hitPet(pos.x, pos.y);
		if (hit) {
			hit.mood = "drag";
			hit.vx = 0;
			hit.vy = 0;
			hit.rot = 0;
			squish(hit.spring, 0.84, 1.2);
			this.dragPet = {
				pet: hit,
				dx: pos.x - hit.x,
				dy: pos.y - hit.y,
				sx: pos.x,
				sy: pos.y,
				moved: false,
				trail: [{ x: pos.x, y: pos.y, t: e.timeStamp }],
			};
			this.setCursor("grabbing");
			return;
		}
		// Clicking trampoline gives it a fun boing
		if (
			Math.abs(pos.x - this.trampoline.x) < this.trampoline.w / 2 &&
			Math.abs(pos.y - (this.groundY - 14)) < 24
		) {
			this.trampoline.vdip = 120;
			playSfx("boing");
		}
	};

	private onPointerMove = (e: PointerEvent) => {
		const pos = this.pt(e);
		if (this.mode === "slingshot") {
			if (this.pulling) {
				this.updatePull(pos.x, pos.y);
			} else if (
				this.levelState === "playing" &&
				this.projectile &&
				!this.projectile.flying &&
				Math.hypot(pos.x - this.pullPos.x, pos.y - this.pullPos.y) < GRAB_RADIUS
			) {
				this.setCursor("grab");
			} else {
				this.setCursor("default");
			}
			return;
		}

		if (this.tool === "laser") {
			this.setCursor("crosshair");
			if (this.laser.active) {
				this.laser.x = pos.x;
				this.laser.y = Math.min(pos.y, this.groundY);
			}
			return;
		}

		if (this.dragPet) {
			const d = this.dragPet;
			d.trail.push({ x: pos.x, y: pos.y, t: e.timeStamp });
			if (d.trail.length > 8) d.trail.shift();
			if (!d.moved && Math.hypot(pos.x - d.sx, pos.y - d.sy) > 5) d.moved = true;
			d.pet.x = Math.min(this.width - 24, Math.max(24, pos.x - d.dx));
			d.pet.y = Math.min(this.groundY, Math.max(40, pos.y - d.dy));
			if (e.movementX) d.pet.flip = e.movementX < 0;
			d.pet.rot = Math.max(-0.35, Math.min(0.35, e.movementX * 0.02));
			return;
		}

		// Stroking pets with hand tool floats quiet hearts (eyes stay unchanged!)
		if (this.tool === "hand" && e.pointerType === "mouse" && !e.buttons) {
			const hit = this.hitPet(pos.x, pos.y);
			this.setCursor(hit ? "grab" : "default");
			if (hit && hit.mood !== "air" && hit.mood !== "drag") {
				const now = performance.now();
				const dx = pos.x - hit.strokeLastX;
				hit.strokeLastX = pos.x;
				if (dx) {
					const dir = Math.sign(dx);
					if (dir !== hit.strokeDir) {
						hit.strokeDir = dir;
						hit.strokeFlips.push(now);
						hit.strokeFlips = hit.strokeFlips.filter((t) => now - t < 1100);
						if (hit.strokeFlips.length >= 2 && now - hit.lastHeart > 850) {
							hit.lastHeart = now;
							if (hit.mood === "sleep") hit.mood = "idle";
							squish(hit.spring, 1.14, 0.88);
							this.spawnHeart(hit.x, hit.y - 44);
							playSfx("pop");
						}
					}
				}
			}
		} else if (this.tool !== "hand") {
			this.setCursor("default");
		}
	};

	private onPointerUp = (e: PointerEvent) => {
		if (this.mode === "slingshot") {
			if (!this.pulling || !this.projectile) return;
			this.pulling = false;
			this.setCursor("default");
			const dx = this.slingAnchor.x - this.pullPos.x;
			const dy = this.slingAnchor.y - this.pullPos.y;
			const pull = Math.hypot(dx, dy);
			if (pull < 18) {
				this.pullPos = { ...this.slingAnchor };
				this.projectile.x = this.slingAnchor.x;
				this.projectile.y = this.slingAnchor.y;
				return;
			}
			this.shotsLeft = Math.max(0, this.shotsLeft - 1);
			this.flightTrail = [{ x: this.projectile.x, y: this.projectile.y }];
			this.trailAccum = 0;
			this.projectile.flying = true;
			this.projectile.vx = dx * LAUNCH_POWER;
			this.projectile.vy = dy * LAUNCH_POWER;
			this.projectile.vrot = dx > 0 ? 4.5 : -4.5;
			squish(this.projectile.spring, 1.32, 0.72);
			this.burst(this.slingAnchor.x, this.slingAnchor.y, "#fff", 8, "pixel");
			playSfx("launch");
			this.emit();
			return;
		}

		if (this.tool === "laser") {
			this.laser.active = false;
			return;
		}

		if (this.dragPet) {
			const d = this.dragPet;
			this.dragPet = null;
			this.setCursor("default");
			const pet = d.pet;
			if (!d.moved) {
				// Poke!
				pet.mood = "air";
				pet.vy = -340;
				pet.rot = 0;
				squish(pet.spring, 0.8, 1.26);
				pet.bubble = {
					text: pet.config.bark || defaultBark(pet.config, this.lang),
					ttl: 1.1,
				};
				playSfx("pop");
				return;
			}
			// Fling velocity from recent drag trail
			const recent = d.trail.filter((p) => e.timeStamp - p.t < 90);
			const first = recent[0];
			const dt = first ? Math.max(8, e.timeStamp - first.t) / 1000 : 0.05;
			const last = d.trail.at(-1) ?? { x: pet.x, y: pet.y };
			pet.vx = first ? Math.max(-1100, Math.min(1100, (last.x - first.x) / dt)) : 0;
			pet.vy = first ? Math.max(-1100, Math.min(900, (last.y - first.y) / dt)) : 0;
			pet.vrot = pet.vx * 0.008;
			pet.mood = "air";
			squish(pet.spring, 0.84, 1.2);
			if (Math.hypot(pet.vx, pet.vy) > 360) playSfx("launch");
		}
	};

	private updatePull(px: number, py: number) {
		if (!this.projectile) return;
		let dx = px - this.slingAnchor.x;
		let dy = py - this.slingAnchor.y;
		const dist = Math.hypot(dx, dy);
		if (dist > MAX_PULL) {
			dx = (dx / dist) * MAX_PULL;
			dy = (dy / dist) * MAX_PULL;
		}
		// Keep pouch clear of the ground so steep upward pulls never clip the grass on frame 1
		const maxY = this.groundY - this.projectile.r - 6;
		const nextY = Math.min(maxY, this.slingAnchor.y + dy);
		this.pullPos = { x: this.slingAnchor.x + dx, y: nextY };
		this.projectile.x = this.pullPos.x;
		this.projectile.y = this.pullPos.y;
		// Stretch pet slightly along pull tension
		const stretch = 1 + (Math.min(dist, MAX_PULL) / MAX_PULL) * 0.24;
		this.projectile.spring.sx = stretch;
		this.projectile.spring.sy = 1 / Math.sqrt(stretch);
	}

	private triggerAbility() {
		const p = this.projectile;
		if (!p?.flying || p.abilityUsed) return;
		p.abilityUsed = true;
		playSfx("ability");

		switch (p.pet.ability) {
			case "smash":
				p.vx *= 0.25;
				p.vy = 960;
				p.mass = 3.2;
				squish(p.spring, 0.72, 1.38);
				this.spawnRing(p.x, p.y, "#ffa94d");
				break;
			case "dash":
				p.vx = Math.max(760, p.vx * 1.85);
				p.vy *= 0.2;
				squish(p.spring, 1.42, 0.68);
				this.burst(p.x, p.y, "#fff", 12, "pixel");
				break;
			case "jump":
				p.vy = -560;
				p.vx = Math.max(220, p.vx * 1.05);
				squish(p.spring, 0.78, 1.3);
				this.spawnRing(p.x, p.y + 12, "#9be0f7");
				break;
			case "bounce":
				p.r *= 1.35;
				p.bounceBonus = 0.45;
				squish(p.spring, 1.45, 1.45);
				this.spawnRing(p.x, p.y, "#8fd8ea");
				// Shockwave blasts nearby blocks outward!
				for (const b of this.blocks) {
					if (b.broken || b.material === "spring") continue;
					const dx = b.x - p.x;
					const dy = b.y - p.y;
					const d = Math.hypot(dx, dy);
					if (d < 155 && d > 1) {
						b.asleep = false;
						const push = (1 - d / 155) * 460;
						b.vx += (dx / d) * push;
						b.vy += (dy / d) * push - 140;
						b.hp -= (1 - d / 155) * 45;
						if (b.hp <= 0) {
							b.broken = true;
							this.burst(b.x, b.y, MATERIAL_PROPS[b.material].color, 10, "pixel");
						}
					}
				}
				break;
		}
		this.emit();
	}

	/* ---------- Particles ---------- */

	private burst(x: number, y: number, color: string, count: number, kind: Particle["kind"]) {
		for (let i = 0; i < count; i++) {
			const ang = Math.random() * Math.PI * 2;
			const spd = 70 + Math.random() * 240;
			this.particles.push({
				x,
				y,
				vx: Math.cos(ang) * spd,
				vy: Math.sin(ang) * spd - 90,
				size: 4 + Math.floor(Math.random() * 4),
				color,
				life: 0.45 + Math.random() * 0.45,
				maxLife: 0.9,
				kind,
			});
		}
	}

	private spawnHeart(x: number, y: number) {
		this.particles.push({
			x: x + (Math.random() - 0.5) * 18,
			y,
			vx: (Math.random() - 0.5) * 18,
			vy: -42,
			size: 10,
			color: "#ff5d7a",
			life: 1.0,
			maxLife: 1.0,
			kind: "heart",
		});
	}

	private spawnRing(x: number, y: number, color: string) {
		this.particles.push({
			x,
			y,
			vx: 0,
			vy: 0,
			size: 16,
			color,
			life: 0.35,
			maxLife: 0.35,
			kind: "ring",
		});
	}

	/* ---------- Main Loop ---------- */

	private loop = (now: number) => {
		const rawDt = Math.min(0.032, Math.max(0.001, (now - this.lastT) / 1000));
		this.lastT = now;
		this.time += rawDt;

		if (this.hitStop > 0) {
			this.hitStop -= rawDt;
		} else {
			this.step(rawDt);
		}
		this.draw();
		this.raf = requestAnimationFrame(this.loop);
	};

	private step(dt: number) {
		this.shake = Math.max(0, this.shake - dt * 28);

		// Trampoline spring mat
		const tAcc = -this.trampoline.dip * 220 - this.trampoline.vdip * 12;
		this.trampoline.vdip += tAcc * dt;
		this.trampoline.dip += this.trampoline.vdip * dt;

		// Particles
		for (let i = this.particles.length - 1; i >= 0; i--) {
			const pt = this.particles[i];
			pt.life -= dt;
			if (pt.life <= 0) {
				this.particles.splice(i, 1);
				continue;
			}
			if (pt.kind === "pixel") {
				pt.vy += 680 * dt;
				pt.x += pt.vx * dt;
				pt.y += pt.vy * dt;
			} else if (pt.kind === "heart" || pt.kind === "z") {
				pt.x += pt.vx * dt;
				pt.y += pt.vy * dt;
			} else if (pt.kind === "ring") {
				pt.size += 360 * dt;
			}
		}

		if (this.mode === "park") this.stepPark(dt);
		else this.stepSlingshot(dt);
	}

	private stepPark(dt: number) {
		// Step treats
		for (const tr of this.treats) {
			tr.vy += GRAVITY * dt;
			tr.x += tr.vx * dt;
			tr.y += tr.vy * dt;
			if (tr.y > this.groundY - 6) {
				tr.y = this.groundY - 6;
				tr.vy = -tr.vy * 0.35;
				tr.vx *= 0.72;
			}
			tr.x = Math.min(this.width - 20, Math.max(20, tr.x));
		}

		// Step bouncy balls
		for (const ball of this.balls) {
			ball.vy += GRAVITY * 0.85 * dt;
			ball.x += ball.vx * dt;
			ball.y += ball.vy * dt;
			ball.rot += ball.vx * 0.015 * dt;
			if (ball.y > this.groundY - ball.r) {
				ball.y = this.groundY - ball.r;
				if (Math.abs(ball.vy) > 120) playSfx("boing");
				ball.vy = -ball.vy * 0.76;
				if (Math.abs(ball.vy) < 40) ball.vy = 0;
				ball.vx *= 0.96;
			}
			if (ball.x < ball.r + 8) {
				ball.x = ball.r + 8;
				ball.vx = Math.abs(ball.vx) * 0.82;
			} else if (ball.x > this.width - ball.r - 8) {
				ball.x = this.width - ball.r - 8;
				ball.vx = -Math.abs(ball.vx) * 0.82;
			}
			// Ball hits trampoline!
			if (
				Math.abs(ball.x - this.trampoline.x) < this.trampoline.w / 2 &&
				ball.y > this.groundY - 22 - ball.r &&
				ball.vy > 0
			) {
				ball.vy = -Math.max(520, Math.abs(ball.vy) * 1.15);
				this.trampoline.vdip = 140;
				playSfx("boing");
			}
		}

		// Step pets
		for (const p of this.pets) {
			stepSpring(p.spring, dt);
			if (p.bubble) {
				p.bubble.ttl -= dt;
				if (p.bubble.ttl <= 0) p.bubble = null;
			}

			// Blink cycle
			p.blinkTimer -= dt;
			if (p.blinkTimer <= 0) {
				p.blink = !p.blink;
				p.blinkTimer = p.blink ? 0.14 : 2.2 + Math.random() * 3.5;
			}
			// Wag & stride cycles
			p.wagTimer += dt;
			if (p.wagTimer > 0.17) {
				p.wagTimer = 0;
				p.wag = !p.wag;
			}
			p.strideTimer += dt;
			if (p.strideTimer > 0.13) {
				p.strideTimer = 0;
				p.stride = !p.stride;
			}

			if (p.mood === "drag") continue;

			if (p.mood === "air") {
				p.vy += GRAVITY * dt;
				p.x += p.vx * dt;
				p.y += p.vy * dt;
				p.rot += p.vrot * dt;
				// Wall bounce with squishy stretch
				if (p.x < 28) {
					p.x = 28;
					p.vx = Math.abs(p.vx) * 0.65;
					squish(p.spring, 0.74, 1.26);
				} else if (p.x > this.width - 28) {
					p.x = this.width - 28;
					p.vx = -Math.abs(p.vx) * 0.65;
					squish(p.spring, 0.74, 1.26);
				}
				// Trampoline bounce!
				if (
					p.vy > 40 &&
					Math.abs(p.x - this.trampoline.x) < this.trampoline.w * 0.56 &&
					p.y >= this.groundY - 22 &&
					p.y <= this.groundY + 6
				) {
					p.y = this.groundY - 22;
					p.vy = -Math.min(780, Math.max(520, Math.abs(p.vy) * 1.15));
					p.vx += (Math.random() - 0.5) * 90;
					p.vrot = (p.vx > 0 ? 1 : -1) * 5;
					this.trampoline.vdip = 180;
					squish(p.spring, 0.74, 1.36);
					this.burst(p.x, this.groundY - 20, "#ff9999", 6, "pixel");
					playSfx("boing");
					continue;
				}
				// Ground landing
				if (p.y >= this.groundY) {
					p.y = this.groundY;
					const impact = Math.abs(p.vy);
					if (impact > 240) {
						p.vy = -impact * 0.36;
						p.vx *= 0.74;
						squish(p.spring, 1.3, 0.72);
						this.burst(p.x, this.groundY, "#97d293", 5, "pixel");
					} else {
						p.vy = 0;
						p.vx = 0;
						p.rot = 0;
						p.vrot = 0;
						p.mood = "idle";
						p.timer = 1.2 + Math.random() * 2;
						squish(p.spring, 1.24, 0.78);
					}
				}
				continue;
			}

			// Priority 1: Chase laser pointer!
			if (this.laser.active) {
				if (p.mood === "sleep" || p.mood === "box") p.mood = "walk";
				const dx = this.laser.x - p.x;
				if (Math.abs(dx) > 16) {
					p.mood = "walk";
					p.flip = dx < 0;
					p.x += Math.sign(dx) * 210 * dt;
					if (this.laser.y < this.groundY - 50 && Math.abs(dx) < 52 && Math.random() < 0.04) {
						p.mood = "air";
						p.vy = -420;
						p.vx = Math.sign(dx) * 90;
						squish(p.spring, 0.8, 1.25);
					}
				} else {
					p.mood = "idle";
				}
				continue;
			}

			// Priority 2: Race to nearest treat!
			if (this.treats.length > 0) {
				let best = 0;
				let bestD = Number.POSITIVE_INFINITY;
				for (let i = 0; i < this.treats.length; i++) {
					const d = Math.abs(this.treats[i].x - p.x);
					if (d < bestD) {
						bestD = d;
						best = i;
					}
				}
				const target = this.treats[best];
				if (bestD < 26 && Math.abs(target.y - this.groundY) < 28) {
					this.treats.splice(best, 1);
					p.mood = "air";
					p.vy = -260;
					p.vx = 0;
					squish(p.spring, 1.22, 0.8);
					this.spawnHeart(p.x, p.y - 44);
					p.bubble = { text: this.lang === "zh" ? "好吃!" : "Yum!", ttl: 1.0 };
					playSfx("crunch");
				} else {
					p.mood = "walk";
					p.flip = target.x < p.x;
					p.x += Math.sign(target.x - p.x) * 165 * dt;
				}
				continue;
			}

			// Priority 3: Chase & boop bouncy balls!
			if (this.balls.length > 0 && p.mood !== "sleep" && p.mood !== "box") {
				const ball = this.balls[0];
				const dx = ball.x - p.x;
				if (Math.abs(dx) < 28 && Math.abs(ball.y - (this.groundY - 14)) < 36) {
					ball.vx = (p.flip ? -1 : 1) * (260 + Math.random() * 140);
					ball.vy = -(280 + Math.random() * 140);
					squish(p.spring, 1.2, 0.82);
					playSfx("boing");
				} else if (Math.abs(dx) < 280) {
					p.mood = "walk";
					p.flip = dx < 0;
					p.x += Math.sign(dx) * 135 * dt;
					continue;
				}
			}

			// Autonomous yard life
			p.timer -= dt;
			if (p.mood === "walk") {
				const dx = p.targetX - p.x;
				if (Math.abs(dx) < 8 || p.timer <= 0) {
					p.mood = "idle";
					p.timer = 1.6 + Math.random() * 3.2;
					// Interacted with props at destination?
					if (Math.abs(p.x - this.trampoline.x) < this.trampoline.w * 0.45) {
						p.mood = "air";
						p.vy = -560;
						p.vx = (Math.random() - 0.5) * 160;
						this.trampoline.vdip = 150;
						squish(p.spring, 0.76, 1.32);
						playSfx("boing");
					} else if (Math.abs(p.x - this.bed.x) < this.bed.w * 0.4) {
						p.mood = "sleep";
						p.timer = 5 + Math.random() * 6;
					} else if (Math.abs(p.x - this.box.x) < this.box.w * 0.35) {
						p.mood = "box";
						p.timer = 4 + Math.random() * 4;
						squish(p.spring, 1.18, 0.84);
					}
				} else {
					p.flip = dx < 0;
					p.x += Math.sign(dx) * 86 * dt;
				}
			} else if (p.timer <= 0) {
				if (p.mood === "box") {
					// Hop out of the box!
					p.mood = "air";
					p.vy = -300;
					p.vx = (Math.random() < 0.5 ? -1 : 1) * 110;
					squish(p.spring, 0.8, 1.24);
					playSfx("pop");
					continue;
				}
				const r = Math.random();
				const sleepyChance = this.weather === "night" ? 0.38 : 0.14;
				if (r < sleepyChance) {
					p.mood = "walk";
					p.targetX = this.bed.x + (Math.random() - 0.5) * 24;
					p.timer = 6;
				} else if (r < sleepyChance + 0.18) {
					p.mood = "walk";
					p.targetX = this.trampoline.x;
					p.timer = 6;
				} else if (r < sleepyChance + 0.32) {
					p.mood = "walk";
					p.targetX = this.box.x;
					p.timer = 6;
				} else if (r < 0.88) {
					p.mood = "walk";
					p.targetX = 64 + Math.random() * (this.width - 128);
					p.timer = 3 + Math.random() * 3;
				} else {
					// Greet a friend!
					p.bubble = {
						text: p.config.bark || defaultBark(p.config, this.lang),
						ttl: 1.1,
					};
					squish(p.spring, 1.12, 0.88);
					p.timer = 2.5 + Math.random() * 3;
				}
			}

			// Sleeping z particles
			if (p.mood === "sleep" && Math.random() < dt * 0.9) {
				this.particles.push({
					x: p.x + 12,
					y: p.y - 32,
					vx: 10,
					vy: -22,
					size: 11,
					color: this.weather === "night" ? "#c7d2fe" : "#6e6e73",
					life: 1.2,
					maxLife: 1.2,
					kind: "z",
				});
			}
		}
	}

	private stepSlingshot(dt: number) {
		const blockEvents = stepBlocks(this.blocks, this.groundY, this.width, dt);
		let scored = false;
		for (const ev of blockEvents) {
			if (ev.broken) {
				this.score += ev.material === "stone" ? 120 : 60;
				scored = true;
				this.burst(ev.x, ev.y, MATERIAL_PROPS[ev.material].color, 12, "pixel");
				playSfx(ev.material === "spring" ? "boing" : ev.material);
			}
		}
		if (scored) this.emit();

		// Stars can also be collected by falling blocks!
		for (const s of this.stars) {
			if (s.collected) continue;
			for (const b of this.blocks) {
				if (b.broken || b.asleep) continue;
				if (Math.abs(b.x - s.x) < b.w / 2 + 16 && Math.abs(b.y - s.y) < b.h / 2 + 16) {
					this.collectStar(s);
					break;
				}
			}
		}

		const p = this.projectile;
		if (p) {
			stepSpring(p.spring, dt);
			if (p.flying) {
				p.vy += PROJECTILE_GRAVITY * dt;
				p.x += p.vx * dt;
				p.y += p.vy * dt;
				p.rot += p.vrot * dt;

				// Record subtle breadcrumb dots along the flight arc
				this.trailAccum += dt;
				if (this.trailAccum >= 0.045 && this.flightTrail.length < 28) {
					this.trailAccum = 0;
					this.flightTrail.push({ x: p.x, y: p.y });
				}

				// Ground bounce (only when descending so steep upward launches never clip the ground)
				if (p.y + p.r > this.groundY && p.vy >= 0) {
					p.y = this.groundY - p.r;
					const impact = Math.abs(p.vy);
					p.vy = -impact * (0.48 + p.bounceBonus * 0.4);
					p.vx *= 0.82;
					p.vrot = p.vx * 0.015;
					if (impact > 180) {
						squish(p.spring, 1.32, 0.7);
						this.burst(p.x, this.groundY, "#97d293", 5, "pixel");
					}
					if (Math.abs(p.vy) < 35) p.vy = 0;
				}
				// Left/right walls
				if (p.x - p.r < 8) {
					p.x = 8 + p.r;
					p.vx = Math.abs(p.vx) * 0.6;
					squish(p.spring, 0.76, 1.24);
				} else if (p.x + p.r > this.width - 8) {
					p.x = this.width - 8 - p.r;
					p.vx = -Math.abs(p.vx) * 0.6;
					squish(p.spring, 0.76, 1.24);
				}

				// Collide with blocks
				for (const b of this.blocks) {
					const hit = collideCircleBlock(p, b);
					if (!hit) continue;
					if (hit.material === "spring") {
						squish(p.spring, 0.74, 1.34);
						this.burst(hit.x, hit.y, "#ff9999", 8, "pixel");
						playSfx("boing");
					} else {
						squish(p.spring, 1.26, 0.76);
						if (hit.strength > 240) {
							this.hitStop = 0.025;
							this.shake = Math.min(8, hit.strength * 0.012);
						}
						this.burst(
							hit.x,
							hit.y,
							MATERIAL_PROPS[hit.material].color,
							hit.broken ? 14 : 5,
							"pixel",
						);
						if (hit.broken) {
							this.score += hit.material === "stone" ? 150 : 80;
							this.emit();
						}
						playSfx(hit.material);
					}
				}

				// Collect stars on direct hit
				for (const s of this.stars) {
					if (!s.collected && Math.hypot(p.x - s.x, p.y - s.y) < p.r + 18) {
						this.collectStar(s);
					}
				}

				// Check if settled (on ground or resting on top of blocks)
				const speed = Math.hypot(p.vx, p.vy);
				if (speed < 32) {
					p.settleTimer += dt;
				} else {
					p.settleTimer = 0;
				}
				if (p.settleTimer > 0.75 || p.x > this.width + 120) {
					this.finishShot();
				}
			}
		}
	}

	private collectStar(s: StarTarget) {
		s.collected = true;
		this.score += 250;
		this.burst(s.x, s.y, "#ffe066", 14, "pixel");
		this.spawnRing(s.x, s.y, "#ffe066");
		playSfx("star");
		if (this.stars.every((st) => st.collected) && this.levelState === "playing") {
			this.levelState = "won";
			this.score += this.shotsLeft * 300;
			if (this.score > this.bestScore) this.bestScore = this.score;
			if (this.level + 1 > this.maxLevel) this.maxLevel = this.level + 1;
			this.saveProgress();
			// Confetti celebration!
			for (const color of ["#ff6b6b", "#ffd43b", "#69db7c", "#4dabf7", "#da77f2"]) {
				this.burst(
					this.width * (0.3 + Math.random() * 0.4),
					this.groundY - 180,
					color,
					10,
					"pixel",
				);
			}
			playSfx("win");
		}
		this.emit();
	}

	private finishShot() {
		if (this.levelState !== "playing") return;
		if (this.shotsLeft > 0) {
			this.reloadProjectile();
			this.emit();
		} else {
			// Wait a moment for any remaining tumbling blocks; if stars still left → lost
			const movingBlocks = this.blocks.some((b) => !b.broken && !b.asleep);
			if (!movingBlocks) {
				this.levelState = this.stars.every((s) => s.collected) ? "won" : "lost";
				this.emit();
			}
		}
	}

	/* ---------- Rendering ---------- */

	private draw() {
		const ctx = this.ctx;
		if (!ctx) return;

		ctx.save();
		if (this.shake > 0.2) {
			ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
		}

		drawBackdrop(ctx, this.width, this.height, this.groundY, this.weather, this.time);

		if (this.mode === "park") {
			drawYardProps(
				ctx,
				{ trampoline: this.trampoline, bed: this.bed, box: this.box },
				this.groundY,
			);
			this.drawTreats(ctx);
			this.drawBalls(ctx);
			this.drawParkPets(ctx);
			drawBoxFront(ctx, this.box, this.groundY);
			if (this.laser.active) {
				ctx.fillStyle = "rgba(255, 59, 48, 0.28)";
				ctx.beginPath();
				ctx.arc(this.laser.x, this.laser.y, 12, 0, Math.PI * 2);
				ctx.fill();
				ctx.fillStyle = "#ff3b30";
				ctx.beginPath();
				ctx.arc(this.laser.x, this.laser.y, 4.5, 0, Math.PI * 2);
				ctx.fill();
			}
		} else {
			this.drawSlingshotScene(ctx);
		}

		this.drawParticles(ctx);
		drawWeatherFx(ctx, this.width, this.groundY, this.weather, this.time);
		ctx.restore();
	}

	private drawTreats(ctx: CanvasRenderingContext2D) {
		for (const tr of this.treats) {
			const x = Math.round(tr.x);
			const y = Math.round(tr.y);
			ctx.fillStyle = "rgba(0,0,0,0.12)";
			ctx.fillRect(x - 6, this.groundY - 2, 12, 3);
			if (tr.kind === "fish") {
				ctx.fillStyle = "#4dabf7";
				ctx.fillRect(x - 7, y - 4, 10, 8);
				ctx.fillRect(x + 3, y - 6, 4, 12);
				ctx.fillStyle = "#fff";
				ctx.fillRect(x - 5, y - 2, 2, 2);
			} else if (tr.kind === "bone") {
				ctx.fillStyle = "#fff4e6";
				ctx.fillRect(x - 6, y - 2, 12, 4);
				ctx.fillRect(x - 8, y - 4, 4, 8);
				ctx.fillRect(x + 4, y - 4, 4, 8);
			} else {
				ctx.fillStyle = "#ff6b6b";
				ctx.fillRect(x - 5, y - 4, 10, 8);
				ctx.fillStyle = "#51cf66";
				ctx.fillRect(x - 2, y - 7, 4, 3);
			}
		}
	}

	private drawBalls(ctx: CanvasRenderingContext2D) {
		for (const b of this.balls) {
			const shadowScale = Math.max(0.35, 1 - (this.groundY - b.y) / 260);
			ctx.fillStyle = "rgba(0,0,0,0.14)";
			ctx.beginPath();
			ctx.ellipse(b.x, this.groundY, b.r * shadowScale, 3.5, 0, 0, Math.PI * 2);
			ctx.fill();

			ctx.save();
			ctx.translate(b.x, b.y);
			ctx.rotate(b.rot);
			ctx.fillStyle = b.color;
			ctx.beginPath();
			ctx.arc(0, 0, b.r, 0, Math.PI * 2);
			ctx.fill();
			ctx.fillStyle = "rgba(255,255,255,0.45)";
			ctx.fillRect(-b.r + 3, -3, b.r * 2 - 6, 4);
			ctx.restore();
		}
	}

	private drawParkPets(ctx: CanvasRenderingContext2D) {
		for (const p of this.pets) {
			const { w, h } = petWorldSize(p.config, 3.2);
			// Ground shadow
			if (p.mood !== "box") {
				const lift = Math.max(0, this.groundY - p.y);
				const sc = Math.max(0.4, 1 - lift / 280);
				ctx.fillStyle = this.weather === "night" ? "rgba(0,0,0,0.35)" : "rgba(0,0,0,0.14)";
				ctx.beginPath();
				ctx.ellipse(p.x, this.groundY + 1, w * 0.36 * sc, 4 * sc, 0, 0, Math.PI * 2);
				ctx.fill();
			}

			const pose: Pose =
				p.mood === "sleep"
					? "sleep"
					: p.mood === "air" || p.mood === "drag"
						? p.stride
							? "run"
							: "stand"
						: p.mood === "walk"
							? p.stride
								? "run"
								: "stand"
							: p.wag
								? "sitWag"
								: "sit";

			const drawY = p.mood === "box" ? this.groundY - 12 : p.y;
			drawPetOnCanvas(ctx, p.config, {
				cx: p.x,
				bottomY: drawY,
				pose,
				blink: p.blink && p.mood !== "sleep",
				flip: p.flip,
				sx: p.spring.sx,
				sy: p.spring.sy,
				rot: p.rot,
				unitScale: 3.2,
			});

			// Speech bubble
			if (p.bubble) {
				ctx.save();
				ctx.font = '600 12px Inter, -apple-system, "PingFang SC", sans-serif';
				const tw = ctx.measureText(p.bubble.text).width;
				const bw = tw + 16;
				const bh = 22;
				const bx = Math.round(p.x - bw / 2);
				const by = Math.round(drawY - h - 28);
				ctx.fillStyle = this.weather === "night" ? "#29292f" : "#ffffff";
				ctx.beginPath();
				ctx.roundRect(bx, by, bw, bh, 11);
				ctx.fill();
				ctx.fillStyle = this.weather === "night" ? "#f0f0f2" : "#111113";
				ctx.textAlign = "center";
				ctx.textBaseline = "middle";
				ctx.fillText(p.bubble.text, p.x, by + bh / 2 + 0.5);
				ctx.restore();
			}
		}
	}

	private drawSlingshotScene(ctx: CanvasRenderingContext2D) {
		const pouch = this.pulling ? this.pullPos : this.slingAnchor;

		// Back fork + back rubber band
		drawSlingshotBack(ctx, this.slingAnchor, pouch, this.groundY);

		// Breadcrumb trail from current or previous shot
		if (this.flightTrail.length > 1) {
			drawFlightTrail(ctx, this.flightTrail);
		}

		// Gentle grab cue before first slingshot pull
		if (
			!this.hasPulled &&
			!this.pulling &&
			this.levelState === "playing" &&
			this.projectile &&
			!this.projectile.flying
		) {
			drawSlingshotHint(ctx, this.slingAnchor, this.time);
		}

		// Aim trajectory when pulling
		if (this.pulling) {
			const dx = this.slingAnchor.x - this.pullPos.x;
			const dy = this.slingAnchor.y - this.pullPos.y;
			if (Math.hypot(dx, dy) >= 18) {
				drawTrajectory(
					ctx,
					this.pullPos.x,
					this.pullPos.y,
					dx * LAUNCH_POWER,
					dy * LAUNCH_POWER,
					PROJECTILE_GRAVITY,
				);
			}
		}

		// Blocks & stars
		for (const b of this.blocks) {
			if (!b.broken) drawBlock(ctx, b);
		}
		for (const s of this.stars) {
			if (!s.collected) drawStar(ctx, s.x, s.y, this.time);
		}

		// Projectile pet
		const p = this.projectile;
		if (p) {
			const { h } = petWorldSize(p.pet.config, 3.2);
			if (p.flying) {
				const lift = Math.max(0, this.groundY - (p.y + p.r));
				const sc = Math.max(0.35, 1 - lift / 320);
				ctx.fillStyle = "rgba(0,0,0,0.14)";
				ctx.beginPath();
				ctx.ellipse(p.x, this.groundY + 1, 18 * sc, 4 * sc, 0, 0, Math.PI * 2);
				ctx.fill();
			}
			drawPetOnCanvas(ctx, p.pet.config, {
				cx: p.x,
				bottomY: p.y + h * 0.45,
				pose: p.flying ? "run" : "stand",
				blink: false,
				flip: false,
				sx: p.spring.sx,
				sy: p.spring.sy,
				rot: p.rot,
				unitScale: 3.2,
			});
		}

		// Front fork + front rubber band
		drawSlingshotFront(ctx, this.slingAnchor, pouch);
	}

	private drawParticles(ctx: CanvasRenderingContext2D) {
		for (const pt of this.particles) {
			const alpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
			ctx.save();
			ctx.globalAlpha = alpha;
			if (pt.kind === "pixel") {
				ctx.fillStyle = pt.color;
				ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
			} else if (pt.kind === "heart") {
				const s = 2;
				const hx = Math.round(pt.x - 5);
				const hy = Math.round(pt.y - 4);
				ctx.fillStyle = pt.color;
				ctx.fillRect(hx, hy, 2 * s, s);
				ctx.fillRect(hx + 3 * s, hy, 2 * s, s);
				ctx.fillRect(hx, hy + s, 5 * s, s);
				ctx.fillRect(hx + s, hy + 2 * s, 3 * s, s);
				ctx.fillRect(hx + 2 * s, hy + 3 * s, s, s);
			} else if (pt.kind === "ring") {
				ctx.strokeStyle = pt.color;
				ctx.lineWidth = 3;
				ctx.beginPath();
				ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
				ctx.stroke();
			} else if (pt.kind === "z") {
				ctx.fillStyle = pt.color;
				ctx.font = "600 12px ui-monospace, Menlo, monospace";
				ctx.fillText("z", Math.round(pt.x), Math.round(pt.y));
			}
			ctx.restore();
		}
	}
}
