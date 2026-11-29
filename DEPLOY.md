# HOLLOW DESCENT — Run & Install

## Local play

```bash
cd hollow-descent
npm install
npm run dev
```

Open the printed URL (landscape). Desktop: WASD + J/K/L/B/I.

Production preview:

```bash
npm run build
npm run preview
```

## iPhone — Add to Home Screen (PWA)

1. Open the game URL in **Safari** (not Chrome).
2. Tap the **Share** button.
3. Tap **Add to Home Screen**.
4. Confirm the name **Hollow Descent** and Add.

The app icon is the gold hexagonal crest. Launch fullscreen in landscape.

## Deploy

This V1 build is a static Vite PWA (`dist/` after `npm run build`). Host the `dist` folder on any static host (Vercel, Netlify, GitHub Pages, Cloudflare Pages, nginx).

Cursor App publish requires the project to live in a GitHub/Origin repository this agent can push to. Create a repo, push `cursor/hollow-descent-master-8a06`, then republish from a Cloud Agent on that repo.

## Test hooks (optional)

- `?boss=1` — start in the boss chamber
- `?god=1` — high damage + invulnerability (balance testing)
