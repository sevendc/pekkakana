/**
 * Player animation selection recovered from PKANA.EXE 0x4D39-0x4EF0.
 *
 * The original routine keeps a byte counter at DS:[0x9FA]. It is incremented
 * once per frame routine (0xC266) and wraps after 0x12. Dividing that counter
 * by five selects the walking phase; phase 3 is replaced with frame 1. State
 * flags then override the pose in this order: idle, duck, jump, fall, throw.
 * Death poses (frames 7 and 8) are selected by the game-over code, not by this
 * routine, but are included here so callers can render them explicitly.
 *
 * Frame numbers below are zero-based offsets shared by every mode's 16-frame
 * .PLA sheet (16 frames of 20x20):
 *   0-2   walk right (walk left is the same frame mirrored)
 *   3     jump up
 *   4-5   alternate while falling
 *   6     duck
 *   7     dying
 *   8     dying from fire
 *   9-11  throwing a weapon
 *   15    chainsaw/weapon sprite (drawn separately by the original)
 */
const ANIMATION_COUNTER_MAX = 0x12;
const THROW_TIMER_MAX = 6;
/** Mirrors the counter updates in the original animation routine. */
function advancePlayerAnimation(player) {
    player.animationCounter =
        player.animationCounter > ANIMATION_COUNTER_MAX ? 0 : player.animationCounter + 1;
    if (player.throwing) {
        const timer = player.throwTimer ?? 0;
        if (timer > THROW_TIMER_MAX) {
            // 0x4E0F-0x4E29: the timer increments through 6, then the next frame
            // clears 0xA06, resets 0x9D0, and reloads 0x09FD from 0x0A18.
            player.throwTimer = 0;
            player.throwing = false;
            player.weaponCooldown = player.weaponCooldownValue ?? 0;
        }
        else {
            player.throwTimer = timer + 1;
        }
    }
}
function selectPlayerFrame(player) {
    if (player.dying)
        return player.deathByFire ? 8 : 7;
    const phase = Math.floor(player.animationCounter / 5);
    let frame = phase === 3 ? 1 : phase;
    if (player.vx === 0)
        frame = 1; // DS:[0xA19] is forced to 1 when vx is zero.
    if (player.ducking)
        frame = 6;
    if (player.vy < 0)
        frame = 3;
    if (player.vy > 0)
        frame = Math.floor(player.animationCounter / 2) % 2 === 0 ? 4 : 5;
    if (player.throwing && player.throwTimer !== undefined) {
        frame = 9 + Math.min(2, Math.floor(player.throwTimer / 3));
    }
    return frame;
}
