/**
 * Copy one tile from a raw 20x20 spritesheet into an indexed pixel buffer.
 * Index 0 is treated as transparent so enemy/object sprites overlay the map.
 */
/**
 * Copy an arbitrary pixel rectangle from a sprite sheet. ENEMYS.DAT objects
 * are indexed by pixel origin (for example 0xE6,0x78), not by 20x20 tile index.
 */
function drawSpriteRect(target, targetWidth, dx, dy, sheet, sheetWidth, sourceX, sourceY, width, height, mirror = false) {
    const targetHeight = Math.floor(target.length / targetWidth);
    const xStart = Math.max(0, -dx);
    const xEnd = Math.min(width, targetWidth - dx);
    const yStart = Math.max(0, -dy);
    const yEnd = Math.min(height, targetHeight - dy);
    for (let y = yStart; y < yEnd; y++) {
        const source = (sourceY + y) * sheetWidth + sourceX;
        const destination = (dy + y) * targetWidth + dx;
        for (let x = xStart; x < xEnd; x++) {
            const sourceXAt = mirror ? width - 1 - x : x;
            const value = sheet[source + sourceXAt];
            if (value === 0)
                continue;
            target[destination + x] = value;
        }
    }
}
/**
 * Draw the 20x20 animated fire buffer used when header row 5 is set. Only
 * pixels above 0x80 are written, matching the color-key poke loop at
 * PKANA.EXE 0xE878-0xE8E4.
 */
function drawFire(target, targetWidth, dx, dy, fire) {
    const targetHeight = Math.floor(target.length / targetWidth);
    for (let y = 0; y < 20; y++) {
        const py = dy + y;
        if (py < 0 || py >= targetHeight)
            continue;
        for (let x = 0; x < 20; x++) {
            const value = fire[y * 20 + x];
            if (value === undefined || value <= 0x80)
                continue;
            const px = dx + x;
            if (px < 0 || px >= targetWidth)
                continue;
            target[py * targetWidth + px] = value;
        }
    }
}
function drawTile(target, targetWidth, dx, dy, sheet, columns, tileSize, tileIndex, mirror = false) {
    drawTransformedTile(target, targetWidth, dx, dy, sheet, columns, tileSize, tileIndex, mirror, false);
}
/**
 * Draw a tile with independent horizontal/vertical flips. Player projectiles
 * use the four orientations of DEF.PLA frame 15 (PKANA.EXE 0x4F97-0x5198).
 */
function drawTransformedTile(target, targetWidth, dx, dy, sheet, columns, tileSize, tileIndex, flipX, flipY) {
    const sx = (tileIndex % columns) * tileSize;
    const sy = Math.floor(tileIndex / columns) * tileSize;
    const sheetStride = columns * tileSize;
    const targetHeight = Math.floor(target.length / targetWidth);
    // Clipping matters for sub-tile scrolling: edge tiles can start at a
    // negative offset or extend past the right/bottom edge of the viewport.
    const xStart = Math.max(0, -dx);
    const xEnd = Math.min(tileSize, targetWidth - dx);
    const yStart = Math.max(0, -dy);
    const yEnd = Math.min(tileSize, targetHeight - dy);
    for (let y = yStart; y < yEnd; y++) {
        const sourceY = flipY ? tileSize - 1 - y : y;
        const source = (sy + sourceY) * sheetStride + sx;
        const destination = (dy + y) * targetWidth + dx;
        for (let x = xStart; x < xEnd; x++) {
            const sourceX = flipX ? tileSize - 1 - x : x;
            const value = sheet[source + sourceX];
            if (value === 0)
                continue;
            target[destination + x] = value;
        }
    }
}
