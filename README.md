# PawPark

Squishy pixel pet backyard sandbox + slingshot block-knockdown game, built to play directly with [PawPal](https://github.com/dogxii/pawpal) characters. Zero backend — runs 100% in the browser.

## Features

- **Park mode (Sandbox)**
  - Multiple squishy (spring squash-and-stretch) pixel pets live in one yard with a trampoline, cozy bed, and cardboard box, saved locally (localStorage + IndexedDB for `.pawpal.json` packs).
  - Four tools: **Hand** (stroke for hearts, tap to poke, drag & fling), **Treat**, **Ball**, and **Laser**.
  - **Auto** time-of-day atmosphere (follows your local clock across Day, Sunset, and Night) plus manual overrides including **Rain**.
- **Slingshot mode**
  - One-click switch in the same yard, with responsive scaling for desktop and mobile.
  - Pull back to aim with a parabolic trajectory preview and flight trail breadcrumbs across 6 hand-crafted levels plus endless generated towers (`wood`, `glass`, `stone`, `spring` blocks).
  - Tap mid-air (or press `Space`) to trigger each pet's ability:
    - **Dog — Smash**: slam straight down through stone.
    - **Cat — Dash**: burst forward through wood and glass.
    - **Bunny — Air Hop**: second jump over tall walls.
    - **Gallery / Custom / Pack — Super Boing**: puff up and blast nearby blocks outward.
- **PawPal integration**
  - Ships with 5 built-in pets and 11 gallery characters.
  - Import any PawPal share link (`?p=...`), embed `<script data-pet="...">`, raw share code, or drag-and-drop a `.pawpal.json` file straight onto the page.
  - Deep links supported: open `/?p=<PawPalCode>` to drop a pet straight into the yard, or `/?mode=slingshot` to start in slingshot mode.

## Shortcuts

| Key | Action |
| --- | --- |
| `Space` | Trigger mid-air ability (or continue on win/retry screen) |
| `Enter` | Next level / retry on result card |
| `R` | Restart current slingshot level |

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

## Deploy

PawPark is a static Vite site with no backend or environment variables required.

- **GitHub Pages**: Automatic deployment via [`.github/workflows/pages.yml`](.github/workflows/pages.yml) on push to `main` (`https://dogxii.github.io/pawpark/`).
- **Vercel**: Import the GitHub repo — `vercel.json` is preconfigured (`bun install` / `bun run build` / `dist`).
- **Cloudflare Pages**: Connect the GitHub repo with build command `bun run build` and output directory `dist` (`public/_headers` is included).

## License

[MIT](./LICENSE)
