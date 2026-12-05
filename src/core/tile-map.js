/**
 * Resolve a level byte into the strip-based tile used by PKANA.EXE's renderer.
 *
 * The loader clears every byte >= 0xD1 to tile 0 and spawns a live object or
 * trigger, so those bytes never select a static tile. Tile 0 is transparent and
 * reveals the background layer. The remaining IDs select one of 16 top or
 * bottom 20x20 strips from the two-row E1BLOX block chosen by header row 0.
 */
const ns_core_tile_map_OBJECT_MARKER_BASE = 0xd1;
const ns_core_tile_map_SPAWN_MARKER = 0xf0;
const TILES_PER_ROW = 16;
function resolveTile(id, options = {}) {
    const { blockRow = 0, fireEnabled = false, animationPhase = 0, spikeAnimation = false } = options;
    // Transparent / cleared markers / unknown IDs draw nothing.
    if (id === 0 || id >= ns_core_tile_map_OBJECT_MARKER_BASE)
        return null;
    // 0xE871-0xE8F3 dispatches only tile ID 4 to the animated fire loop when
    // header flag DS:0xA03 is set. IDs 5 and 6 use ordinary sprite strips even
    // while fire is enabled.
    if (fireEnabled && id === 4) {
        return { sheet: 'fire', index: 0 };
    }
    let strip;
    let bottom = false;
    if (id >= 1 && id <= 16) {
        strip = id - 1;
        // E1BLOX strips 3/4/5 are the three pit-spike frames. Only level 2 asks
        // for this: its header row 5 is clear, so ID 4 would otherwise stay on a
        // single static strip. Tiles 5/6 are scenery elsewhere and must not move.
        if (id === 4 && spikeAnimation) {
            strip = 3 + (animationPhase % 3);
        }
    }
    else if (id >= 0x11 && id <= 0x20) {
        strip = id - 0x11;
        bottom = true;
        // 0x11..0x13 and 0x14..0x16 are three-frame animation groups.
        if (id === 0x11 || id === 0x14) {
            strip = (id === 0x11 ? 0 : 3) + (animationPhase % 3);
        }
    }
    else {
        return null;
    }
    const row = blockRow * 2 + (bottom ? 1 : 0);
    return { sheet: 'blocks', index: row * TILES_PER_ROW + strip };
}
/** Header row 8 cycles 0..7; the renderer uses counter / 3. */
function animationPhaseFor(seed) {
    return Math.floor(seed / 3) % 3;
}
