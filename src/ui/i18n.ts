import { useSyncExternalStore } from "react";

export type Lang = "zh" | "en";

const KEY = "pawpark-lang";
const listeners = new Set<() => void>();

function detectLang(): Lang {
	try {
		const saved = localStorage.getItem(KEY);
		if (saved === "zh" || saved === "en") return saved;
	} catch {}
	if (typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("zh")) {
		return "zh";
	}
	return "en";
}

let current: Lang = detectLang();

export function getLang(): Lang {
	return current;
}

export function setLang(next: Lang) {
	if (current === next) return;
	current = next;
	try {
		localStorage.setItem(KEY, next);
	} catch {}
	for (const l of listeners) l();
}

export function useLang(): Lang {
	return useSyncExternalStore(
		(cb) => {
			listeners.add(cb);
			return () => {
				listeners.delete(cb);
			};
		},
		() => current,
	);
}

const DICT = {
	zh: {
		park: "游乐场",
		slingshot: "弹弓",
		hand: "互动",
		treat: "零食",
		ball: "小球",
		laser: "激光",
		pets: "宠物",
		weatherAuto: "自动",
		weatherDay: "白天",
		weatherSunset: "傍晚",
		weatherNight: "夜晚",
		weatherRain: "雨天",
		soundOn: "关闭音效",
		soundOff: "开启音效",
		restart: "重玩本关",
		nextLevel: "下一关",
		retry: "再来一次",
		wonTitle: "过关了",
		lostTitle: "发射次数用完了",
		score: "分数",
		best: "最高",
		shots: "剩余",
		tapAbility: "空中点击触发技能",
		abilityPrefix: "技能：",
		dragHint: "拖住弹弓向后拉",
		parkHint: "点击戳跳 · 轻抚冒爱心 · 拖起甩飞",
		prevLevel: "上一关",
		resetYard: "恢复默认",
		yardReset: "已恢复默认宠物",
		yardTitle: "院子里的宠物",
		yardHint: "点选要上弹弓的宠物，添加的宠物会自动保存在本地",
		activeLauncher: "当前发射",
		importTitle: "导入 PawPal 宠物",
		openPawPal: "去 PawPal 捏一只",
		importPlaceholder: "粘贴 PawPal 分享链接、代码或 embed 标签",
		importAdd: "添加",
		importFile: "上传 .pawpal.json",
		importBad: "无法识别这个宠物代码或文件",
		importAdded: "已放进院子",
		catalogTitle: "角色库",
		catalogHint: "点击即可放进院子",
		dropOverlay: "松手将 .pawpal.json 放进院子",
		removePet: "移出院子",
	},
	en: {
		park: "Park",
		slingshot: "Slingshot",
		hand: "Hand",
		treat: "Treat",
		ball: "Ball",
		laser: "Laser",
		pets: "Pets",
		weatherAuto: "Auto",
		weatherDay: "Day",
		weatherSunset: "Sunset",
		weatherNight: "Night",
		weatherRain: "Rain",
		soundOn: "Mute sound",
		soundOff: "Enable sound",
		restart: "Restart level",
		nextLevel: "Next level",
		retry: "Retry",
		wonTitle: "Level cleared",
		lostTitle: "Out of shots",
		score: "Score",
		best: "Best",
		shots: "Shots",
		tapAbility: "Tap mid-air for ability",
		abilityPrefix: "Ability: ",
		dragHint: "Pull back to aim",
		parkHint: "Tap to poke · Stroke for hearts · Drag & fling",
		prevLevel: "Previous level",
		resetYard: "Reset",
		yardReset: "Reset to starter pets",
		yardTitle: "In the yard",
		yardHint: "Pick who launches from the slingshot — saved locally",
		activeLauncher: "Active",
		importTitle: "Import from PawPal",
		openPawPal: "Create in PawPal",
		importPlaceholder: "Paste a PawPal share link, code, or embed tag",
		importAdd: "Add",
		importFile: "Load .pawpal.json",
		importBad: "Couldn't read that PawPal link or file",
		importAdded: "Added to the yard",
		catalogTitle: "Characters",
		catalogHint: "Click to drop into the yard",
		dropOverlay: "Drop .pawpal.json to add to the yard",
		removePet: "Remove",
	},
} as const;

export type DictKey = keyof typeof DICT.zh;

export function useT() {
	const lang = useLang();
	return (key: DictKey) => DICT[lang][key];
}
