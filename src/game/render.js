function drawBackground(buffer, bufferWidth, sheets, header, player) {
    const backgroundTile = header.blockRow * 32 + 15;
    // PKANA.EXE 0xE0FB-0xE182: the base tile layer scrolls at half speed.
    const parallaxX = (player.tileX % 2) * (ns_game_physics_TILE_SIZE / 2) + Math.floor(player.xRem / 2);
    const parallaxY = (player.tileY % 2) * (ns_game_physics_TILE_SIZE / 2) + Math.floor(player.yRem / 2);
    for (let ty = -1; ty <= VIEW_HEIGHT_TILES; ty++) {
        for (let tx = -1; tx <= VIEW_WIDTH_TILES; tx++) {
            drawTile(buffer, bufferWidth, tx * ns_game_physics_TILE_SIZE - parallaxX, ty * ns_game_physics_TILE_SIZE - parallaxY, sheets.blocks.pixels, sheets.blocks.columns, ns_game_physics_TILE_SIZE, backgroundTile);
        }
    }
    const background = sheets.background;
    if (!background || header.backgroundMode < 1)
        return;
    const bgWidth = background.columns * background.tileSize;
    const bgHeight = Math.floor(background.pixels.length / bgWidth);
    const { x: offsetX, y: offsetY } = backgroundOffset(header.backgroundMode, player.x, player.y, bgHeight, VIEW_HEIGHT_TILES * ns_game_physics_TILE_SIZE);
    for (let copy = -1; copy <= 1; copy++) {
        drawSpriteRect(buffer, bufferWidth, -offsetX + copy * bgWidth, -offsetY, background.pixels, bgWidth, 0, 0, bgWidth, bgHeight);
    }
}
function renderPlayable(ctx, level, levelWidth, sheets, palette, cameraX, cameraY, player, objects = [], options = {}) {
    const width = VIEW_WIDTH_TILES * ns_game_physics_TILE_SIZE;
    const height = VIEW_HEIGHT_TILES * ns_game_physics_TILE_SIZE;
    const buffer = new Uint8Array(width * height);
    const mapHeight = levelHeight(level);
    const origin = viewportOrigin(cameraX, cameraY);
    const header = options.header ?? parseLevelHeader(level);
    const phase = animationPhaseFor(options.animationSeed ?? header.animationSeed);
    // The original loads one .PLA file into the player sprite work buffer for
    // DS:0x09FE (level header row 1 or a transformation pickup). Pickups change
    // the mode mid-level, so the sheet is resolved per frame instead of per level.
    const playerSheet = sheets.players?.[player.mode] ?? sheets.player;
    drawBackground(buffer, width, sheets, header, player);
    // 0xE323 runs at the end of the original background renderer, before the
    // level tile pass, so these particles sit behind solid map tiles.
    if (options.weather) {
        drawWeatherPass1(buffer, width, height, options.weather);
    }
    // One extra row/column on each side covers the sub-tile scroll offset.
    for (let ty = -1; ty <= VIEW_HEIGHT_TILES; ty++) {
        for (let tx = -1; tx <= VIEW_WIDTH_TILES; tx++) {
            const col = origin.tileX + tx;
            const row = origin.tileY + ty;
            if (col < 0 || col >= ns_game_physics_LEVEL_WIDTH_TILES || row < 0 || row >= mapHeight) {
                continue;
            }
            const id = level[row * levelWidth + col] ?? 0;
            const resolved = resolveTile(id, {
                blockRow: header.blockRow,
                fireEnabled: header.fireEnabled,
                animationPhase: phase,
                spikeAnimation: options.spikeAnimation,
            });
            if (!resolved)
                continue;
            const dx = tx * ns_game_physics_TILE_SIZE - origin.offsetX;
            const dy = ty * ns_game_physics_TILE_SIZE - origin.offsetY;
            if (resolved.sheet === 'fire') {
                if (options.fire)
                    drawFire(buffer, width, dx, dy, options.fire);
                continue;
            }
            drawTile(buffer, width, dx, dy, sheets.blocks.pixels, sheets.blocks.columns, ns_game_physics_TILE_SIZE, resolved.index);
        }
    }
    // Live objects are transparent overlays drawn after the block layer.
    // The source windows and destination biases come from the original draw
    // routines at 0x9881 (large) and 0x9A5B (small), not from tile centering.
    for (const object of objects) {
        if (!object.alive)
            continue;
        const draw = objectDrawInfo(object, options.objectBob ?? SMALL_OBJECT_BOB);
        if (!draw)
            continue;
        drawSpriteRect(buffer, width, Math.round(object.x - cameraX) + draw.destXOffset, Math.round(object.y - cameraY) + draw.destYOffset, sheets.enemies.pixels, sheets.enemies.columns * sheets.enemies.tileSize, draw.sourceX, draw.sourceY, draw.width, draw.height, draw.mirrored);
    }
    const screenX = Math.round(player.x - cameraX);
    // 0x42AB draws the death pose at screen row 4 plus the rising 0x09D0
    // offset, so the sprite visibly falls away instead of freezing in place.
    const screenY = Math.round(player.y - cameraY) + (player.dying ? Math.round(player.deathTimer ?? 0) : 0);
    drawTile(buffer, width, screenX, screenY, playerSheet.pixels, playerSheet.columns, ns_game_physics_TILE_SIZE, selectPlayerFrame(player), player.facing === 0);
    // The weapon is not an inventory icon or a sprite glued to Pekka: the
    // projectile table at DS:0x1CB8 owns it. Draw each live slot using frame 15
    // of the active mode's sheet and the four orientations from 0x4F97-0x5198.
    for (const projectile of options.projectiles ?? []) {
        if (!projectile.active)
            continue;
        const draw = projectileDrawInfo(projectile, player.mode);
        drawTransformedTile(buffer, width, Math.round(projectile.x - cameraX), Math.round(projectile.y - cameraY), playerSheet.pixels, playerSheet.columns, ns_game_physics_TILE_SIZE, WEAPON_SPRITE_FRAME, draw.flipX, draw.flipY);
    }
    // 0xAC73/0xC26C call the shared effect routine after the sprite passes. The
    // pickup twinkle is five 14x14 ENEMYS frames selected by age / 2; like every
    // other screen effect it is drawn before the water blit and HUD.
    for (const effect of options.effects ?? []) {
        const draw = effectDrawInfo(effect, header.enemyVariant);
        if (!draw)
            continue;
        drawSpriteRect(buffer, width, Math.round(effect.x - cameraX), Math.round(effect.y - cameraY), sheets.enemies.pixels, sheets.enemies.columns * sheets.enemies.tileSize, draw.sourceX, draw.sourceY, draw.width, draw.height);
    }
    // 0xF57B runs after the sprite/effect passes and before the water reflection
    // and HUD, so foreground weather can cover Pekka and enemies but not the UI.
    if (options.weather) {
        drawWeatherPass2(buffer, width, height, options.weather);
    }
    // 0xA3AE-0xA3B5 is an in-place blit of the already composited screen buffer:
    // tiles, objects, player, weapons and effects are all present, so all of them
    // are mirrored. The HUD/menu draws made after the final water call stay above it.
    if (header.extraFlagB) {
        applyWaterReflection(buffer, width, height, cameraY, options.waterAngle ?? 0);
    }
    if (options.hud) {
        drawHud(buffer, width, options.hud, sheets.enemies, header.enemyVariant);
    }
    // 0x10A3B runs the message routine after 0x1060C (HUD) and before the final
    // present at 0x111E:0, so it overlays both gameplay and the status bar.
    if (options.text && sheets.font) {
        drawBigText(buffer, width, height, options.text, sheets.font);
        drawText(buffer, width, height, options.text.text, sheets.font, options.text);
    }
    drawIndexed(ctx, buffer, width, height, palette);
    return buffer;
}
