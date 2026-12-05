/**
 * Player weapon projectiles recovered from PKANA.EXE.
 *
 * Spawn: 0x43DB-0x4539 fills an 11-slot table at DS:0x1CB8 (11 bytes/slot).
 * Fields are x (+0), y (+2), vx (+4), yOffset (+6), frame (+8), age (+9),
 * active (+0xA). Movement/draw: 0x4EFF-0x5445. The four draw orientations are
 * frame 15 of the active mode's .PLA sheet, copied to work rows 0x28/0x3C and
 * flipped:
 * frame 0 normal, 1 vertical flip, 2 both, 3 horizontal flip. Mode 0 has no
 * original gravity branch because Pekka cannot normally throw; the browser's
 * chainsaw-pickup override uses acceleration-only gravity (+1 per step) with
 * no tile collision, matching the observed weapon behaviour.
 */
const PROJECTILE_SLOTS = 11;
const PROJECTILE_STRIDE = 11;
const WEAPON_SPRITE_FRAME = 15;
const PROJECTILE_FRAME_DIVISOR = 5;
const PROJECTILE_AGE_WRAP = 0x12;
const PROJECTILE_MAX_X_AHEAD = 0xb4;
const PROJECTILE_MAX_X_BEHIND = -0xa0;
const PROJECTILE_MAX_Y_BELOW = 0x78;
function createProjectiles() {
    return Array.from({ length: PROJECTILE_SLOTS }, () => ({
        x: 0,
        y: 0,
        vx: 0,
        yOffset: 0,
        frame: 0,
        age: 0,
        active: false,
    }));
}
function randomBelow(bound) {
    return Math.floor(Math.random() * bound);
}
/** PKANA.EXE 0x43DB: one slot is claimed at the start of a throw. */
function spawnProjectile(projectiles, player) {
    const slot = projectiles.find((projectile) => !projectile.active);
    if (!slot)
        return false;
    slot.active = true;
    slot.x = player.x;
    slot.y = player.y;
    slot.frame = 0;
    slot.age = 0;
    if (ns_game_physics_MODE_NUMBERS[player.mode] === 4) {
        // Buble mode throws in the facing direction with a random speed 30..69.
        const speed = randomBelow(40) + 30;
        slot.vx = player.facing === 0 ? -speed : speed;
        slot.yOffset = 0;
    }
    else {
        slot.vx = player.vx + (player.facing === 0 ? -3 : 3);
        // 0x4513-0x4534: the weapon starts eight pixels above Pekka except in
        // buble mode, where the bubble starts at the player's own row.
        slot.yOffset = ns_game_physics_MODE_NUMBERS[player.mode] < 4 ? -8 : 0;
    }
    return true;
}
/**
 * Draw orientation from the source-coordinate arithmetic at 0x4F97-0x5198.
 * The frame is age/5, except buble mode which holds frame 0.
 */
function projectileDrawInfo(projectile, mode) {
    const frame = ns_game_physics_MODE_NUMBERS[mode] === 4 ? 0 : projectile.frame;
    return {
        frame,
        flipX: frame === 2 || frame === 3,
        flipY: frame === 1 || frame === 2,
    };
}
/** Agent-mode bounce from PKANA.EXE 0x51F6-0x526A; not used by the chainsaw. */
function gravityBounce(projectile, level) {
    const col = Math.floor(projectile.x / ns_game_physics_TILE_SIZE);
    const row = Math.floor(projectile.y / ns_game_physics_TILE_SIZE);
    const lower = getTile(level, col, row + 1);
    const upper = getTile(level, col, row);
    if (!isSolid(lower) && !isSolid(upper))
        projectile.yOffset++;
    else
        projectile.yOffset = -5;
}
/**
 * One simulation step. Enemy hits use the 15-pixel box test at 0x52CE-0x534B;
 * the original marks the enemy dying and leaves the projectile alive.
 */
function stepProjectiles(projectiles, player, objects, level, onEnemyHit = () => { }) {
    const modeNumber = ns_game_physics_MODE_NUMBERS[player.mode];
    for (const projectile of projectiles) {
        if (!projectile.active)
            continue;
        // 0x4F2C-0x4F70: age wraps after 0x12; frame is age/5.
        projectile.age = projectile.age > PROJECTILE_AGE_WRAP ? 0 : projectile.age + 1;
        projectile.frame =
            modeNumber === 4 ? 0 : Math.floor(projectile.age / PROJECTILE_FRAME_DIVISOR);
        projectile.x += projectile.vx;
        projectile.y += projectile.yOffset;
        switch (modeNumber) {
            case 1:
                projectile.yOffset++;
                break;
            case 2:
                projectile.yOffset += 2;
                break;
            case 3:
                gravityBounce(projectile, level);
                break;
            case 4:
                projectile.yOffset = 0;
                break;
            case 5:
                projectile.yOffset = 20 - randomBelow(40);
                if (Math.abs(projectile.x - player.x) > 100)
                    projectile.active = false;
                break;
            default:
                // The original never throws in mode 0, so 0x51CE-0x52CE has no explicit
                // gravity branch for it. The chainsaw-pickup override lets default-mode
                // Pekka throw: use the same acceleration-only +1 update as tebi mode,
                // without sampling tiles, so the chainsaw passes through geometry.
                projectile.yOffset++;
                break;
        }
        if (!projectile.active)
            continue;
        for (const object of objects) {
            if (!object.alive || object.dying || object.behavior !== 'enemy')
                continue;
            // 0x52CE-0x534B uses strict bounds: -15 < delta < 15.
            const dx = object.x - projectile.x;
            const dy = object.y - projectile.y;
            if (dx > -15 && dx < 15 && dy > -15 && dy < 15) {
                onEnemyHit(object, projectile);
            }
        }
        const dx = projectile.x - player.x;
        const dy = projectile.y - player.y;
        if (dy > PROJECTILE_MAX_Y_BELOW ||
            dx > PROJECTILE_MAX_X_AHEAD ||
            dx < PROJECTILE_MAX_X_BEHIND) {
            projectile.active = false;
        }
    }
}
