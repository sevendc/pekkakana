const EXIT_REQUIREMENTS = {
    0xd3: 'direct',
    0xdf: 'direct',
    0xde: 'ctrl',
    0xd2: 'boss',
};
function exitRequirementFor(marker) {
    return EXIT_REQUIREMENTS[marker] ?? null;
}
/** True when an event marker should finish the level for this player step. */
function isLevelExit(object, gate) {
    if (object.kind !== 'event')
        return false;
    const requirement = exitRequirementFor(object.marker);
    if (!requirement)
        return false;
    if (requirement === 'direct')
        return true;
    if (!gate.ctrlHeld)
        return false;
    return requirement === 'ctrl' || !gate.bossAlive;
}
/**
 * Some shipped bands have no exit marker. Reaching the last 12 tile columns
 * still counts as finishing so the transition can be reached in every level.
 */
function reachedLevelEnd(playerX, levelWidthTiles, tileSize) {
    return playerX >= (levelWidthTiles - 12) * tileSize;
}
