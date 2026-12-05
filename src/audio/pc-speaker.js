class PcSpeaker {
    constructor() {
        /** DS:0x18C-0x196, six frequency words in the original. */
        this.sequenceFrequencies = [];
        /** DS:0x198-0x19D, six duration bytes in the original. */
        this.sequenceDurations = [];
        this.enabled = true;
    }
    /** Must be called from a user gesture (key/click) to satisfy autoplay rules. */
    async unlock() {
        if (!this.context) {
            this.context = new AudioContext();
            this.gain = this.context.createGain();
            this.gain.gain.value = 0;
            this.gain.connect(this.context.destination);
            this.oscillator = this.context.createOscillator();
            this.oscillator.type = 'square';
            this.oscillator.frequency.value = 440;
            this.oscillator.connect(this.gain);
            this.oscillator.start();
        }
        if (this.context.state === 'suspended') {
            await this.context.resume();
        }
    }
    on(frequency) {
        if (!this.enabled || !this.context || !this.gain || !this.oscillator)
            return;
        const now = this.context.currentTime;
        this.oscillator.frequency.setValueAtTime(Math.max(20, frequency), now);
        this.gain.gain.cancelScheduledValues(now);
        this.gain.gain.setTargetAtTime(0.12, now, 0.005);
    }
    off() {
        if (!this.context || !this.gain)
            return;
        const now = this.context.currentTime;
        this.gain.gain.cancelScheduledValues(now);
        this.gain.gain.setTargetAtTime(0, now, 0.005);
    }
    /**
     * Load the six-note sequencer used by the original sound routine at
     * PKANA.EXE 0x12B09 (lcall 0x111E:0x79). The caller pushes six frequencies
     * followed by six duration bytes. A duration is the number of sequencer
     * ticks that note sounds; the next tick after it reaches zero shifts the
     * arrays left and clears the sixth slot (0x12A90 / lcall 0x111E:0).
     */
    setSequence(frequencies, durations) {
        this.sequenceFrequencies = frequencies.slice(0, 6);
        this.sequenceDurations = durations.slice(0, 6);
    }
    /**
     * One sequencer tick, matching 0x12A90: shift when the leading duration is
     * zero, gate the speaker to the leading frequency, then decrement. Returns
     * the frequency that was output (0 for speaker-off).
     */
    tick() {
        if (!this.enabled) {
            this.stop();
            return 0;
        }
        if (this.sequenceFrequencies.length === 0)
            return 0;
        if (this.sequenceDurations[0] === 0) {
            this.sequenceFrequencies.shift();
            this.sequenceDurations.shift();
        }
        const frequency = this.sequenceFrequencies[0] ?? 0;
        if (frequency > 0)
            this.on(frequency);
        else
            this.off();
        if ((this.sequenceDurations[0] ?? 0) > 0) {
            this.sequenceDurations[0] -= 1;
        }
        return frequency > 0 ? frequency : 0;
    }
    /** Stop the sequencer and silence the speaker without disabling sound. */
    stop() {
        this.sequenceFrequencies = [];
        this.sequenceDurations = [];
        this.off();
    }
    /** Frequency currently scheduled by the sequencer (0 when idle/off). */
    get frequency() {
        return this.sequenceFrequencies[0] ?? 0;
    }
    /** Ticks left for the current note, matching DS:0x198. */
    get remainingTicks() {
        return this.sequenceDurations[0] ?? 0;
    }
    get playing() {
        return this.sequenceFrequencies.length > 0;
    }
    async tone(frequency, ms) {
        await this.unlock();
        this.stop();
        this.on(frequency);
        await new Promise((resolve) => window.setTimeout(resolve, ms));
        this.off();
    }
    async play(notes) {
        await this.unlock();
        this.stop();
        for (const note of notes) {
            this.on(note.frequency);
            await new Promise((resolve) => window.setTimeout(resolve, note.ms));
            this.off();
            await new Promise((resolve) => window.setTimeout(resolve, 20));
        }
    }
}
