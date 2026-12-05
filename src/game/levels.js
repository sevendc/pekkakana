/**
 * Level select catalogue.
 *
 * The two shipped .DAT maps are 320x200 PCX images, but PKANA.EXE uses each
 * image as five stacked levels: every 40-row band is a separate level with its
 * own 12-byte header (column 0 of its first 12 rows), spawn marker and objects.
 * E1LEV1 holds levels 1-5, E1LEV2 holds levels 6-10. The EXE stores ten
 * length-prefixed level-name strings at 0x31D7..0x327D.
 */
const ns_game_levels_LEVEL_WIDTH_TILES = 320;
const ns_game_levels_LEVEL_BAND_HEIGHT_TILES = 40;
const LEVEL_DEFINITIONS = [
    {
        id: 'E1LEV1-B1',
        number: 1,
        title: 'Warming Up',
        originalTitle: 'warming up...',
        source: 'E1LEV1',
        band: 0,
    },
    {
        id: 'E1LEV1-B2',
        number: 2,
        title: 'Factory Madness',
        originalTitle: 'factory madness.',
        source: 'E1LEV1',
        band: 1,
    },
    {
        id: 'E1LEV1-B3',
        number: 3,
        title: 'Factory Returns',
        originalTitle: 'factory returns',
        source: 'E1LEV1',
        band: 2,
    },
    {
        id: 'E1LEV1-B4',
        number: 4,
        title: 'Factory Fields',
        originalTitle: 'factory fields',
        source: 'E1LEV1',
        band: 3,
    },
    {
        id: 'E1LEV1-B5',
        number: 5,
        title: 'Castle of Doomsday',
        originalTitle: 'castle of doomsday',
        source: 'E1LEV1',
        band: 4,
    },
    {
        id: 'E1LEV2-B1',
        number: 6,
        title: 'Deep in Castle of Doomsday',
        originalTitle: 'deep in castle of doomsday',
        source: 'E1LEV2',
        band: 0,
    },
    {
        id: 'E1LEV2-B2',
        number: 7,
        title: 'Land of Organs',
        originalTitle: 'land of organs',
        source: 'E1LEV2',
        band: 1,
    },
    {
        id: 'E1LEV2-B3',
        number: 8,
        title: 'Circle Rage',
        originalTitle: 'circle rage',
        source: 'E1LEV2',
        band: 2,
    },
    {
        id: 'E1LEV2-B4',
        number: 9,
        title: 'Meet the Boss',
        originalTitle: 'meet the boss',
        source: 'E1LEV2',
        band: 3,
    },
    {
        id: 'E1LEV2-B5',
        number: 10,
        title: 'Bonus Level: Eat Em All',
        originalTitle: 'bonus level:eat em all',
        source: 'E1LEV2',
        band: 4,
    },
];
/**
 * Copy one 40-row band out of the decoded image. The returned buffer is a
 * standalone 320x40 level: its header, spawn and markers are already relative
 * to row 0. Game clears marker bytes in place, so every play gets a fresh copy.
 */
function buildLevel(definition, source) {
    const start = definition.band * ns_game_levels_LEVEL_BAND_HEIGHT_TILES * ns_game_levels_LEVEL_WIDTH_TILES;
    const length = ns_game_levels_LEVEL_BAND_HEIGHT_TILES * ns_game_levels_LEVEL_WIDTH_TILES;
    if (start + length > source.length) {
        throw new Error(`Level band ${definition.band} is outside ${definition.source}`);
    }
    return source.slice(start, start + length);
}
