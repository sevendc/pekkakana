/**
 * Level-finish smoothing derived from the original F7 `filter:smooth`.
 *
 * The EXE's mode-4 pass at 0x2339 uses a five-tap cross on palette indices.
 * Averaging raw indices directly is not visually smooth because PKANA.PAL is
 * not ordered by brightness: neighbouring colours can average into a much
 * brighter index. The original avoids that by first remapping the palette to
 * its low grayscale ramp. This port keeps the level colours, so it applies the
 * same cross topology to RGB channels and darkens each pass instead.
 */
/** Brightness retained per pass. Twelve passes leave roughly 9% brightness. */
const SMOOTH_DARKEN_PER_PASS = 0.82;
function clearBorder(target, width, height) {
    const stride = width * 4;
    for (let x = 0; x < width; x++) {
        const top = x * 4;
        const bottom = (height - 1) * stride + x * 4;
        target[top] = 0;
        target[top + 1] = 0;
        target[top + 2] = 0;
        target[bottom] = 0;
        target[bottom + 1] = 0;
        target[bottom + 2] = 0;
        target[top + 3] = 255;
        target[bottom + 3] = 255;
    }
    for (let y = 0; y < height; y++) {
        const left = y * stride;
        const right = left + (width - 1) * 4;
        target[left] = 0;
        target[left + 1] = 0;
        target[left + 2] = 0;
        target[right] = 0;
        target[right + 1] = 0;
        target[right + 2] = 0;
        target[left + 3] = 255;
        target[right + 3] = 255;
    }
}
/**
 * One symmetric five-tap cross pass over RGB channels. Out-of-bounds
 * neighbours reuse the centre so the image softens instead of wrapping.
 * `darken` scales every averaged channel, pulling the frame toward black.
 */
function smoothRgba(source, target, width, height, darken = SMOOTH_DARKEN_PER_PASS) {
    if (width <= 0 || height <= 0)
        return;
    const stride = width * 4;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const index = y * stride + x * 4;
            const left = index - (x > 0 ? 4 : 0);
            const right = index + (x < width - 1 ? 4 : 0);
            const up = index - (y > 0 ? stride : 0);
            const down = index + (y < height - 1 ? stride : 0);
            for (let channel = 0; channel < 3; channel++) {
                const average = (source[index + channel] +
                    source[left + channel] +
                    source[right + channel] +
                    source[up + channel] +
                    source[down + channel]) / 5;
                target[index + channel] = average * darken;
            }
            target[index + 3] = 255;
        }
    }
    clearBorder(target, width, height);
}
/**
 * Apply `passes` smoothing iterations, ping-ponging between buffers so every
 * pass reads the previous pass rather than partially updated pixels.
 */
function smoothRgbaPasses(source, target, width, height, passes, darken = SMOOTH_DARKEN_PER_PASS) {
    if (passes <= 0 || width <= 0 || height <= 0) {
        if (source !== target)
            target.set(source);
        return;
    }
    const length = width * height * 4;
    let input = source.slice();
    let output = new Uint8ClampedArray(length);
    for (let pass = 0; pass < passes; pass++) {
        smoothRgba(input, output, width, height, darken);
        const previous = input;
        input = output;
        output = previous;
    }
    if (input !== target)
        target.set(input);
}
/** Map palette indices to canvas RGBA pixels using the live game palette. */
function indexedToRgba(indices, palette, target, width, height) {
    for (let pixel = 0; pixel < indices.length && pixel * 4 < target.length; pixel++) {
        const index = indices[pixel];
        const offset = pixel * 4;
        target[offset] = palette[index * 3] ?? 0;
        target[offset + 1] = palette[index * 3 + 1] ?? 0;
        target[offset + 2] = palette[index * 3 + 2] ?? 0;
        target[offset + 3] = 255;
    }
}
