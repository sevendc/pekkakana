const SOUND_EFFECTS = {
    /** 0x18F3: DS:0xA0A weather ambience, gated by random(100) == 0. */
    weather: {
        frequencies: [50, 100, 50, 100, 0, 0],
        durations: [3, 2, 2, 2, 0, 0],
    },
    /** 0x448E: a player weapon/projectile is spawned. */
    weaponThrow: {
        frequencies: [200, 300, 400, 0, 0, 0],
        durations: [1, 1, 1, 0, 0, 0],
    },
    /** 0x4B9C: jump. */
    jump: {
        frequencies: [150, 0, 0, 0, 0, 0],
        durations: [2, 0, 0, 0, 0, 0],
    },
    /** 0x73F9/0x7448/0x74C8/0x7517/0x75DE/0x7959/0x79B6/0x84B2/0x8B2E. */
    enemyAction: {
        frequencies: [20, 50, 20, 0, 0, 0],
        durations: [2, 2, 2, 0, 0, 0],
    },
    /** 0x8029: boss action/spawn. */
    bossAction: {
        frequencies: [20, 50, 20, 50, 20, 50],
        durations: [2, 2, 2, 2, 2, 2],
    },
    /**
     * 0x85B9/0x8C6F: a boss hit is resolved by the 0xA21 countdown branch at
     * 0x857E. It plays on every decrement, including the final one, but the
     * death fanfare immediately replaces it in the same routine.
     */
    bossHit: {
        frequencies: [300, 200, 100, 0, 0, 0],
        durations: [1, 1, 1, 0, 0, 0],
    },
    /** 0x8658/0x8D0E: DS:0xA21 reaches zero; the same branch adds 1000 points. */
    bossDeath: {
        frequencies: [300, 200, 100, 50, 20, 10],
        durations: [3, 3, 3, 3, 3, 3],
    },
    /**
     * 0x91B8: shared enemy-hit response, reached through the 0x8F55 reaction
     * routine when a projectile latches DS:0x10FE (0x53CE). Boss types latch the
     * same byte but handle it in the 0x857E branch instead.
     */
    enemyHit: {
        frequencies: [300, 200, 100, 50, 20, 0],
        durations: [2, 2, 2, 2, 2, 0],
    },
    /** 0x9E15: pickup twinkle (the same routine allocates the visual effect). */
    pickup: {
        frequencies: [300, 200, 100, 0, 0, 0],
        durations: [1, 1, 1, 0, 0, 0],
    },
    /** 0xA2A2: player-mode transformation. */
    transform: {
        frequencies: [100, 200, 300, 400, 0, 0],
        durations: [2, 2, 2, 2, 0, 0],
    },
    /** 0x10802: one point of health is drained by the signed damage countdown. */
    damage: {
        frequencies: [300, 0, 0, 0, 0, 0],
        durations: [1, 0, 0, 0, 0, 0],
    },
    /** 0xD636: end-of-level health-to-score tally. */
    tally: {
        frequencies: [400, 320, 0, 0, 0, 0],
        durations: [1, 1, 0, 0, 0, 0],
    },
    /** 0xB178/0xB1FD/0xB848/0xB882/0x10CF6/0x10DB4/0x11427/0x11469/0x11A8E/0x11AD0/0x11F9C/0x11FDE. */
    uiBeep: {
        frequencies: [250, 0, 0, 0, 0, 0],
        durations: [1, 0, 0, 0, 0, 0],
    },
};
/** Queue a decoded effect, replacing any sequence already playing this step. */
function playSound(sink, name) {
    if (!sink)
        return;
    const effect = SOUND_EFFECTS[name];
    sink.setSequence(effect.frequencies, effect.durations);
}
