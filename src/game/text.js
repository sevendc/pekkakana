/**
 * Original upper-left message system from PKANA.EXE.
 *
 * The game keeps one length-prefixed string at DS:0x0A30. The per-frame call at
 * 0x10A3B -> 0x105A4 draws it with the 5-pixel MENU.TEX glyphs, then increments
 * DS:0x9D6. The counter starts at 0x46 (enemy reaction), 0x50 (pickup) or 0x5A
 * (level entry). While it is below 0x64 the text sits at (1,1); afterwards the
 * draw source Y becomes 0x64 - counter, sliding the message up the screen. At
 * 0x1F4 the counter and the text buffer are reset.
 *
 * Unlike the lower HUD, this really is a font: glyphs are live pixels in the
 * indexed MENU sheet (rows 0..4), so they are copied straight into the screen
 * buffer and then run through the same palette as everything else.
 */
const TEXT_X = 1;
const TEXT_Y = 1;
const GLYPH_HEIGHT = 5;
const TEXT_FULL_TICKS = 0x64;
const TEXT_CLEAR_TICKS = 0x1f4;
const REACTION_TEXT_TICKS = 0x46;
const PICKUP_TEXT_TICKS = 0x50;
const LEVEL_TEXT_TICKS = 0x5a;
/** The original DS:0x0A30 buffer holds a length byte plus at most 99 chars. */
const TEXT_MAX_LENGTH = 99;
/**
 * Level-start "auch!" small message: file 0x10866 checks DS:[0x9F6] == -1,
 * then random(2) == 0, copies "auch!" (file 0x10606) into DS:0x0A30 and sets
 * DS:0x9D6 = 0x5A. We model the random gate as a caller-supplied boolean so the
 * decision stays deterministic in tests.
 */
const LEVEL_START_AUCH = 'auch!';
/**
 * Big level-name overlay. The original draws level names with the ACTTEXT/font
 * path at level start; we render the name with the MENU bitmap font at 2x scale
 * so it is visibly bigger than the upper-left 5px message but still uses the
 * original font asset. Timing is kept as a short level-start hold.
 */
const BIG_TEXT_SCALE = 2;
const BIG_TEXT_TICKS = 0x78;
const BIG_TEXT_Y = 40;
/**
 * Source X and advance width recovered from the character comparison chain at
 * 0xFF06 and the character-order table at file offset 0xFEAC. Unknown chars
 * have no glyph and do not advance the cursor, matching the original routine.
 */
const GLYPHS = {
    a: { sourceX: 0x52, width: 4 },
    b: { sourceX: 0x56, width: 4 },
    c: { sourceX: 0x5a, width: 4 },
    d: { sourceX: 0x5e, width: 4 },
    e: { sourceX: 0x62, width: 3 },
    f: { sourceX: 0x65, width: 3 },
    g: { sourceX: 0x68, width: 4 },
    h: { sourceX: 0x6c, width: 4 },
    i: { sourceX: 0x70, width: 2 },
    j: { sourceX: 0x72, width: 4 },
    k: { sourceX: 0x76, width: 4 },
    l: { sourceX: 0x7a, width: 3 },
    m: { sourceX: 0x7d, width: 6 },
    n: { sourceX: 0x83, width: 5 },
    o: { sourceX: 0x88, width: 4 },
    p: { sourceX: 0x8c, width: 4 },
    q: { sourceX: 0x90, width: 4 },
    r: { sourceX: 0x94, width: 4 },
    s: { sourceX: 0x98, width: 3 },
    t: { sourceX: 0x9b, width: 4 },
    u: { sourceX: 0x9f, width: 4 },
    v: { sourceX: 0xa3, width: 4 },
    w: { sourceX: 0xa7, width: 6 },
    x: { sourceX: 0xad, width: 5 },
    y: { sourceX: 0xb2, width: 4 },
    z: { sourceX: 0xb6, width: 3 },
    '0': { sourceX: 0xb9, width: 4 },
    '1': { sourceX: 0xbd, width: 3 },
    '2': { sourceX: 0xc0, width: 4 },
    '3': { sourceX: 0xc4, width: 3 },
    '4': { sourceX: 0xc7, width: 4 },
    '5': { sourceX: 0xcb, width: 3 },
    '6': { sourceX: 0xce, width: 4 },
    '7': { sourceX: 0xd2, width: 4 },
    '8': { sourceX: 0xd6, width: 4 },
    '9': { sourceX: 0xda, width: 4 },
    '.': { sourceX: 0xde, width: 2 },
    '!': { sourceX: 0xe0, width: 2 },
    '?': { sourceX: 0xe2, width: 3 },
    ':': { sourceX: 0xe5, width: 2 },
    ' ': { sourceX: 0xe7, width: 2 },
    '(': { sourceX: 0xe9, width: 3 },
    ')': { sourceX: 0xec, width: 3 },
    '@': { sourceX: 0xef, width: 7 },
};
function createTextState() {
    return { text: '', ticks: TEXT_CLEAR_TICKS, bigText: '', bigTicks: BIG_TEXT_TICKS };
}
/** Overwrite the single message buffer, as every original call site does. */
function showText(state, message, startTicks = REACTION_TEXT_TICKS) {
    state.text = message.toLowerCase().slice(0, TEXT_MAX_LENGTH);
    state.ticks = startTicks;
}
function showBigText(state, message) {
    state.bigText = message.toLowerCase().slice(0, TEXT_MAX_LENGTH);
    state.bigTicks = 0;
}
function clearBigText(state) {
    state.bigText = '';
    state.bigTicks = BIG_TEXT_TICKS;
}
/** 0x105E0-0x10603: draw position, then the 0x1F4 reset at frame end. */
function updateText(state) {
    if (state.ticks >= TEXT_CLEAR_TICKS) {
        state.text = '';
        state.ticks = 1;
    }
    else {
        state.ticks++;
    }
    if (state.bigText) {
        state.bigTicks++;
        if (state.bigTicks >= BIG_TEXT_TICKS)
            clearBigText(state);
    }
}
function showLevelStartText(state, levelName, showAuch) {
    showBigText(state, levelName);
    if (showAuch) {
        showText(state, LEVEL_START_AUCH, LEVEL_TEXT_TICKS);
    }
    else {
        state.text = '';
        state.ticks = TEXT_CLEAR_TICKS;
    }
}
/** Source Y handed to 0x1050B by 0x105A4. */
function textOriginY(state) {
    return state.ticks < TEXT_FULL_TICKS ? TEXT_Y : TEXT_FULL_TICKS - state.ticks;
}
function glyphMetrics(character) {
    return GLYPHS[character.toLowerCase()];
}
/** Lengths and text are the length-prefixed strings copied into DS:0x0A30. */
const PICKUP_MESSAGES = {
    0: 'chainsaw!',
    1: 'tebi(c) mode',
    2: 'a turtle returns',
    3: 'fbi agent...',
    4: 'buble mode',
    5: 'you got a medikit',
    8: 'egg...',
    9: 'apple (25) points',
    10: 'banana (100) points',
    11: 'candy bar (500) points',
};
function messageForPickup(type) {
    return PICKUP_MESSAGES[type];
}
/** Random values 1..10 at 0x9082-0x9180; roll 0 prints nothing. */
const ENEMY_REACTIONS = [
    'die!',
    'jipii...',
    'see ya!',
    'hit!',
    'ooh! nice one',
    '...and do not come back...',
    'wow!',
    'wow! what a shot',
    'lets rock...',
    'hello!',
];
function enemyReaction(index) {
    return ENEMY_REACTIONS[((index % ENEMY_REACTIONS.length) + ENEMY_REACTIONS.length) % ENEMY_REACTIONS.length] ?? 'die!';
}
function textPixelWidth(text) {
    let width = 0;
    for (const character of text)
        width += glyphMetrics(character)?.width ?? 0;
    return width;
}
function drawGlyphLine(buffer, bufferWidth, bufferHeight, text, font, originX, originY, scale = 1) {
    const fontWidth = font.columns * font.tileSize;
    let cursorX = originX;
    for (const character of text) {
        const glyph = glyphMetrics(character);
        if (!glyph)
            continue;
        for (let row = 0; row < GLYPH_HEIGHT; row++) {
            for (let column = 0; column < glyph.width; column++) {
                const value = font.pixels[row * fontWidth + glyph.sourceX + column];
                if (value === 0)
                    continue;
                for (let sy = 0; sy < scale; sy++) {
                    const destY = originY + row * scale + sy;
                    if (destY < 0 || destY >= bufferHeight)
                        continue;
                    const destRow = destY * bufferWidth;
                    for (let sx = 0; sx < scale; sx++) {
                        const destX = cursorX + column * scale + sx;
                        if (destX >= 0 && destX < bufferWidth)
                            buffer[destRow + destX] = value;
                    }
                }
            }
        }
        cursorX += glyph.width * scale;
    }
}
function measureText(text, scale = 1) {
    let width = 0;
    for (const character of text)
        width += (glyphMetrics(character)?.width ?? 0) * scale;
    return width;
}
function drawStaticText(buffer, bufferWidth, bufferHeight, text, font, originX, originY, scale = 1) {
    if (!text)
        return;
    drawGlyphLine(buffer, bufferWidth, bufferHeight, text, font, originX, originY, scale);
}
/** Copy the live MENU glyph pixels into the indexed screen buffer. */
function drawText(buffer, bufferWidth, bufferHeight, text, font, state) {
    if (!text || state.ticks >= TEXT_CLEAR_TICKS)
        return;
    const originY = textOriginY(state);
    drawGlyphLine(buffer, bufferWidth, bufferHeight, text, font, TEXT_X, originY, 1);
}
/**
 * Bigger level-start name overlay. Uses original MENU bitmap glyphs scaled up so
 * the name is clearly larger than the 5px upper-left message, while still using
 * original font assets.
 */
function drawBigText(buffer, bufferWidth, bufferHeight, state, font) {
    if (!state.bigText || state.bigTicks >= BIG_TEXT_TICKS || state.bigTicks < 0)
        return;
    const scale = BIG_TEXT_SCALE;
    const fontWidth = font.columns * font.tileSize;
    const textWidth = textPixelWidth(state.bigText) * scale;
    let cursorX = Math.max(0, Math.floor((bufferWidth - textWidth) / 2));
    const originY = BIG_TEXT_Y;
    for (const character of state.bigText) {
        const glyph = glyphMetrics(character);
        if (!glyph)
            continue;
        for (let row = 0; row < GLYPH_HEIGHT; row++) {
            for (let column = 0; column < glyph.width; column++) {
                const value = font.pixels[row * fontWidth + glyph.sourceX + column];
                if (value === 0)
                    continue;
                for (let sy = 0; sy < scale; sy++) {
                    const destY = originY + row * scale + sy;
                    if (destY < 0 || destY >= bufferHeight)
                        continue;
                    const destRow = destY * bufferWidth;
                    for (let sx = 0; sx < scale; sx++) {
                        const destX = cursorX + column * scale + sx;
                        if (destX >= 0 && destX < bufferWidth)
                            buffer[destRow + destX] = value;
                    }
                }
            }
        }
        cursorX += glyph.width * scale;
    }
}
