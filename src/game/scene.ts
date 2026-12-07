import { MATERIAL_PROPS } from "./levels";
import type { BlockBody } from "./physics";

export type Weather = "day" | "sunset" | "night" | "rain";

const SKY: Record<
	Weather,
	{
		bands: string[];
		hillFar: string;
		hillNear: string;
		grass: string;
		grassDark: string;
		soil: string;
		fence: string;
		fenceShade: string;
		cloud: string;
		treeLeaf: string;
		treeShade: string;
	}
> = {
	day: {
		bands: ["#b8e4ff", "#cdeeff", "#e3f5ff", "#f3fbff"],
		hillFar: "#b9e0b5",
		hillNear: "#97d293",
		grass: "#78c273",
		grassDark: "#60ab5c",
		soil: "#c79b6b",
		fence: "#e7cfa9",
		fenceShade: "#caa97b",
		cloud: "#ffffff",
		treeLeaf: "#63b365",
		treeShade: "#4b964d",
	},
	sunset: {
		bands: ["#8b7ec8", "#d68fa8", "#f7b28b", "#fde0b6"],
		hillFar: "#b78ea4",
		hillNear: "#8e7b7d",
		grass: "#7d9c66",
		grassDark: "#627f4e",
		soil: "#8f694d",
		fence: "#d6ad84",
		fenceShade: "#ad805b",
		cloud: "#ffe8d6",
		treeLeaf: "#6f8a58",
		treeShade: "#546b42",
	},
	night: {
		bands: ["#12172b", "#1a2240", "#243056", "#31416b"],
		hillFar: "#25344f",
		hillNear: "#1f3542",
		grass: "#2b5248",
		grassDark: "#214038",
		soil: "#2b2530",
		fence: "#565d73",
		fenceShade: "#3f4557",
		cloud: "#3d4c73",
		treeLeaf: "#244743",
		treeShade: "#1b3633",
	},
	rain: {
		bands: ["#8ca1b8", "#a4b6c9", "#bccbd9", "#d2dde6"],
		hillFar: "#8ba699",
		hillNear: "#739485",
		grass: "#5f9975",
		grassDark: "#4c8060",
		soil: "#8b725c",
		fence: "#c7bca9",
		fenceShade: "#a19684",
		cloud: "#e3eaf0",
		treeLeaf: "#518566",
		treeShade: "#3f6b51",
	},
};

const snap = (v: number) => Math.round(v / 4) * 4;

/** Draw the full pixel-art backyard background (sky, sun/moon, clouds, hills, fence, grass). */
export function drawBackdrop(
	ctx: CanvasRenderingContext2D,
	w: number,
	h: number,
	groundY: number,
	weather: Weather,
	time: number,
) {
	const pal = SKY[weather];

	// Stepped pixel sky bands
	const bandH = Math.ceil(groundY / pal.bands.length);
	pal.bands.forEach((color, i) => {
		ctx.fillStyle = color;
		ctx.fillRect(0, i * bandH, w, bandH + 2);
	});

	// Twinkling stars at night
	if (weather === "night") {
		for (let i = 0; i < 36; i++) {
			const sx = ((i * 197 + 41) % Math.max(1, Math.floor(w / 4))) * 4;
			const sy = ((i * 89 + 23) % Math.max(1, Math.floor((groundY * 0.65) / 4))) * 4;
			const blink = Math.sin(time * 2.2 + i * 1.7) > 0.3;
			ctx.fillStyle = blink ? "#fff7d6" : "rgba(255,247,214,0.45)";
			ctx.fillRect(sx, sy, 4, 4);
		}
		// Pixel crescent moon
		const mx = snap(w * 0.8);
		const my = snap(Math.max(68, groundY * 0.2));
		ctx.fillStyle = "#fff3b0";
		ctx.fillRect(mx - 12, my - 16, 24, 32);
		ctx.fillRect(mx - 16, my - 12, 32, 24);
		ctx.fillStyle = pal.bands[0];
		ctx.fillRect(mx - 2, my - 14, 18, 24);
	} else if (weather !== "rain") {
		// Warm pixel sun
		const sx = snap(w * 0.78);
		const sy = snap(weather === "sunset" ? groundY * 0.56 : Math.max(76, groundY * 0.22));
		ctx.fillStyle = weather === "sunset" ? "rgba(255,190,118,0.28)" : "rgba(255,235,140,0.32)";
		ctx.fillRect(sx - 28, sy - 28, 56, 56);
		ctx.fillStyle = weather === "sunset" ? "#ffbe76" : "#ffe67a";
		ctx.fillRect(sx - 16, sy - 20, 32, 40);
		ctx.fillRect(sx - 20, sy - 16, 40, 32);
	}

	// Drifting pixel clouds
	ctx.fillStyle = pal.cloud;
	for (let i = 0; i < 4; i++) {
		const speed = weather === "rain" ? 18 : 8 + i * 2;
		const cx = snap(((i * 310 + time * speed) % (w + 180)) - 90);
		const cy = snap(64 + (i % 3) * 44);
		ctx.fillRect(cx, cy, 56, 16);
		ctx.fillRect(cx + 12, cy - 12, 32, 12);
		ctx.fillRect(cx - 8, cy + 4, 72, 12);
	}

	// Distant pixel hills
	ctx.fillStyle = pal.hillFar;
	for (let x = 0; x < w; x += 16) {
		const hh = snap(44 + Math.sin(x * 0.006 + 1.2) * 26 + Math.cos(x * 0.011) * 14);
		ctx.fillRect(x, groundY - hh, 16, hh);
	}
	ctx.fillStyle = pal.hillNear;
	for (let x = 0; x < w; x += 16) {
		const hh = snap(24 + Math.sin(x * 0.009 + 3.4) * 16);
		ctx.fillRect(x, groundY - hh, 16, hh);
	}

	// Background pixel trees on left and right edges
	const treeSpots = [snap(w * 0.1), snap(w * 0.88)];
	for (const tx of treeSpots) {
		ctx.fillStyle = "#8a6242";
		ctx.fillRect(tx - 6, groundY - 48, 12, 48);
		ctx.fillStyle = pal.treeShade;
		ctx.fillRect(tx - 24, groundY - 80, 48, 36);
		ctx.fillRect(tx - 16, groundY - 92, 32, 16);
		ctx.fillStyle = pal.treeLeaf;
		ctx.fillRect(tx - 24, groundY - 84, 44, 28);
		ctx.fillRect(tx - 16, groundY - 96, 28, 16);
	}

	// Wooden picket fence
	const fenceTop = groundY - 28;
	ctx.fillStyle = pal.fenceShade;
	ctx.fillRect(0, fenceTop + 8, w, 6);
	ctx.fillRect(0, fenceTop + 20, w, 4);
	for (let x = 8; x < w; x += 28) {
		ctx.fillStyle = pal.fence;
		ctx.fillRect(x, fenceTop, 10, 28);
		ctx.fillRect(x + 2, fenceTop - 4, 6, 4);
		ctx.fillStyle = pal.fenceShade;
		ctx.fillRect(x + 8, fenceTop, 2, 28);
	}

	// Grass & soil ground
	ctx.fillStyle = pal.grass;
	ctx.fillRect(0, groundY, w, 24);
	ctx.fillStyle = pal.grassDark;
	ctx.fillRect(0, groundY, w, 4);
	for (let x = 12; x < w; x += 36) {
		ctx.fillRect(x, groundY + 8, 8, 4);
		ctx.fillRect(x + 16, groundY + 14, 12, 4);
	}
	ctx.fillStyle = pal.soil;
	ctx.fillRect(0, groundY + 24, w, h - groundY);
}

/** Draw weather foreground particles (fireflies at night, rain streaks in rain). */
export function drawWeatherFx(
	ctx: CanvasRenderingContext2D,
	w: number,
	groundY: number,
	weather: Weather,
	time: number,
) {
	if (weather === "night") {
		for (let i = 0; i < 14; i++) {
			const fx = (((i * 173 + Math.sin(time * 0.7 + i) * 42) % w) + w) % w;
			const fy = groundY - 26 - ((i * 53) % 130) + Math.cos(time * 1.4 + i * 2) * 14;
			const alpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(time * 3 + i * 2.1));
			ctx.fillStyle = `rgba(255, 240, 145, ${alpha.toFixed(2)})`;
			ctx.fillRect(Math.round(fx), Math.round(fy), 4, 4);
		}
	} else if (weather === "rain") {
		ctx.fillStyle = "rgba(220, 238, 255, 0.55)";
		for (let i = 0; i < 56; i++) {
			const rx = ((((i * 97 - time * 180) % (w + 60)) + w + 60) % (w + 60)) - 30;
			const ry = (i * 61 + time * 520) % (groundY + 12);
			ctx.fillRect(Math.round(rx), Math.round(ry), 2, 12);
		}
	}
}

/** Draw sandbox yard props: trampoline, cozy bed, cardboard box. */
export function drawYardProps(
	ctx: CanvasRenderingContext2D,
	props: {
		trampoline: { x: number; w: number; dip: number };
		bed: { x: number; w: number };
		box: { x: number; w: number; h: number };
	},
	groundY: number,
) {
	// 1. Cozy pet bed
	const bx = Math.round(props.bed.x - props.bed.w / 2);
	const bw = props.bed.w;
	ctx.fillStyle = "rgba(0,0,0,0.1)";
	ctx.fillRect(bx - 2, groundY - 2, bw + 4, 6);
	ctx.fillStyle = "#d97a54";
	ctx.fillRect(bx, groundY - 14, bw, 14);
	ctx.fillStyle = "#f2b89b";
	ctx.fillRect(bx + 4, groundY - 18, bw - 8, 6);
	ctx.fillStyle = "#fff4e6";
	ctx.fillRect(bx + 10, groundY - 12, bw - 20, 8);

	// 2. Trampoline
	const tx = Math.round(props.trampoline.x - props.trampoline.w / 2);
	const tw = props.trampoline.w;
	const topY = groundY - 20 + Math.round(props.trampoline.dip);
	ctx.fillStyle = "#4b5563";
	ctx.fillRect(tx + 4, groundY - 18, 6, 18);
	ctx.fillRect(tx + tw - 10, groundY - 18, 6, 18);
	ctx.fillStyle = "#ff6b6b";
	ctx.fillRect(tx, topY, tw, 8);
	ctx.fillStyle = "#ff9999";
	ctx.fillRect(tx + 4, topY, tw - 8, 3);
	ctx.fillStyle = "#2b303a";
	ctx.fillRect(tx + 8, topY + 2, tw - 16, 4);

	// 3. Cardboard box (back wall; front flap drawn after pets so pets sit inside!)
	const cx = Math.round(props.box.x - props.box.w / 2);
	const cw = props.box.w;
	const ch = props.box.h;
	ctx.fillStyle = "#b07c4f";
	ctx.fillRect(cx + 2, groundY - ch, cw - 4, ch);
}

/** Front wall of the cardboard box (drawn over pets sitting inside it). */
export function drawBoxFront(
	ctx: CanvasRenderingContext2D,
	box: { x: number; w: number; h: number },
	groundY: number,
) {
	const cx = Math.round(box.x - box.w / 2);
	const cw = box.w;
	const ch = box.h;
	ctx.fillStyle = "rgba(0,0,0,0.12)";
	ctx.fillRect(cx - 2, groundY - 2, cw + 4, 5);
	ctx.fillStyle = "#d8a472";
	ctx.fillRect(cx, groundY - ch + 6, cw, ch - 6);
	ctx.fillStyle = "#e8be92";
	ctx.fillRect(cx - 4, groundY - ch + 2, cw + 8, 6);
	ctx.fillStyle = "#b58253";
	ctx.fillRect(cx + Math.floor(cw / 2) - 4, groundY - ch + 14, 8, 10);
}

/** Draw slingshot back fork + back rubber band + leather pouch. */
export function drawSlingshotBack(
	ctx: CanvasRenderingContext2D,
	anchor: { x: number; y: number },
	pouch: { x: number; y: number },
	groundY: number,
) {
	// Back wood post
	ctx.fillStyle = "#7a4f2b";
	ctx.fillRect(anchor.x - 5, anchor.y + 14, 10, groundY - anchor.y - 14);
	ctx.fillRect(anchor.x - 13, anchor.y - 6, 8, 24);
	// Back elastic band
	const stretch = Math.min(1, Math.hypot(anchor.x - pouch.x, anchor.y - pouch.y) / 132);
	ctx.strokeStyle = "#4b2e19";
	ctx.lineWidth = Math.max(3, 5.5 - stretch * 1.8);
	ctx.lineCap = "round";
	ctx.beginPath();
	ctx.moveTo(anchor.x - 9, anchor.y);
	ctx.lineTo(pouch.x, pouch.y);
	ctx.stroke();
	// Small leather pouch behind pet
	ctx.fillStyle = "#5c381c";
	ctx.fillRect(Math.round(pouch.x - 8), Math.round(pouch.y - 5), 16, 10);
}

/** Draw slingshot front fork + front rubber band (drawn over the pet in the pouch). */
export function drawSlingshotFront(
	ctx: CanvasRenderingContext2D,
	anchor: { x: number; y: number },
	pouch: { x: number; y: number },
) {
	const stretch = Math.min(1, Math.hypot(anchor.x - pouch.x, anchor.y - pouch.y) / 132);
	ctx.strokeStyle = "#6e4323";
	ctx.lineWidth = Math.max(3, 5.5 - stretch * 1.8);
	ctx.lineCap = "round";
	ctx.beginPath();
	ctx.moveTo(anchor.x + 9, anchor.y);
	ctx.lineTo(pouch.x, pouch.y);
	ctx.stroke();
	// Front fork tine
	ctx.fillStyle = "#9c6639";
	ctx.fillRect(anchor.x + 5, anchor.y - 6, 8, 24);
	ctx.fillStyle = "#ba804d";
	ctx.fillRect(anchor.x + 6, anchor.y - 6, 3, 20);
}

/** Draw a gentle pulsing grab cue around the slingshot before the player's first pull. */
export function drawSlingshotHint(
	ctx: CanvasRenderingContext2D,
	anchor: { x: number; y: number },
	time: number,
) {
	const pulse = 0.5 + 0.5 * Math.sin(time * 4.5);
	const r = 34 + pulse * 6;
	ctx.save();
	ctx.strokeStyle = `rgba(255, 255, 255, ${(0.35 + pulse * 0.35).toFixed(2)})`;
	ctx.lineWidth = 2.5;
	ctx.setLineDash([6, 6]);
	ctx.beginPath();
	ctx.arc(anchor.x, anchor.y, r, 0, Math.PI * 2);
	ctx.stroke();
	ctx.restore();
}

/** Draw breadcrumb trail dots left behind by the launched pet. */
export function drawFlightTrail(
	ctx: CanvasRenderingContext2D,
	trail: readonly { x: number; y: number }[],
) {
	for (let i = 0; i < trail.length; i++) {
		const pt = trail[i];
		const ratio = (i + 1) / trail.length;
		const r = 2.2 + ratio * 2;
		ctx.fillStyle = `rgba(17, 24, 39, ${(0.18 + ratio * 0.24).toFixed(2)})`;
		ctx.beginPath();
		ctx.arc(pt.x, pt.y, r + 1.2, 0, Math.PI * 2);
		ctx.fill();
		ctx.fillStyle = `rgba(255, 255, 255, ${(0.45 + ratio * 0.45).toFixed(2)})`;
		ctx.beginPath();
		ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
		ctx.fill();
	}
}

/** Draw high-contrast dotted launch trajectory preview (readable on day, sunset, night, and rain). */
export function drawTrajectory(
	ctx: CanvasRenderingContext2D,
	x0: number,
	y0: number,
	vx: number,
	vy: number,
	gravity: number,
) {
	const steps = 20;
	for (let i = 1; i <= steps; i++) {
		const t = i * 0.048;
		const px = x0 + vx * t;
		const py = y0 + vy * t + 0.5 * gravity * t * t;
		const alpha = Math.max(0.28, 0.96 - i * 0.035);
		const r = Math.max(2.6, 5.2 - i * 0.13);
		// Subtle dark halo so dots stay crisp on bright daytime skies
		ctx.fillStyle = `rgba(17, 24, 39, ${(alpha * 0.52).toFixed(2)})`;
		ctx.beginPath();
		ctx.arc(px, py, r + 1.6, 0, Math.PI * 2);
		ctx.fill();
		// Bright warm-white core
		ctx.fillStyle = `rgba(255, 252, 235, ${alpha.toFixed(2)})`;
		ctx.beginPath();
		ctx.arc(px, py, r, 0, Math.PI * 2);
		ctx.fill();
	}
}

/** Draw a pixel-art physics block with material texture and damage cracks. */
export function drawBlock(ctx: CanvasRenderingContext2D, b: BlockBody) {
	const m = MATERIAL_PROPS[b.material];
	ctx.save();
	ctx.translate(b.x, b.y);
	if (b.rot) ctx.rotate(b.rot);
	const x = -b.w / 2;
	const y = -b.h / 2;

	ctx.fillStyle = m.shade;
	ctx.fillRect(x, y, b.w, b.h);
	ctx.fillStyle = m.color;
	ctx.fillRect(x + 2, y + 2, b.w - 4, b.h - 4);
	ctx.fillStyle = m.hi;
	ctx.fillRect(x + 2, y + 2, b.w - 4, 3);

	if (b.material === "glass") {
		ctx.fillStyle = "rgba(255,255,255,0.65)";
		ctx.fillRect(x + 4, y + 6, 3, Math.max(4, b.h - 14));
	} else if (b.material === "spring") {
		ctx.fillStyle = "#fff";
		ctx.fillRect(-6, -2, 12, 3);
		ctx.fillRect(-3, -5, 6, 3);
	}

	// Cracks when damaged
	const ratio = b.hp / b.maxHp;
	if (ratio < 0.72 && b.material !== "spring") {
		ctx.fillStyle = "rgba(20, 20, 28, 0.45)";
		ctx.fillRect(-4, -2, 8, 2);
		ctx.fillRect(0, -6, 2, 10);
		if (ratio < 0.42) {
			ctx.fillRect(-6, 4, 10, 2);
			ctx.fillRect(-3, -10, 2, 16);
		}
	}
	ctx.restore();
}

/** Draw a bobbing pixel star target. */
export function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, time: number) {
	const bob = Math.sin(time * 4 + x * 0.05) * 3;
	const cx = Math.round(x);
	const cy = Math.round(y + bob);
	ctx.fillStyle = "rgba(255, 212, 59, 0.25)";
	ctx.fillRect(cx - 14, cy - 14, 28, 28);
	ctx.fillStyle = "#f59f00";
	ctx.fillRect(cx - 4, cy - 12, 8, 24);
	ctx.fillRect(cx - 12, cy - 4, 24, 8);
	ctx.fillRect(cx - 8, cy - 8, 16, 16);
	ctx.fillStyle = "#ffe066";
	ctx.fillRect(cx - 2, cy - 10, 4, 20);
	ctx.fillRect(cx - 10, cy - 2, 20, 4);
	ctx.fillRect(cx - 6, cy - 6, 12, 12);
	ctx.fillStyle = "#ffffff";
	ctx.fillRect(cx - 4, cy - 6, 4, 4);
}
