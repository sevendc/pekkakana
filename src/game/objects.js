/**
 * Dynamic level objects recovered from PKANA.EXE 0x4128-0x42AA.
 *
 * The level loader clears every byte >= 0xD1 to tile 0 and spawns a live
 * entity instead. Marker ranges select small objects, large enemies, or
 * invisible event triggers. ENEMYS.DAT sprites are addressed by pixel origin
 * plus a pixel frame offset, not by 20x20 tile index.
 */
const ns_game_objects_OBJECT_MARKER_BASE = 0xd1;
const ns_game_objects_SPAWN_MARKER = 0xf0;
const ns_game_objects_TILE_SIZE = 20;
/**
 * The original advances a 0..359 angle once per object draw call and adds
 * 3*sin(angle*10 degrees) to the small-object destination Y (0x9A69).
 * It is passed in so static frame-window tests can keep the angle at zero.
 */
const SMALL_OBJECT_BOB = 0;
/**
 * Types 8-11 are drawn as 14x11 windows at 0x78. Their egg animation stride is
 * a separate 15 pixels (0x9CD9), so it must not be derived from draw width.
 */
const SMALL_ITEM_FRAME_STRIDE = 15;
function smallObjectBob(angle) {
    return Math.round(3 * Math.sin((((angle % 360) + 360) % 360) * 10 * Math.PI / 180));
}
/** Pixel source window and destination bias recovered from 0x9881 and 0x9A5B. */
function objectDrawInfo(object, bob = SMALL_OBJECT_BOB) {
    if (!object.sprite)
        return null;
    if (object.kind === 'large') {
        return {
            sourceX: object.sprite.x + object.frameOffset,
            sourceY: object.sprite.y,
            width: object.sprite.width,
            height: object.sprite.height,
            // 0x987E sends DS:0x10FC == 0 to the mirrored loop (0x9913), whose
            // counters run 1..20 and therefore shift the destination +1. Nonzero
            // direction uses the normal loop at 0x9881. The boss loop at 0x8DA5
            // follows the same rule.
            destXOffset: object.direction === 0 ? 1 : 0,
            // The 40x40 boss is drawn 0x14 pixels higher than ordinary enemies.
            destYOffset: object.type === 8 && object.sprite.height === 40 ? -20 : 0,
            // Direction 0 decrements X and is the mirrored draw path; direction 1
            // increments X and is the non-mirrored path.
            mirrored: object.direction === 0,
        };
    }
    const smallOffset = object.type >= 0 && object.type <= 5 || object.type >= 8
        ? { destXOffset: 3, destYOffset: 2 + bob }
        : { destXOffset: 0, destYOffset: 0 };
    return {
        sourceX: object.sprite.x + object.frameOffset,
        sourceY: object.sprite.y,
        width: object.sprite.width,
        height: object.sprite.height,
        ...smallOffset,
        mirrored: false,
    };
}
/**
 * Small-object X bases from PKANA.EXE 0x9ADD-0x9B5E and Y bases from 0x9C33/
 * 0x9CEB/0x9D0A, converted from the EXE work buffer to ENEMYS.DAT file rows.
 *
 * The draw loops use work-buffer Y 0x7E for types 0-5 and 0x78 for types 6-11.
 * The ENEMYS loader (0x36BC-0x3720) copies one 80-row band to work-buffer row
 * 0x3C, so fileY = gameY - 0x3C for variant 0 (file rows 0x00-0x4F) and
 * fileY = gameY + 0x28 for variant 1 (file rows 0x64-0xB3):
 *   variant 0: types 0-5 at 0x42, types 6-11 at 0x3C
 *   variant 1: types 0-5 at 0xA6, types 6-11 at 0xA0
 * The 0xA0 apple is therefore the variant-1 duplicate; E1LEV1 (variant 0)
 * draws it from 0x3C.
 *
 * The identity after each entry is best-effort: score/effect tables in
 * `collect()` and the EXE's message strings are authoritative for bonuses,
 * while scenery and enemy shapes come from ASCII inspection of ENEMYS.DAT.
 * See `docs/object-markers.md` for the evidence and confidence notes.
 */
const SMALL_SPRITES = [
    {
        0: { x: 0x00, y: 0x42, width: 14, height: 14 }, // F8: chainsaw pickup (+125 and browser-port weapon override)
        1: { x: 0x0e, y: 0x42, width: 14, height: 14 }, // F9: tebi transformation bonus (+254)
        2: { x: 0x1c, y: 0x42, width: 14, height: 14 }, // FA: turtle transformation bonus (+203)
        3: { x: 0x2a, y: 0x42, width: 14, height: 14 }, // FB: FBI-agent transformation bonus (+221)
        4: { x: 0x38, y: 0x42, width: 14, height: 14 }, // FC: buble transformation bonus (+232)
        5: { x: 0x46, y: 0x42, width: 14, height: 14 }, // FD: medikit (+25, damage countdown = +10)
        6: { x: 0x12c, y: 0x3c, width: 20, height: 20 }, // FE: draw-only scenery (20x20)
        7: { x: 0x117, y: 0x3c, width: 20, height: 20 }, // FF: draw-only scenery (20x20)
        8: { x: 0x9a, y: 0x3c, width: 14, height: 11 }, // D4: egg bonus (random score; 15px egg-frame stride)
        9: { x: 0xe6, y: 0x3c, width: 14, height: 11 }, // D5: apple bonus (+25)
        10: { x: 0xf4, y: 0x3c, width: 14, height: 11 }, // D6: banana bonus (+100)
        11: { x: 0x103, y: 0x3c, width: 14, height: 11 }, // D7: candy-bar bonus (EXE says 500; runtime rolls up to 500)
    },
    {
        0: { x: 0x00, y: 0xa6, width: 14, height: 14 }, // F8: chainsaw pickup (+125 and browser-port weapon override)
        1: { x: 0x0e, y: 0xa6, width: 14, height: 14 }, // F9: tebi transformation bonus (+254)
        2: { x: 0x1c, y: 0xa6, width: 14, height: 14 }, // FA: turtle transformation bonus (+203)
        3: { x: 0x2a, y: 0xa6, width: 14, height: 14 }, // FB: FBI-agent transformation bonus (+221)
        4: { x: 0x38, y: 0xa6, width: 14, height: 14 }, // FC: buble transformation bonus (+232)
        5: { x: 0x46, y: 0xa6, width: 14, height: 14 }, // FD: medikit (+25, damage countdown = +10)
        6: { x: 0x12c, y: 0xa0, width: 20, height: 20 }, // FE: draw-only scenery (20x20)
        7: { x: 0x117, y: 0xa0, width: 20, height: 20 }, // FF: draw-only scenery (20x20)
        8: { x: 0x9a, y: 0xa0, width: 14, height: 11 }, // D4: egg bonus (random score; 15px egg-frame stride)
        9: { x: 0xe6, y: 0xa0, width: 14, height: 11 }, // D5: apple bonus (+25)
        10: { x: 0xf4, y: 0xa0, width: 14, height: 11 }, // D6: banana bonus (+100)
        11: { x: 0x103, y: 0xa0, width: 14, height: 11 }, // D7: candy-bar bonus (EXE says 500; runtime rolls up to 500)
    },
];
/**
 * Large-enemy source windows selected by header row 9 (`[0xA00]` in the EXE),
 * which is level number - 1.
 *
 * The draw loops use work-buffer Y bases (0x3C/0x50/0x64/0x78), but the ENEMYS
 * loader (0x36BC-0x3720) copies one 80-row band to work-buffer row 0x3C:
 * file rows 0x00-0x4F for variant 0 and 0x64-0xB3 for variant 1. Therefore
 * fileY = gameY - 0x3C for variant 0 and fileY = gameY + 0x28 for variant 1.
 * Variant 0 type 7 and types 10-16 use work-buffer Y 0x3C, so their file row is
 * 0x00 (not 0x3C, which holds small-object bonus art). Variant 1 was previously
 * left in work-buffer coordinates and now uses the file rows above. Row 0x50 is
 * a solid blue gutter in the shipped sheet, not a universal draw target.
 * Destination offsets are untouched.
 *
 * Inline labels are best-effort identities (no authoritative PK1 0.8b name list
 * ships with the demo): bonuses come from `collect()`/EXE message strings,
 * enemies from sprite shape plus the reported "robot wolf" first-enemy clue.
 * Details and confidence notes live in `docs/object-markers.md`.
 */
const LARGE_SPRITES = [
    {
        1: { x: 0x00, y: 0x14, width: 20, height: 20 }, // E8: wolf / "robot wolf" - four-frame quadruped walk; first classic E1L1 enemy
        2: { x: 0x00, y: 0x28, width: 20, height: 20 }, // E9: leaping creature (random impulse, decaying velocity)
        3: { x: 0x00, y: 0x28, width: 20, height: 20 }, // EA: leaping creature that steers toward the player (shares type 2 art)
        4: { x: 0x50, y: 0x14, width: 20, height: 20 }, // EB: stationary sentry with an instant-kill pose
        5: { x: 0x78, y: 0x14, width: 20, height: 20 }, // EC: hovering eye (v0); hopping variant in v1
        6: { x: 0x50, y: 0x28, width: 20, height: 20 }, // ED: round green-marked walker (lower frame bank)
        7: { x: 0x118, y: 0x00, width: 20, height: 20 }, // EE: right-moving bullet (v0); walking shooter in v1
        8: { x: 0xa0, y: 0x14, width: 40, height: 40 }, // EF: boss - 40x40, three hits
        10: { x: 0x00, y: 0x00, width: 20, height: 20 }, // F1: small hopping/flying enemy
        11: { x: 0x50, y: 0x00, width: 20, height: 20 }, // F2: green spiky / alien enemy
        12: { x: 0xb4, y: 0x00, width: 20, height: 20 }, // F3: armoured walker (variant 0 art)
        13: { x: 0xdc, y: 0x00, width: 20, height: 20 }, // F4: falling/spiky enemy (first large marker in E1L1 read order)
        14: { x: 0x118, y: 0x00, width: 20, height: 20 }, // F5: left-moving homing bullet (v0); ballistic projectile in v1
        15: { x: 0x00, y: 0x00, width: 20, height: 20 }, // F6: hopper (shares type 10 art)
        16: { x: 0x50, y: 0x00, width: 20, height: 20 }, // F7: green spiky enemy (shares type 11 art)
    },
    {
        1: { x: 0x00, y: 0x78, width: 20, height: 20 }, // E8: wolf / "robot wolf" (same walk frames as variant 0)
        2: { x: 0x00, y: 0x8c, width: 20, height: 20 }, // E9: leaping creature (alternate palette/AI)
        3: { x: 0x00, y: 0x8c, width: 20, height: 20 }, // EA: player-steering leaper (alternate AI)
        4: { x: 0x50, y: 0x78, width: 20, height: 20 }, // EB: stationary sentry with an instant-kill pose
        5: { x: 0xdc, y: 0x64, width: 20, height: 20 }, // EC: hopping variant (alternate art at 0xDC,0x64)
        6: { x: 0x50, y: 0x8c, width: 20, height: 20 }, // ED: round green-marked walker (lower frame bank)
        7: { x: 0x50, y: 0x8c, width: 20, height: 20 }, // EE: walking shooter with radial burst (v1)
        // 0x8DD5/0x8E6C: the alternate boss draw loop uses work-buffer base (0x78,0x50).
        8: { x: 0x78, y: 0x78, width: 40, height: 40 }, // EF: boss - 40x40, three hits (variant 1 file base)
        10: { x: 0x00, y: 0x64, width: 20, height: 20 }, // F1: small hopping/flying enemy
        11: { x: 0x50, y: 0x64, width: 20, height: 20 }, // F2: green spiky / alien enemy
        12: { x: 0xdc, y: 0x64, width: 20, height: 20 }, // F3: armoured walker (variant 1 art)
        13: { x: 0xdc, y: 0x64, width: 20, height: 20 }, // F4: falling/spiky enemy
        14: { x: 0x118, y: 0x64, width: 20, height: 20 }, // F5: left-moving homing bullet (v0); ballistic projectile in v1
        15: { x: 0x00, y: 0x64, width: 20, height: 20 }, // F6: hopper (type 10 art)
        16: { x: 0x50, y: 0x64, width: 20, height: 20 }, // F7: green spiky enemy (short 3-frame walk in v1)
    },
];
function markerInfo(marker, variant) {
    if (marker === ns_game_objects_SPAWN_MARKER || marker === 0xd1)
        return null;
    if (marker >= 0xd4 && marker <= 0xd7) {
        const type = marker - 0xcc;
        return { kind: 'small', type, sprite: SMALL_SPRITES[variant]?.[type] ?? null, variant };
    }
    if (marker >= 0xf8 && marker <= 0xff) {
        const type = marker - 0xf8;
        return { kind: 'small', type, sprite: SMALL_SPRITES[variant]?.[type] ?? null, variant };
    }
    if ((marker >= 0xe8 && marker <= 0xef) || (marker >= 0xf1 && marker <= 0xf7)) {
        const type = marker - 0xe7;
        return { kind: 'large', type, sprite: LARGE_SPRITES[variant]?.[type] ?? null, variant };
    }
    if (marker === 0xd2)
        return { kind: 'event', type: 0x12, sprite: null, variant };
    if (marker === 0xd3)
        return { kind: 'event', type: 0x10, sprite: null, variant };
    if (marker >= 0xd8 && marker <= 0xe7) {
        return { kind: 'event', type: marker - 0xd8, sprite: null, variant };
    }
    return null;
}
function behaviorFor(kind, type) {
    if (kind === 'event')
        return 'trigger';
    // Type 7 is a shooting enemy; projectiles are created separately with
    // behavior 'fire'. The original 0xDBAB spawn routine initializes all large
    // markers as enemies, including 7, 14 and the EF boss.
    if (kind === 'large')
        return 'enemy';
    // F8-FD and D4-D7 are collectibles; FE/FF are draw-only scenery.
    if (type <= 5 || (type >= 8 && type <= 11))
        return 'pickup';
    return 'scenery';
}
/** W3 = 0,0x14,0x28,0x14 with the tick weights from the large-enemy AI. */
function walk3(timer) {
    const step = timer % 21;
    if (step < 5)
        return 0;
    if (step < 10)
        return 0x14;
    if (step < 15)
        return 0x28;
    return 0x14;
}
/** Short variant used by type 11 v1 and type 16 v1 (timer wraps at 0x13). */
function walk3Short(timer) {
    const step = timer % 20;
    // 0x736C/0x790B use `cmp 0x0f; jge`, so 0x0f already selects the tail frame.
    return step >= 0xf ? 0x14 : Math.floor(step / 5) * 0x14;
}
/** P3 = 0,0,0x14,0x14,0x28,0x28,0x14,0x14. */
function pan3(timer) {
    return [0, 0, 0x14, 0x14, 0x28, 0x28, 0x14, 0x14][timer % 8];
}
/** W2 = 0,0,0x14,0x14. */
function walk2(timer) {
    return timer % 4 < 2 ? 0 : 0x14;
}
/** The 0x8F55 death-pose parameter table selected by enemy type/variant. */
function deathFrame(object) {
    const codes = {
        1: [0, 0], 2: [0, 0], 3: [0, 0], 5: [0, 3], 6: [0, 0],
        10: [0, 0], 11: [1, 4], 12: [2, 3], 13: [3, 3], 15: [0, 0], 16: [1, 1],
    };
    const code = codes[object.type]?.[object.variant] ?? 0;
    if (code === 2)
        return Math.random() < 0.5 ? 0 : 0x14;
    return [0x3c, 0x50, 0, 0x28, 0x78][code];
}
function largeFrameOffset(object) {
    if (object.frameOverride !== null)
        return object.frameOverride;
    const timer = object.timer;
    const falling = object.vy > 0;
    switch (object.type) {
        case 1:
        case 10:
            return walk3(timer);
        case 2:
        case 3:
            return pan3(timer);
        case 4:
            return object.timer % 2 === 1 ? 0x14 : 0;
        case 5:
            if (object.variant === 1)
                return falling ? 0x14 : 0;
            return walk2(timer);
        case 6:
        case 7:
        case 14:
            return walk2(timer);
        case 8:
            // The AI sets 0x50/0x78/0xA0 overrides for charge and death poses.
            return Math.floor((timer % 4) / 2) * 0x28;
        case 11:
            return object.variant === 1 ? walk3Short(timer) : walk3(timer);
        case 12:
        case 13:
            return falling ? 0x14 : 0;
        case 15:
            return object.vy !== 0 ? 0 : walk3(timer);
        case 16:
            if (object.variant === 1)
                return walk3Short(timer);
            return object.vy !== 0 ? 0 : 0x3c;
        default:
            return 0;
    }
}
function createObjects(level, levelWidth = 320, variant = 0) {
    const objects = [];
    for (let i = 0; i < level.length; i++) {
        const marker = level[i];
        if (marker < ns_game_objects_OBJECT_MARKER_BASE)
            continue;
        const info = markerInfo(marker, variant);
        if (!info)
            continue;
        const col = i % levelWidth;
        const row = Math.floor(i / levelWidth);
        const behavior = behaviorFor(info.kind, info.type);
        const isFire = behavior === 'fire';
        // The large-enemy spawn routine at 0xDBAB initializes DS:0x10FC to 0.
        // Direction is changed later by each type's AI, never by marker position.
        const direction = 0;
        objects.push({
            marker,
            type: info.type,
            kind: info.kind,
            behavior,
            col,
            row,
            x: col * ns_game_objects_TILE_SIZE,
            y: row * ns_game_objects_TILE_SIZE,
            vx: isFire ? (direction === 1 ? 3 : -3) : 0,
            vy: 0,
            direction,
            age: 0,
            timer: 0,
            cooldown: 0,
            frameOffset: 0,
            variant: info.variant,
            alive: true,
            dying: false,
            projectile: false,
            frameOverride: null,
            eventFlag: false,
            bossLife: 3,
            sprite: info.sprite,
        });
    }
    return objects;
}
/** The loader writes tile 0 over every marker byte >= 0xD1 (0x426E-0x4285). */
function clearObjectMarkers(level) {
    const cleared = new Uint8Array(level);
    for (let i = 0; i < cleared.length; i++) {
        if (cleared[i] >= ns_game_objects_OBJECT_MARKER_BASE)
            cleared[i] = 0;
    }
    return cleared;
}
function tileAt(level, width, height, col, row) {
    if (col < 0 || col >= width || row >= height)
        return 0xff;
    if (row < 0)
        return 0;
    return level[row * width + col] ?? 0;
}
/** Contact test from PKANA.EXE 0x97B5: abs(dx) < 10 and abs(dy) < 10. */
function touching(player, object) {
    return (Math.abs(player.x - object.x) < 10 && Math.abs(player.y - object.y) < 10);
}
function collect(player, object) {
    const addScore = (points) => {
        player.score = (player.score ?? 0) + points;
    };
    // Effects from PKANA.EXE 0x9E26-0xA03C. The message strings also name the
    // alternate player modes, so those side effects are kept alongside the
    // authoritative score/countdown changes.
    switch (object.type) {
        case 0:
            // Original 0x9E62-0x9E7F only adds 125 points and shows "chainsaw!".
            // Intentional browser-port override: the named pickup grants a usable
            // chainsaw so Ctrl works even before a transformation.
            addScore(125);
            player.weapon = 'chainsaw';
            break;
        case 1:
            addScore(254);
            player.mode = 'tebi';
            break;
        case 2:
            addScore(203);
            player.mode = 'turtle';
            break;
        case 3:
            addScore(221);
            player.mode = 'agent';
            break;
        case 4:
            addScore(232);
            player.mode = 'buble';
            break;
        case 5:
            // 0x9F53 writes 0x000A to the signed damage countdown at DS:0x09F6.
            // stepPlayer() then restores one energy point per step while it is
            // positive (0x107C8-0x107CC).
            addScore(25);
            player.hurtTimer = 10;
            break;
        case 8:
            addScore(Math.floor(Math.random() * 700));
            break;
        case 9:
            addScore(25);
            break;
        case 10:
            addScore(100);
            break;
        case 11:
            addScore(Math.floor(Math.random() * 500));
            break;
        default:
            break;
    }
    object.alive = false;
}
function solidAt(geometry, col, row) {
    return geometry.isSolid(tileAt(geometry.level, geometry.width, geometry.height, col, row));
}
/**
 * The AI routines at 0x5A3F etc. decrement x when DS:0x10FC == 0 and increment
 * it when nonzero. The draw branch at 0x987E sends direction 0 to the mirrored
 * loop (0x9913) and direction 1 to the normal loop (0x9881), so the sprite faces
 * the way it moves. The boss branch at 0x8DA5 uses the same convention.
 */
function facingStep(object) {
    return object.direction === 0 ? -1 : 1;
}
function facePlayer(object, player) {
    if (player)
        object.direction = player.x < object.x ? 0 : 1;
}
/** Pre-move tile probes used by the large-enemy AI (caller 0x92A5). */
function probes(geometry, object) {
    const col = Math.floor(object.x / ns_game_objects_TILE_SIZE);
    const row = Math.floor(object.y / ns_game_objects_TILE_SIZE);
    return {
        p1: tileAt(geometry.level, geometry.width, geometry.height, col + 1, row + 1),
        p2: tileAt(geometry.level, geometry.width, geometry.height, col, row + 1),
        p3: tileAt(geometry.level, geometry.width, geometry.height, col + 1, row),
        p4: tileAt(geometry.level, geometry.width, geometry.height, col, row),
        p5: tileAt(geometry.level, geometry.width, geometry.height, col + 1, row - 1),
        p6: tileAt(geometry.level, geometry.width, geometry.height, col, row - 1),
    };
}
/** Gravity/floor snap shared by types 10-16. The free test is tile <= 6. */
function fallStep(object, p, jumpOnLand = false, resetTimerOnLand = false) {
    if (p.p1 <= 6 && p.p2 <= 6) {
        object.vy++;
    }
    else {
        object.vy = 0;
        object.y = Math.floor(object.y / ns_game_objects_TILE_SIZE) * ns_game_objects_TILE_SIZE;
        if (jumpOnLand)
            object.vy = -8;
        if (resetTimerOnLand)
            object.timer = 0;
    }
}
function finishVertical(object) {
    object.y += object.vy;
    if (object.vy > 8)
        object.vy = 8;
}
function playerDelta(object, player) {
    return player
        ? { dx: object.x - player.x, dy: object.y - player.y }
        : { dx: Number.NEGATIVE_INFINITY, dy: Number.NEGATIVE_INFINITY };
}
function sideWalls(object, p) {
    if (p.p4 > 6)
        object.direction = 1;
    if (p.p3 > 6)
        object.direction = 0;
}
function newEnemy(parent, type, x, y, frameOffset) {
    return {
        marker: 0,
        type,
        kind: 'large',
        behavior: 'enemy',
        col: Math.floor(x / ns_game_objects_TILE_SIZE),
        row: Math.floor(y / ns_game_objects_TILE_SIZE),
        x,
        y,
        vx: 0,
        vy: 0,
        direction: parent.direction,
        age: 0,
        timer: 0,
        cooldown: 0,
        frameOffset,
        variant: parent.variant,
        alive: true,
        dying: false,
        projectile: false,
        frameOverride: null,
        eventFlag: false,
        bossLife: 3,
        sprite: LARGE_SPRITES[parent.variant]?.[type] ?? parent.sprite,
    };
}
/** Far call 0xBF3:0x040B: spawn a type-14 bullet with explicit motion. */
function spawnBullet(objects, parent, x, y, vx, vy, frameOffset = 0) {
    const bullet = newEnemy(parent, 14, x, y, frameOffset);
    bullet.vx = vx;
    bullet.vy = vy;
    objects.push(bullet);
}
/**
 * Binary-observed AI. Types 10-16 follow the disassembly exactly; types 1-8
 * keep the approximated walker/flier behavior until their routines are
 * decoded. Tile probes are taken before movement, as at 0x92A5.
 */
function stepLargeEnemy(object, objects, geometry, player, options) {
    if (object.dying)
        return;
    if (object.cooldown > 0)
        object.cooldown--;
    const { dx, dy } = playerDelta(object, player);
    const p = probes(geometry, object);
    const objectCol = Math.floor(object.x / ns_game_objects_TILE_SIZE);
    const objectRow = Math.floor(object.y / ns_game_objects_TILE_SIZE);
    const playerCol = Math.floor((player?.x ?? 0) / ns_game_objects_TILE_SIZE);
    const playerRow = Math.floor((player?.y ?? 0) / ns_game_objects_TILE_SIZE);
    const bounce = player?.bounceTilesEnabled === true;
    switch (object.type) {
        case 1:
            // 0x67AF: side probes only, then a one-pixel step.
            sideWalls(object, p);
            object.x += facingStep(object);
            break;
        case 2:
        case 3: {
            // 0x689A / 0x6B58. Type 3's x87 setup is unresolved, so its initial
            // impulse stays approximated; the movement/decay/frame tail is exact.
            if (object.timer === 0) {
                const r = Math.floor(Math.random() * 0x32);
                if (p.p3 <= 6 && r === 0 && object.vx === 0 && object.vy === 0) {
                    object.direction = 1;
                    object.vx = 4;
                }
                if (p.p4 <= 6 && r === 1 && object.vx === 0 && object.vy === 0) {
                    object.direction = 0;
                    object.vx = -4;
                }
                if (p.p1 <= 6 && p.p2 < 6 && r === 3 && object.vx === 0 && object.vy === 0) {
                    object.vy = 4;
                }
                if (p.p5 <= 6 && p.p6 <= 6 && r === 4 && object.vx === 0 && object.vy === 0) {
                    object.vy = -4;
                }
                if (object.type === 3) {
                    // The binary computes vx/vy from a floating-point angle instead.
                    object.vx = Math.floor(Math.random() * 5) - 2;
                    if (object.vy === 0 && Math.random() < 0.35)
                        object.vy = -4;
                }
            }
            if (object.type === 3) {
                if (dx < 0)
                    object.direction = 1;
                if (dx > 0)
                    object.direction = 0;
            }
            object.y += object.vy;
            object.x += object.vx;
            if (object.vy > 0)
                object.vy--;
            else if (object.vy < 0)
                object.vy++;
            if (object.vx > 0)
                object.vx--;
            else if (object.vx < 0)
                object.vx++;
            break;
        }
        case 4: {
            // 0x6CD9: stationary sentry with a rare instant-kill pose.
            let r = Math.floor(Math.random() * 10);
            let attacking = false;
            if (dx < 0)
                object.direction = 1;
            if (dx > 0)
                object.direction = 0;
            if (dx > -0x78 && dx < 0x78 && objectRow === playerRow) {
                attacking = true;
                if (bounce)
                    r = Math.floor(Math.random() * 0x32);
                if (r === 0) {
                    // 0x6D77 writes -1 to the signed damage countdown, i.e. one energy
                    // point through stepPlayer(), not an immediate kill.
                    options.onEnemyAction?.(object);
                    if (player && !player.dying)
                        player.hurtTimer = -1;
                }
            }
            const nextTimer = object.timer === 0 ? 1 : 0;
            object.frameOverride = attacking && nextTimer !== 0 ? 0x14 : 0;
            break;
        }
        case 5:
            if (object.variant === 0) {
                // 0x6DCB: hovering eye; direction is hardcoded rightward.
                object.direction = 1;
                if (dx >= -0x3c && dx <= 0x28 && dy >= -0x78 && dy <= 0x78)
                    object.y += 7;
                if (object.y > 0x280)
                    object.alive = false;
            }
            else {
                // 0x7A32: hopping variant with a random jump height on landing.
                if (p.p1 <= 6 && p.p2 <= 6) {
                    object.vy++;
                }
                else {
                    object.vy = 0;
                    object.y = objectRow * ns_game_objects_TILE_SIZE;
                    object.vy = -Math.floor(Math.random() * 10);
                }
                if (dx < 0)
                    object.direction = 1;
                if (dx > 0)
                    object.direction = 0;
                object.y += object.vy;
                if (object.vy > 8)
                    object.vy = 8;
                object.frameOverride = object.vy > 0 ? 0x14 : 0;
                if (p.p4 === 4 && bounce)
                    object.eventFlag = true;
            }
            break;
        case 6: {
            // 0x6E89 / 0x7B8C: two nearly identical walkers.
            if (!(dx > -0xa0 && dx < 0xb4 && dy > -0x78 && dy < 0x78))
                break;
            const r = Math.floor(Math.random() * 0x32);
            sideWalls(object, p);
            if (p.p1 <= 6 && p.p2 <= 6)
                object.vy++;
            else {
                object.vy = 0;
                object.y = objectRow * ns_game_objects_TILE_SIZE;
            }
            if (r === 0)
                object.direction = 1;
            if (r === 1)
                object.direction = 0;
            if (dx < 0xa0)
                object.x += facingStep(object);
            object.y += object.vy;
            if (object.vy > 8)
                object.vy = 8;
            object.frameOverride = null;
            if (objectRow === playerRow) {
                if (object.variant === 0) {
                    let attack = Math.floor(Math.random() * 10);
                    if (objectCol < playerCol)
                        object.direction = 1;
                    else
                        object.direction = 0;
                    if (bounce)
                        attack = Math.floor(Math.random() * 0x32);
                    if (attack === 0) {
                        // 0x7113 also writes -1, not an instant kill.
                        options.onEnemyAction?.(object);
                        if (player && !player.dying)
                            player.hurtTimer = -1;
                    }
                    object.frameOverride = walk2((object.timer + 1) & 3) + 0x28;
                }
                else {
                    object.x += object.direction === 0 ? -2 : 2;
                    if (objectCol < playerCol)
                        object.direction = 1;
                    else
                        object.direction = 0;
                }
            }
            if (p.p4 === 4 && bounce)
                object.eventFlag = true;
            break;
        }
        case 7:
            if (object.variant === 0) {
                // 0x6262: a right-moving bullet, not a shooter.
                object.direction = 0;
                if (dx > -0xa0 && dx < 0xb4 && dy > -0x64 && dy < 0x64)
                    object.x += 5;
                if (dx > 0xb4 && Math.abs(dy) < 0x64)
                    object.alive = false;
            }
            else {
                // 0x7E4C: walking shooter with an eight-bullet radial burst.
                if (!(dx > -0xa0 && dx < 0xb4 && dy > -0x78 && dy < 0x78))
                    break;
                const r = Math.floor(Math.random() * 0x32);
                sideWalls(object, p);
                if (p.p1 <= 6 && p.p2 <= 6)
                    object.vy++;
                else {
                    object.vy = 0;
                    object.y = objectRow * ns_game_objects_TILE_SIZE;
                }
                if (r === 0)
                    object.direction = 1;
                if (r === 1)
                    object.direction = 0;
                if (r === 2 && object.vy === 0)
                    object.vy = -6;
                if (r === 3) {
                    options.onEnemyAction?.(object);
                    const burst = [
                        [0, 2], [-1, 1], [-2, 0], [-1, -1],
                        [0, -2], [1, 1], [2, 0], [1, -1],
                    ];
                    for (const [vx, vy] of burst) {
                        spawnBullet(objects, object, object.x, object.y, vx, vy);
                    }
                }
                if (dx < 0xa0)
                    object.x += facingStep(object);
                object.y += object.vy;
                if (object.vy > 8)
                    object.vy = 8;
                if (objectRow === playerRow) {
                    object.x += object.direction === 0 ? -2 : 2;
                    if (objectCol < playerCol)
                        object.direction = 1;
                    else
                        object.direction = 0;
                }
                if (p.p4 === 4 && bounce)
                    object.eventFlag = true;
            }
            break;
        case 8: {
            if (object.bossLife > 0) {
                const r = Math.floor(Math.random() * 0x32);
                const nextTimer = (object.timer + 1) & 3;
                let bossFrame = Math.floor(nextTimer / 2) * 0x28;
                sideWalls(object, p);
                if (p.p1 <= 6 && p.p2 <= 6)
                    object.vy++;
                else {
                    object.vy = 0;
                    object.y = objectRow * ns_game_objects_TILE_SIZE;
                }
                if (r === 0)
                    object.direction = 1;
                if (r === 1)
                    object.direction = 0;
                if (r > (object.variant === 0 ? 0x2d : 0x2e) && p.p1 > 6 && p.p2 > 6 &&
                    objectRow > playerRow) {
                    object.vy = object.variant === 0 ? -8 : -4;
                }
                if (dx < 0xa0) {
                    // 0x83A9/0x89AC: both variants use random(2), i.e. 0 or 1 pixel.
                    const step = Math.floor(Math.random() * 2);
                    object.x += object.direction === 0 ? -step : step;
                }
                if (object.vy > 8)
                    object.vy = 8;
                if (objectRow === playerRow) {
                    if (object.variant === 0) {
                        if (Math.floor(Math.random() * 10) === 0 && Math.abs(dx) < 0xa0) {
                            // 0x84B7-0x84FA: the pose and sound are followed by one bullet.
                            // Direction 0 spawns type 14 at X-0xA; direction 1 spawns type 7
                            // at X+0x14.
                            bossFrame = 0x50;
                            options.onBossAction?.(object);
                            if (object.direction === 0) {
                                objects.push(newEnemy(object, 14, object.x - 0xa, object.y, 0));
                            }
                            else {
                                objects.push(newEnemy(object, 7, object.x + 0x14, object.y, 0));
                            }
                        }
                    }
                    else {
                        object.x += object.direction === 0 ? -5 : 5;
                        bossFrame += 0x50;
                        if (r > 0x2e && p.p1 > 6 && p.p2 > 6)
                            object.vy = -4;
                    }
                }
                if (object.variant === 1 && r === 0 && Math.abs(dx) < 0xa0) {
                    bossFrame = 0x78;
                    options.onBossAction?.(object);
                    const vx = object.direction === 0
                        ? -(1 + Math.floor(Math.random() * 4))
                        : 1 + Math.floor(Math.random() * 4);
                    spawnBullet(objects, object, object.x + (object.direction === 0 ? -0xa : 0x14), object.y, vx, 2 - Math.floor(Math.random() * 5));
                }
                object.frameOverride = bossFrame;
                // 0x84FF-0x854D: the boss contact box is asymmetric and writes -5,
                // the same countdown as the shared contact tail at 0x9809.
                if (player && !player.dying &&
                    dx > -0x28 && dx < 0xa && dy > -0x28 && dy < 0xa) {
                    player.hurtTimer = -5;
                }
                if (p.p4 === 4 && bounce)
                    object.eventFlag = true;
            }
            object.y += object.vy;
            // 0x857E / 0x8C34: the tail runs even while the boss is still alive.
            if (object.eventFlag) {
                object.bossLife--;
                object.eventFlag = false;
                if (object.bossLife === 0)
                    object.eventFlag = true;
                else if (object.bossLife > 0)
                    options.onBossHit?.(object);
            }
            if (object.bossLife === 0) {
                object.vy++;
                object.frameOverride = object.variant === 0 ? 0x78 : 0xa0;
                if (object.eventFlag) {
                    object.vy = -8;
                    object.eventFlag = false;
                    if (player)
                        player.score = (player.score ?? 0) + 1000;
                    options.onBossDefeated?.(object);
                }
                if (dy > 0x78)
                    object.alive = false;
            }
            break;
        }
        case 10:
            sideWalls(object, p);
            if (dx < 180)
                object.x += facingStep(object);
            fallStep(object, p);
            finishVertical(object);
            break;
        case 11:
            if (object.variant === 0) {
                if (dx < 0)
                    object.direction = 1;
                if (dx > 0)
                    object.direction = 0;
                const aggro = dx > -120 && dx < 120 &&
                    Math.floor(object.y / ns_game_objects_TILE_SIZE) === Math.floor((player?.y ?? 0) / ns_game_objects_TILE_SIZE);
                object.frameOverride = aggro ? null : 0x3c;
                if (aggro) {
                    if (object.direction !== 0 && p.p3 < 6)
                        object.x += 3;
                    else if (object.direction === 0 && p.p4 < 6)
                        object.x -= 3;
                }
            }
            else {
                // 0x7345-0x7395 recomputes the timer frame every step; the attack
                // branches at 0x7403/0x7452/0x756E then override the enemy's own
                // +0x10FB. The spawned bullets use the ordinary frame 0.
                object.frameOverride = null;
                if (dx > -160 && dx < 180 && dy > -120 && dy < 120) {
                    const r = Math.floor(Math.random() * 50);
                    sideWalls(object, p);
                    if (r === 0)
                        object.direction = 1;
                    if (r === 1)
                        object.direction = 0;
                    if (dx < 160)
                        object.x += facingStep(object);
                    const playerCol = Math.floor((player?.x ?? 0) / ns_game_objects_TILE_SIZE);
                    const playerRow = Math.floor((player?.y ?? 0) / ns_game_objects_TILE_SIZE);
                    const enemyRow = Math.floor(object.y / ns_game_objects_TILE_SIZE);
                    if (r < 3 && playerCol < Math.floor(object.x / ns_game_objects_TILE_SIZE)) {
                        object.frameOverride = playerRow < enemyRow ? 0x50 : 0x64;
                        spawnBullet(objects, object, object.x + 5, object.y, -3, playerRow < enemyRow ? -3 : 3);
                    }
                    else if (r < 3 && playerCol > Math.floor(object.x / ns_game_objects_TILE_SIZE) && object.direction === 1) {
                        object.frameOverride = playerRow < enemyRow ? 0x50 : 0x64;
                        spawnBullet(objects, object, object.x + 5, object.y, 3, playerRow < enemyRow ? -3 : 3);
                    }
                    else if (playerRow === enemyRow && Math.floor(Math.random() * 10) === 0) {
                        object.direction = playerCol < Math.floor(object.x / ns_game_objects_TILE_SIZE) ? 0 : 1;
                        const step = object.direction === 0 ? -3 : 3;
                        object.frameOverride = 0x3c;
                        spawnBullet(objects, object, object.x + (step < 0 ? -5 : 5), object.y, step, 0);
                    }
                }
            }
            fallStep(object, p);
            finishVertical(object);
            break;
        case 12:
            if (dx < 0)
                object.direction = 1;
            if (dx > 0)
                object.direction = 0;
            fallStep(object, p, true);
            finishVertical(object);
            break;
        case 13:
            sideWalls(object, p);
            if (dx > -200 && dx < 200 && dy > -90 && dy < 90) {
                object.x += object.direction === 0 ? -2 : 2;
            }
            fallStep(object, p, true);
            finishVertical(object);
            break;
        case 14:
            if (object.variant === 0) {
                object.direction = 1;
                if (dx > -160 && dx < 180 && Math.abs(dy) < 100)
                    object.x -= 5;
                if (dx < -160 && Math.abs(dy) < 100)
                    object.alive = false;
            }
            else if (dx > -160 && dx < 180 && Math.abs(dy) < 100) {
                object.x += object.vx;
                object.y += object.vy;
            }
            else {
                object.alive = false;
            }
            break;
        case 15: {
            const r = Math.floor(Math.random() * 50);
            sideWalls(object, p);
            // 0x63E4-0x6418: gravity/ground snap first. Landing does not clear the
            // animation timer, so the walk frames keep running across hops.
            fallStep(object, p);
            // 0x6444-0x646F: the random direction and the -6 jump come afterwards;
            // applying them before gravity would cancel the jump on solid ground.
            if (r === 0)
                object.direction = 1;
            if (r === 1)
                object.direction = 0;
            if (r === 2)
                object.vy = -6;
            if (dx < 160)
                object.x += object.direction === 0 ? -2 : 2;
            finishVertical(object);
            break;
        }
        case 16:
            if (object.variant === 0) {
                if (dx < 0)
                    object.direction = 1;
                if (dx > 0)
                    object.direction = 0;
                const playerRow = Math.floor((player?.y ?? 0) / ns_game_objects_TILE_SIZE);
                if (dx > -120 && dx < 120 &&
                    Math.floor(object.y / ns_game_objects_TILE_SIZE) === playerRow && object.timer === 0) {
                    object.vy = -8;
                    object.timer = 1;
                }
                if (object.timer === 1 && dx < 120) {
                    if (object.direction !== 0 && p.p3 < 6)
                        object.x += 2;
                    else if (object.direction === 0 && p.p4 < 6)
                        object.x -= 2;
                }
                fallStep(object, p, false, true);
                finishVertical(object);
            }
            else if (dx > -160 && dx < 180 && dy > -120 && dy < 120) {
                const r = Math.floor(Math.random() * 50);
                sideWalls(object, p);
                // 0x77DC-0x783A applies gravity first, then 0x7853 sets -6 (not -10).
                fallStep(object, p);
                if (r > 45 && object.vy === 0)
                    object.vy = -6;
                if (r === 0)
                    object.direction = 1;
                if (r === 1)
                    object.direction = 0;
                if (dx < 160)
                    object.x += object.direction === 0 ? -2 : 2;
                finishVertical(object);
                if (r === 2)
                    spawnBullet(objects, object, object.x + 5, object.y, 1 + Math.floor(Math.random() * 4), 4 - Math.floor(Math.random() * 8));
                // 0x79DE-0x79E8 negates random(4), so vx is 0..-3.
                if (r === 3)
                    spawnBullet(objects, object, object.x + 5, object.y, 0 - Math.floor(Math.random() * 4), 4 - Math.floor(Math.random() * 9));
            }
            break;
        default:
            break;
    }
    // 0x5BE5 etc.: types 10+ die on bounce tile 4; types 5-8 set eventFlag
    // instead and handle their own death sequence.
    if (object.type >= 10 && player?.bounceTilesEnabled && p.p4 === 4)
        killEnemy(object);
}
function stepProjectile(object, geometry) {
    object.x += object.vx;
    object.y += object.vy;
    const leadingX = object.x + (object.vx > 0 ? ns_game_objects_TILE_SIZE - 1 : 0);
    const col = Math.floor(leadingX / ns_game_objects_TILE_SIZE);
    const row = Math.floor((object.y + ns_game_objects_TILE_SIZE / 2) / ns_game_objects_TILE_SIZE);
    if (solidAt(geometry, col, row))
        object.alive = false;
}
/** Shared death pose used by bounce-tile kills and weapon hits (0x53D3). */
function killEnemy(object) {
    if (object.type === 8) {
        // 0x53CE latches DS:0x10FE on a projectile hit. The boss AI tail
        // (0x857E/0x8C34) spends one [0xA21] life and plays its own hit/death
        // sounds; setting `dying` here would skip that tail and kill it at once.
        if (object.bossLife > 0)
            object.eventFlag = true;
        return;
    }
    object.dying = true;
    object.vx = 0;
    object.vy = -3;
    if (object.type === 8) {
        object.frameOverride = object.variant === 0 ? 0x78 : 0xa0;
        object.frameOffset = object.frameOverride;
    }
    else {
        object.frameOffset = deathFrame(object);
    }
}
function advanceLargeTimer(object) {
    // Each original routine owns its wrap point; some use bit masks, some use
    // explicit < comparisons, and types 4/12/13/16-v0 do not increment here.
    switch (object.type) {
        case 2:
        case 3:
            object.timer = (object.timer + 1) & 7;
            return;
        case 4:
            object.timer = object.timer === 0 ? 1 : 0;
            return;
        case 5:
            if (object.variant === 0)
                object.timer = (object.timer + 1) & 3;
            return;
        case 6:
        case 7:
        case 8:
            object.timer = (object.timer + 1) & 3;
            return;
        case 12:
        case 13:
            return;
        case 14:
            object.timer = object.timer < 3 ? object.timer + 1 : 0;
            return;
        case 16:
            if (object.variant === 0)
                return;
            object.timer = object.timer < 19 ? object.timer + 1 : 0;
            return;
        case 11:
            if (object.variant === 1) {
                // 0x734A compares against 0x13, so the timer runs 0..19.
                object.timer = object.timer < 19 ? object.timer + 1 : 0;
                return;
            }
            break;
        default:
            break;
    }
    object.timer = object.timer < 20 ? object.timer + 1 : 0;
}
/** One simulation step. `isSolid` comes from physics so collision rules stay shared. */
function stepObjects(objects, level, options) {
    const { width, height, isSolid, player, onTrigger, onEventSparkle, onPickup } = options;
    const geometry = { level, width, height, isSolid };
    const initialCount = objects.length;
    for (let i = 0; i < initialCount; i++) {
        const object = objects[i];
        if (!object.alive)
            continue;
        object.age++;
        if (object.kind === 'event') {
            // 0x5488-0x54F9: event types 0..6 and 0x12 roll random(10) == 0 and, on
            // success, spawn a sparkle at event X/Y + 10 - random(20). This happens
            // for every active event each step, even when Pekka is far away.
            if ((object.type < 7 || object.type === 0x12) &&
                Math.floor(Math.random() * 10) === 0) {
                onEventSparkle?.(object);
            }
            if (!player)
                continue;
            // 0x550A-0x5569: both deltas must be in -14..14 inclusive.
            if (Math.abs(player.x - object.x) <= 14 &&
                Math.abs(player.y - object.y) <= 14) {
                onTrigger?.(object);
            }
            continue;
        }
        if (object.kind === 'small') {
            // D4's five egg frames advance every two calls via global 0x9D4.
            object.frameOffset =
                object.type === 8
                    ? (Math.floor(object.age / 2) % 5) * SMALL_ITEM_FRAME_STRIDE
                    : 0;
        }
        else if (object.kind === 'large') {
            if (object.dying) {
                object.vy = Math.min(object.vy + 1, 8);
                object.y += object.vy;
                if (object.y > height * ns_game_objects_TILE_SIZE + ns_game_objects_TILE_SIZE)
                    object.alive = false;
            }
            else {
                // The original routines use the timer for AI state, then increment it
                // and compute the frame from the incremented value.
                if (object.behavior === 'fire') {
                    stepProjectile(object, geometry);
                }
                else {
                    stepLargeEnemy(object, objects, geometry, player, options);
                }
                advanceLargeTimer(object);
                if (object.sprite)
                    object.frameOffset = largeFrameOffset(object);
            }
        }
        if (!player || player.dying || !object.alive)
            continue;
        if (!touching(player, object))
            continue;
        if (object.behavior === 'fire') {
            if (!player.dying) {
                player.health = 0;
                player.dying = true;
                player.deathByFire = true;
                player.deathTimer = 0;
                player.deathComplete = false;
                player.vy = -8;
            }
        }
        else if (object.behavior === 'enemy' && !object.dying) {
            // 0x97B5-0x9809 only writes -5 to the damage countdown. stepPlayer()
            // drains one energy point per step while it is negative. Weapon hits
            // are handled by stepProjectiles(), not by touching the enemy.
            if (player.hurtTimer <= 0)
                player.hurtTimer = -5;
        }
        else if (object.behavior === 'pickup') {
            collect(player, object);
            // 0xA06D: the original passes the pickup's coordinates to the shared
            // effect allocator as it clears the object slot.
            onPickup?.(object);
        }
    }
}
