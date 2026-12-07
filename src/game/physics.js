/**
 * Player physics recovered from PKANA.EXE.
 *
 * The DOS routine at file offset 0x46B9 uses these globals:
 *   0x09E6 / 0x09E8  player pixel position
 *   0x09EA / 0x09EC  horizontal / vertical velocity
 *   0x09EE / 0x09F0  player tile row / column  (pixel / 20)
 *   0x09F2 / 0x09F4  pixel remainder inside that tile
 *   0x0A16 / 0x0A17  mode speed / jump velocity
 *   0x0A08           duck flag
 *   0x0A12           jump lock (variable jump height)
 *
 * There are two distinct mode bytes in the original:
 *   0x09FE  gameplay mode, written as pickupType+1 by collect() (0x9E53) and
 *           by level header row 1 (0x34D8). Stats and every weapon branch use
 *           this byte: 0 default, 1 chainsaw, 2 tebi, 3 turtle, 4 agent, 5 buble.
 *   0x09FF  sprite-sheet index, written by the loader (0x34F3-0x354B):
 *           0 DEF, 1 TEBI, 2 TURTLE, 3 AGENT, 4 BUBLE. HUD/rendering use this.
 * The two are off by one for transformed modes. MODE_NUMBERS below is the
 * sheet index; MODE_GAMEPLAY_NUMBERS is the byte that indexes the behaviour.
 *
 * The five probes at the start of that routine are:
 *   below-right, below-left, right, current, right (duplicate probe).
 * The original accessed them through a level pointer biased by (-8, -145)
 * tiles, which is equivalent to indexing the level map directly as below.
 *
 * Intentional deviations: the original's ceiling branch at 0x4C17 skips all
 * horizontal handling, preserving vx but allowing diagonal jumps to phase
 * through upper corners. `stepPlayer` skips only acceleration/friction there,
 * keeping momentum on a flat roof hit while blocking solid tiles that are
 * mostly to Pekka's right (`right`, or `current` once xRem > 5) or left. It
 * also probes the row above before moving up: the original's current-row-only
 * probe let a jump in a one-tile teleporter pocket enter the ceiling, after
 * which the solid ceiling tile was misread as a left wall and pushed Pekka
 * through the right wall. The original `!belowRight` guard is retained for
 * current-row tiles so a block entered from the side is not treated as a
 * ceiling and dropped through the floor. A destination-tile clamp removes the
 * one-pixel jitter the original's post-move wall snap produces while holding
 * into a wall.
 */
/**
 * Timing recovered from PKANA.EXE:
 *  - INT 1Ch is hooked at file offset 0x129F8; its handler increments a byte
 *    counter in DS(0x166D):[0x186] once per BIOS tick.
 *  - The main loop at 0xD4DB waits for one tick via 0xBF3:0x4E7E (wait_until)
 *    and calls the frame routine 0xC216 twice per iteration.
 *  - Each frame routine calls the player update at 0x46B9 once.
 * So physics runs twice per ~18.2065 Hz BIOS tick, i.e. ~36.41 Hz.
 */
const BIOS_TICK_HZ = 1193182 / 65536;
const PHYSICS_STEPS_PER_TICK = 2;
const PHYSICS_HZ = BIOS_TICK_HZ * PHYSICS_STEPS_PER_TICK;
const PHYSICS_STEP_MS = 1000 / PHYSICS_HZ;
/**
 * Browser-only feel tuning: the binary rate felt slightly too fast, so the
 * simulation consumes real time at 90% speed. The recovered constants above
 * stay untouched; GAME_STEP_MS is the threshold used by the tests and is the
 * baseline the debug speed labels are measured against.
 */
const PHYSICS_SPEED_SCALE = 0.9;
const EFFECTIVE_PHYSICS_HZ = PHYSICS_HZ * PHYSICS_SPEED_SCALE;
const GAME_STEP_MS = PHYSICS_STEP_MS / PHYSICS_SPEED_SCALE;
/**
 * Debug speed labels are rebased so 1.0x is half the original browser pace,
 * which matches the pace of the game in DOSBox. 2.0x restores the old browser
 * default (GAME_STEP_MS). The recovered binary constants stay untouched.
 */
const GAME_SPEED_BASE = 0.5;
const MIN_GAME_SPEED = 0.25;
const MAX_GAME_SPEED = 8;
function clampGameSpeed(speed) {
    if (!Number.isFinite(speed))
        return 1;
    return Math.min(MAX_GAME_SPEED, Math.max(MIN_GAME_SPEED, speed));
}
function stepMsForSpeed(speed) {
    return GAME_STEP_MS / (clampGameSpeed(speed) * GAME_SPEED_BASE);
}
const ns_game_physics_TILE_SIZE = 20;
const ns_game_physics_LEVEL_WIDTH_TILES = 320;
/** Height of the full decoded .DAT image; each 40-row band is one level. */
const ns_game_physics_LEVEL_HEIGHT_TILES = 200;
const ns_game_physics_LEVEL_BAND_HEIGHT_TILES = 40;
const VIEW_WIDTH_TILES = 16;
const VIEW_HEIGHT_TILES = 10;
/**
 * Draw anchor recovered from PKANA.EXE. Spawn storage uses (markerCol-8,
 * markerRow-5), but the renderer samples one tile further right/down and draws
 * the player at screen tile (7,4). The net camera anchor is therefore 7/4.
 */
const CAMERA_ANCHOR_X_TILES = 7;
const CAMERA_ANCHOR_Y_TILES = 4;
/** Tile 0xF0 marks the player start in the tile-ID maps. */
const ns_game_physics_SPAWN_MARKER = 0xf0;
/** Local copies keep this module dependency-free for the data-URL tests. */
const ns_game_physics_OBJECT_MARKER_BASE = 0xd1;
/** From 0x4B0A-0x4B2C: releasing jump early clamps upward speed to -3. */
const JUMP_CUT_VELOCITY = -3;
const JUMP_CUT_THRESHOLD = -2;
/** From 0x42BE/0x4CFE: terminal fall speed is 8. */
const MAX_FALL_SPEED = 8;
/** From 0x4BC2: gravity is +1 per simulation frame. */
const GRAVITY = 1;
/** From 0x4C67/0x4CC3: acceleration and friction are both 1 per frame. */
const ACCELERATION = 1;
/** From 0x4B31/0x4BE8: tile IDs greater than 6 are solid. */
const SOLID_TILE_THRESHOLD = 6;
/** From 0x4BC9: fire/bounce tile with the flag at 0x0A1B enabled. */
const BOUNCE_TILE = 4;
/**
 * From 0x4BD6: the tile writes -5 to the signed damage countdown at 0x09F6.
 * The HUD transfer loop at 0x107C1 drains one energy point per step while the
 * countdown is negative, so standing on the tile hurts rather than bouncing.
 */
const BOUNCE_TIMER = 5;
/**
 * DS:0x09FC is a byte and the HUD energy bar is 0x4D columns wide. The
 * original `inc` can exceed a full bar because it does not clamp the byte;
 * the port stops at a full bar instead.
 */
const MAX_HEALTH = 0x4d;
/** From 0x42AB: the death sprite stops being drawn once 0x09D0 passes 0x5A. */
const DEATH_OFFSET_MAX = 0x5a;
/**
 * Stats selected by the gameplay mode byte DS:0x09FE. The routine at file
 * offset 0xA165 is a chain of compares/writes, not a flat table:
 *   0 -> 4,8,0x1e   1 -> 4,8,0x19   2 -> 5,9,0x05
 *   3 -> 2,8,0x0f   4 -> 4,8,0x00   5 -> 3,7,0x0a
 * The third byte was previously mistaken for health; 0x4E26 copies it into
 * DS:0x09FD when a throw finishes, so it is the per-mode weapon cooldown.
 * Energy lives at DS:0x09FC and starts at 10 (PKANA.EXE 0x3801).
 *
 * The port's `army` mode is not in the original EXE (no mode 6 stats, no army
 * string); it is a debug-only form that reuses buble's original stats.
 */
const MODE_STATS = {
    default: { speed: 4, jump: 8, weaponCooldown: 0x1e },
    tebi: { speed: 5, jump: 9, weaponCooldown: 0x05 },
    turtle: { speed: 2, jump: 8, weaponCooldown: 0x0f },
    agent: { speed: 4, jump: 8, weaponCooldown: 0x00 },
    buble: { speed: 3, jump: 7, weaponCooldown: 0x0a },
    army: { speed: 3, jump: 7, weaponCooldown: 0x0a },
};
/**
 * DS:0x09FF sprite-sheet index (0 DEF, 1 TEBI, 2 TURTLE, 3 AGENT, 4 BUBLE),
 * written by the loader at 0x34F3-0x354B. Use this only for art/HUD slots:
 * weapon and stats code must use MODE_GAMEPLAY_NUMBERS instead.
 */
const ns_game_physics_MODE_NUMBERS = {
    default: 0,
    tebi: 1,
    turtle: 2,
    agent: 3,
    buble: 4,
    army: 5,
};
/**
 * DS:0x09FE gameplay mode byte. collect() writes type+1 at 0x9E53 and the
 * level header writes row 1 directly at 0x34D8 (6 means "keep previous").
 * This is the byte indexed by the stats routine (0xA165) and by every weapon
 * branch (0x4493, 0x4DC0, 0x4F48, 0x51CE-0x52CE).
 *
 * The F8 chainsaw pickup writes 1 in the original and does enable throws;
 * the port models it as a weapon flag on default mode instead, so `default`
 * stays 0 here. `army` is port-only and reuses buble's behaviour.
 */
const MODE_GAMEPLAY_NUMBERS = {
    default: 0,
    tebi: 2,
    turtle: 3,
    agent: 4,
    buble: 5,
    army: 5,
};
/**
 * Browser-port override for the F8 chainsaw in default mode. The original
 * chainsaw byte (0x09FE = 1) has a 0x19-step cooldown and does throw; the port
 * shortens it to 8 steps so repeat throws stay responsive. Transformed modes
 * keep their own table values.
 */
const CHAINSAW_PICKUP_COOLDOWN = 8;
/** Original 0x09FE >= 1 gate plus the requested chainsaw-pickup override. */
function playerCanThrow(player) {
    return MODE_GAMEPLAY_NUMBERS[player.mode] >= 1 || player.weapon !== undefined;
}
function isSolid(tile) {
    // 0xFF is the out-of-bounds wall sentinel returned by getTile().
    if (tile === 0xff)
        return true;
    // Object markers are sprites/triggers, not collision geometry. The 0xFF
    // out-of-bounds sentinel was handled above and remains solid.
    if (tile >= ns_game_physics_OBJECT_MARKER_BASE)
        return false;
    return tile > SOLID_TILE_THRESHOLD;
}
/** Number of tile rows in a level buffer (40 for one stacked level band). */
function levelHeight(level) {
    return Math.floor(level.length / ns_game_physics_LEVEL_WIDTH_TILES);
}
/** Equivalent of the far call 0x112B:0x0060 for a direct level byte array. */
function getTile(level, col, row) {
    if (col < 0 || col >= ns_game_physics_LEVEL_WIDTH_TILES || row >= levelHeight(level))
        return 0xff;
    if (row < 0)
        return 0;
    return level[row * ns_game_physics_LEVEL_WIDTH_TILES + col] ?? 0;
}
function findSpawn(level) {
    const index = level.indexOf(ns_game_physics_SPAWN_MARKER);
    if (index < 0)
        return { col: CAMERA_ANCHOR_X_TILES, row: CAMERA_ANCHOR_Y_TILES };
    return { col: index % ns_game_physics_LEVEL_WIDTH_TILES, row: Math.floor(index / ns_game_physics_LEVEL_WIDTH_TILES) };
}
function syncTileCoords(player) {
    player.tileX = Math.trunc(player.x / ns_game_physics_TILE_SIZE);
    player.xRem = player.x - player.tileX * ns_game_physics_TILE_SIZE;
    player.tileY = Math.trunc(player.y / ns_game_physics_TILE_SIZE);
    player.yRem = player.y - player.tileY * ns_game_physics_TILE_SIZE;
}
function createPlayer(level, mode = 'default') {
    const spawn = findSpawn(level);
    // The original stored (markerCol-8)*20 / (markerRow-5)*20 because its
    // position was relative to the scrolling window. The browser keeps world
    // coordinates and derives the camera from the renderer's effective 7/4 anchor.
    const player = {
        x: spawn.col * ns_game_physics_TILE_SIZE,
        y: spawn.row * ns_game_physics_TILE_SIZE,
        vx: 0,
        vy: 0,
        tileX: spawn.col,
        tileY: spawn.row,
        xRem: 0,
        yRem: 0,
        grounded: false,
        ducking: false,
        facing: 1,
        jumpLock: false,
        mode,
        // PKANA.EXE 0x3801 initializes DS:[0x09FC] to 10 on level load.
        health: 10,
        hurtTimer: 0,
        // 0x3815 clears DS:[0x09FD] on level load; 0x0A18 is refreshed from the
        // mode table on the next frame (0xC2B1).
        weaponCooldown: 0,
        weaponCooldownValue: MODE_STATS[mode].weaponCooldown,
        onBounceTile: false,
        // PKANA.EXE 0x37FC initializes DS:[0xA1B] to 9 after every level load.
        bounceTilesEnabled: true,
        animationCounter: 0,
        throwing: false,
        throwTimer: 0,
        dying: false,
        deathByFire: false,
        deathTimer: 0,
        deathComplete: false,
        score: 0,
        // No weapon until a pickup is collected. Transformed modes still enable
        // throws through the original DS:0x09FE gate.
    };
    syncTileCoords(player);
    return player;
}
function ns_game_physics_clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}
function viewportOrigin(cameraX, cameraY) {
    const tileX = Math.floor(cameraX / ns_game_physics_TILE_SIZE);
    const tileY = Math.floor(cameraY / ns_game_physics_TILE_SIZE);
    return {
        tileX,
        tileY,
        offsetX: cameraX - tileX * ns_game_physics_TILE_SIZE,
        offsetY: cameraY - tileY * ns_game_physics_TILE_SIZE,
    };
}
/** Start the game-over sequence (0x10896: vy = -8, death flag, 0x9D0 = 0). */
function startPlayerDeath(player, deathByFire) {
    player.health = 0;
    player.dying = true;
    player.deathByFire = deathByFire;
    player.deathTimer = 0;
    player.deathComplete = false;
    player.vy = -8;
}
/**
 * 0x42AB replaces normal physics while 0xA05 is set. The sprite keeps its
 * horizontal velocity, falls under gravity, and 0x09D0 scrolls the death pose
 * down the screen until it is off the viewport.
 */
function stepDeath(player) {
    if (player.vy > MAX_FALL_SPEED)
        player.vy = MAX_FALL_SPEED;
    player.vy++;
    player.x += player.vx;
    player.y += player.vy;
    player.deathTimer += player.vy;
    syncTileCoords(player);
    if (player.deathTimer > DEATH_OFFSET_MAX)
        player.deathComplete = true;
}
/**
 * One fixed BIOS-tick-derived simulation step. Mirrors 0x46B9-0x4D38;
 * menu/audio side effects from that routine are intentionally omitted here.
 */
function stepPlayer(player, input, level, options = {}) {
    if (options.bounceTilesEnabled !== undefined) {
        player.bounceTilesEnabled = options.bounceTilesEnabled;
    }
    if (player.dying) {
        stepDeath(player);
        return;
    }
    syncTileCoords(player);
    const stats = MODE_STATS[player.mode];
    // 0xC2B1 refreshes DS:[0x0A16..0x0A18] from the mode table every frame. The
    // F8 chainsaw pickup in default mode is a port-only override, so it uses a
    // shorter reload instead of the table's 30-step default cooldown.
    player.weaponCooldownValue =
        player.mode === 'default' && player.weapon === 'chainsaw'
            ? CHAINSAW_PICKUP_COOLDOWN
            : stats.weaponCooldown;
    const current = getTile(level, player.tileX, player.tileY);
    const right = getTile(level, player.tileX + 1, player.tileY);
    const left = getTile(level, player.tileX - 1, player.tileY);
    const above = getTile(level, player.tileX, player.tileY - 1);
    const aboveRight = getTile(level, player.tileX + 1, player.tileY - 1);
    const belowLeft = getTile(level, player.tileX, player.tileY + 1);
    const belowRight = getTile(level, player.tileX + 1, player.tileY + 1);
    // DS:0xA07 is set only while tile 4 is under the player; it selects the
    // fire-death pose even if some other hazard lands the final blow.
    const onFireTile = current === BOUNCE_TILE && player.bounceTilesEnabled;
    player.ducking = false;
    player.deathByFire = onFireTile;
    if (player.hurtTimer > 0) {
        // 0x107C8-0x107CC: a positive countdown (armed by a medikit) restores one
        // energy point per step.
        player.hurtTimer--;
        player.health = Math.min(player.health + 1, MAX_HEALTH);
    }
    else if (player.hurtTimer < 0) {
        // 0x107C1-0x107DE: a negative countdown drains one energy point per step.
        player.hurtTimer++;
        player.health--;
        options.onDamage?.();
        if (player.health <= 0) {
            startPlayerDeath(player, onFireTile);
            return;
        }
    }
    // 0x4DC0-0x4DE1: the original accepts Ctrl only in a transformed mode
    // (0x09FE >= 1) and while the 0x09FD cooldown is zero. The browser port also
    // accepts it after the F8 chainsaw pickup, per the requested inventory
    // override. The same frame sets 0x0A06 and restarts the 0x09D0 throw timer;
    // advancePlayerAnimation() clears the flag and reloads the cooldown from
    // 0x0A18 when the pose finishes.
    // A function input is consumed once per physics step, even when the throw is
    // rejected by the mode/cooldown gate, so a stale press cannot fire later.
    const weaponPressed = typeof input.weapon === 'function' ? input.weapon() : input.weapon;
    if (weaponPressed &&
        playerCanThrow(player) &&
        player.weaponCooldown === 0 &&
        !player.throwing) {
        player.throwing = true;
        player.throwTimer = 0;
        options.onWeaponStart?.();
    }
    else if (player.weaponCooldown > 0) {
        player.weaponCooldown--;
    }
    // 0x4B0A: early jump release immediately shortens an upward jump.
    if (!input.jump && !player.jumpLock && player.vy < JUMP_CUT_THRESHOLD) {
        player.vy = JUMP_CUT_VELOCITY;
        player.jumpLock = true;
    }
    // 0x4B31: land when the tile under either foot is solid and there is
    // headroom. The 5-pixel bias is present in the original branch.
    const landedOnRight = isSolid(belowRight) && !isSolid(right) && player.xRem > 5;
    const landedOnLeft = isSolid(belowLeft) && !isSolid(current);
    const landed = landedOnRight || landedOnLeft;
    if (landed) {
        player.vy = 0;
        player.y = player.tileY * ns_game_physics_TILE_SIZE;
        player.grounded = true;
        // 0x4B6B: the original jumps only when the lock is *set*. A grounded
        // frame with jump released arms it; pressing jump consumes the lock.
        if (input.jump && player.jumpLock) {
            player.vy = -stats.jump;
            player.jumpLock = false;
            options.onJump?.();
        }
        else if (!input.jump) {
            player.jumpLock = true;
        }
        if (input.duck)
            player.ducking = true;
    }
    else {
        // 0x4BC2: gravity, with the clamp from 0x42BE applied before adding.
        if (player.vy > MAX_FALL_SPEED)
            player.vy = MAX_FALL_SPEED;
        player.vy += GRAVITY;
        player.grounded = false;
    }
    // 0x4BC9-0x4BE1: tile 4 refreshes the negative damage countdown and sets
    // the fire flag. It does not launch the player upward; the damage is applied
    // by the HUD countdown above on each subsequent step.
    player.onBounceTile = onFireTile;
    if (onFireTile && player.hurtTimer > -BOUNCE_TIMER) {
        player.hurtTimer = -BOUNCE_TIMER;
    }
    // 0x4BE8: moving up into the tile that overlaps the player's top. This runs
    // after the landing/jump branch in the original, so a jump from a tile that
    // is also a ceiling can be cancelled immediately.
    //
    // Deliberate deviation for the one-tile teleporter pockets: the binary only
    // probes the current row, so a jump from `x=640,y=140` at E1LEV1 band 4
    // (32,7) entered the ceiling unchecked when the floor continued under the
    // right wall. Look at the row above before moving up and catch the ceiling
    // there. The original `!belowRight` guard is kept for tiles in the current
    // row: dropping it made a wall tile entered from the side look like a
    // ceiling and snapped Pekka down through the floor.
    const ceilingAbove = isSolid(above) || (player.xRem > 5 && isSolid(aboveRight));
    const ceilingHere = (isSolid(current) || (isSolid(right) && player.xRem > 5)) &&
        !isSolid(belowRight);
    const hitCeiling = player.vy < 0 && (ceilingAbove || ceilingHere);
    if (hitCeiling) {
        player.vy = 0;
        // A tile in the current row must be exited downwards. A tile in the row
        // above is caught before entry, so staying at the row boundary is enough.
        player.y = ceilingHere
            ? (player.tileY + 1) * ns_game_physics_TILE_SIZE
            : player.tileY * ns_game_physics_TILE_SIZE;
        player.grounded = false;
    }
    if (hitCeiling) {
        // Deliberate deviation from 0x4C17. The original jumps straight to the
        // position update here, which preserves vx but lets a diagonal jump slide
        // around a solid upper corner. Keep momentum on a flat roof hit by skipping
        // input acceleration/friction, but treat a tile that is mostly to Pekka's
        // right (`right`, or `current` once xRem > 5) as a side wall. The normal
        // left-wall branch must NOT run: a solid `current` tile here can be the
        // ceiling itself, and snapping to its right edge teleports Pekka through
        // the wall (visible in level 5's teleporter pockets).
        const ceilingRightCorner = isSolid(right) || (isSolid(current) && player.xRem > 5);
        if (ceilingRightCorner && player.vx > 0) {
            player.vx = 0;
            player.x = player.tileX * ns_game_physics_TILE_SIZE;
        }
        // Symmetric upper-left corner guard. `left` is a genuine side tile, so
        // snapping to its right edge stops Pekka without ever using the ceiling
        // tile for a wall resolution.
        if (isSolid(left) && player.vx < 0) {
            player.vx = 0;
            player.x = player.tileX * ns_game_physics_TILE_SIZE;
        }
    }
    else {
        // 0x4C1A: left wall. The original probes the current tile and snaps to
        // the tile's right edge when moving left.
        if (isSolid(current) && player.vx <= 0) {
            player.vx = 0;
            player.x = (player.tileX + 1) * ns_game_physics_TILE_SIZE;
        }
        else {
            if (input.left && !player.ducking) {
                player.vx -= ACCELERATION;
            }
            else if (player.vx < 0) {
                player.vx += ACCELERATION;
            }
        }
        // 0x4C78: the original still probes the right tile after a left-wall snap.
        if (isSolid(right) && player.vx > 0) {
            player.vx = 0;
            player.x = player.tileX * ns_game_physics_TILE_SIZE;
        }
        else {
            if (input.right && !player.ducking) {
                player.vx += ACCELERATION;
            }
            else if (player.vx > 0) {
                player.vx -= ACCELERATION;
            }
        }
    }
    player.vx = ns_game_physics_clamp(player.vx, -stats.speed, stats.speed);
    if (player.vy > MAX_FALL_SPEED)
        player.vy = MAX_FALL_SPEED;
    if (player.vx < 0)
        player.facing = 0;
    else if (player.vx > 0)
        player.facing = 1;
    // The original only notices a wall after the player's leading edge has
    // entered it, so holding left next to a wall alternates between x=edge and
    // x=edge-1 every step. Clamp against the destination tile before moving:
    // Pekka is 20 px wide, so the left edge is `x` and the right edge is
    // `x + TILE_SIZE - 1`. This keeps wall contact visually still without
    // changing the resolved collision results above.
    if (player.vx < 0) {
        const leftEdgeTile = Math.floor((player.x + player.vx) / ns_game_physics_TILE_SIZE);
        if (isSolid(getTile(level, leftEdgeTile, player.tileY))) {
            player.x = (leftEdgeTile + 1) * ns_game_physics_TILE_SIZE;
            player.vx = 0;
        }
    }
    else if (player.vx > 0) {
        const rightEdgeTile = Math.floor((player.x + player.vx + ns_game_physics_TILE_SIZE - 1) / ns_game_physics_TILE_SIZE);
        if (isSolid(getTile(level, rightEdgeTile, player.tileY))) {
            player.x = rightEdgeTile * ns_game_physics_TILE_SIZE - ns_game_physics_TILE_SIZE;
            player.vx = 0;
        }
    }
    player.x += player.vx;
    player.y += player.vy;
    syncTileCoords(player);
}
/** Camera position in pixels, using the renderer's effective 7/4 tile anchor. */
function cameraForPlayer(player, heightTiles = ns_game_physics_LEVEL_HEIGHT_TILES) {
    const maxX = (ns_game_physics_LEVEL_WIDTH_TILES - VIEW_WIDTH_TILES) * ns_game_physics_TILE_SIZE;
    const maxY = (heightTiles - VIEW_HEIGHT_TILES) * ns_game_physics_TILE_SIZE;
    return {
        x: ns_game_physics_clamp(player.x - CAMERA_ANCHOR_X_TILES * ns_game_physics_TILE_SIZE, 0, maxX),
        y: ns_game_physics_clamp(player.y - CAMERA_ANCHOR_Y_TILES * ns_game_physics_TILE_SIZE, 0, maxY),
    };
}
