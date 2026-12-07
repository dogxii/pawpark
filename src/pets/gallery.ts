import { type CustomSprite, normalizeCustom } from "./custom";

export interface GalleryItem {
	id: string;
	name: [zh: string, en: string];
	bark: [zh: string, en: string];
	sprite: CustomSprite;
}

function make(
	id: string,
	name: [string, string],
	bark: [string, string],
	raw: {
		palette: string[];
		eye: string;
		sit: string[];
		stand?: string[];
		run?: string[];
		sleep?: string[];
	},
): GalleryItem {
	const sprite = normalizeCustom(raw);
	if (!sprite) throw new Error(`Invalid gallery sprite: ${id}`);
	return { id, name, bark, sprite };
}

/** Curated pixel characters (facing right, feet on bottom row, marked eye for blinking). */
export const GALLERY: GalleryItem[] = [
	make("blue-hammy", ["蓝仓鼠", "Blue Hammy"], ["吱!", "Squeak!"], {
		// a outline, b sky blue body, c eye white & teeth, d pupil, e peach nose/feet
		palette: ["#1f2a33", "#8fd8ea", "#ffffff", "#111111", "#f2d3b0"],
		eye: "d",
		sit: [
			"................",
			"...aa.....aa....",
			"..abaaaaaaaba...",
			"..abbbbbbbbbba..",
			".abbbcccbcccbba.",
			".abbbccdbccdbba.",
			".abbbcccbcccbba.",
			".abbbbbbbaabbba.",
			".abbbbbbeeeebba.",
			".abbbbbbbccbbba.",
			".abbbbbbbbbbbba.",
			".abbabbbbbbabba.",
			".abbbbbbbbbbbba.",
			".abbbbbbbbbbbba.",
			"..abbbbbbbbbaeea",
			"...aaaaaaaaaaaa.",
		],
		stand: [
			"...aa.....aa....",
			"..abaaaaaaaba...",
			"..abbbbbbbbbba..",
			".abbbcccbcccbba.",
			".abbbccdbccdbba.",
			".abbbcccbcccbba.",
			".abbbbbbbaabbba.",
			".abbbbbbeeeebba.",
			".abbbbbbbccbbba.",
			".abbbbbbbbbbbba.",
			".abbabbbbbbabba.",
			".abbbbbbbbbbbba.",
			".abbbbbbbbbbbba.",
			"..abbbbbbbbbba..",
			"...aeeaaaaeea...",
			"...aaaa..aaaa...",
		],
		run: [
			"...aa.....aa....",
			"..abaaaaaaaba...",
			"..abbbbbbbbbba..",
			".abbbcccbcccbba.",
			".abbbccdbccdbba.",
			".abbbcccbcccbba.",
			".abbbbbbbaabbba.",
			".abbbbbbeeeebba.",
			".abbbbbbbccbbba.",
			".abbbbbbbbbbbba.",
			".abbabbbbbbabba.",
			".abbbbbbbbbbbba.",
			".abbbbbbbbbbbba.",
			"..abbbbbbbbbba..",
			".aeeaaaaaaaaeea.",
			".aaaa......aaaa.",
		],
		sleep: [
			"................",
			"................",
			"................",
			"................",
			"................",
			"................",
			"................",
			"................",
			".........aa..aa.",
			"..aaaaaaaabaaba.",
			".abbbbbbbbbbbbba",
			"abbbbbbbaaabaaba",
			"abbbbbbbbbbbaaba",
			"abbbbbbbbbbeeeea",
			"abbbbbbbbbbbccba",
			".aaaaaaaaaaaaaa.",
		],
	}),
	make("capybara", ["水豚", "Capybara"], ["嗯…", "hmm…"], {
		// a body, b shadow/nose, c eye, d tangerine, e leaf
		palette: ["#b8875a", "#7d5434", "#231914", "#f97316", "#4caf50"],
		eye: "c",
		sit: [
			"..........e.....",
			".........ddd....",
			"........b.aa....",
			"........aaaaaa..",
			".......aaacaaaa.",
			"....aaaaaaaaaab.",
			"...aaaaaaaaaaaa.",
			"..aaaaaaaaaaaaa.",
			"..aaaaaaaaaaa...",
			"..bb..aa..bb....",
			"..bb..aa..bb....",
		],
	}),
	make("penguin", ["企鹅", "Penguin"], ["嘎!", "Noot!"], {
		// a navy/charcoal, b belly white, c eye, d beak/feet orange
		palette: ["#2f3640", "#f8fafc", "#111113", "#f59e0b"],
		eye: "c",
		sit: [
			"....aaaaa...",
			"...aaaaaaa..",
			"...aaaabbaa.",
			"...aaabcbaad",
			"...aaaabbaad",
			"..aaaaabbba.",
			"..aaabbbbba.",
			".aaaabbbbba.",
			"..aaabbbbba.",
			"...aabbbba..",
			"...dd...dd..",
		],
	}),
	make("duck", ["小鸭", "Duck"], ["嘎嘎", "Quack"], {
		// a yellow, b wing/shade, c eye, d orange beak & feet
		palette: ["#ffd43b", "#f0b429", "#1e1b18", "#f97316"],
		eye: "c",
		sit: [
			"......aaaa...",
			".....aaaaaa..",
			".....aaacaa..",
			".....aaaaaadd",
			"......aaaadd.",
			".aa..aaaaa...",
			"aaabbbbaaaa..",
			".aabbbbaaaa..",
			"..aaaaaaaa...",
			"....a...a....",
			"...dd..dd....",
		],
	}),
	make("frog", ["青蛙", "Frog"], ["呱!", "Ribbit"], {
		// a green, b dark green, c belly cream, d eye, e eye white
		palette: ["#65c466", "#3d9442", "#eef7d8", "#1a231c", "#ffffff"],
		eye: "d",
		sit: [
			"....aa..aa..",
			"...aeda.aed.",
			"...aaaaaaa..",
			"..aaaaaaaaa.",
			"..aaaaaabaa.",
			".aaaaccccaa.",
			".aaacccccaa.",
			".baacccccab.",
			"..bbccccbb..",
			".bb......bb.",
		],
	}),
	make("fox", ["狐狸", "Fox"], ["嘤~", "Yip!"], {
		// a orange, b white belly/cheek/tail tip, c dark ear/paws, d eye
		palette: ["#eb6e34", "#fff7ed", "#3b2318", "#1d1410"],
		eye: "d",
		sit: [
			".........c..c...",
			"........ca.ca...",
			"........aaaaaa..",
			".......aaadaaaa.",
			".......bbbaaaac.",
			"bb....bbbbbaaa..",
			"bba..aaabbb.....",
			".baaaaaaabba....",
			"..aaaaaaaaab....",
			"...ccaaaa.cc....",
			"...cc.cc..cc....",
		],
	}),
	make("panda", ["熊猫", "Panda"], ["嚼嚼", "Munch"], {
		// a white, b black, c eye, d nose
		palette: ["#f6f6f7", "#232328", "#0d0d10", "#4b4b52"],
		eye: "c",
		sit: [
			"....bb..bb..",
			"...bbaaaabb.",
			"...aaaaaaa..",
			"..aaabbabaa.",
			"..aaabcbadd.",
			"...aaaaaaa..",
			"..bbbaabbb..",
			".bbbaaaabbb.",
			"..bbaaaabb..",
			"..bbb..bbb..",
			"..bb....bb..",
		],
	}),
	make("chick", ["小鸡", "Chick"], ["叽叽", "Peep"], {
		// a yellow, b wing, c eye, d orange beak/feet
		palette: ["#ffe066", "#f5b82e", "#2b2420", "#f97316"],
		eye: "c",
		sit: [
			"....aa....",
			"...aaaaa..",
			"..aaaaaaa.",
			"..aaaacaa.",
			"..aaaaaaad",
			".aabbaaaa.",
			".aabbaaaa.",
			"..aaaaaa..",
			"...d..d...",
			"..dd..dd..",
		],
	}),
	make("slime", ["史莱姆", "Slime"], ["啵~", "Bloop"], {
		// a sky blue, b deeper blue, c highlight, d eye
		palette: ["#5cc8ff", "#2e9fe6", "#d8f3ff", "#17324d"],
		eye: "d",
		sit: [
			"....aaaa....",
			"..aaaaaaaa..",
			".aaccbaaaaa.",
			".aacaaaaaaa.",
			"aaaaadaaadaa",
			"aaaaaaaaaaaa",
			"aaaaaaaaaaaa",
			"abbbbbbbbbba",
			".bbbbbbbbbb.",
		],
	}),
	make("ghost", ["小幽灵", "Ghost"], ["呜~", "Boo!"], {
		// a off-white, b shadow, c eye
		palette: ["#f4f4f8", "#d7d9e4", "#22242c"],
		eye: "c",
		sit: [
			"...aaaaa...",
			"..aaaaaaa..",
			".aaaaaaaaa.",
			".aaaacaaac.",
			".aaaacaaac.",
			".aaaaaaaaa.",
			".aaaaaaaaa.",
			".baaaaaaab.",
			".baababaab.",
			"..b..b..b..",
		],
	}),
	make("bot", ["小机器人", "Bot"], ["哔哔", "Beep"], {
		// a silver, b dark slate, c accent blue, d eye cyan
		palette: ["#cfd4dc", "#4a515d", "#3b82f6", "#38bdf8"],
		eye: "d",
		sit: [
			".....c.....",
			".....b.....",
			"..aaaaaaa..",
			".abbbbbbba.",
			".abbdabdda.",
			".abbbbbbba.",
			"..aaaaaaa..",
			".baacccaa..",
			".baaaaaaa..",
			"..b....b...",
			"..bb..bb...",
		],
	}),
];
