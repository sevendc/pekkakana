/**
 * Save-game slots backed by the browser's localStorage.
 *
 * The DOS original keeps one 50-byte `GAMES.SAV` file. Its writer at
 * `0xDA37-0xDA4B` copies 50 bytes from DS:0x2872, and the table written at
 * `0x11B25-0x11BA0` uses a 10-byte stride, so the file is five 10-byte slots.
 * Slot records hold the level/state bytes, the gameplay mode byte (DS:0x09FE)
 * and a 32-bit score — notably not the player's pixel position.
 *
 * This port keeps five slots too, but stores a small JSON record per slot so
 * level ids and mode names stay readable. A slot restores the level, score,
 * health, form and weapon; Pekka restarts at the level's spawn point, matching
 * the original's level-only granularity.
 */
const SAVE_SLOTS = 5;
const SAVE_VERSION = 1;
const SAVE_KEY = 'pekka-kana-web.saves.v1';
const VALID_MODES = [
    'default', 'tebi', 'turtle', 'agent', 'buble', 'army',
];
const VALID_WEAPONS = [null, 'egg', 'chainsaw'];
/** In-memory stand-in for browsers that block localStorage (e.g. file://). */
const fallback = new Map();
function defaultStorage() {
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.getItem(SAVE_KEY);
            return localStorage;
        }
    }
    catch {
        // Private mode or a file:// origin with storage disabled.
    }
    return {
        getItem: (key) => fallback.get(key) ?? null,
        setItem: (key, value) => { fallback.set(key, value); },
    };
}
function isValidSlotIndex(index) {
    return Number.isInteger(index) && index >= 0 && index < SAVE_SLOTS;
}
/** Validate untrusted JSON read back from localStorage. */
function isValidSaveSlot(value) {
    if (value === null || typeof value !== 'object')
        return false;
    const slot = value;
    return slot.version === SAVE_VERSION
        && typeof slot.levelId === 'string' && slot.levelId.length > 0
        && typeof slot.score === 'number' && Number.isFinite(slot.score) && slot.score >= 0
        && typeof slot.health === 'number' && Number.isFinite(slot.health) && slot.health >= 0
        && typeof slot.savedAt === 'string'
        && typeof slot.mode === 'string' && VALID_MODES.includes(slot.mode)
        && VALID_WEAPONS.includes(slot.weapon);
}
function isValidSaveInput(value) {
    if (value === null || typeof value !== 'object')
        return false;
    const slot = value;
    return typeof slot.levelId === 'string' && slot.levelId.length > 0
        && typeof slot.score === 'number' && Number.isFinite(slot.score) && slot.score >= 0
        && typeof slot.health === 'number' && Number.isFinite(slot.health) && slot.health >= 0
        && typeof slot.mode === 'string' && VALID_MODES.includes(slot.mode)
        && VALID_WEAPONS.includes(slot.weapon);
}
function emptySlots() {
    return Array.from({ length: SAVE_SLOTS }, () => null);
}
/** Read all five slots; corrupt or foreign data is treated as empty. */
function readSlots(storage = defaultStorage()) {
    const slots = emptySlots();
    let raw;
    try {
        raw = storage.getItem(SAVE_KEY);
    }
    catch {
        return slots;
    }
    if (!raw)
        return slots;
    let parsed;
    try {
        parsed = JSON.parse(raw);
    }
    catch {
        return slots;
    }
    if (!Array.isArray(parsed))
        return slots;
    for (let i = 0; i < SAVE_SLOTS; i++) {
        const candidate = parsed[i];
        if (isValidSaveSlot(candidate))
            slots[i] = { ...candidate };
    }
    return slots;
}
function readSlot(index, storage = defaultStorage()) {
    return isValidSlotIndex(index) ? readSlots(storage)[index] : null;
}
/** Write one slot, preserving the other four. Returns false on invalid input. */
function writeSlot(index, input, storage = defaultStorage()) {
    if (!isValidSlotIndex(index) || !isValidSaveInput(input))
        return false;
    const slots = readSlots(storage);
    slots[index] = {
        version: SAVE_VERSION,
        savedAt: new Date().toISOString(),
        levelId: input.levelId,
        score: Math.floor(input.score),
        health: Math.floor(input.health),
        mode: input.mode,
        weapon: input.weapon,
    };
    try {
        storage.setItem(SAVE_KEY, JSON.stringify(slots));
        return true;
    }
    catch {
        return false;
    }
}
function clearSlot(index, storage = defaultStorage()) {
    if (!isValidSlotIndex(index))
        return false;
    const slots = readSlots(storage);
    slots[index] = null;
    try {
        storage.setItem(SAVE_KEY, JSON.stringify(slots));
        return true;
    }
    catch {
        return false;
    }
}
