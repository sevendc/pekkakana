/**
 * Teleporter event pairs recovered from PKANA.EXE.
 *
 * The event allocator at 0xDD5E-0xDDFC stores X/Y/type/active for markers
 * 0xD8-0xE7. The update routine at 0x5446-0x5A3E gives marker types 0..5
 * partner scans: when Ctrl is held and Pekka is within +/-14 pixels, it writes
 * the partner event's coordinates into DS:0x09E6/0x09E8, sets the weapon
 * cooldown DS:0x09FD to 1, the pose timer DS:0x09D0 to 6, and the re-trigger
 * guard DS:0x0A20 to 20. The runtime is symmetric, so both members of each
 * pair are usable; the binary cannot say which one the editor called "portal".
 */
/** DS:0x0A20, set to 0x14 after a successful teleport (0x56D6/0x5955). */
const PORTAL_COOLDOWN = 0x14;
/** 0x550A-0x5569 accept both signed deltas from -14 through 14. */
const PORTAL_PROXIMITY = 14;
/** DS:0x09FD after a teleport (0x5687). */
const PORTAL_WEAPON_COOLDOWN = 1;
/** DS:0x09D0 after a teleport (0x568C). */
const PORTAL_THROW_TIMER = 6;
/** Adjacent marker IDs are paired by the dedicated partner scans at 0x5679+. */
const PORTAL_MARKER_PAIRS = [
    [0xd8, 0xd9],
    [0xda, 0xdb],
    [0xdc, 0xdd],
];
const PARTNER_BY_MARKER = Object.freeze(Object.fromEntries(PORTAL_MARKER_PAIRS.flatMap(([first, second]) => [
    [first, second],
    [second, first],
])));
function isPortalMarker(marker) {
    return PARTNER_BY_MARKER[marker] !== undefined;
}
function portalPartnerMarker(marker) {
    return PARTNER_BY_MARKER[marker] ?? null;
}
/**
 * The original scans event slots 0..0x63 for the matching type. The port keeps
 * that array order and ignores dead slots; no destination level is stored.
 */
function findPortalPartner(objects, portal) {
    const partnerMarker = portalPartnerMarker(portal.marker);
    if (partnerMarker === null)
        return null;
    return (objects.find((object) => object !== portal &&
        object.alive &&
        object.marker === partnerMarker &&
        object.kind === 'event') ?? null);
}
/** Mirror 0x550A-0x5569: both coordinate deltas must be within +/-14. */
function playerNearPortal(player, portal) {
    return (Math.abs(player.x - portal.x) <= PORTAL_PROXIMITY &&
        Math.abs(player.y - portal.y) <= PORTAL_PROXIMITY);
}
/**
 * Accepted teleport writes: partner X/Y -> player X/Y, then the cooldown/pose
 * bytes. It does not set the level-exit flag or spawn a projectile.
 */
function teleportThroughPortal(player, portal, objects) {
    if (player.dying || !isPortalMarker(portal.marker))
        return false;
    const partner = findPortalPartner(objects, portal);
    if (!partner)
        return false;
    player.x = partner.x;
    player.y = partner.y;
    // The binary writes only 0x09E6/0x09E8 here; momentum is not cleared.
    syncTileCoords(player);
    player.weaponCooldown = PORTAL_WEAPON_COOLDOWN;
    player.throwing = true;
    player.throwTimer = PORTAL_THROW_TIMER;
    return true;
}
