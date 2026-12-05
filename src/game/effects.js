/**
 * Generic screen effects recovered from PKANA.EXE.
 *
 * The allocator at 0xDDFF owns 21 slots at DS:0x1D32 (stride 5: X, Y, age,
 * active). The updater/draw routine at 0xF013-0xF11E draws only active slots,
 * selects a frame with `age / 2`, and clears a slot after its age reaches 9.
 * Pickups call the allocator at 0xA06D with the collected object's coordinates;
 * projectile impacts (0x536E) and active event types 0..6 / 0x12 (0x54F9, which
 * includes the D8-DD teleporter pairs) use the same pool.
 */
/** The allocator scans indices 0..0x14 (PKANA.EXE 0xDE3A). */
const EFFECT_SLOTS = 21;
/** An effect is drawn through age 9 and cleared on the following step (0xF04E). */
const EFFECT_MAX_AGE = 9;
const EFFECT_FRAME_COUNT = 5;
const EFFECT_SIZE = 14;
const EFFECT_FRAME_STRIDE = EFFECT_SIZE;
/** Work-buffer X 0x54; work-buffer Y 0x7E maps to the ENEMYS file bands below. */
const EFFECT_SOURCE_X = 0x54;
const EFFECT_SOURCE_Y = [0x42, 0xa6];
function createEffects() {
    return Array.from({ length: EFFECT_SLOTS }, () => ({
        x: 0,
        y: 0,
        age: 0,
        active: false,
    }));
}
/** Far call 0xBF3:0x061F: claim the first free slot, or fail when all are used. */
function spawnEffect(effects, x, y) {
    for (const effect of effects) {
        if (effect.active)
            continue;
        effect.x = x;
        effect.y = y;
        effect.age = 0;
        effect.active = true;
        return true;
    }
    return false;
}
/**
 * Advance existing effects once per simulation step. Call this before moving
 * the player: an effect spawned during this step must still draw at age 0,
 * just as the original spawns it inside 0x9A5B before calling 0xF013.
 */
function stepEffects(effects) {
    for (const effect of effects) {
        if (!effect.active)
            continue;
        effect.age++;
        // The original clears at age == 9 *after* drawing frame 4, so the final
        // frame stays visible for one step. Clearing at age > 9 preserves that.
        if (effect.age > EFFECT_MAX_AGE)
            effect.active = false;
    }
}
function effectDrawInfo(effect, variant = 0) {
    if (!effect.active || effect.age > EFFECT_MAX_AGE)
        return null;
    const frame = Math.floor(effect.age / 2);
    if (frame >= EFFECT_FRAME_COUNT)
        return null;
    return {
        sourceX: EFFECT_SOURCE_X + frame * EFFECT_FRAME_STRIDE,
        sourceY: EFFECT_SOURCE_Y[variant === 1 ? 1 : 0],
        width: EFFECT_SIZE,
        height: EFFECT_SIZE,
    };
}
