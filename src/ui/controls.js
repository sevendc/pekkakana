/**
 * Shared page controls for the game canvas: Web Audio unlock, sound toggle,
 * fullscreen and on-screen touch controls. Used by both the decoder app and
 * the offline demo, so their UI behaves identically. Each element is optional
 * — a page may omit the toolbar, the joystick, the touch buttons or the
 * fullscreen button.
 */
function setupPageControls(speaker, input) {
    // Browsers only allow Web Audio to start from a user gesture.
    const unlock = () => {
        void speaker.unlock();
    };
    window.addEventListener('keydown', unlock, { once: true });
    window.addEventListener('pointerdown', unlock, { once: true });
    const soundButton = document.querySelector('#sound');
    const fullscreenButton = document.querySelector('#fullscreen');
    const gameFrame = document.querySelector('#game');
    const touchControls = document.querySelector('#touch-controls');
    const touchToggle = document.querySelector('#touch-toggle');
    const pageMain = document.querySelector('main');
    const status = document.querySelector('#status');
    function syncSoundButton() {
        if (!soundButton)
            return;
        soundButton.textContent = `Sound: ${speaker.enabled ? 'on' : 'off'}`;
        soundButton.setAttribute('aria-pressed', String(speaker.enabled));
        soundButton.classList.toggle('active', speaker.enabled);
    }
    function toggleSound() {
        speaker.enabled = !speaker.enabled;
        if (!speaker.enabled)
            speaker.off();
        syncSoundButton();
    }
    soundButton?.addEventListener('click', toggleSound);
    syncSoundButton();
    fullscreenButton?.addEventListener('click', () => {
        if (!gameFrame)
            return;
        if (document.fullscreenElement) {
            void document.exitFullscreen().catch(() => {
                if (status)
                    status.textContent = 'Could not leave fullscreen';
            });
        }
        else {
            void gameFrame.requestFullscreen().catch(() => {
                if (status)
                    status.textContent = 'Fullscreen is unavailable in this browser';
            });
        }
    });
    // Keep the touch keys reachable on a phone while the canvas is fullscreen,
    // and restore them to the page when fullscreen ends.
    document.addEventListener('fullscreenchange', () => {
        const full = !!gameFrame && document.fullscreenElement === gameFrame;
        if (touchControls && gameFrame && pageMain) {
            if (full)
                gameFrame.appendChild(touchControls);
            else
                pageMain.appendChild(touchControls);
        }
        if (fullscreenButton)
            fullscreenButton.textContent = full ? 'Exit fullscreen' : 'Fullscreen';
    });
    // Desktop toggle: lets mouse users try the on-screen controls without a
    // touch screen. Coarse-pointer devices show them by default via CSS.
    function syncTouchToggle() {
        if (!touchToggle)
            return;
        const shown = document.body.classList.contains('show-controls');
        touchToggle.textContent = shown ? 'Hide controls' : 'Touch controls';
        touchToggle.setAttribute('aria-pressed', String(shown));
        touchToggle.classList.toggle('active', shown);
    }
    touchToggle?.addEventListener('click', () => {
        document.body.classList.toggle('show-controls');
        syncTouchToggle();
    });
    syncTouchToggle();
    if (touchControls) {
        /**
         * Virtual joystick: dragging the knob presses the four movement keys.
         * Pointer events cover mouse, pen and touch, so the same widget can be
         * tried with a mouse on a desktop.
         */
        const joystick = touchControls.querySelector('#joystick');
        const knob = joystick?.querySelector('.joystick-knob');
        if (joystick && knob) {
            let activePointer = null;
            const pressed = new Set();
            const setDirection = (code, down) => {
                if (down && !pressed.has(code)) {
                    pressed.add(code);
                    input.setVirtual(code, true);
                }
                else if (!down && pressed.has(code)) {
                    pressed.delete(code);
                    input.setVirtual(code, false);
                }
            };
            const move = (event) => {
                const rect = joystick.getBoundingClientRect();
                const dx = event.clientX - (rect.left + rect.width / 2);
                const dy = event.clientY - (rect.top + rect.height / 2);
                const radius = rect.width / 2 - 24;
                const distance = Math.hypot(dx, dy);
                const scale = distance > radius ? radius / distance : 1;
                knob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
                const x = dx / radius;
                const y = dy / radius;
                setDirection('ArrowLeft', x < -0.35);
                setDirection('ArrowRight', x > 0.35);
                setDirection('ArrowUp', y < -0.35);
                setDirection('ArrowDown', y > 0.35);
            };
            const release = () => {
                knob.style.transform = '';
                for (const code of Array.from(pressed))
                    setDirection(code, false);
                activePointer = null;
            };
            joystick.addEventListener('pointerdown', (event) => {
                if (activePointer !== null)
                    return;
                event.preventDefault();
                activePointer = event.pointerId;
                joystick.setPointerCapture(event.pointerId);
                move(event);
            });
            joystick.addEventListener('pointermove', (event) => {
                if (event.pointerId !== activePointer)
                    return;
                event.preventDefault();
                move(event);
            });
            joystick.addEventListener('pointerup', (event) => {
                if (event.pointerId === activePointer)
                    release();
            });
            joystick.addEventListener('pointercancel', release);
            joystick.addEventListener('lostpointercapture', release);
            joystick.addEventListener('contextmenu', (event) => event.preventDefault());
        }
        // Action buttons feed the same virtual keys as hardware keys. Pointer
        // capture keeps a held key until release even if the pointer slides off.
        for (const button of Array.from(touchControls.querySelectorAll('button[data-key]'))) {
            const code = button.dataset.key;
            const activePointers = new Set();
            button.addEventListener('pointerdown', (event) => {
                event.preventDefault();
                button.setPointerCapture(event.pointerId);
                activePointers.add(event.pointerId);
                button.classList.add('active');
                input.setVirtual(code, true);
            });
            const release = (event) => {
                activePointers.delete(event.pointerId);
                if (activePointers.size > 0)
                    return;
                button.classList.remove('active');
                input.setVirtual(code, false);
            };
            button.addEventListener('pointerup', release);
            button.addEventListener('pointercancel', release);
            button.addEventListener('lostpointercapture', release);
            button.addEventListener('contextmenu', (event) => event.preventDefault());
        }
    }
    return { toggleSound };
}
