import { Button, SegmentedControl, Toaster, toast } from "@pawkit/ui";
import {
	Circle,
	CloudRain,
	Cookie,
	Hand,
	Moon,
	PawPrint,
	RotateCcw,
	Sparkles,
	Star,
	Sun,
	Sunrise,
	Target,
	Volume2,
	VolumeX,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Weather } from "@/game/scene";
import { isSoundOn, setSoundOn, subscribeSound } from "@/game/sound";
import { type GameMode, type ParkTool, ParkWorld } from "@/game/world";
import { ABILITY_INFO, parsePawPalInput } from "@/pets/catalog";
import { PetThumb } from "@/pets/sprite";
import { setLang, useLang, useT } from "@/ui/i18n";
import { PetDrawer } from "@/ui/pet-drawer";

const WEATHERS: Weather[] = ["day", "sunset", "night", "rain"];

function WeatherIcon({ weather }: { weather: Weather }) {
	switch (weather) {
		case "day":
			return <Sun className="h-4 w-4" />;
		case "sunset":
			return <Sunrise className="h-4 w-4" />;
		case "night":
			return <Moon className="h-4 w-4" />;
		case "rain":
			return <CloudRain className="h-4 w-4" />;
	}
}

export function App() {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const world = useMemo(() => new ParkWorld(), []);
	const snap = useSyncExternalStore(world.subscribe, world.getSnapshot);
	const soundOn = useSyncExternalStore(subscribeSound, isSoundOn);
	const lang = useLang();
	const t = useT();
	const li = lang === "zh" ? 0 : 1;

	const [drawerOpen, setDrawerOpen] = useState(false);
	const [draggingFile, setDraggingFile] = useState(false);

	useEffect(() => {
		world.setLang(lang);
	}, [world, lang]);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		world.mount(canvas);
		return () => world.destroy();
	}, [world]);

	// Keyboard shortcuts: Space for mid-air ability, R to restart slingshot level
	useEffect(() => {
		function onKeyDown(e: KeyboardEvent) {
			if (drawerOpen) return;
			const tag = (e.target as HTMLElement | null)?.tagName;
			if (tag === "INPUT" || tag === "TEXTAREA") return;
			if (e.code === "Space") {
				e.preventDefault();
				world.activateAbility();
			} else if (e.key === "r" || e.key === "R") {
				if (world.getSnapshot().mode === "slingshot") world.restartLevel();
			}
		}
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [world, drawerOpen]);

	// Global drag-and-drop for `.pawpal.json` files
	useEffect(() => {
		let depth = 0;
		function onDragEnter(e: DragEvent) {
			if (!e.dataTransfer?.types.includes("Files")) return;
			depth += 1;
			setDraggingFile(true);
		}
		function onDragOver(e: DragEvent) {
			if (!e.dataTransfer?.types.includes("Files")) return;
			e.preventDefault();
		}
		function onDragLeave() {
			depth = Math.max(0, depth - 1);
			if (depth === 0) setDraggingFile(false);
		}
		async function onDrop(e: DragEvent) {
			e.preventDefault();
			depth = 0;
			setDraggingFile(false);
			const file = e.dataTransfer?.files?.[0];
			if (!file) return;
			try {
				const parsed = parsePawPalInput(await file.text());
				if (!parsed) {
					toast.error(t("importBad"));
					return;
				}
				world.addPet(parsed, true);
				toast.success(parsed.name ? `${parsed.name} · ${t("importAdded")}` : t("importAdded"));
			} catch {
				toast.error(t("importBad"));
			}
		}
		window.addEventListener("dragenter", onDragEnter);
		window.addEventListener("dragover", onDragOver);
		window.addEventListener("dragleave", onDragLeave);
		window.addEventListener("drop", onDrop);
		return () => {
			window.removeEventListener("dragenter", onDragEnter);
			window.removeEventListener("dragover", onDragOver);
			window.removeEventListener("dragleave", onDragLeave);
			window.removeEventListener("drop", onDrop);
		};
	}, [world, t]);

	const activePet = snap.pets.find((p) => p.id === snap.slingshotPetId) ?? snap.pets[0];
	const activeAbility = activePet ? ABILITY_INFO[activePet.ability] : null;
	const weatherLabels: Record<Weather, string> = {
		day: t("weatherDay"),
		sunset: t("weatherSunset"),
		night: t("weatherNight"),
		rain: t("weatherRain"),
	};

	function cycleWeather() {
		const idx = WEATHERS.indexOf(snap.weather);
		world.setWeather(WEATHERS[(idx + 1) % WEATHERS.length]);
	}

	const pillClass =
		"pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-black/8 bg-white/84 px-2 py-1.5 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-zinc-900/82";

	return (
		<div className="relative h-full w-full overflow-hidden bg-sky-100 select-none">
			<canvas
				ref={canvasRef}
				className="block h-full w-full touch-none"
				style={{ cursor: snap.mode === "park" && snap.tool === "laser" ? "crosshair" : "default" }}
			/>

			{/* Floating top bar */}
			<header className="pointer-events-none fixed inset-x-0 top-3 z-20 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4">
				{/* Brand + Mode toggle */}
				<div className={pillClass}>
					<span className="flex items-center gap-1.5 pl-1.5 pr-1 text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
						<PawPrint className="h-4 w-4 text-amber-500" />
						<span className="hidden sm:inline">PawPark</span>
					</span>
					<SegmentedControl<GameMode>
						size="sm"
						aria-label="Mode"
						value={snap.mode}
						onValueChange={(m) => world.setMode(m)}
						options={[
							{ value: "park", label: t("park") },
							{ value: "slingshot", label: t("slingshot") },
						]}
					/>
				</div>

				{/* Slingshot HUD */}
				{snap.mode === "slingshot" && (
					<div className={`${pillClass} px-3 text-xs font-medium text-zinc-800 dark:text-zinc-100`}>
						<span className="font-semibold">
							Lv.{snap.level} {snap.levelName[li]}
						</span>
						<span className="text-zinc-300 dark:text-zinc-700">|</span>
						<span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
							<Star className="h-3.5 w-3.5 fill-current" />
							{snap.totalStars - snap.starsLeft}/{snap.totalStars}
						</span>
						<span className="text-zinc-300 dark:text-zinc-700">|</span>
						<span>
							{t("shots")} {snap.shotsLeft}
						</span>
						<span className="hidden text-zinc-300 sm:inline dark:text-zinc-700">|</span>
						<span className="hidden tabular-nums sm:inline">
							{t("score")} {snap.score}
						</span>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							onClick={() => world.restartLevel()}
							title={t("restart")}
							aria-label={t("restart")}
							className="ml-0.5 h-7 w-7"
						>
							<RotateCcw className="h-3.5 w-3.5" />
						</Button>
					</div>
				)}

				{/* Ambient controls: weather, sound, language */}
				<div className={pillClass}>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						onClick={cycleWeather}
						title={weatherLabels[snap.weather]}
						className="h-7 gap-1 px-2 text-xs"
					>
						<WeatherIcon weather={snap.weather} />
						<span className="hidden sm:inline">{weatherLabels[snap.weather]}</span>
					</Button>
					<Button
						type="button"
						variant="ghost"
						size="icon-sm"
						onClick={() => setSoundOn(!soundOn)}
						title={soundOn ? t("soundOn") : t("soundOff")}
						aria-label={soundOn ? t("soundOn") : t("soundOff")}
						className="h-7 w-7"
					>
						{soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
					</Button>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						onClick={() => setLang(lang === "zh" ? "en" : "zh")}
						className="h-7 px-2 text-xs font-medium"
					>
						{lang === "zh" ? "EN" : "中"}
					</Button>
				</div>
			</header>

			{/* Floating bottom dock */}
			<div className="pointer-events-none fixed inset-x-0 bottom-3 z-20 flex flex-col items-center gap-2 px-3">
				{snap.mode === "slingshot" && activeAbility && snap.levelState === "playing" && (
					<div
						className={`pointer-events-none rounded-full px-3 py-1 text-xs font-medium shadow-xs backdrop-blur-md transition ${
							snap.canUseAbility
								? "bg-amber-500 text-white"
								: "bg-white/80 text-zinc-700 dark:bg-zinc-900/80 dark:text-zinc-200"
						}`}
					>
						{snap.canUseAbility ? (
							<span className="flex items-center gap-1">
								<Sparkles className="h-3.5 w-3.5" />
								{t("tapAbility")} · {activeAbility.name[li]}
							</span>
						) : (
							<span>
								{t("abilityPrefix")}
								{activeAbility.name[li]} — {activeAbility.desc[li]}
							</span>
						)}
					</div>
				)}

				<div className={`${pillClass} max-w-full`}>
					{snap.mode === "park" ? (
						<SegmentedControl<ParkTool>
							size="sm"
							aria-label="Tool"
							value={snap.tool}
							onValueChange={(tool) => world.setTool(tool)}
							options={[
								{
									value: "hand",
									label: (
										<span className="flex items-center gap-1">
											<Hand className="h-3.5 w-3.5" />
											{t("hand")}
										</span>
									),
								},
								{
									value: "treat",
									label: (
										<span className="flex items-center gap-1">
											<Cookie className="h-3.5 w-3.5" />
											{t("treat")}
										</span>
									),
								},
								{
									value: "ball",
									label: (
										<span className="flex items-center gap-1">
											<Circle className="h-3.5 w-3.5" />
											{t("ball")}
										</span>
									),
								},
								{
									value: "laser",
									label: (
										<span className="flex items-center gap-1">
											<Target className="h-3.5 w-3.5" />
											{t("laser")}
										</span>
									),
								},
							]}
						/>
					) : (
						<div className="flex max-w-[66vw] items-center gap-1 overflow-x-auto px-0.5">
							{snap.pets.map((p) => {
								const active = p.id === snap.slingshotPetId;
								return (
									<button
										key={p.id}
										type="button"
										onClick={() => world.selectSlingshotPet(p.id)}
										title={`${p.config.name || p.config.species} · ${ABILITY_INFO[p.ability].name[li]}`}
										className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
											active
												? "bg-amber-100 ring-2 ring-amber-400 dark:bg-amber-900/40"
												: "hover:bg-black/5 dark:hover:bg-white/10"
										}`}
									>
										<PetThumb config={p.config} size={28} />
									</button>
								);
							})}
						</div>
					)}

					<div className="mx-0.5 h-5 w-px bg-black/10 dark:bg-white/10" />

					<Button
						type="button"
						variant="secondary"
						size="sm"
						onClick={() => setDrawerOpen(true)}
						className="h-8 gap-1.5 rounded-xl px-2.5 text-xs"
					>
						<PawPrint className="h-3.5 w-3.5" />
						<span>{t("pets")}</span>
						<span className="rounded-md bg-black/6 px-1.5 py-0.5 text-[10px] tabular-nums dark:bg-white/10">
							{snap.pets.length}
						</span>
					</Button>
				</div>
			</div>

			{/* Slingshot level result card */}
			{snap.mode === "slingshot" && snap.levelState !== "playing" && (
				<div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center p-4">
					<div className="pointer-events-auto w-full max-w-xs rounded-2xl border border-black/10 bg-white/92 p-5 text-center shadow-lg backdrop-blur-md dark:border-white/10 dark:bg-zinc-900/92">
						<div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-400">
							{snap.levelState === "won" ? (
								<Star className="h-5 w-5 fill-current" />
							) : (
								<RotateCcw className="h-5 w-5" />
							)}
						</div>
						<h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
							{snap.levelState === "won" ? t("wonTitle") : t("lostTitle")}
						</h2>
						<p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
							Lv.{snap.level} {snap.levelName[li]} · {t("score")} {snap.score}
						</p>
						<div className="mt-4 flex justify-center gap-2">
							<Button
								type="button"
								variant="secondary"
								size="sm"
								onClick={() => world.restartLevel()}
							>
								{t("retry")}
							</Button>
							{snap.levelState === "won" && (
								<Button type="button" variant="primary" size="sm" onClick={() => world.nextLevel()}>
									{t("nextLevel")}
								</Button>
							)}
						</div>
					</div>
				</div>
			)}

			{/* Global drag-and-drop overlay for `.pawpal.json` */}
			{draggingFile && (
				<div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-black/25 backdrop-blur-xs">
					<div className="rounded-2xl border border-white/40 bg-white/92 px-6 py-4 text-sm font-medium text-zinc-900 shadow-lg dark:bg-zinc-900/92 dark:text-zinc-100">
						{t("dropOverlay")}
					</div>
				</div>
			)}

			<PetDrawer
				open={drawerOpen}
				onOpenChange={setDrawerOpen}
				snapshot={snap}
				onAddPet={(c, sel) => world.addPet(c, sel)}
				onRemovePet={(id) => world.removePet(id)}
				onSelectSlingshot={(id) => world.selectSlingshotPet(id)}
			/>

			<Toaster />
		</div>
	);
}
