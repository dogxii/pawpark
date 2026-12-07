import { MATERIAL_PROPS, type Material } from "./levels";

export interface SpringScale {
	sx: number;
	sy: number;
	vsx: number;
	vsy: number;
}

export function makeSpring(): SpringScale {
	return { sx: 1, sy: 1, vsx: 0, vsy: 0 };
}

/** Kick the squash-and-stretch spring (e.g. jump: (0.82, 1.22), land: (1.26, 0.76)). */
export function squish(s: SpringScale, sx: number, sy: number) {
	s.sx = sx;
	s.sy = sy;
	s.vsx = 0;
	s.vsy = 0;
}

/** Critically-underdamped spring returning (sx, sy) to (1, 1) with juicy jelly wobble. */
export function stepSpring(s: SpringScale, dt: number) {
	const k = 240;
	const damp = 13.5;
	const ax = (1 - s.sx) * k - s.vsx * damp;
	const ay = (1 - s.sy) * k - s.vsy * damp;
	s.vsx += ax * dt;
	s.vsy += ay * dt;
	s.sx += s.vsx * dt;
	s.sy += s.vsy * dt;
}

export interface BlockBody {
	id: number;
	/** Center X, Center Y in world pixels. */
	x: number;
	y: number;
	w: number;
	h: number;
	vx: number;
	vy: number;
	rot: number;
	vrot: number;
	material: Material;
	hp: number;
	maxHp: number;
	mass: number;
	bounce: number;
	asleep: boolean;
	broken: boolean;
}

export interface ImpactEvent {
	x: number;
	y: number;
	material: Material;
	broken: boolean;
	strength: number;
}

export const GRAVITY = 1280;

/** Circle vs AABB collision with impulse, restitution, damage, and waking nearby blocks. */
export function collideCircleBlock(
	c: { x: number; y: number; r: number; vx: number; vy: number; mass: number },
	b: BlockBody,
): ImpactEvent | null {
	if (b.broken) return null;
	const halfW = b.w / 2;
	const halfH = b.h / 2;
	const closestX = Math.max(b.x - halfW, Math.min(c.x, b.x + halfW));
	const closestY = Math.max(b.y - halfH, Math.min(c.y, b.y + halfH));
	const dx = c.x - closestX;
	const dy = c.y - closestY;
	const d2 = dx * dx + dy * dy;
	if (d2 >= c.r * c.r) return null;

	let dist = Math.sqrt(d2);
	let nx = 0;
	let ny = -1;
	if (dist > 0.0001) {
		nx = dx / dist;
		ny = dy / dist;
	} else {
		// Circle center inside box: push out along shallowest axis.
		const px = halfW - Math.abs(c.x - b.x);
		const py = halfH - Math.abs(c.y - b.y);
		if (px < py) {
			nx = c.x < b.x ? -1 : 1;
			ny = 0;
			dist = -px;
		} else {
			nx = 0;
			ny = c.y < b.y ? -1 : 1;
			dist = -py;
		}
	}

	const overlap = c.r - dist;
	const isStatic = b.material === "spring";
	const invA = 1 / c.mass;
	const invB = isStatic ? 0 : 1 / b.mass;
	const invSum = invA + invB;

	c.x += nx * overlap * (invA / invSum);
	c.y += ny * overlap * (invA / invSum);
	if (!isStatic) {
		b.x -= nx * overlap * (invB / invSum);
		b.y -= ny * overlap * (invB / invSum);
	}

	const rvx = c.vx - b.vx;
	const rvy = c.vy - b.vy;
	const vn = rvx * nx + rvy * ny;
	if (vn > 0) return null;

	const rest = isStatic ? 1.22 : Math.max(0.32, b.bounce);
	const j = (-(1 + rest) * vn) / invSum;

	if (isStatic) {
		// Spring pad launches upward/away enthusiastically!
		c.vx += nx * j * invA;
		c.vy = Math.min(-520, c.vy + ny * j * invA);
		return { x: closestX, y: closestY, material: "spring", broken: false, strength: Math.abs(vn) };
	}

	c.vx += nx * j * invA;
	c.vy += ny * j * invA;
	b.vx -= nx * j * invB;
	b.vy -= ny * j * invB;

	// Torque feel from off-center hit
	const lever = (closestY - b.y) * nx - (closestX - b.x) * ny;
	b.vrot += (lever * j) / (b.mass * 2800);
	b.asleep = false;

	const strength = Math.abs(vn);
	const damage = Math.max(0, (strength - 90) * 0.24 * c.mass);
	b.hp -= damage;
	if (b.hp <= 0) {
		b.broken = true;
		// Punch through softly instead of bouncing hard off shattered glass
		c.vx *= 0.88;
		c.vy *= 0.88;
	}
	return { x: closestX, y: closestY, material: b.material, broken: b.broken, strength };
}

/** Step stacked blocks with sleeping, ground bounce, and block-to-block toppling/damage. */
export function stepBlocks(
	blocks: BlockBody[],
	groundY: number,
	worldW: number,
	dt: number,
): ImpactEvent[] {
	const events: ImpactEvent[] = [];

	// Wake any sleeping block whose support below moved away or broke.
	for (const b of blocks) {
		if (b.broken || !b.asleep || b.material === "spring") continue;
		const bottom = b.y + b.h / 2;
		if (bottom >= groundY - 2) continue;
		let supported = false;
		for (const o of blocks) {
			if (o === b || o.broken) continue;
			const overlapX =
				Math.min(b.x + b.w / 2, o.x + o.w / 2) - Math.max(b.x - b.w / 2, o.x - o.w / 2);
			const gapY = Math.abs(o.y - o.h / 2 - bottom);
			if (overlapX > 4 && gapY < 6 && o.asleep) {
				supported = true;
				break;
			}
		}
		if (!supported) b.asleep = false;
	}

	// Integrate awake blocks
	for (const b of blocks) {
		if (b.broken || b.asleep || b.material === "spring") continue;
		b.vy += GRAVITY * dt;
		b.x += b.vx * dt;
		b.y += b.vy * dt;
		b.rot += b.vrot * dt;
		b.vx *= 1 - 0.8 * dt;
		b.vrot *= 1 - 3.5 * dt;

		// Ground collision
		const maxY = groundY - b.h / 2;
		if (b.y > maxY) {
			const impact = Math.abs(b.vy);
			b.y = maxY;
			if (impact > 180) {
				const dmg = (impact - 170) * 0.14;
				b.hp -= dmg;
				if (b.hp <= 0) b.broken = true;
				events.push({
					x: b.x,
					y: groundY,
					material: b.material,
					broken: b.broken,
					strength: impact,
				});
			}
			b.vy = -b.vy * b.bounce;
			if (Math.abs(b.vy) < 28) b.vy = 0;
			b.vx *= 0.82;
			b.rot *= 0.7;
			b.vrot *= 0.5;
		}
		// Keep inside right wall
		if (b.x + b.w / 2 > worldW - 8) {
			b.x = worldW - 8 - b.w / 2;
			b.vx = -b.vx * 0.4;
		}
		if (b.x - b.w / 2 < 8) {
			b.x = 8 + b.w / 2;
			b.vx = -b.vx * 0.4;
		}
	}

	// Pairwise AABB resolution (2 iterations for clean stacking)
	for (let iter = 0; iter < 2; iter++) {
		for (let i = 0; i < blocks.length; i++) {
			const a = blocks[i];
			if (a.broken) continue;
			for (let j = i + 1; j < blocks.length; j++) {
				const b = blocks[j];
				if (b.broken || (a.asleep && b.asleep)) continue;
				const dx = b.x - a.x;
				const dy = b.y - a.y;
				const ox = (a.w + b.w) / 2 - Math.abs(dx);
				const oy = (a.h + b.h) / 2 - Math.abs(dy);
				if (ox <= 0 || oy <= 0) continue;

				const invA = a.material === "spring" ? 0 : 1 / a.mass;
				const invB = b.material === "spring" ? 0 : 1 / b.mass;
				const invSum = invA + invB;
				if (!invSum) continue;

				let nx = 0;
				let ny = 0;
				let pen = 0;
				if (ox < oy) {
					nx = dx < 0 ? -1 : 1;
					pen = ox;
				} else {
					ny = dy < 0 ? -1 : 1;
					pen = oy;
				}

				a.x -= nx * pen * (invA / invSum);
				a.y -= ny * pen * (invA / invSum);
				b.x += nx * pen * (invB / invSum);
				b.y += ny * pen * (invB / invSum);

				const rvx = b.vx - a.vx;
				const rvy = b.vy - a.vy;
				const vn = rvx * nx + rvy * ny;
				if (vn < 0) {
					const impact = Math.abs(vn);
					const rest = Math.min(a.bounce, b.bounce);
					const imp = (-(1 + rest) * vn) / invSum;
					a.vx -= nx * imp * invA;
					a.vy -= ny * imp * invA;
					b.vx += nx * imp * invB;
					b.vy += ny * imp * invB;

					if (impact > 45) {
						a.asleep = false;
						b.asleep = false;
					}
					// Topple dominoes sideways when struck horizontally!
					if (nx !== 0 && impact > 65) {
						if (invA) a.vrot -= nx * impact * 0.004;
						if (invB) b.vrot += nx * impact * 0.004;
					}
					if (iter === 0 && impact > 170) {
						const dmg = (impact - 155) * 0.14;
						if (invA) {
							a.hp -= dmg;
							if (a.hp <= 0) a.broken = true;
						}
						if (invB) {
							b.hp -= dmg;
							if (b.hp <= 0) b.broken = true;
						}
						events.push({
							x: (a.x + b.x) / 2,
							y: (a.y + b.y) / 2,
							material: a.broken ? a.material : b.material,
							broken: a.broken || b.broken,
							strength: impact,
						});
					}
				}
			}
		}
	}

	// Put settled blocks back to sleep
	for (const b of blocks) {
		if (b.broken || b.asleep || b.material === "spring") continue;
		if (
			Math.abs(b.vx) < 6 &&
			Math.abs(b.vy) < 6 &&
			Math.abs(b.vrot) < 0.08 &&
			Math.abs(b.rot) < 0.15
		) {
			b.vx = 0;
			b.vy = 0;
			b.vrot = 0;
			b.rot = 0;
			b.asleep = true;
		}
	}

	return events;
}

export function spawnLevelBlocks(
	specs: { x: number; bottom: number; w: number; h: number; material: Material }[],
	anchorX: number,
	groundY: number,
): BlockBody[] {
	return specs.map((s, i) => {
		const p = MATERIAL_PROPS[s.material];
		return {
			id: i + 1,
			x: anchorX + s.x,
			y: groundY - s.bottom - s.h / 2,
			w: s.w,
			h: s.h,
			vx: 0,
			vy: 0,
			rot: 0,
			vrot: 0,
			material: s.material,
			hp: p.hp,
			maxHp: p.hp,
			mass: p.mass,
			bounce: p.bounce,
			asleep: true,
			broken: false,
		};
	});
}
