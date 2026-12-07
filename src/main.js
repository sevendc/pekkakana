// The offline build injects every asset as base64 before this module runs.
const offlinePayload = window.__PEKKA_OFFLINE__;
if (offlinePayload)
    installEmbeddedAssets(offlinePayload);
const VIEW_TILES_WIDE = 16;
const VIEW_TILES_HIGH = 10;
const ns_main_LEVEL_HEIGHT_TILES = 200;
const SCREEN_WIDTH = VIEW_TILES_WIDE * 20;
const SCREEN_HEIGHT = VIEW_TILES_HIGH * 20;
/** Five save slots plus the CANCEL row (the original's slot 6). */
const SLOT_OPTIONS = SAVE_SLOTS + 1;
/** DS:0x09FE selects one of these 16-frame sheets for the player/work buffer. */
const PLAYER_SPRITE_NAMES = {
    default: 'DEF',
    tebi: 'TEBI',
    turtle: 'TURTLE',
    agent: 'AGENT',
    buble: 'BUBLE',
    army: 'ARMY',
};
const canvas = document.querySelector('#screen');
// Decoder-only toolbars are optional: the offline game build omits them.
const levelToolbar = document.querySelector('#levels');
const debugToolbar = document.querySelector('#debug');
const toolbar = document.querySelector('#toolbar');
const status = document.querySelector('#status');
canvas.width = SCREEN_WIDTH;
canvas.height = SCREEN_HEIGHT;
const speaker = new PcSpeaker();
const input = new Input();
// Shared UI: audio unlock, sound button, fullscreen and touch keys.
const controls = setupPageControls(speaker, input);
const cache = new Map();
const levelFiles = new Map();
const levelDefs = new Map(LEVEL_DEFINITIONS.map((definition) => [definition.id, definition]));
const levelButtons = new Map();
const debugButtons = [];
/** Debug presets: 1.0x matches the DOSBox pace, 2.0x is the old browser default. */
const SPEED_OPTIONS = [0.75, 1, 1.75, 2];
const speedButtons = new Map();
let gameSpeed = 1;
let currentView = null;
let viewportX = 0;
let viewportY = 0;
let currentLabel = 'Loadingâ€¦';
let sheets = null;
let backgroundSheet = null;
let playableSheets = null;
let game = null;
let currentLevelName = LEVEL_DEFINITIONS[0]?.id ?? 'E1LEV1-B1';
let playing = false;
let lastFrameTime = performance.now();
let transition = null;
/** Drives the PC-speaker sequencer at the 0.9-scaled simulation cadence. */
let soundAccumulator = 0;
const menu = createMenuState();
const options = createOptions();
const fullImages = new Map();
/** Per-PCX palettes; full-screen art is not necessarily in PKANA.PAL. */
const imagePalettes = new Map();
/** Decoded 320x40 UI strips (MENU/OPTION/LOSA/ACTTEXT TEX files). */
const uiSheets = new Map();
/** Captured gameplay frame for in-game menu overlay. */
let pausedFrame = null;
/** Short HUD-font confirmation shown for the original F-key option toggles. */
let optionNotice = '';
let optionNoticeTicks = 0;
/** Animation state for the ten-frame spinning skull cursor. */
const SKULL_FRAME_MS = 90;
let lastSkullFrame = -1;
function drawImageToBuffer(name) {
    const src = fullImages.get(name);
    if (!src)
        throw new Error(`Image not loaded: ${name}`);
    return new Uint8Array(src);
}
function imagePalette(name) {
    return imagePalettes.get(name) ?? getBytes('palette.bin');
}
function blit(ctx, buffer, palette = getBytes('palette.bin')) {
    drawIndexed(ctx, buffer, SCREEN_WIDTH, SCREEN_HEIGHT, palette, -1);
}
/** Blit a pre-rendered word from the original UI sheets into the framebuffer. */
function drawMenuSprite(buffer, sprite, x, y) {
    const sheet = uiSheets.get(sprite.sheet);
    if (!sheet)
        return;
    blitUiSprite(buffer, SCREEN_WIDTH, SCREEN_HEIGHT, sheet, sprite, x, y);
}
/** Draw the currently selected frame of the spinning skull cursor. */
function drawSkull(buffer, x, y) {
    const frame = Math.floor(performance.now() / SKULL_FRAME_MS) % SKULL_FRAMES.length;
    drawMenuSprite(buffer, SKULL_FRAMES[frame], x, y);
}
/**
 * Draw a menu with the original pre-rendered graphic words and the skull cursor,
 * instead of scaling the 5px HUD font. Words are keyed by menu item id; the
 * dynamic option labels have no pre-rendered art, so they use the HUD font at
 * its native size (never scaled up).
 */
function drawMenuList(buffer, items, selected, startY, title) {
    const font = playableSheets?.font;
    let y = startY;
    if (title) {
        const word = title === 'main menu' ? MENU_WORDS.mainMenu
            : title === 'options menu' ? MENU_WORDS.optionsHead
                : title === 'choose episode' ? MENU_WORDS.chooseEpisode
                    : undefined;
        if (word) {
            drawMenuSprite(buffer, word, Math.floor((SCREEN_WIDTH - word.w) / 2), y);
            y += word.h + 8;
        }
        else if (font) {
            const tw = measureText(title, 1);
            drawStaticText(buffer, SCREEN_WIDTH, SCREEN_HEIGHT, title, font, Math.floor((SCREEN_WIDTH - tw) / 2), y, 1);
            y += 14;
        }
    }
    const textX = 108;
    for (let i = 0; i < items.length; i++) {
        const word = MENU_WORDS[items[i].id];
        if (word) {
            if (i === selected)
                drawSkull(buffer, textX - 26, y - 1);
            drawMenuSprite(buffer, word, textX, y);
            y += word.h + 5;
        }
        else if (font) {
            // Options values are generated at runtime; no pre-rendered word exists.
            if (i === selected)
                drawSkull(buffer, textX - 26, y - 1);
            drawStaticText(buffer, SCREEN_WIDTH, SCREEN_HEIGHT, items[i].label, font, textX, y, 1);
            y += 13;
        }
    }
}
/**
 * Original options screen: pre-rendered OPTIONS/HELP/TIMING words and one of
 * the five 20x20 timing-mode graphics (deep timer, ticker, no timer, flood 1/2).
 */
function drawOptionsScreen(buffer, selected, timing) {
    const heading = MENU_WORDS.optionsHead;
    drawMenuSprite(buffer, heading, Math.floor((SCREEN_WIDTH - heading.w) / 2), 30);
    const rows = [MENU_WORDS.helpHead, MENU_WORDS.timing, MENU_WORDS.mainMenu];
    const ys = [60, 90, 120];
    rows.forEach((sprite, index) => {
        if (index === selected)
            drawSkull(buffer, 74, ys[index] - 1);
        drawMenuSprite(buffer, sprite, 100, ys[index]);
    });
    const value = TIMING_VALUES[timing] ?? TIMING_VALUES[0];
    drawMenuSprite(buffer, value, 206, ys[1] - 1);
}
function showOptionNotice(text) {
    optionNotice = text;
    optionNoticeTicks = 100;
}
/** Draw the F-key option confirmation with the native 5px MENU font. */
function drawOptionNotice(buffer) {
    if (optionNoticeTicks <= 0 || !optionNotice || !playableSheets?.font)
        return;
    const width = measureText(optionNotice, 1);
    drawStaticText(buffer, SCREEN_WIDTH, SCREEN_HEIGHT, optionNotice, playableSheets.font, Math.floor((SCREEN_WIDTH - width) / 2), SCREEN_HEIGHT - 24, 1);
}
function drawHint(buffer, text) {
    if (!playableSheets?.font)
        return;
    const w = measureText(text, 1);
    drawStaticText(buffer, SCREEN_WIDTH, SCREEN_HEIGHT, text, playableSheets.font, Math.floor((SCREEN_WIDTH - w) / 2), SCREEN_HEIGHT - 12, 1);
}
function renderMenuScreen() {
    const ctx = context2d();
    canvas.width = SCREEN_WIDTH;
    canvas.height = SCREEN_HEIGHT;
    switch (menu.screen) {
        case 'title': {
            const buffer = drawImageToBuffer('START');
            drawHint(buffer, 'press any key to continue');
            blit(ctx, buffer, imagePalette('START'));
            break;
        }
        case 'titleMenu': {
            const buffer = drawImageToBuffer('START');
            drawMenuList(buffer, titleMenuItems(), menu.selected, 112);
            blit(ctx, buffer, imagePalette('START'));
            break;
        }
        case 'episodeSelect': {
            const buffer = drawImageToBuffer('START');
            drawMenuList(buffer, episodeMenuItems(), menu.selected, 70, 'choose episode');
            blit(ctx, buffer, imagePalette('START'));
            break;
        }
        case 'inGameMenu': {
            // See-through overlay: the paused gameplay frame remains visible behind
            // the pre-rendered menu words and skull cursor.
            const buffer = pausedFrame ? new Uint8Array(pausedFrame) : new Uint8Array(SCREEN_WIDTH * SCREEN_HEIGHT);
            drawMenuList(buffer, inGameMenuItems(), menu.selected, 44);
            drawHint(buffer, 'esc: back to game');
            blit(ctx, buffer);
            break;
        }
        case 'options': {
            const bg = menu.returnScreen === 'inGameMenu' && pausedFrame
                ? new Uint8Array(pausedFrame)
                : drawImageToBuffer('START');
            drawOptionsScreen(bg, menu.selected, options.timing);
            drawHint(bg, 'enter: change   esc: back');
            blit(ctx, bg, menu.returnScreen === 'inGameMenu' && pausedFrame ? undefined : imagePalette('START'));
            break;
        }
        case 'help': {
            const buffer = drawImageToBuffer('HELP');
            blit(ctx, buffer, imagePalette('HELP'));
            break;
        }
        case 'ending': {
            const buffer = drawImageToBuffer('E1END');
            drawHint(buffer, 'push space bar to continue...');
            blit(ctx, buffer, imagePalette('E1END'));
            break;
        }
        case 'message': {
            const buffer = drawImageToBuffer('START');
            const font = playableSheets?.font;
            if (font) {
                const lines = menu.message.split('\n');
                const startY = 90 - Math.floor((lines.length * 10) / 2);
                for (let i = 0; i < lines.length; i++) {
                    const w = measureText(lines[i], 1);
                    drawStaticText(buffer, SCREEN_WIDTH, SCREEN_HEIGHT, lines[i], font, Math.floor((SCREEN_WIDTH - w) / 2), startY + i * 10, 1);
                }
            }
            drawHint(buffer, 'press any key');
            blit(ctx, buffer, imagePalette('START'));
            break;
        }
        case 'slots': {
            // Same see-through treatment as the options screen when opened in-game.
            const fromGame = menu.returnScreen === 'inGameMenu' && pausedFrame !== null;
            const bg = fromGame ? new Uint8Array(pausedFrame) : drawImageToBuffer('START');
            // Every word and digit below is a pre-rendered LOSA.TEX sprite: there is
            // no font rendering on the original save/load screen.
            const first = menu.slotAction === 'save' ? SLOT_WORDS.save : SLOT_WORDS.load;
            const gameWord = SLOT_WORDS.game;
            const headingWidth = first.w + 6 + gameWord.w;
            const headingX = Math.floor((SCREEN_WIDTH - headingWidth) / 2);
            drawMenuSprite(bg, first, headingX, 26);
            drawMenuSprite(bg, gameWord, headingX + first.w + 6, 26);
            const slots = readSlots();
            for (let i = 0; i < SLOT_OPTIONS; i++) {
                const y = 58 + i * 22;
                if (i === menu.selected) {
                    // Dark maroon highlight behind the selected row (PKANA.PAL 0x49).
                    for (let row = 0; row < 14; row++) {
                        const dest = (y - 2 + row) * SCREEN_WIDTH;
                        for (let col = 16; col < 280; col++)
                            bg[dest + col] = 0x49;
                    }
                }
                if (i === SAVE_SLOTS) {
                    const cancel = SLOT_WORDS.cancel;
                    drawMenuSprite(bg, cancel, Math.floor((SCREEN_WIDTH - cancel.w) / 2), y);
                    continue;
                }
                const number = losaDigit(i + 1);
                drawMenuSprite(bg, number, 24, y);
                const slot = slots[i];
                if (!slot) {
                    drawMenuSprite(bg, SLOT_WORDS.emptySlot, 42, y);
                    continue;
                }
                // Occupied rows read "N EPISODE 1 LEVEL M" in the original layout.
                drawMenuSprite(bg, SLOT_WORDS.episode, 42, y);
                drawMenuSprite(bg, losaDigit(1), 94, y);
                drawMenuSprite(bg, SLOT_WORDS.level, 110, y);
                const levelNumber = levelDefs.get(slot.levelId)?.number ?? i + 1;
                drawMenuSprite(bg, losaDigit(levelNumber), 147, y);
            }
            drawHint(bg, 'left/right: select   enter: ok   esc: back');
            blit(ctx, bg, fromGame ? undefined : imagePalette('START'));
            break;
        }
        default:
            break;
    }
}
function updateStatus(extra = '') {
    if (transition) {
        const from = levelDefs.get(transition.fromName)?.title ?? transition.fromName;
        const to = levelDefs.get(transition.nextName)?.title ?? transition.nextName;
        status.textContent = `${from} -> ${to} - smooth filter fade - speed ${speedLabel(gameSpeed)} - sound ${speaker.enabled ? 'on' : 'off'} (F6)`;
        return;
    }
    if (menu.screen !== 'playing' && menu.screen !== 'message') {
        const labels = {
            title: 'Title - press any key',
            titleMenu: 'Title menu - Up/Down + Enter, Esc',
            episodeSelect: 'Episode select',
            inGameMenu: 'Main menu - Esc returns to game',
            options: 'Game options',
            help: 'Help - press Esc or any key to return',
            ending: 'Ending',
            slots: `${menu.slotAction === 'save' ? 'Save' : 'Load'} game - select a slot`,
        };
        status.textContent = `${labels[menu.screen] ?? menu.screen} - sound ${speaker.enabled ? 'on' : 'off'} (F6)`;
        return;
    }
    if (playing && game) {
        const p = game.player;
        const title = levelDefs.get(currentLevelName)?.title ?? currentLevelName;
        let weaponState = 'unavailable';
        if (playerCanThrow(p)) {
            if (p.throwing)
                weaponState = 'throwing';
            else if (p.weaponCooldown > 0)
                weaponState = `cooldown ${p.weaponCooldown}`;
            else
                weaponState = 'ready';
        }
        status.textContent =
            `${title} - x ${p.x}, y ${p.y}, vx ${p.vx}, vy ${p.vy}` +
                `${p.grounded ? ' grounded' : ''}${p.ducking ? ' ducking' : ''}` +
                `${p.throwing ? ' throwing' : ''}${p.dying ? (p.deathByFire ? ' fire death' : ' dying') : ''}` +
                ` - score ${p.score ?? 0}, energy ${p.health}, weapon ${p.weapon ?? 'none'} (${weaponState})` +
                ` - ${game.objects.length} objects - speed ${speedLabel(gameSpeed)} - sound ${speaker.enabled ? 'on' : 'off'} (F6)`;
        return;
    }
    status.textContent = `${currentLabel}${extra} - sound ${speaker.enabled ? 'on' : 'off'} (F6)`;
}
function getBytes(file) {
    const data = cache.get(file);
    if (!data)
        throw new Error(`Asset not loaded: ${file}`);
    return data;
}
function ns_main_clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}
function context2d() {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return ctx;
}
/** Show whole presets as 1.0x/2.0x and fractional ones as 0.75x/1.75x. */
function speedLabel(value) {
    return `${value % 1 === 0 ? value.toFixed(1) : String(value)}×`;
}
function updateSpeedButtons() {
    for (const [value, button] of speedButtons) {
        button.classList.toggle('active', value === gameSpeed);
    }
}
/**
 * Debug speed: 1.0x matches the DOSBox pace, higher values run more physics
 * steps per real second (and lower values slow it down). Apply it to the live
 * game immediately; a level started later picks it up in loadLevel().
 */
function setGameSpeed(value) {
    const next = clampGameSpeed(value);
    if (next === gameSpeed)
        return;
    const previousStep = stepMsForSpeed(gameSpeed);
    gameSpeed = next;
    // Keep the fractional step and the sound sequencer in the same phase after
    // a speed change instead of draining a stale, longer accumulator.
    soundAccumulator *= stepMsForSpeed(gameSpeed) / previousStep;
    game?.setSpeed(gameSpeed);
    updateSpeedButtons();
    updateStatus();
}
function setPlaying(value) {
    playing = value;
    for (const [name, button] of levelButtons) {
        button.classList.toggle('active', playing && name === currentLevelName);
    }
    for (const button of debugButtons)
        button.disabled = !value;
    lastFrameTime = performance.now();
    updateStatus();
}
function loadLevel(name, saved) {
    const definition = levelDefs.get(name);
    if (!definition)
        throw new Error(`Level not loaded: ${name}`);
    const file = levelFiles.get(definition.source);
    if (!file)
        throw new Error(`Level asset not loaded: ${definition.source}`);
    if (!playableSheets)
        throw new Error('Player sprite sheet not loaded');
    currentLevelName = name;
    // Game clears marker bytes in place, so each play needs a fresh band copy.
    // The form is passed to the constructor so its stats/cooldown are correct;
    // the original save granularity is a whole level, not a pixel position.
    game = new Game(buildLevel(definition, getBytes(file)), saved?.mode, {
        audio: speaker,
        // Only E1LEV1 band 2 uses the pit-spike strip cycle. Everywhere else tile
        // IDs 4-6 stay on their original static strips or the fire automaton.
        spikeAnimation: definition.id === 'E1LEV1-B2',
    });
    game.setSpeed(gameSpeed);
    if (saved) {
        game.player.score = saved.score;
        game.player.health = saved.health;
        game.player.weapon = saved.weapon ?? undefined;
        game.player.weaponCooldown = 0;
        game.player.throwing = false;
    }
    setPlaying(true);
}
function startLevel(name, saved) {
    transition = null;
    pausedFrame = null;
    loadLevel(name, saved);
    menu.screen = 'playing';
    playSound(speaker, 'uiBeep');
}
/**
 * The ending card (E1END.DAT + the "mean leader of animals is dead" story text)
 * belongs after "Meet the Boss". The bonus level is still shipped as slot 10,
 * but it is a post-game bonus: reach it from the level toolbar, not from the
 * normal level-to-level transition.
 */
const ENDING_LEVEL_ID = 'E1LEV2-B4';
function nextLevelName(name) {
    if (name === ENDING_LEVEL_ID)
        return null;
    const index = LEVEL_DEFINITIONS.findIndex((definition) => definition.id === name);
    if (index < 0 || index + 1 >= LEVEL_DEFINITIONS.length)
        return null;
    return LEVEL_DEFINITIONS[index + 1].id;
}
function renderGame() {
    if (!game || !playableSheets)
        return undefined;
    return game.render(context2d(), playableSheets, getBytes('palette.bin'), ns_game_physics_LEVEL_WIDTH_TILES);
}
function beginTransition(now) {
    if (!game || transition)
        return;
    const indices = renderGame();
    if (!indices)
        return;
    const fromName = currentLevelName;
    const next = nextLevelName(fromName);
    if (!next) {
        // End of episode/demo: show ending screen.
        playSound(speaker, 'tally');
        menu.screen = 'ending';
        menu.returnScreen = 'titleMenu';
        playing = false;
        transition = null;
        game = null;
        pausedFrame = null;
        for (const button of debugButtons)
            button.disabled = true;
        levelButtons.forEach((button) => button.classList.remove('active'));
        updateStatus();
        renderMenuScreen();
        return;
    }
    transition = {
        fromFrame: { width: SCREEN_WIDTH, height: SCREEN_HEIGHT, data: indices },
        toFrame: null,
        startedAt: now,
        fromName,
        nextName: next,
        swapped: false,
    };
    // 0xD636: the remaining health is converted to score with a two-note tally.
    playSound(speaker, 'tally');
    updateStatus();
}
function renderTransition(now) {
    if (!transition || !game)
        return;
    const elapsed = now - transition.startedAt;
    const timing = transitionTiming(elapsed);
    const ctx = context2d();
    const palette = getBytes('palette.bin');
    if (timing.phase === 'done') {
        transition = null;
        renderGame();
        lastFrameTime = now;
        updateStatus();
        return;
    }
    // Load the next band at maximum blur, then cross-fade while both frames carry
    // the same filter strength so the swap is hidden by the smooth effect.
    if (!transition.swapped && timing.phase === 'blur-out') {
        loadLevel(transition.nextName);
        const indices = renderGame();
        transition.toFrame = indices
            ? { width: SCREEN_WIDTH, height: SCREEN_HEIGHT, data: indices }
            : null;
        transition.swapped = true;
        lastFrameTime = now;
    }
    if (timing.phase === 'blur-in' || !transition.toFrame) {
        drawBlurredFrame(ctx, transition.fromFrame, palette, timing.passes);
        return;
    }
    const mix = Math.max(0, Math.min(1, (elapsed - TRANSITION_HALF_MS) / CROSSFADE_MS));
    if (mix < 1) {
        drawBlurredBlend(ctx, transition.fromFrame, transition.toFrame, palette, timing.passes, mix);
    }
    else {
        drawBlurredFrame(ctx, transition.toFrame, palette, timing.passes);
    }
}
function renderCurrent() {
    if (playing) {
        renderGame();
        return;
    }
    if (!currentView)
        return;
    canvas.width = SCREEN_WIDTH;
    canvas.height = SCREEN_HEIGHT;
    const ctx = context2d();
    const palette = getBytes('palette.bin');
    const pixels = getBytes(currentView.meta.file);
    if (currentView.meta.kind === 'tilemap' && sheets) {
        const scroll = viewportX > 0 || viewportY > 0 ? ` scroll ${viewportX},${viewportY}` : '';
        currentLabel = `${currentView.label} â€” ${currentView.meta.width}Ã—${currentView.meta.height} tiles${scroll}`;
        renderLevel(ctx, pixels, ns_game_physics_LEVEL_WIDTH_TILES, sheets, palette, viewportX, viewportY, VIEW_TILES_WIDE, VIEW_TILES_HIGH, backgroundSheet ? { background: backgroundSheet } : {});
    }
    else if ((currentView.meta.kind === 'player' || currentView.meta.kind === 'ui') &&
        currentView.meta.frameSize &&
        currentView.meta.frames) {
        const frames = currentView.meta.frames;
        currentLabel = `${currentView.label} â€” ${frames} frames, 1..${frames} left-to-right/top-to-bottom`;
        drawFrameGrid(ctx, pixels, palette, {
            frameSize: currentView.meta.frameSize,
            frameCount: frames,
            sourceColumns: currentView.meta.columns ?? 16,
            gridColumns: 8,
            scale: 2,
        });
    }
    else {
        currentLabel = `${currentView.label} â€” ${currentView.meta.width}Ã—${currentView.meta.height}`;
        drawIndexed(ctx, pixels, currentView.meta.width, currentView.meta.height, palette, currentView.transparent ? 0 : -1);
    }
    updateStatus();
}
async function boot() {
    const manifest = await loadManifest();
    const palette = await loadBytes(manifest.palette);
    cache.set(manifest.palette, palette);
    const beepButton = document.createElement('button');
    beepButton.textContent = 'Beep test';
    beepButton.addEventListener('click', () => {
        void speaker.play([
            { frequency: 440, ms: 90 },
            { frequency: 554, ms: 90 },
            { frequency: 659, ms: 90 },
            { frequency: 880, ms: 160 },
        ]);
    });
    toolbar?.append(beepButton);
    toolbar?.append(document.createElement('span'));
    const views = [];
    const add = (label, meta, transparent = false) => {
        views.push({ label, meta, transparent });
    };
    for (const [name, meta] of Object.entries(manifest.images))
        add(name, meta);
    for (const [name, meta] of Object.entries(manifest.levels))
        add(name, meta);
    for (const [name, meta] of Object.entries(manifest.tilesets))
        add(name, meta, true);
    for (const [name, meta] of Object.entries(manifest.sprites))
        add(name, meta, true);
    for (const [name, meta] of Object.entries(manifest.ui))
        add(name, meta, true);
    await Promise.all(views.map(async (view) => {
        cache.set(view.meta.file, await loadBytes(view.meta.file));
    }));
    const blocks = manifest.tilesets.E1BLOX;
    const enemies = manifest.tilesets.ENEMYS;
    if (!blocks || !enemies)
        throw new Error('Missing E1BLOX/ENEMYS sheets');
    const blocksSheet = {
        pixels: getBytes(blocks.file),
        columns: blocks.columns ?? 16,
        tileSize: blocks.tileSize ?? 20,
    };
    const enemiesSheet = {
        pixels: getBytes(enemies.file),
        columns: enemies.columns ?? 16,
        tileSize: enemies.tileSize ?? 20,
    };
    sheets = { blocks: blocksSheet, enemies: enemiesSheet };
    const menuMeta = manifest.ui.MENU;
    if (!menuMeta)
        throw new Error('Missing MENU font sheet');
    const fontSheet = {
        pixels: getBytes(menuMeta.file),
        columns: menuMeta.columns ?? 16,
        tileSize: menuMeta.frameSize ?? 20,
    };
    const mount = manifest.images.MOUNT;
    if (!mount)
        throw new Error('Missing MOUNT background');
    backgroundSheet = {
        pixels: maskBackground(getBytes(mount.file)),
        columns: Math.floor(mount.width / (mount.tileSize ?? 20)),
        tileSize: mount.tileSize ?? 20,
    };
    const playerSheets = {};
    for (const [mode, name] of Object.entries(PLAYER_SPRITE_NAMES)) {
        const meta = manifest.sprites[name];
        if (!meta)
            throw new Error(`Missing ${name}.PLA sprite sheet`);
        playerSheets[mode] = {
            pixels: getBytes(meta.file),
            columns: meta.columns ?? 16,
            tileSize: meta.frameSize ?? 20,
        };
    }
    playableSheets = {
        blocks: blocksSheet,
        enemies: enemiesSheet,
        player: playerSheets.default,
        players: playerSheets,
        background: backgroundSheet,
        font: fontSheet,
    };
    // Full-screen PCX art carries its own palette. These files are separate
    // assets from the .idx images, so load them explicitly into the cache.
    await Promise.all([...new Set(Object.values(manifest.images).map((meta) => meta.palette).filter((file) => file !== undefined))].map(async (file) => {
        if (!cache.has(file))
            cache.set(file, await loadBytes(file));
    }));
    for (const name of ['START', 'HELP', 'E1END', 'EPISODE']) {
        const meta = manifest.images[name];
        if (!meta)
            throw new Error(`Missing ${name} image`);
        fullImages.set(name, getBytes(meta.file));
        if (meta.palette)
            imagePalettes.set(name, getBytes(meta.palette));
    }
    for (const [name, meta] of Object.entries(manifest.ui)) {
        uiSheets.set(name, getBytes(meta.file));
    }
    // The skull cursor and episode words are baked into EPISODE.DAT, whose PCX
    // palette differs from PKANA.PAL. Translate them into the gameplay palette so
    // they keep their original colours when blitted over a gameplay frame.
    const episodeMeta = manifest.images.EPISODE;
    if (episodeMeta?.palette) {
        const remap = buildPaletteRemap(getBytes(episodeMeta.palette), getBytes(manifest.palette));
        const source = fullImages.get('EPISODE');
        const translated = new Uint8Array(source.length);
        for (let i = 0; i < source.length; i++)
            translated[i] = remap[source[i]];
        uiSheets.set('EPISODE', translated);
    }
    else {
        uiSheets.set('EPISODE', fullImages.get('EPISODE'));
    }
    const sources = LEVEL_DEFINITIONS.map((definition) => definition.source).filter((source) => source !== undefined);
    for (const source of new Set(sources)) {
        const meta = manifest.levels[source];
        if (!meta)
            throw new Error(`Missing level asset: ${source}`);
        levelFiles.set(source, meta.file);
    }
    currentLevelName = LEVEL_DEFINITIONS[0]?.id ?? currentLevelName;
    if (levelToolbar) {
        for (const definition of LEVEL_DEFINITIONS) {
            const button = document.createElement('button');
            button.textContent = `${definition.number}. ${definition.title}`;
            button.title = `Play ${definition.title} (${definition.source} band ${definition.band + 1})`;
            button.addEventListener('click', () => startLevel(definition.id));
            levelToolbar.append(button);
            levelButtons.set(definition.id, button);
        }
    }
    // Debug controls act on the live Game and are disabled outside a level.
    // They do nothing during the level-complete transition, whose next level
    // is loaded from a fresh band copy anyway.
    function addDebugButton(label, title, action) {
        if (!debugToolbar)
            return;
        const button = document.createElement('button');
        button.textContent = label;
        button.title = title;
        button.disabled = true;
        button.addEventListener('click', () => {
            if (!game || transition)
                return;
            action(game);
            renderGame();
            updateStatus();
        });
        debugToolbar.append(button);
        debugButtons.push(button);
    }
    const giveWeapon = (weapon) => (game) => {
        game.player.weapon = weapon;
        game.player.weaponCooldown = 0;
    };
    const setMode = (mode) => (game) => {
        game.player.mode = mode;
        game.player.weaponCooldown = 0;
        if (mode === 'default')
            game.player.weapon = undefined;
    };
    addDebugButton('Fill energy', 'Refill energy and clear the damage countdown', (game) => {
        game.player.health = HUD_MAX_ENERGY;
        game.player.hurtTimer = 0;
    });
    addDebugButton('Complete level', 'Finish the level and start the exit transition', (game) => {
        game.finished = true;
    });
    debugToolbar?.append(document.createElement('span'));
    addDebugButton('Chainsaw', 'Give the chainsaw weapon', giveWeapon('chainsaw'));
    addDebugButton('Egg', 'Give the egg weapon', giveWeapon('egg'));
    debugToolbar?.append(document.createElement('span'));
    addDebugButton('Pekka', 'Return to default form and clear weapons', setMode('default'));
    addDebugButton('Tebi', 'Switch to tebi mode', setMode('tebi'));
    addDebugButton('Turtle', 'Switch to turtle mode', setMode('turtle'));
    addDebugButton('Agent', 'Switch to FBI agent mode', setMode('agent'));
    addDebugButton('Buble', 'Switch to buble mode', setMode('buble'));
    addDebugButton('Army', 'Switch to army mode', setMode('army'));
    // Speed buttons are deliberately not in debugButtons: they stay enabled at
    // the title screen so the choice also applies to the next level started.
    debugToolbar?.append(document.createElement('span'));
    for (const value of SPEED_OPTIONS) {
        const button = document.createElement('button');
        button.textContent = speedLabel(value);
        button.title = value === 1
            ? 'Match the DOSBox pace (half the old browser speed)'
            : value === 2
                ? 'Old browser default pace'
                : `Run the simulation at ${speedLabel(value)} the DOSBox-matching pace`;
        button.addEventListener('click', () => setGameSpeed(value));
        speedButtons.set(value, button);
        debugToolbar?.append(button);
    }
    updateSpeedButtons();
    const buttons = views.map((view, index) => {
        const button = document.createElement('button');
        button.textContent = view.label;
        button.addEventListener('click', () => {
            transition = null;
            setPlaying(false);
            menu.screen = 'viewer';
            pausedFrame = null;
            viewportX = 0;
            viewportY = 0;
            currentView = view;
            renderCurrent();
            buttons.forEach((other, i) => other.classList.toggle('active', i === index));
            levelButtons.forEach((button) => button.classList.remove('active'));
        });
        toolbar?.append(button);
        return button;
    });
    function openTitleMenu() {
        menu.screen = 'titleMenu';
        menu.selected = 0;
        menu.returnScreen = 'titleMenu';
        playing = false;
        transition = null;
        pausedFrame = null;
        levelButtons.forEach((button) => button.classList.remove('active'));
        for (const button of debugButtons)
            button.disabled = true;
        updateStatus();
    }
    function openEpisodeSelect() {
        menu.screen = 'episodeSelect';
        menu.selected = 0;
        updateStatus();
    }
    function openInGameMenu() {
        if (!game)
            return;
        pausedFrame = renderGame() ?? null;
        menu.screen = 'inGameMenu';
        menu.selected = 0;
        menu.returnScreen = 'playing';
        playing = false;
        for (const button of debugButtons)
            button.disabled = true;
        updateStatus();
        renderMenuScreen();
    }
    function openOptions(returnScreen) {
        menu.screen = 'options';
        menu.selected = 0;
        menu.returnScreen = returnScreen;
        updateStatus();
        renderMenuScreen();
    }
    function openHelp(returnScreen) {
        menu.screen = 'help';
        menu.returnScreen = returnScreen;
        updateStatus();
        renderMenuScreen();
    }
    function openEnding() {
        menu.screen = 'ending';
        menu.returnScreen = 'titleMenu';
        playing = false;
        transition = null;
        game = null;
        pausedFrame = null;
        for (const button of debugButtons)
            button.disabled = true;
        levelButtons.forEach((button) => button.classList.remove('active'));
        updateStatus();
        renderMenuScreen();
    }
    function resumeGame() {
        if (!game) {
            openTitleMenu();
            renderMenuScreen();
            return;
        }
        menu.screen = 'playing';
        setPlaying(true);
        pausedFrame = null;
    }
    function startNewGame() {
        transition = null;
        startLevel(LEVEL_DEFINITIONS[0]?.id ?? currentLevelName);
        menu.screen = 'playing';
    }
    function openSlots(action, returnScreen) {
        if (action === 'save' && !game) {
            showMessage(menu, 'nothing to save', returnScreen);
            renderMenuScreen();
            updateStatus();
            return;
        }
        menu.slotAction = action;
        menu.returnScreen = returnScreen;
        menu.screen = 'slots';
        menu.selected = 0;
        updateStatus();
        renderMenuScreen();
    }
    function closeSlots() {
        const dest = menu.returnScreen;
        menu.screen = dest;
        menu.selected = dest === 'inGameMenu' ? (menu.slotAction === 'save' ? 2 : 1) : 1;
        renderMenuScreen();
        updateStatus();
    }
    function activateSlot() {
        const index = menu.selected;
        if (index === SAVE_SLOTS) {
            closeSlots();
            return;
        }
        if (menu.slotAction === 'save') {
            if (!game) {
                showMessage(menu, 'nothing to save', 'inGameMenu');
            }
            else {
                const ok = writeSlot(index, {
                    levelId: currentLevelName,
                    score: game.player.score ?? 0,
                    health: game.player.health,
                    mode: game.player.mode,
                    weapon: game.player.weapon ?? null,
                });
                showMessage(menu, ok ? `game saved in slot ${index + 1}` : 'could not save game', 'inGameMenu');
            }
            renderMenuScreen();
            updateStatus();
            return;
        }
        const slot = readSlot(index);
        if (!slot || !levelDefs.has(slot.levelId)) {
            showMessage(menu, `slot ${index + 1} is empty`, menu.returnScreen);
            renderMenuScreen();
            updateStatus();
            return;
        }
        startLevel(slot.levelId, slot);
    }
    function activateMenuItem() {
        switch (menu.screen) {
            case 'titleMenu': {
                const item = titleMenuItems()[menu.selected];
                if (!item)
                    return;
                if (item.id === 'start')
                    openEpisodeSelect();
                else if (item.id === 'load')
                    openSlots('load', 'titleMenu');
                else if (item.id === 'quit')
                    showMessage(menu, 'thanks for playing!\npekka kana web port', 'titleMenu');
                renderMenuScreen();
                updateStatus();
                return;
            }
            case 'episodeSelect': {
                const item = episodeMenuItems()[menu.selected];
                if (!item)
                    return;
                if (item.id === 'factory') {
                    startNewGame();
                }
                else {
                    showMessage(menu, 'not available in demo version', 'episodeSelect');
                    renderMenuScreen();
                    updateStatus();
                }
                return;
            }
            case 'inGameMenu': {
                const item = inGameMenuItems()[menu.selected];
                if (!item)
                    return;
                if (item.id === 'start') {
                    openEpisodeSelect();
                    renderMenuScreen();
                }
                else if (item.id === 'load') {
                    openSlots('load', 'inGameMenu');
                }
                else if (item.id === 'save') {
                    openSlots('save', 'inGameMenu');
                }
                else if (item.id === 'options')
                    openOptions('inGameMenu');
                else if (item.id === 'quit') {
                    openTitleMenu();
                    renderMenuScreen();
                }
                return;
            }
            case 'options': {
                const items = optionMenuItems(options);
                const item = items[menu.selected];
                if (!item)
                    return;
                if (item.id === 'help') {
                    openHelp(menu.returnScreen);
                }
                else if (item.id === 'timing') {
                    options.timing = ((options.timing + 1) % 5);
                }
                else if (item.id === 'mainMenu') {
                    if (menu.returnScreen === 'inGameMenu') {
                        menu.screen = 'inGameMenu';
                        menu.selected = 3;
                    }
                    else {
                        openTitleMenu();
                    }
                }
                renderMenuScreen();
                updateStatus();
                return;
            }
            default:
                return;
        }
    }
    function handleMenuInput() {
        if (menu.screen === 'playing' || menu.screen === 'viewer')
            return false;
        if (menu.screen === 'title') {
            if (input.consume('Enter') || input.consume('NumpadEnter') || input.consume('Space') || input.consume('Escape') ||
                input.consume('ArrowUp') || input.consume('ArrowDown') || input.consume('ControlLeft') || input.consume('ControlRight')) {
                openTitleMenu();
                renderMenuScreen();
                return true;
            }
            // any other key: detect via pressed state by consuming common ones is limited; use a simple fallback.
            // We'll also accept F-keys etc via a generic check below in pollInput.
            return false;
        }
        if (menu.screen === 'help' || menu.screen === 'ending' || menu.screen === 'message') {
            if (input.consume('Escape') || input.consume('Enter') || input.consume('NumpadEnter') || input.consume('Space') || input.consume('ControlLeft') || input.consume('ControlRight')) {
                const dest = menu.messageReturn ?? menu.returnScreen;
                if (menu.screen === 'ending') {
                    openTitleMenu();
                    renderMenuScreen();
                    return true;
                }
                if (menu.screen === 'help' && menu.returnScreen === 'playing') {
                    resumeGame();
                    return true;
                }
                if (menu.screen === 'help') {
                    menu.screen = menu.returnScreen;
                    if (menu.screen === 'titleMenu')
                        openTitleMenu();
                    renderMenuScreen();
                    updateStatus();
                    return true;
                }
                menu.screen = dest;
                if (dest === 'titleMenu') {
                    menu.selected = 0;
                }
                if (dest === 'inGameMenu') {
                    menu.selected = 0;
                }
                renderMenuScreen();
                updateStatus();
                return true;
            }
            return false;
        }
        if (menu.screen === 'slots') {
            // The original slot selector is a horizontal row driven by Left/Right
            // (0x11A60 reads arrow keys 0x1a/0x22 and clamps the slot to 1..5).
            if (input.consume('ArrowLeft') || input.consume('ArrowUp')) {
                moveSelection(menu, -1, SLOT_OPTIONS);
                renderMenuScreen();
                return true;
            }
            if (input.consume('ArrowRight') || input.consume('ArrowDown')) {
                moveSelection(menu, 1, SLOT_OPTIONS);
                renderMenuScreen();
                return true;
            }
            if (input.consume('Enter') || input.consume('NumpadEnter') || input.consume('Space')) {
                activateSlot();
                return true;
            }
            if (input.consume('Escape')) {
                closeSlots();
                return true;
            }
            return false;
        }
        const items = menu.screen === 'titleMenu' ? titleMenuItems()
            : menu.screen === 'episodeSelect' ? episodeMenuItems()
                : menu.screen === 'inGameMenu' ? inGameMenuItems()
                    : menu.screen === 'options' ? optionMenuItems(options)
                        : [];
        if (input.consume('ArrowUp')) {
            moveSelection(menu, -1, items.length);
            renderMenuScreen();
            return true;
        }
        if (input.consume('ArrowDown')) {
            moveSelection(menu, 1, items.length);
            renderMenuScreen();
            return true;
        }
        if (input.consume('Enter') || input.consume('NumpadEnter') || input.consume('Space')) {
            activateMenuItem();
            return true;
        }
        if (input.consume('Escape')) {
            if (menu.screen === 'titleMenu') { /* already at top */ }
            else if (menu.screen === 'episodeSelect') {
                openTitleMenu();
                renderMenuScreen();
            }
            else if (menu.screen === 'inGameMenu') {
                resumeGame();
            }
            else if (menu.screen === 'options') {
                if (menu.returnScreen === 'inGameMenu') {
                    menu.screen = 'inGameMenu';
                    menu.selected = 3;
                    renderMenuScreen();
                    updateStatus();
                }
                else {
                    openTitleMenu();
                    renderMenuScreen();
                }
            }
            return true;
        }
        return false;
    }
    function anyKeyPressed() {
        return input.consumeAny();
    }
    function toggleOption(key) {
        if (key === 'F2') {
            options.speedMeter = !options.speedMeter;
            showOptionNotice(`speed meter:${options.speedMeter ? 'on' : 'off'}`);
        }
        else if (key === 'F3') {
            options.blood = !options.blood;
            showOptionNotice(`blood:${options.blood ? 'on' : 'off'}`);
        }
        else if (key === 'F4') {
            options.gamma = ((options.gamma + 1) % 4);
            showOptionNotice(GAMMA_NAMES[options.gamma]);
        }
        else if (key === 'F5') {
            options.paletteFade = !options.paletteFade;
            showOptionNotice(`palette fade:${options.paletteFade ? 'on' : 'off'}`);
        }
        else if (key === 'F6') {
            controls.toggleSound();
            options.sound = speaker.enabled;
            showOptionNotice(`sound:${options.sound ? 'on' : 'off'}`);
        }
        else if (key === 'F7') {
            options.filter = (options.filter + 1) % 11;
            showOptionNotice(FILTER_NAMES[options.filter] ?? FILTER_NAMES[0]);
        }
        updateStatus();
    }
    function pollInput(now) {
        for (const key of ['F2', 'F3', 'F4', 'F5', 'F6', 'F7']) {
            if (input.consume(key))
                toggleOption(key);
        }
        if (optionNoticeTicks > 0)
            optionNoticeTicks--;
        // Redraw menus when the skull spin advances a frame.
        const skullFrame = Math.floor(now / SKULL_FRAME_MS);
        if (skullFrame !== lastSkullFrame) {
            lastSkullFrame = skullFrame;
            if (menu.screen === 'titleMenu' || menu.screen === 'inGameMenu' ||
                menu.screen === 'options' || menu.screen === 'episodeSelect' ||
                menu.screen === 'slots') {
                renderMenuScreen();
            }
        }
        const deltaMs = now - lastFrameTime;
        lastFrameTime = now;
        if (menu.screen === 'title') {
            if (anyKeyPressed()) {
                openTitleMenu();
                renderMenuScreen();
            }
            else {
                // keep showing title
            }
        }
        else if (menu.screen !== 'playing' && menu.screen !== 'viewer') {
            // message/help/ending also handled here
            if (menu.screen === 'message' || menu.screen === 'help' || menu.screen === 'ending') {
                if (anyKeyPressed()) {
                    if (menu.screen === 'ending') {
                        openTitleMenu();
                    }
                    else if (menu.screen === 'help' && menu.returnScreen === 'playing') {
                        resumeGame();
                    }
                    else if (menu.screen === 'help') {
                        menu.screen = menu.returnScreen;
                        if (menu.screen === 'titleMenu')
                            menu.selected = 0;
                    }
                    else {
                        menu.screen = menu.messageReturn;
                    }
                    if (menu.screen !== 'playing')
                        renderMenuScreen();
                    updateStatus();
                }
            }
            else {
                handleMenuInput();
            }
        }
        else if (menu.screen === 'viewer') {
            if (input.consume('Escape')) {
                openTitleMenu();
                renderMenuScreen();
            }
            else if (currentView?.meta.kind === 'tilemap') {
                let dx = 0;
                let dy = 0;
                if (input.isDown('ArrowLeft'))
                    dx = -1;
                else if (input.isDown('ArrowRight'))
                    dx = 1;
                if (input.isDown('ArrowUp'))
                    dy = -1;
                else if (input.isDown('ArrowDown'))
                    dy = 1;
                const nextX = ns_main_clamp(viewportX + dx, 0, ns_game_physics_LEVEL_WIDTH_TILES - VIEW_TILES_WIDE);
                const nextY = ns_main_clamp(viewportY + dy, 0, ns_main_LEVEL_HEIGHT_TILES - VIEW_TILES_HIGH);
                if (nextX !== viewportX || nextY !== viewportY) {
                    viewportX = nextX;
                    viewportY = nextY;
                    renderCurrent();
                }
            }
        }
        else if (playing && game) {
            if (input.consume('Escape')) {
                openInGameMenu();
            }
            else if (input.consume('F1')) {
                openHelp('playing');
            }
            else {
                // Freeze the simulation while the smooth filter is running; only the
                // transition renderer draws during that window.
                if (!transition) {
                    game.update(deltaMs, {
                        left: input.isDown('ArrowLeft'),
                        right: input.isDown('ArrowRight'),
                        jump: input.isDown('ArrowUp'),
                        duck: input.isDown('ArrowDown'),
                        // The callback runs inside a physics step, not once per animation
                        // frame, so a press is never discarded when a frame performs no step.
                        // Consume both keys so a simultaneous press cannot queue a second throw.
                        weapon: () => {
                            const left = input.consume('ControlLeft');
                            const right = input.consume('ControlRight');
                            return left || right;
                        },
                        ctrlHeld: input.isDown('ControlLeft') || input.isDown('ControlRight'),
                    });
                }
                // Death/retry takes precedence: DS:0x0A04 is shared by death completion
                // and level exit, but a finished level must use the smooth-filter transition.
                if (!transition && game.player.deathComplete) {
                    startLevel(currentLevelName);
                    renderGame();
                    updateStatus();
                }
                else {
                    if (!transition && game.finished)
                        beginTransition(now);
                    if (menu.screen !== 'playing') {
                        // e.g. beginTransition moved to the ending screen.
                        renderMenuScreen();
                    }
                    else if (transition) {
                        renderTransition(now);
                    }
                    else {
                        const frame = renderGame();
                        if (frame && optionNoticeTicks > 0) {
                            drawOptionNotice(frame);
                            blit(context2d(), frame);
                        }
                        updateStatus();
                    }
                }
            }
        }
        else {
            // not playing but screen says playing - fallback
            renderMenuScreen();
        }
        // The original BIOS-tick loop advances the six-note sequencer independently
        // of rendering. Use the same cadence as the simulation, including the debug
        // speed multiplier, so sound effects keep their decoded tick durations while
        // a level transition freezes physics. One tick per accumulated game step
        // also matches the two calls per 36.4 Hz original frame as closely as the
        // browser timing allows.
        const soundStep = stepMsForSpeed(gameSpeed);
        soundAccumulator += Math.min(deltaMs, 250);
        while (soundAccumulator >= soundStep) {
            speaker.tick();
            soundAccumulator -= soundStep;
        }
        // Ctrl presses are one-shot inputs for the ~36.4 Hz physics loop. A press
        // that arrived in a frame with no step must survive until the next step.
        input.endFrame(playing && game && menu.screen === 'playing' ? ['ControlLeft', 'ControlRight'] : []);
        requestAnimationFrame(pollInput);
    }
    // Asset viewer buttons (dev tool) - keep functional.
    // Re-wire them to enter viewer mode.
    // (buttons were created above; adjust their click handlers by recreating behavior)
    // We already created them; patch by overriding: simplest to just set initial screen.
    menu.screen = 'title';
    renderMenuScreen();
    updateStatus();
    requestAnimationFrame(pollInput);
}
boot().catch((error) => {
    currentLabel = String(error);
    updateStatus();
    console.error(error);
});
