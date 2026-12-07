# PawPark

Pixel pet courtyard sandbox + slingshot block-knockdown game, built to play directly with [PawPal](https://github.com/dogxi/pawpal) characters.

## What's inside

- **Park mode (Sandbox)**
  - Multiple squishy (spring squash-and-stretch) pixel pets live in one courtyard with a trampoline, cozy bed, and cardboard box.
  - Four tools: **Hand** (stroke for hearts, tap to poke, drag & fling), **Treat**, **Ball**, and **Laser**.
  - Four atmosphere cycles: Day, Sunset, Night (fireflies), and Rain.
- **Slingshot mode**
  - Switch in one click inside the same yard.
  - Pull back to aim with a parabolic trajectory preview; knock down `wood`, `glass`, `stone`, and `spring` structures to collect stars across 6 hand-crafted levels plus endless generated towers.
  - Tap mid-air (or press `Space`) to trigger each pet's ability:
    - **Dog — Smash**: slam straight down through stone.
    - **Cat — Dash**: burst forward through wood and glass.
    - **Bunny — Air Hop**: second jump over tall walls.
    - **Custom / Pack / Gallery — Super Boing**: puff up and blast nearby blocks outward.
- **PawPal integration**
  - Ships with 5 built-in pets and 11 gallery characters.
  - Paste any PawPal share URL (`?p=...`), embed `<script data-pet="...">`, raw share code, or drag-and-drop a `.pawpal.json` pack straight onto the window.

## Development

```bash
bun install
bun run dev
```

```bash
bun test          # unit tests
bun run check     # biome lint & format check
bun run build     # typecheck + production build
```
