import { type Look, spritePaths } from "./model";
import { packDisplayHeight, packFrame } from "./pack";
import type { Pose } from "./sprites";

export function PetThumb({
	config,
	pose = "sit",
	size = 40,
}: {
	config: Look;
	pose?: Pose;
	size?: number;
}) {
	if (config.pack) {
		const p = config.pack;
		const h = Math.min(size, packDisplayHeight(p, size));
		const w = Math.round(h * (p.frameWidth / p.frameHeight));
		const frame = packFrame(p, pose, false);
		return (
			<span aria-hidden className="block overflow-hidden" style={{ width: w, height: h }}>
				<img
					src={p.sheet}
					alt=""
					draggable={false}
					style={{
						display: "block",
						width: w * p.frames,
						height: h,
						maxWidth: "none",
						imageRendering: p.pixelated ? "pixelated" : "auto",
						translate: `${-frame * w}px 0`,
					}}
				/>
			</span>
		);
	}
	const r = spritePaths(config, pose, false);
	const scale = size / Math.max(r.width, r.height, 14);
	return (
		<svg
			width={r.width * scale}
			height={r.height * scale}
			viewBox={`0 ${-r.top} ${r.width} ${r.height}`}
			shapeRendering="crispEdges"
			aria-hidden
			style={{ display: "block" }}
		>
			{r.paths.map((p) => (
				<path key={p.fill} d={p.d} fill={p.fill} />
			))}
		</svg>
	);
}
