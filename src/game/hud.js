/**
 * Original lower HUD from PKANA.EXE 0x1060C-0x108A7.
 *
 * The game does not draw text with a font: every HUD element is copied from
 * ENEMYS.DAT. The loader at 0x36BC-0x377E places file rows 0x50..0x63 (or
 * 0xB4..0xC7 for variant 1) into work-buffer rows 0xB4..0xC7, which the HUD
 * routine then copies to screen rows 180..199. Score glyphs live immediately
 * above that strip, and the transformed-mode sprites live at work rows
 * 0x7E..0x8B (file rows 0x42..0x4F).
 */
/** The original gameplay viewport is 16x10 tiles; the HUD overlays its last row. */
const HUD_HEIGHT = 20;
const HUD_TOP = 180;
const HUD_MAX_ENERGY = 0x4d;
/** ENEMYS file-row offsets. Variant 1 adds 0x64 to every source row. */
const VARIANT_OFFSET = 0x64;
const STRIP_SOURCE_Y = 0x50;
const DIGIT_SOURCE_Y = 0x48;
const DIGIT_SOURCE_X = 0x99;
const MODE_SPRITE_SOURCE_Y = 0x42;
const DIGIT_COUNT = 6;
const DIGIT_STEP = 8;
const DIGIT_WIDTH = 8;
const DIGIT_HEIGHT = 8;
const DIGIT_DEST_X = 0x0c;
const DIGIT_DEST_Y = 0xbd;
const ENERGY_BAR_DEST_X = 0x4a;
const ENERGY_BAR_DEST_Y = 0xbd;
const ENERGY_BAR_FILL_COLOR = 0x85;
const ENERGY_BAR_EMPTY_COLOR = 0x29;
const ENERGY_BAR_HEIGHT = 8;
const MODE_SPRITE_DEST_X = 0xa4;
const MODE_SPRITE_DEST_Y = 0xb7;
const MODE_SPRITE_WIDTH = 14;
const MODE_SPRITE_HEIGHT = 13;
/**
 * Loaded .PLA sheet index (`DS:0x09FF`), which is also the HUD source slot.
 * 0x34DB-0x354B maps mode byte 0x09FE 1..5 to sheets 0..4 after collect()
 * writes type+1 at 0x9E53; default form and the chainsaw pickup share slot 0.
 */
const ns_game_hud_MODE_NUMBERS = {
    default: 0,
    tebi: 1,
    turtle: 2,
    agent: 3,
    buble: 4,
    army: 5,
};
function ns_game_hud_clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}
function hudStateFromPlayer(player) {
    return {
        points: ns_game_hud_clamp(Math.trunc(player.score ?? 0), 0, 99999),
        energy: ns_game_hud_clamp(Math.trunc(player.health), 0, HUD_MAX_ENERGY),
        mode: player.mode,
        weapon: player.weapon,
    };
}
function variantBase(enemyVariant) {
    return enemyVariant === 1 ? VARIANT_OFFSET : 0;
}
function copyStrip(buffer, width, sheet, sheetWidth, sourceY) {
    for (let row = 0; row < HUD_HEIGHT; row++) {
        const source = (sourceY + row) * sheetWidth;
        const destination = (HUD_TOP + row) * width;
        for (let col = 0; col < width && col < sheetWidth; col++) {
            buffer[destination + col] = sheet[source + col] ?? 0;
        }
    }
}
function drawScore(buffer, width, sheet, sheetWidth, sourceY, points) {
    for (let digitIndex = 0; digitIndex < DIGIT_COUNT; digitIndex++) {
        const divisor = 10 ** (DIGIT_COUNT - 1 - digitIndex);
        const digit = Math.floor(points / divisor) % 10;
        const glyphX = DIGIT_SOURCE_X + digit * DIGIT_STEP;
        for (let row = 0; row < DIGIT_HEIGHT; row++) {
            const source = (sourceY + row) * sheetWidth + glyphX;
            const destination = (DIGIT_DEST_Y + row) * width + DIGIT_DEST_X + digitIndex * DIGIT_STEP;
            for (let col = 0; col < DIGIT_WIDTH; col++) {
                const value = sheet[source + col];
                if (!value)
                    continue;
                buffer[destination + col] = value;
            }
        }
    }
}
/**
 * First inner loop at 0x106CD-0x1074A: a gradient bar in the second HUD panel.
 * Rows 0..6 use colors 0x85..0x8B; row 7 and the column at the current energy
 * value use 0x29. The original skips this loop while byte 0xA05 is set (death),
 * which this pure renderer leaves to the game state instead.
 */
function drawEnergyBar(buffer, width, energy) {
    for (let col = 0; col <= energy; col++) {
        for (let row = 0; row < ENERGY_BAR_HEIGHT; row++) {
            const color = col === energy || row === ENERGY_BAR_HEIGHT - 1
                ? ENERGY_BAR_EMPTY_COLOR
                : ENERGY_BAR_FILL_COLOR + row;
            const px = ENERGY_BAR_DEST_X + col;
            const py = ENERGY_BAR_DEST_Y + row;
            if (px < 0 || px >= width)
                continue;
            buffer[py * width + px] = color;
        }
    }
}
/**
 * Second loop at 0x10751-0x107B7: the transformed-mode sprite in the third
 * panel. The original source slot is `(DS:0x09FE - 1)`, i.e. the loaded .PLA
 * sheet index. The port's MODE_NUMBERS already stores that index, so tebi is
 * slot 1 and so on. Slot 0 is both the default form and the F8 chainsaw icon;
 * the original draws it when the pickup sets 0x09FE to 1.
 */
function drawModeSprite(buffer, width, sheet, sheetWidth, sourceY, mode, weapon) {
    const slot = weapon === 'chainsaw' ? 0 : (ns_game_hud_MODE_NUMBERS[mode] ?? 0);
    if (slot === 0 && weapon !== 'chainsaw')
        return;
    const sourceX = slot * MODE_SPRITE_WIDTH;
    for (let col = 0; col < MODE_SPRITE_WIDTH; col++) {
        for (let row = 0; row < MODE_SPRITE_HEIGHT; row++) {
            const value = sheet[(sourceY + row) * sheetWidth + sourceX + col];
            if (!value)
                continue;
            const px = MODE_SPRITE_DEST_X + col;
            const py = MODE_SPRITE_DEST_Y + row;
            if (px < 0 || px >= width || py < 0)
                continue;
            buffer[py * width + px] = value;
        }
    }
}
function drawHud(buffer, width, state, enemies, enemyVariant = 0) {
    const sheetWidth = enemies.columns * enemies.tileSize;
    const base = variantBase(enemyVariant);
    const energy = ns_game_hud_clamp(Math.trunc(state.energy), 0, HUD_MAX_ENERGY);
    const points = ns_game_hud_clamp(Math.trunc(state.points), 0, 99999);
    copyStrip(buffer, width, enemies.pixels, sheetWidth, STRIP_SOURCE_Y + base);
    drawScore(buffer, width, enemies.pixels, sheetWidth, DIGIT_SOURCE_Y + base, points);
    drawEnergyBar(buffer, width, energy);
    drawModeSprite(buffer, width, enemies.pixels, sheetWidth, MODE_SPRITE_SOURCE_Y + base, state.mode, state.weapon);
}
