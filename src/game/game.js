/**
 * Binary physics runs at ~36.41 Hz, but the browser build applies a 0.9 feel
 * scale, so the baseline step is ~30.51 ms. Debug 2.0x uses that baseline;
 * the default 1.0x is half of it (~61.03 ms, the DOSBox pace). See
 * GAME_SPEED_BASE in physics.ts. Exported for tests as one step at the
 * default 1.0x speed (the old GAME_STEP_MS is the 2.0x step).
 */
const STEP_MS = stepMsForSpeed(1);
class Game {
    /** Mirrors DS:0x0A21: the EF boss is alive until its life counter hits zero. */
    get bossAlive() {
        return this.objects.some((object) => object.marker === 0xef && object.alive && object.bossLife > 0);
    }
    constructor(level, mode, options = {}) {
        /** DS:0x0A30 / DS:0x9D6 upper-left message state. */
        this.text = createTextState();
        /** DS:0x0A04: set by an exit marker or the right-edge fallback. */
        this.finished = false;
        /** Debug speed multiplier: 1 matches DOSBox, 2 is the old browser pace. */
        this.speed = 1;
        this.accumulator = 0;
        /** 0..359 angle driving the original's small-object sine bob. */
        this.objectAngle = 0;
        /** DS:0x9F8, the 1..360 frame counter used by the water wobble. */
        this.waterAngle = 1;
        /** DS:0x0A20, decremented at event update entry and set to 0x14 on teleport. */
        this.portalCooldown = 0;
        this.audio = options.audio;
        this.spikeAnimation = options.spikeAnimation === true;
        this.header = parseLevelHeader(level);
        // Rows 2/3 select the weather behaviour, row 4 seeds DS:0xA0A, and the
        // loader always starts fire heat at 9 until an E0/E1 marker changes it.
        this.weather = createWeather(this.header.weatherType, this.header.weatherSubtype, DEFAULT_FIRE_HEAT, this.header.extraFlagA);
        this.player = createPlayer(level, mode ?? playerModeForSheet(this.header.playerSheet));
        this.objects = createObjects(level, ns_game_physics_LEVEL_WIDTH_TILES, this.header.enemyVariant);
        this.projectiles = createProjectiles();
        this.effects = createEffects();
        this.level = clearObjectMarkers(level);
        this.height = levelHeight(this.level);
        const spawn = findSpawn(level);
        this.level[spawn.row * ns_game_physics_LEVEL_WIDTH_TILES + spawn.col] = 0;
        this.fire = this.header.fireEnabled
            ? createFire(Math.random, this.weather.fireHeat)
            : null;
        this.animationSeed = this.header.animationSeed;
        this.camera = cameraForPlayer(this.player, this.height);
        if (options.levelName) {
            const showAuch = options.showAuch ?? Math.random() < 0.5;
            showLevelStartText(this.text, options.levelName, showAuch);
        }
    }
    /** Real milliseconds between physics steps at the current debug speed. */
    get stepMs() {
        return stepMsForSpeed(this.speed);
    }
    /** Current debug speed multiplier (1 = DOSBox-matching pace). */
    get gameSpeed() {
        return this.speed;
    }
    /**
     * Change the simulation rate without losing the partial step already
     * accumulated: rescale the remainder by the new step length so a speed click
     * never adds or skips a physics step at the transition.
     */
    setSpeed(speed) {
        const next = clampGameSpeed(speed);
        if (next === this.speed)
            return;
        const previousStep = this.stepMs;
        this.speed = next;
        this.accumulator *= this.stepMs / previousStep;
    }
    update(deltaMs, input) {
        const step = this.stepMs;
        this.accumulator += Math.min(deltaMs, 250);
        while (this.accumulator >= step) {
            // 0x105A4 advances DS:0x9D6 after each frame's draw. In the browser the
            // draw follows update(), so advance at step entry: a message shown this
            // step is rendered once at its original starting tick before aging.
            updateText(this.text);
            // 0xF013 draws and ages effects after the sprite pass. Advancing them
            // before this step's spawns keeps a newly collected pickup at age 0 for
            // the first draw, matching 0x9A5B -> 0xF013 ordering in the original.
            stepEffects(this.effects);
            // 0x5450 decrements the re-trigger guard at the start of the event pass.
            if (this.portalCooldown > 0)
                this.portalCooldown--;
            // 0x4DFA runs before 0x5446, so remember which projectile slots existed
            // before the Ctrl step. A teleport cancels the throw from this same step
            // instead of leaving a weapon behind at the portal.
            const projectilesActive = this.projectiles.map((projectile) => projectile.active);
            stepPlayer(this.player, input, this.level, {
                bounceTilesEnabled: this.player.bounceTilesEnabled,
                // 0x4DFA: the spawn happens on the same frame Ctrl is accepted, before
                // the projectile update/draw routine at 0x4EFF.
                onWeaponStart: () => {
                    spawnProjectile(this.projectiles, this.player);
                    playSound(this.audio, 'weaponThrow');
                },
                onJump: () => playSound(this.audio, 'jump'),
                onDamage: () => playSound(this.audio, 'damage'),
            });
            // collect() writes player.mode directly; compare around the object pass so
            // a mode pickup can use the 0xA2A2 transformation sound instead of 0x9E15.
            const modeBefore = this.player.mode;
            stepObjects(this.objects, this.level, {
                width: ns_game_physics_LEVEL_WIDTH_TILES,
                height: this.height,
                isSolid,
                player: this.player.dying ? undefined : this.player,
                // 0x54A2-0x54F9: a successful event roll spawns the same five-frame
                // sparkle used by pickups, jittered by random(20) on each axis.
                onEventSparkle: (object) => {
                    spawnEffect(this.effects, object.x + 10 - Math.floor(Math.random() * 20), object.y + 10 - Math.floor(Math.random() * 20));
                },
                onTrigger: (object) => {
                    if (this.player.dying || this.finished)
                        return;
                    // 0x557A-0x563A: E0/E1 adjust fire heat, E2-E5 set the weather
                    // intensity, E6/E7 toggle DS:0x0A0A. These run before the Ctrl gate,
                    // so they repeat while Pekka remains inside the ±14 px window.
                    if (applyWeatherEvent(this.weather, object.type))
                        return;
                    // DS:0x0A04 is written by D3 unconditionally, by DE/DF with Ctrl
                    // held, and by D2 with Ctrl held after the boss counter reaches zero.
                    if (isLevelExit(object, {
                        ctrlHeld: input.ctrlHeld ?? false,
                        bossAlive: this.bossAlive,
                    })) {
                        this.finished = true;
                        return;
                    }
                    // 0x5679-0x5955: Ctrl-gated bidirectional partner scans. No mode or
                    // weapon gate; DS:[4] holds Left Ctrl's scancode 0x1D.
                    if (!input.ctrlHeld || this.portalCooldown > 0)
                        return;
                    if (!isPortalMarker(object.marker))
                        return;
                    if (teleportThroughPortal(this.player, object, this.objects)) {
                        this.portalCooldown = PORTAL_COOLDOWN;
                        this.projectiles.forEach((projectile, index) => {
                            if (!projectilesActive[index])
                                projectile.active = false;
                        });
                    }
                },
                onPickup: (object) => {
                    spawnEffect(this.effects, object.x, object.y);
                    playSound(this.audio, 'pickup');
                    const message = messageForPickup(object.type);
                    if (message)
                        showText(this.text, message, PICKUP_TEXT_TICKS);
                },
                onEnemyAction: () => playSound(this.audio, 'enemyAction'),
                onBossAction: () => playSound(this.audio, 'bossAction'),
                onBossHit: () => playSound(this.audio, 'bossHit'),
                onBossDefeated: () => playSound(this.audio, 'bossDeath'),
            });
            // 0xA2A2 overrides the pickup twinkle when the collected item changed the
            // player's mode (tebi/turtle/agent/buble).
            if (this.player.mode !== modeBefore)
                playSound(this.audio, 'transform');
            // 0xC25F: the original skips the walk-animation routine while 0xA05
            // (death) is set; 0x42AB owns the death sprite instead.
            if (!this.player.dying)
                advancePlayerAnimation(this.player);
            // 0x5446 runs after the animation routine, so the projectile created by
            // Ctrl is stepped (and can hit an enemy) in that same frame.
            stepProjectiles(this.projectiles, this.player, this.objects, this.level, (object, projectile) => {
                const boss = object.type === 8;
                killEnemy(object);
                // 0x53CE latches DS:0x10FE on the hit object. Ordinary types call the
                // shared 0x8F55 hit response on the next object update; the boss tail
                // (0x857E/0x8C34) spends a life and plays its own hit/death sounds via
                // onBossHit/onBossDefeated, so do not play them again here.
                if (!boss)
                    playSound(this.audio, 'enemyHit');
                this.player.score = (this.player.score ?? 0) + 100;
                // 0x5350-0x536E reuses the shared sparkle pool at the impact point.
                spawnEffect(this.effects, projectile.x, projectile.y);
                // 0x9082: random(11), where 0 prints nothing and 1..10 select the
                // length-prefixed reaction strings copied into DS:0x0A30.
                const roll = Math.floor(Math.random() * 11);
                if (roll > 0)
                    showText(this.text, enemyReaction(roll - 1), REACTION_TEXT_TICKS);
            });
            this.animationSeed = (this.animationSeed + 1) % 8;
            this.objectAngle = (this.objectAngle + 10) % 360;
            this.waterAngle = (this.waterAngle % 360) + 1;
            if (this.fire)
                stepFire(this.fire, Math.random, this.weather.fireHeat);
            // The original advances weather particles inside its two render passes.
            // This port advances the shared pool once per simulation step; the render
            // pass still splits it into the behind-map and after-sprite layers.
            stepWeather(this.weather);
            // 0x18F3: when DS:0xA0A is set, a 1-in-100 roll plays the ambient sweep.
            if (this.weather.extraFlag && Math.floor(Math.random() * 100) === 0) {
                playSound(this.audio, 'weather');
            }
            this.camera = cameraForPlayer(this.player, this.height);
            this.accumulator -= step;
            // A few shipped bands have no exit marker; reaching the last stretch of
            // tiles still finishes them so every level can use the same transition.
            if (!this.finished &&
                !this.player.dying &&
                reachedLevelEnd(this.player.x, ns_game_physics_LEVEL_WIDTH_TILES, ns_game_physics_TILE_SIZE)) {
                this.finished = true;
            }
            if (this.finished) {
                this.accumulator = 0;
                break;
            }
        }
    }
    render(ctx, sheets, palette, levelWidth) {
        return renderPlayable(ctx, this.level, levelWidth, sheets, palette, this.camera.x, this.camera.y, this.player, this.objects, {
            projectiles: this.projectiles,
            effects: this.effects,
            header: this.header,
            fire: this.fire,
            weather: this.weather,
            animationSeed: this.animationSeed,
            spikeAnimation: this.spikeAnimation,
            objectBob: smallObjectBob(this.objectAngle),
            waterAngle: this.waterAngle,
            hud: hudStateFromPlayer(this.player),
            text: this.text,
        });
    }
}
