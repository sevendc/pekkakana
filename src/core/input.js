const GAME_KEYS = new Set([
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'ControlLeft',
    'ControlRight',
    'Escape',
    'Enter',
    'NumpadEnter',
    'F1',
    'F2',
    'F3',
    'F4',
    'F5',
    'F6',
    'F7',
    'Space',
]);
/** Tracks held keys and one-shot presses for the fixed-timestep game loop. */
class Input {
    constructor(target = window) {
        this.held = new Set();
        this.virtualHeld = new Set();
        this.pressed = new Set();
        target.addEventListener('keydown', (event) => {
            if (!GAME_KEYS.has(event.code))
                return;
            event.preventDefault();
            if (!this.held.has(event.code))
                this.pressed.add(event.code);
            this.held.add(event.code);
        });
        target.addEventListener('keyup', (event) => {
            if (!GAME_KEYS.has(event.code))
                return;
            event.preventDefault();
            this.held.delete(event.code);
        });
        target.addEventListener('blur', () => {
            this.held.clear();
            this.virtualHeld.clear();
            this.pressed.clear();
        });
    }
    /**
     * Press/release a key from on-screen controls (touch/mobile). Virtual keys
     * share held and one-shot state with physical keys, so the game loop needs
     * no special case for them.
     */
    setVirtual(code, down) {
        if (!GAME_KEYS.has(code))
            return;
        if (down) {
            if (!this.isDown(code))
                this.pressed.add(code);
            this.virtualHeld.add(code);
        }
        else {
            this.virtualHeld.delete(code);
        }
    }
    isDown(code) {
        return this.held.has(code) || this.virtualHeld.has(code);
    }
    consume(code) {
        if (!this.pressed.has(code))
            return false;
        this.pressed.delete(code);
        return true;
    }
    consumeAny() {
        if (this.pressed.size === 0)
            return false;
        this.pressed.clear();
        return true;
    }
    /**
     * Clear one-shot presses at the end of an animation frame. Calls that arrive
     * between 60 Hz animation frames and the slower ~36.4 Hz physics steps must
     * be retained by the caller (`keep`) until a step actually consumes them.
     */
    endFrame(keep = []) {
        for (const code of this.pressed) {
            if (!keep.includes(code))
                this.pressed.delete(code);
        }
    }
}
