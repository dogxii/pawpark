import { Button, SegmentedControl, Toaster, toast } from "@pawkit/ui";
import {
	ChevronLeft,
	ChevronRight,
	Circle,
	Clock,
	CloudRain,
	Cookie,
	ExternalLink,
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
import { isSoundOn, setSoundOn, subscribeSound } from "@/game/sound";
import type { WeatherMode } from "@/game/storage";
import { type GameMode, type ParkTool, ParkWorld } from "@/game/world";
import { ABILITY_INFO, parsePawPalInput } from "@/pets/catalog";
import { PetThumb } from "@/pets/sprite";
import { setLang, useLang, useT } from "@/ui/i18n";
import { PetDrawer } from "@/ui/pet-drawer";

const WEATHER_MODES: WeatherMode[] = ["auto", "day", "sunset", "night", "rain"];

function WeatherIcon({ mode }: { mode: WeatherMode }) {
	switch (mode) {
		case "auto":
			return <Clock className="h-4 w-4" />;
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

function GitHubIcon() {
	return (
		<svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden>
			<path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
		</svg>
	);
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

	// Keep PawKit UI surface theme aligned with yard night/day atmosphere
	useEffect(() => {
		document.documentElement.classList.toggle("dark", snap.weather === "night");
	}, [snap.weather]);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		world.mount(canvas);

		// Deep-link support: `?p=<PawPalCode>` drops that pet into the yard, `?mode=slingshot` switches mode.
		const params = new URLSearchParams(window.location.search);
		const p = params.get("p");
		if (p) {
			const parsed = parsePawPalInput(p);
			if (parsed) {
				world.addPet(parsed, true);
			}
		}
		if (params.get("mode") === "slingshot") {
			world.setMode("slingshot");
		}
		return () => world.destroy();
	}, [world]);

	// Keyboard shortcuts: Space for mid-air ability, Enter/Space on result card, R to restart
	useEffect(() => {
		function onKeyDown(e: KeyboardEvent) {
			if (drawerOpen) return;
			const tag = (e.target as HTMLElement | null)?.tagName;
			if (tag === "INPUT" || tag === "TEXTAREA") return;
			const cur = world.getSnapshot();
			if (cur.mode === "slingshot" && cur.levelState !== "playing") {
				if (e.code === "Enter" || e.code === "Space") {
					e.preventDefault();
					if (cur.levelState === "won") world.nextLevel();
					else world.restartLevel();
				}
				return;
			}
			if (e.code === "Space") {
				e.preventDefault();
				world.activateAbility();
			} else if (e.key === "r" || e.key === "R") {
				if (cur.mode === "slingshot") world.restartLevel();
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
	const weatherLabels: Record<WeatherMode, string> = {
		auto: t("weatherAuto"),
		day: t("weatherDay"),
		sunset: t("weatherSunset"),
		night: t("weatherNight"),
		rain: t("weatherRain"),
	};

	function cycleWeather() {
		const idx = WEATHER_MODES.indexOf(snap.weatherMode);
		world.setWeather(WEATHER_MODES[(idx + 1) % WEATHER_MODES.length]);
	}

	const pillClass =
		"pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-hairline bg-surface/84 px-2 py-1.5 text-fg shadow-card backdrop-blur-md";

	return (
		<div className="relative h-full w-full overflow-hidden bg-sky-100 select-none">
			<canvas ref={canvasRef} className="block h-full w-full touch-none" />

			{/* Floating top bar */}
			<header className="pointer-events-none fixed inset-x-0 top-3 z-20 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4">
				{/* Brand + Mode toggle */}
				<div className={pillClass}>
					<span className="flex items-center gap-1.5 pl-1.5 pr-1 text-sm font-semibold tracking-tight">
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
					<div className={`${pillClass} px-2.5 text-xs font-medium`}>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							disabled={snap.level <= 1}
							onClick={() => world.prevLevel()}
							title={t("prevLevel")}
							aria-label={t("prevLevel")}
							className="h-6 w-6"
						>
							<ChevronLeft className="h-3.5 w-3.5" />
						</Button>
						<span className="font-semibold">
							Lv.{snap.level} {snap.levelName[li]}
						</span>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							onClick={() => world.nextLevel()}
							title={t("nextLevel")}
							aria-label={t("nextLevel")}
							className="h-6 w-6"
						>
							<ChevronRight className="h-3.5 w-3.5" />
						</Button>
						<span className="opacity-25">|</span>
						<span className="flex items-center gap-1 text-amber-500">
							<Star className="h-3.5 w-3.5 fill-current" />
							{snap.totalStars - snap.starsLeft}/{snap.totalStars}
						</span>
						<span className="opacity-25">|</span>
						<span>
							{t("shots")} {snap.shotsLeft}
						</span>
						<span className="hidden opacity-25 sm:inline">|</span>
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
						title={weatherLabels[snap.weatherMode]}
						className="h-7 gap-1 px-2 text-xs"
					>
						<WeatherIcon mode={snap.weatherMode} />
						<span className="hidden sm:inline">{weatherLabels[snap.weatherMode]}</span>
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
					<div className="mx-0.5 h-4 w-px bg-hairline" />
					<Button
						asChild
						variant="ghost"
						size="sm"
						className="hidden h-7 gap-1 px-2 text-xs text-fg-2 hover:text-fg sm:inline-flex"
					>
						<a
							href="https://pet.dogxi.me"
							target="_blank"
							rel="noopener noreferrer"
							title={t("openPawPal")}
						>
							<span>PawPal</span>
							<ExternalLink className="h-3 w-3 opacity-70" />
						</a>
					</Button>
					<Button
						asChild
						variant="ghost"
						size="icon-sm"
						className="h-7 w-7 text-fg-2 hover:text-fg"
					>
						<a
							href="https://github.com/dogxii/pawpark"
							target="_blank"
							rel="noopener noreferrer"
							title="GitHub"
							aria-label="GitHub"
						>
							<GitHubIcon />
						</a>
					</Button>
				</div>
			</header>

			{/* Floating bottom dock */}
			<div className="pointer-events-none fixed inset-x-0 bottom-3 z-20 flex flex-col items-center gap-2 px-3">
				{snap.mode === "park" && !snap.hasInteracted && (
					<div className="pointer-events-none rounded-full border border-hairline bg-surface/82 px-3 py-1 text-xs font-medium text-fg-2 shadow-xs backdrop-blur-md">
						{t("parkHint")}
					</div>
				)}
				{snap.mode === "slingshot" && activeAbility && snap.levelState === "playing" && (
					<div
						className={`pointer-events-none rounded-full px-3 py-1 text-xs font-medium shadow-xs backdrop-blur-md transition ${
							snap.canUseAbility
								? "bg-amber-500 text-white"
								: "border border-hairline bg-surface/82 text-fg"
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
					<div className="pointer-events-auto w-full max-w-xs rounded-2xl border border-hairline bg-surface/94 p-5 text-center shadow-float backdrop-blur-md">
						<div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
							{snap.levelState === "won" ? (
								<Star className="h-5 w-5 fill-current" />
							) : (
								<RotateCcw className="h-5 w-5" />
							)}
						</div>
						<h2 className="text-base font-semibold text-fg">
							{snap.levelState === "won" ? t("wonTitle") : t("lostTitle")}
						</h2>
						<p className="mt-1 text-xs text-fg-2">
							Lv.{snap.level} {snap.levelName[li]} · {t("score")} {snap.score}
							{snap.bestScore > 0 ? ` · ${t("best")} ${snap.bestScore}` : ""}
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
					<div className="rounded-2xl border border-hairline bg-surface/94 px-6 py-4 text-sm font-medium text-fg shadow-float">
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
				onResetYard={() => world.resetYard()}
			/>

			<Toaster />
		</div>
	);
}
