# Pekka Kana — offline demo

A standalone version of the full browser game: title, episode, options and
help menus, all ten levels, the ending card and the PC-speaker sounds. It uses
readable linked files instead of a bundle.

## Play it

Open `index.html` directly in a browser (double-click it). It works offline
from `file://` with no server, no build step and no install. Keep the whole
folder together: `index.html` links to these relative files:

| File | Role |
| --- | --- |
| `assets.js` | Base64 asset payload (`window.__PEKKA_OFFLINE__`: manifest + every indexed-pixel and palette file) |
| `src/main.js` and `src/**/*.js` | The game as plain global classes/functions/consts, one file per game module, with comments |
| `src/style.css`, `src/ui/controls.css` | Page styling, linked with `<link>` |

The JavaScript is plain and readable: no `import`, `export`, `require`,
`define` or wrapper objects. Names that would clash are given unique prefixes.
Classic `<script src>` tags and relative paths are used throughout: there is
no `fetch`, no ES module and no CDN, so opening the file from disk works.

Controls:

| Key | Action |
| --- | --- |
| Enter | Select a menu item / start |
| Esc | Open or leave the in-game menu |
| Left / Right | Move, or select in a menu |
| Up | Jump (hold for a higher jump), or select in a menu |
| Down | Duck, or select in a menu |
| Ctrl | Throw weapon / use teleporter |
| F6 | Toggle sound |
| Sound: on/off button | Toggle the PC-speaker sound |
| Fullscreen button | Fill the screen with the game (8:5 letterboxed) |

On touch screens (or narrow windows) the controls appear automatically while
playing: a virtual joystick on the left for movement and Ctrl, Enter and Esc
buttons on the right. Drag the knob left/right to walk, up to jump and down to
duck; diagonals combine. They feed the same key codes as a hardware keyboard
and stay visible when the game is fullscreen. There is no setup step or toggle
button in this build.

All game menus are drawn on the canvas. There are no debugging or asset-viewer
toolbars.

## Layout

| Path | What it is |
| --- | --- |
| `index.html` | Page shell with links to the CSS, `assets.js` and the JS files |
| `assets.js` | Base64 asset payload |
| `src/**/*.js` | Plain JS classes/functions, one file per game module, with comments |
| `src/**/*.css` | Linked stylesheets |
| `README.md`, `AGENTS.md` | This project's docs |
| `.git/` | This project's history and GitHub release target |

No installation, server or extra tooling is needed — just the files above.

## Releases

This directory is its own git repository and is the target for GitHub
releases. Release the folder contents together (for example as a zip with
`index.html`, `assets.js` and `src/`); a bare `index.html` alone is not enough
because it links to the other files. Keep the base64 payload in `assets.js` —
moving it to a fetched JSON would break offline `file://` use.

## Attribution

This is an unofficial, non-commercial recreation for preservation and study.
The original *Pekka Kana* freeware demo was created by Antti Suuronen /
Deep Connection. No original executable is included; the embedded asset bytes
are decoded indexed-pixel data derived from the original freeware files.
