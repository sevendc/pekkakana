/** Render a viewport of a 320x200 tile-ID map using the binary-derived strip map. */
function renderLevel(ctx, level, levelWidth, sheets, palette, viewportX, viewportY, viewWidthTiles = 16, viewHeightTiles = 10, options = {}) {
    const tileSize = sheets.blocks.tileSize;
    const width = viewWidthTiles * tileSize;
    const height = viewHeightTiles * tileSize;
    const buffer = new Uint8Array(width * height);
    const header = parseLevelHeader(level);
    const phase = animationPhaseFor(options.animationSeed ?? header.animationSeed);
    // The original always starts with tiled copies of top strip 15. In modes 1
    // and 2 this is covered by the color-keyed MOUNT.DAT backdrop.
    const backgroundTile = header.blockRow * 32 + 15;
    const parallaxX = (viewportX % 2) * (tileSize / 2);
    const parallaxY = (viewportY % 2) * (tileSize / 2);
    for (let ty = -1; ty <= viewHeightTiles; ty++) {
        for (let tx = -1; tx <= viewWidthTiles; tx++) {
            drawTile(buffer, width, tx * tileSize - parallaxX, ty * tileSize - parallaxY, sheets.blocks.pixels, sheets.blocks.columns, tileSize, backgroundTile);
        }
    }
    if (options.background && header.backgroundMode >= 1) {
        const bgWidth = options.background.columns * options.background.tileSize;
        const bgHeight = Math.floor(options.background.pixels.length / bgWidth);
        const bgX = -(((viewportX * tileSize) / 2) % bgWidth);
        const bgY = -(((viewportY * tileSize) / 5) % bgHeight);
        for (let copy = -1; copy <= 1; copy++) {
            drawSpriteRect(buffer, width, bgX + copy * bgWidth, bgY, options.background.pixels, bgWidth, 0, 0, bgWidth, bgHeight);
        }
    }
    for (let ty = 0; ty < viewHeightTiles; ty++) {
        for (let tx = 0; tx < viewWidthTiles; tx++) {
            const id = level[(viewportY + ty) * levelWidth + (viewportX + tx)] ?? 0;
            const resolved = resolveTile(id, {
                blockRow: header.blockRow,
                fireEnabled: header.fireEnabled,
                animationPhase: phase,
            });
            if (!resolved)
                continue;
            const dx = tx * tileSize;
            const dy = ty * tileSize;
            if (resolved.sheet === 'fire') {
                if (options.fire)
                    drawFire(buffer, width, dx, dy, options.fire);
                continue;
            }
            drawTile(buffer, width, dx, dy, sheets.blocks.pixels, sheets.blocks.columns, tileSize, resolved.index);
        }
    }
    drawIndexed(ctx, buffer, width, height, palette);
}
