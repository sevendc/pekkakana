/**
 * Original graphics-driven menu art.
 *
 * PKANA.EXE does not render menu labels from the 5px MENU.TEX HUD font at a
 * larger scale. The four `*.TEX` assets are 320x40 indexed strips whose words
 * are already drawn in the big yellow menu font; the menu routines sample those
 * strips pixel by pixel and copy non-zero pixels into the 320x200 framebuffer
 * (see `docs/original-functionality.md`). The rectangles below are the ink
 * bounds of the pre-rendered words in those strips, padded by one pixel so the
 * dark index-192 edge/shadow is copied along with the word.
 *
 * Index 0 is transparent; index 192 is the dark outline/shadow of the lettering
 * and is deliberately copied. The skull cursor is a ten-frame 20x20 spinning
 * skull strip at EPISODE.DAT x=40+frame*20, y=20 (the cursor graphic seen in
 * the original episode-select screenshot).
 */
const UI_SHEET_WIDTH = 320;
const UI_SHEET_HEIGHT = 40;
/** Pre-rendered menu words, keyed by the menu item ids used by `menu.ts`. */
const MENU_WORDS = {
    // MENU.TEX bottom strip: LOAD SAVE NEW GAME QUIT.
    load: { sheet: 'MENU', x: 0, y: 22, w: 64, h: 18 },
    save: { sheet: 'MENU', x: 64, y: 22, w: 59, h: 18 },
    start: { sheet: 'MENU', x: 123, y: 22, w: 123, h: 18 },
    quit: { sheet: 'MENU', x: 246, y: 22, w: 54, h: 18 },
    // MENU.TEX top strip: OPTIONS.
    options: { sheet: 'MENU', x: 0, y: 2, w: 82, h: 17 },
    // OPTION.TEX bottom strip: MAIN MENU TIMING.
    mainMenu: { sheet: 'OPTION', x: 0, y: 21, w: 124, h: 18 },
    timing: { sheet: 'OPTION', x: 124, y: 21, w: 85, h: 18 },
    // OPTION.TEX top strip: OPTIONS HELP (two separate pre-rendered headings).
    optionsHead: { sheet: 'OPTION', x: 0, y: 1, w: 106, h: 18 },
    helpHead: { sheet: 'OPTION', x: 106, y: 1, w: 54, h: 18 },
    // LOSA.TEX bottom strip: LOAD SAVE GAME CANCEL (no NEW; CANCEL replaces QUIT).
    cancel: { sheet: 'LOSA', x: 190, y: 22, w: 84, h: 18 },
    back: { sheet: 'LOSA', x: 190, y: 22, w: 84, h: 18 },
    // EPISODE.DAT's pre-rendered episode-select headings/rows.
    chooseEpisode: { sheet: 'EPISODE', x: 40, y: 2, w: 199, h: 17 },
    factory: { sheet: 'EPISODE', x: 0, y: 40, w: 109, h: 19 },
    dreamland: { sheet: 'EPISODE', x: 0, y: 60, w: 139, h: 18 },
    dieDie: { sheet: 'EPISODE', x: 0, y: 80, w: 100, h: 18 },
    whoMe: { sheet: 'EPISODE', x: 0, y: 100, w: 135, h: 17 },
};
/**
 * LOSA.TEX holds every pre-rendered word of the original save/load screen.
 * Top strip: `LEVEL` + `EPISODE` + `EMPTY SLOT` + the digits 0-9. Bottom strip:
 * `LOAD` `SAVE` `GAME` `CANCEL` — note LOSA has no NEW and different word
 * positions from MENU.TEX, so the two strips need separate rectangles.
 * The slot list is composed entirely from these sprites, not from font glyphs.
 */
const SLOT_WORDS = {
    load: { sheet: 'LOSA', x: 0, y: 22, w: 64, h: 18 },
    save: { sheet: 'LOSA', x: 64, y: 22, w: 59, h: 18 },
    game: { sheet: 'LOSA', x: 122, y: 22, w: 68, h: 17 },
    cancel: { sheet: 'LOSA', x: 190, y: 22, w: 84, h: 17 },
    level: { sheet: 'LOSA', x: 0, y: 2, w: 33, h: 17 },
    episode: { sheet: 'LOSA', x: 34, y: 2, w: 48, h: 17 },
    emptySlot: { sheet: 'LOSA', x: 83, y: 2, w: 68, h: 17 },
};
/** The ten big digits at LOSA.TEX top row, x=165..284 (1..9 then 0). */
const LOSA_DIGIT_X = [273, 165, 178, 190, 201, 213, 225, 237, 249, 261];
const LOSA_DIGIT_W = [12, 9, 10, 10, 11, 10, 11, 11, 11, 11];
function losaDigit(digit) {
    const value = ((Math.trunc(digit) % 10) + 10) % 10;
    return { sheet: 'LOSA', x: LOSA_DIGIT_X[value], y: 5, w: LOSA_DIGIT_W[value], h: 14 };
}
/**
 * The five original timing-mode graphics: DEEP TIMER, TICKER, NO TIMER,
 * FLOOD 1 and FLOOD 2, stored as consecutive 20x20 cells in OPTION.TEX.
 */
const TIMING_VALUES = [0, 1, 2, 3, 4].map((frame) => ({
    sheet: 'OPTION',
    x: 216 + frame * 20,
    y: 20,
    w: 20,
    h: 20,
}));
/** Selection cursor: ten 20x20 frames of the original spinning skull. */
const SKULL_FRAMES = Array.from({ length: 10 }, (_, frame) => ({
    sheet: 'EPISODE',
    x: 40 + frame * 20,
    y: 20,
    w: 20,
    h: 20,
}));
const SKULL_SPRITE = SKULL_FRAMES[0];
/**
 * Build an index translation table from one asset's palette to another.
 * PCX files carry their own VGA palettes, while gameplay and the TEX sheets use
 * PKANA.PAL. Graphics lifted from a PCX (the skull cursor, episode words) must
 * be translated to the gameplay palette before being blitted into its buffer.
 */
function buildPaletteRemap(source, target) {
    const sourceCount = Math.floor(source.length / 3);
    const targetCount = Math.floor(target.length / 3);
    const remap = new Uint8Array(sourceCount);
    for (let i = 0; i < sourceCount; i++) {
        const sr = source[i * 3], sg = source[i * 3 + 1], sb = source[i * 3 + 2];
        let best = 0;
        let bestDistance = Infinity;
        for (let j = 0; j < targetCount; j++) {
            const dr = sr - target[j * 3];
            const dg = sg - target[j * 3 + 1];
            const db = sb - target[j * 3 + 2];
            const distance = dr * dr + dg * dg + db * db;
            if (distance < bestDistance) {
                bestDistance = distance;
                best = j;
            }
        }
        remap[i] = best;
    }
    return remap;
}
/**
 * Copy one pre-rendered word/sprite into an indexed screen buffer.
 * Every non-zero source pixel is opaque, including the dark index-192 shadow;
 * index 0 is the transparent background of the sheet.
 */
function blitUiSprite(dest, destWidth, destHeight, src, sprite, x, y) {
    for (let row = 0; row < sprite.h; row++) {
        const destY = y + row;
        if (destY < 0 || destY >= destHeight)
            continue;
        const sourceRow = (sprite.y + row) * UI_SHEET_WIDTH;
        const destRow = destY * destWidth;
        for (let column = 0; column < sprite.w; column++) {
            const destX = x + column;
            if (destX < 0 || destX >= destWidth)
                continue;
            const value = src[sourceRow + sprite.x + column];
            if (value === 0)
                continue;
            dest[destRow + destX] = value;
        }
    }
}
