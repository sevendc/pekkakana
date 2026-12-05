/**
 * Level header recovered from PKANA.EXE 0x34A0-0x362B.
 *
 * The decoded .DAT map is normalized so row 0 is the header and row 1 is the
 * first gameplay row. The original reads column 0 of each header row directly
 * from the level buffer at rows 0x8C..0x97.
 */
const ns_core_level_header_LEVEL_WIDTH_TILES = 320;
const HEADER_ROWS = 12;
function parseLevelHeader(level) {
    const at = (row) => level[row * ns_core_level_header_LEVEL_WIDTH_TILES] ?? 0;
    return {
        blockRow: at(0),
        playerSheet: at(1),
        weatherType: at(2),
        weatherSubtype: at(3),
        extraFlagA: at(4) > 0,
        fireEnabled: at(5) > 0,
        extraFlagB: at(6) > 0,
        eventFlag: at(7),
        animationSeed: at(8),
        enemyVariant: at(9),
        stateMachine: at(10),
        backgroundMode: at(11),
    };
}
/** Player-sheet mapping from PKANA.EXE 0x34CF-0x3550. */
function playerModeForSheet(sheet, fallback = 'default') {
    switch (sheet) {
        case 0:
        case 1:
            return 'default'; // both select DEF.PLA
        case 2:
            return 'tebi';
        case 3:
            return 'turtle';
        case 4:
            return 'agent';
        case 5:
            return 'buble';
        default:
            return fallback; // 6 keeps the current mode
    }
}
