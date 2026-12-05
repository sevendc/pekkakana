# Agent instructions — offline demo project

This folder is a standalone release artifact with its own git history and is
the target for GitHub releases. It contains the full game as readable linked
JS files and its own docs. There is no package manager, build tool, TypeScript
or raw asset folder here — just the files listed below.

## What is here

- `index.html` — page shell that links to `assets.js`, the JS files and CSS.
- `assets.js` — base64 manifest + asset files assigned to
  `window.__PEKKA_OFFLINE__`.
- `src/**/*.js` — plain global classes/functions/consts, one file per game
  module, with comments intact. No loader.
- `src/**/*.css` — linked stylesheets.
- `README.md`, `AGENTS.md` — this project's docs; `.git/` is its history.

## Editing

Make changes in the files in this folder and keep them in sync: every JS file
is independent, so a rename in one file may need matching names elsewhere.
Verify a change by opening `index.html` directly from disk (`file://`) with
`assets.js` and `src/` beside it — not through a dev server.

## Hard constraints

- `index.html` stays a small page shell that links to `assets.js`, the per-file
  JS files and the CSS files. Keep one plain JS file per game module; do not
  collapse them into a bundle, add a module system or minify them.
- Use classic `<script src>` tags and relative paths. The JS must stay plain
  global classes/functions — no `import`/`export`, `require`, `define` or
  wrapper objects. No ES modules, no `fetch`, no CDN links and no external
  asset files: opening from `file://` must still work. The base64 payload
  lives in `assets.js` and is consumed via `installEmbeddedAssets()`.
- Keep the full game: title/episode/options/help/ending menus and all ten
  levels. Do not add debugging or asset-viewer toolbars.
- Touch controls are automatic here: a virtual joystick on the left handles
  left/right/jump/duck with diagonals combining, and Ctrl, Enter and Escape
  buttons on the right use the same virtual keys so menus work on a phone.
  Do not add a show/toggle button or mouse-simulation UI to this build — that
  belongs to the main app only.
- Keep the comments. They document the game's physics, markers and animation
  data.
- When cutting a GitHub release, ship the folder contents together (e.g. a
  zip), not `index.html` on its own.
