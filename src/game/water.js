/**
 * Mirrored water rows from the header-driven effect in PKANA.EXE.
 *
 * The original is gated by header row 6 (`DS:0xA0B`). The final invocation is
 * at the end of the tile-draw routine at 0xA165 (call at 0xA3B5), after the map,
 * objects, player and projectiles have all been composited into the screen
 * buffer at DS:0x2BB0. Earlier invocations at 0xAC7F and 0xC28E run after the
 * sprite/player pass but before the tile pass; HUD/menu draws made after the
 * last invocation are not mirrored. The row blitter is the far routine at
 * 0x11DE:0 (file 0x13690), called from 0x2C84.
 *
 * Decoded parameters (0x2B0C-0x2C95):
 * - cameraY (`DS:0x9E8`) must be greater than 0x21D (541); the loop runs for
 *   i = 0..cameraY-0x21D, inclusive.
 * - destination row = 720 - cameraY + i.
 * - source row = 719 - cameraY - i - wave, so rows above the water line are
 *   copied downward with their order reversed.
 * - destination X window = wave - (6 + 5*i) .. wave + 320 + (6 + 5*i). The
 *   local starts at 1 but is incremented by 5 before each row is drawn, so the
 *   first row already has a six-pixel margin.
 * - wave = round(sin(phase*pi/divisor) * multiplier) + 1. `phase` is the 1..360
 *   counter at DS:0x9F8. `divisor` starts at Pascal REAL 20.0 and `multiplier`
 *   at 1.0; after each row the original adds 0.01 and 0.05 respectively and
 *   stores the results back as 6-byte Pascal REALs.
 *
 * The binary's 720 line cuts one tile above the shoreline as the port renders
 * it, so `WATER_SURFACE_Y` is shifted down by one 20-pixel tile. The source row
 * moves with the surface, keeping the mirrored band directly above it.
 */
/** Original gate at 0x2B1A: no water until the camera passes row 0x21D. */
const WATER_CAMERA_THRESHOLD = 0x21d;
/**
 * World Y of the water surface. The binary uses `720 - DS:0x9E8` at 0x2C0B;
 * this port draws the surface one tile lower to meet the visible shoreline.
 */
const WATER_SURFACE_Y = 740;
/** Initial Pascal REAL divisor at `[bp-0x14]` (0x2B34). */
const WATER_INITIAL_DIVISOR = 20;
/** Initial Pascal REAL multiplier at `[bp-0xE]` (0x2B25). */
const WATER_INITIAL_MULTIPLIER = 1;
/** Pascal REAL has a 39-bit significand after the implicit leading 1. */
const PASCAL_REAL_SIGNIFICAND = 0x8000000000;
/**
 * Round a JS number to the nearest value representable by Turbo Pascal's
 * 6-byte REAL. The original converts the drifted constants back to REAL after
 * every row, so this keeps long water runs in step with the binary.
 */
function pascalReal(value) {
    if (value === 0)
        return 0;
    const sign = value < 0 ? -1 : 1;
    const magnitude = Math.abs(value);
    let exponent = Math.floor(Math.log2(magnitude)) + 129;
    let significand = magnitude / 2 ** (exponent - 129);
    let mantissa = Math.round((significand - 1) * PASCAL_REAL_SIGNIFICAND);
    if (mantissa >= PASCAL_REAL_SIGNIFICAND) {
        mantissa = 0;
        exponent += 1;
    }
    return sign * (1 + mantissa / PASCAL_REAL_SIGNIFICAND) * 2 ** (exponent - 129);
}
/** x87 FISTP rounds exact halves to even, unlike JS Math.round. */
function roundNearestEven(value) {
    const lower = Math.floor(value);
    const fraction = value - lower;
    if (fraction < 0.5)
        return lower;
    if (fraction > 0.5)
        return lower + 1;
    return lower % 2 === 0 ? lower : lower + 1;
}
/**
 * Horizontal wobble for a water row. Row 0 uses the initial REAL constants;
 * each later row has had the original's 0.05/0.01 REAL drift applied once.
 */
function waterWave(phase, row = 0) {
    let multiplier = pascalReal(WATER_INITIAL_MULTIPLIER);
    let divisor = pascalReal(WATER_INITIAL_DIVISOR);
    for (let i = 0; i < row; i++) {
        multiplier = pascalReal(multiplier + 0.05);
        divisor = pascalReal(divisor + 0.01);
    }
    const angle = (phase * Math.PI) / divisor;
    return roundNearestEven(Math.sin(angle) * multiplier) + 1;
}
/**
 * Copy the mirrored water rows into `target` in place.
 *
 * `width` and `height` match the original 320x200 screen buffer. Writes are
 * clipped to the buffer, matching the blitter's 0..0x13F column check.
 */
function applyWaterReflection(target, width, height, cameraY, phase) {
    if (cameraY <= WATER_CAMERA_THRESHOLD)
        return;
    const lastRow = cameraY - WATER_CAMERA_THRESHOLD;
    for (let i = 0; i <= lastRow; i++) {
        const wave = waterWave(phase, i);
        const destY = WATER_SURFACE_Y - cameraY + i;
        const sourceY = WATER_SURFACE_Y - 1 - cameraY - i - wave;
        if (destY < 0 || destY >= height || sourceY < 0 || sourceY >= height) {
            continue;
        }
        // 0x2BF1-0x2BF7 increments the local before the row is drawn.
        const amplitude = 6 + 5 * i;
        const xStart = wave - amplitude;
        const xEnd = wave + width + amplitude;
        const span = xEnd - xStart;
        // 0x136BC-0x13730 advances the source pointer by a 16.16 fixed-point
        // slope of width / span as the destination column increases.
        let sourceAccumulator = 0;
        const step = Math.floor((width * 0x10000) / span);
        const destBase = destY * width;
        const sourceBase = sourceY * width;
        for (let x = xStart; x <= xEnd; x++) {
            if (x >= 0 && x < width) {
                const sourceX = Math.floor(sourceAccumulator / 0x10000);
                if (sourceX >= 0 && sourceX < width) {
                    target[destBase + x] = target[sourceBase + sourceX];
                }
            }
            sourceAccumulator += step;
        }
    }
}
