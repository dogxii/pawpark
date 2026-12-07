/* Procedural WebAudio sound effects for PawPark — zero audio files, gentle volume. */

export type Sfx =
	| "pop"
	| "boing"
	| "launch"
	| "wood"
	| "glass"
	| "stone"
	| "star"
	| "crunch"
	| "ability"
	| "win";

const KEY = "pawpark-sound";
let enabled = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) !== "0" : true;
let ctx: AudioContext | null = null;
const listeners = new Set<() => void>();

export function isSoundOn() {
	return enabled;
}

export function setSoundOn(next: boolean) {
	enabled = next;
	try {
		localStorage.setItem(KEY, next ? "1" : "0");
	} catch {}
	for (const l of listeners) l();
	if (next) playSfx("pop");
}

export function subscribeSound(cb: () => void) {
	listeners.add(cb);
	return () => {
		listeners.delete(cb);
	};
}

function tone(
	ac: AudioContext,
	{
		freq,
		to,
		start = 0,
		dur = 0.08,
		type = "sine",
		gain = 0.09,
	}: {
		freq: number;
		to?: number;
		start?: number;
		dur?: number;
		type?: OscillatorType;
		gain?: number;
	},
) {
	const t = ac.currentTime + start;
	const o = ac.createOscillator();
	const g = ac.createGain();
	o.type = type;
	o.frequency.setValueAtTime(freq, t);
	if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
	g.gain.setValueAtTime(0.0001, t);
	g.gain.linearRampToValueAtTime(gain, t + 0.006);
	g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
	o.connect(g).connect(ac.destination);
	o.start(t);
	o.stop(t + dur + 0.02);
}

const RECIPES: Record<Sfx, (ac: AudioContext) => void> = {
	pop: (ac) => tone(ac, { freq: 440, to: 860, dur: 0.065, gain: 0.09 }),
	boing: (ac) => {
		tone(ac, { freq: 190, to: 520, dur: 0.16, type: "sine", gain: 0.11 });
		tone(ac, { freq: 520, to: 380, start: 0.12, dur: 0.12, type: "triangle", gain: 0.06 });
	},
	launch: (ac) => {
		tone(ac, { freq: 240, to: 680, dur: 0.13, type: "triangle", gain: 0.1 });
	},
	wood: (ac) => tone(ac, { freq: 190, to: 95, dur: 0.075, type: "triangle", gain: 0.11 }),
	glass: (ac) => {
		tone(ac, { freq: 1650, to: 1100, dur: 0.07, type: "sine", gain: 0.06 });
		tone(ac, { freq: 2200, to: 1480, start: 0.02, dur: 0.09, type: "triangle", gain: 0.05 });
	},
	stone: (ac) => tone(ac, { freq: 115, to: 58, dur: 0.1, type: "sawtooth", gain: 0.07 }),
	star: (ac) => {
		for (const [i, f] of [659.25, 880, 1174.66].entries())
			tone(ac, { freq: f, start: i * 0.045, dur: 0.14, type: "triangle", gain: 0.08 });
	},
	crunch: (ac) => {
		tone(ac, { freq: 340, to: 180, dur: 0.04, type: "square", gain: 0.04 });
		tone(ac, { freq: 420, to: 210, start: 0.05, dur: 0.04, type: "square", gain: 0.04 });
	},
	ability: (ac) => {
		tone(ac, { freq: 380, to: 920, dur: 0.12, type: "triangle", gain: 0.1 });
	},
	win: (ac) => {
		for (const [i, f] of [523.25, 659.25, 783.99, 1046.5].entries())
			tone(ac, { freq: f, start: i * 0.07, dur: 0.2, type: "triangle", gain: 0.09 });
	},
};

export function playSfx(name: Sfx) {
	if (!enabled || typeof window === "undefined") return;
	try {
		ctx ??= new AudioContext();
		if (ctx.state === "suspended") void ctx.resume();
		RECIPES[name](ctx);
	} catch {}
}
