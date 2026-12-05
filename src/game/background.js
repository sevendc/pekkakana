/**
 * MOUNT.DAT is loaded as the level background when header row 11 >= 1.
 * PKANA.EXE 0x364C-0x369F clears every pixel above 0x20, leaving a color-keyed
 * backdrop layer that is drawn behind the tile map.
 */
function maskBackground(pixels) {
    const masked = new Uint8Array(pixels.length);
    for (let i = 0; i < pixels.length; i++) {
        const value = pixels[i];
        masked[i] = value > 0x20 ? 0 : value;
    }
    return masked;
}
const ns_game_background_TILE_SIZE = 20;
/** The original backdrop routines use scroll-window columns/rows 8 and 5. */
const X_ANCHOR_TILES = 8;
const Y_ANCHOR_TILES = 5;
const WRAP = 0x13f;
/**
 * Backdrop scroll offsets from PKANA.EXE 0xE1AD-0xE21E (mode 1) and
 * 0xE28C-0xE31E (mode 2). Both derive X from DS:0x9E6 and only mode 2 derives
 * Y from DS:0x9E8. The browser keeps world coordinates, so undo the original
 * 8/5-tile window anchor before applying the 1/2 and 1/5 parallax divisors.
 *
 * The masked MOUNT art does not wrap vertically. Mode 2 is clamped so its
 * opaque lower edge stays at or below the viewport; otherwise moving down a
 * level exposes the tiled fallback layer underneath the mountains.
 */
function backgroundOffset(mode, playerX, playerY, bgHeight = 200, viewHeight = 200) {
    const cameraX = playerX - X_ANCHOR_TILES * ns_game_background_TILE_SIZE;
    const cameraY = playerY - Y_ANCHOR_TILES * ns_game_background_TILE_SIZE;
    const rawX = Math.floor(cameraX / 2);
    const rawY = mode === 2 ? Math.floor(cameraY / 5) - 0x50 : 0;
    return {
        x: ((rawX % WRAP) + WRAP) % WRAP,
        y: Math.min(rawY, bgHeight - viewHeight),
    };
}
