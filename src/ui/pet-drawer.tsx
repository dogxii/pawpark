import {
	Button,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
	Input,
	toast,
} from "@pawkit/ui";
import { Plus, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import type { WorldSnapshot } from "@/game/world";
import { ABILITY_INFO, PET_CATALOG, parsePawPalInput } from "@/pets/catalog";
import type { PetConfig } from "@/pets/model";
import { PetThumb } from "@/pets/sprite";
import { useLang, useT } from "./i18n";

interface PetDrawerProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	snapshot: WorldSnapshot;
	onAddPet: (config: PetConfig, selectForSlingshot?: boolean) => void;
	onRemovePet: (id: string) => void;
	onSelectSlingshot: (id: string) => void;
}

export function PetDrawer({
	open,
	onOpenChange,
	snapshot,
	onAddPet,
	onRemovePet,
	onSelectSlingshot,
}: PetDrawerProps) {
	const lang = useLang();
	const t = useT();
	const li = lang === "zh" ? 0 : 1;
	const [code, setCode] = useState("");
	const fileRef = useRef<HTMLInputElement>(null);

	function submitCode(e: React.FormEvent) {
		e.preventDefault();
		const parsed = parsePawPalInput(code);
		if (!parsed) {
			toast.error(t("importBad"));
			return;
		}
		onAddPet(parsed, true);
		setCode("");
		toast.success(parsed.name ? `${parsed.name} · ${t("importAdded")}` : t("importAdded"));
	}

	async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file) return;
		try {
			const text = await file.text();
			const parsed = parsePawPalInput(text);
			if (!parsed) {
				toast.error(t("importBad"));
				return;
			}
			onAddPet(parsed, true);
			toast.success(parsed.name ? `${parsed.name} · ${t("importAdded")}` : t("importAdded"));
		} catch {
			toast.error(t("importBad"));
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="max-h-[84vh] max-w-xl overflow-y-auto p-5">
				<DialogTitle className="text-base font-semibold">{t("yardTitle")}</DialogTitle>
				<DialogDescription className="text-xs text-muted-foreground">
					{t("yardHint")}
				</DialogDescription>

				{/* Active pets currently in the yard */}
				<div className="mt-3 flex flex-wrap gap-2">
					{snapshot.pets.map((p) => {
						const active = p.id === snapshot.slingshotPetId;
						const ab = ABILITY_INFO[p.ability];
						return (
							<div
								key={p.id}
								className={`group relative flex items-center gap-2 rounded-xl border px-2.5 py-2 transition ${
									active
										? "border-primary bg-primary/8 shadow-xs"
										: "border-border bg-background hover:bg-muted/60"
								}`}
							>
								<button
									type="button"
									onClick={() => onSelectSlingshot(p.id)}
									className="flex items-center gap-2 text-left"
								>
									<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted/50">
										<PetThumb config={p.config} size={32} />
									</span>
									<span className="min-w-0 pr-1">
										<span className="block max-w-24 truncate text-xs font-medium text-foreground">
											{p.config.name || p.config.species}
										</span>
										<span className="block text-[11px] text-muted-foreground">
											{ab.name[li]}
											{active ? ` · ${t("activeLauncher")}` : ""}
										</span>
									</span>
								</button>
								{snapshot.pets.length > 1 && (
									<button
										type="button"
										aria-label={t("removePet")}
										onClick={() => onRemovePet(p.id)}
										className="ml-0.5 rounded-md p-1 text-muted-foreground/70 transition hover:bg-muted hover:text-foreground"
									>
										<X className="h-3.5 w-3.5" />
									</button>
								)}
							</div>
						);
					})}
				</div>

				{/* Import from PawPal */}
				<div className="mt-5 border-t border-border pt-4">
					<div className="flex items-center justify-between gap-2">
						<h3 className="text-xs font-semibold text-foreground">{t("importTitle")}</h3>
						<Button
							type="button"
							variant="secondary"
							size="sm"
							onClick={() => fileRef.current?.click()}
						>
							<Upload className="h-3.5 w-3.5" />
							{t("importFile")}
						</Button>
						<input
							ref={fileRef}
							type="file"
							accept=".json,.pawpal.json,application/json"
							onChange={onFile}
							className="hidden"
						/>
					</div>
					<form onSubmit={submitCode} className="mt-2 flex gap-2">
						<Input
							value={code}
							onChange={(e) => setCode(e.target.value)}
							placeholder={t("importPlaceholder")}
							className="h-9 flex-1 text-xs"
						/>
						<Button type="submit" size="sm" disabled={!code.trim()}>
							<Plus className="h-3.5 w-3.5" />
							{t("importAdd")}
						</Button>
					</form>
				</div>

				{/* Curated character catalog */}
				<div className="mt-5 border-t border-border pt-4">
					<div className="flex items-baseline justify-between">
						<h3 className="text-xs font-semibold text-foreground">{t("catalogTitle")}</h3>
						<span className="text-[11px] text-muted-foreground">{t("catalogHint")}</span>
					</div>
					<div className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-4">
						{PET_CATALOG.map((preset) => {
							const ab = ABILITY_INFO[preset.ability];
							return (
								<button
									key={preset.id}
									type="button"
									onClick={() => {
										onAddPet(preset.config, snapshot.mode === "slingshot");
										toast.success(`${preset.name[li]} · ${t("importAdded")}`);
									}}
									className="flex flex-col items-center gap-1.5 rounded-xl border border-border bg-background px-2 py-2.5 text-center transition hover:border-primary/60 hover:bg-muted/50 active:scale-[0.98]"
								>
									<span className="flex h-10 w-10 items-center justify-center">
										<PetThumb config={preset.config} size={36} />
									</span>
									<span className="w-full truncate text-xs font-medium text-foreground">
										{preset.name[li]}
									</span>
									<span className="text-[10px] text-muted-foreground">{ab.name[li]}</span>
								</button>
							);
						})}
					</div>
				</div>
			</DialogContent>
		</Dialog>
	);
}
