import type { PetConfig } from "@/pets/model";
import type { Weather } from "./scene";

export type WeatherMode = "auto" | Weather;

const DB_NAME = "pawpark";
const STORE_NAME = "kv";
const YARD_KEY = "yard";
const LS_YARD = "pawpark-yard";

/** Map local wall-clock time to sky atmosphere: 06:00-16:59 day, 17:00-19:29 sunset, 19:30-05:59 night. */
export function weatherFromClock(date = new Date()): Weather {
	const mins = date.getHours() * 60 + date.getMinutes();
	if (mins >= 6 * 60 && mins < 17 * 60) return "day";
	if (mins >= 17 * 60 && mins < 19 * 60 + 30) return "sunset";
	return "night";
}

function openDb(): Promise<IDBDatabase | null> {
	if (typeof indexedDB === "undefined") return Promise.resolve(null);
	return new Promise((resolve) => {
		try {
			const req = indexedDB.open(DB_NAME, 1);
			req.onupgradeneeded = () => {
				if (!req.result.objectStoreNames.contains(STORE_NAME)) {
					req.result.createObjectStore(STORE_NAME);
				}
			};
			req.onsuccess = () => resolve(req.result);
			req.onerror = () => resolve(null);
		} catch {
			resolve(null);
		}
	});
}

function isPetConfig(v: unknown): v is PetConfig {
	return Boolean(v && typeof v === "object" && typeof (v as PetConfig).species === "string");
}

/** Synchronous read from localStorage for instant frame-0 boot. */
export function loadYardSync(): PetConfig[] | null {
	if (typeof localStorage === "undefined") return null;
	try {
		const raw = JSON.parse(localStorage.getItem(LS_YARD) ?? "null");
		if (Array.isArray(raw)) {
			const valid = raw.filter(isPetConfig);
			return valid.length > 0 ? valid : null;
		}
	} catch {}
	return null;
}

/** Async read from IndexedDB (holds full yard including large `.pawpal.json` sprite packs). */
export async function loadYardAsync(): Promise<PetConfig[] | null> {
	const db = await openDb();
	if (!db) return null;
	return new Promise((resolve) => {
		try {
			const tx = db.transaction(STORE_NAME, "readonly");
			const req = tx.objectStore(STORE_NAME).get(YARD_KEY);
			req.onsuccess = () => {
				const val = req.result;
				if (Array.isArray(val)) {
					const valid = val.filter(isPetConfig);
					resolve(valid.length > 0 ? valid : null);
				} else {
					resolve(null);
				}
			};
			req.onerror = () => resolve(null);
		} catch {
			resolve(null);
		}
	});
}

/** Persist the yard to both localStorage (fast sync) and IndexedDB (large `.pawpal.json` safe). */
export function saveYardPets(configs: PetConfig[]) {
	if (typeof localStorage !== "undefined") {
		try {
			localStorage.setItem(LS_YARD, JSON.stringify(configs));
		} catch {
			// Quota exceeded (e.g. multiple high-res .pawpal.json packs) — IndexedDB handles it below.
		}
	}
	void openDb().then((db) => {
		if (!db) return;
		try {
			const tx = db.transaction(STORE_NAME, "readwrite");
			tx.objectStore(STORE_NAME).put(configs, YARD_KEY);
		} catch {}
	});
}
