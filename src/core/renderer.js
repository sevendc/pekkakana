/** Draw palette-indexed pixels into a canvas using the 768-byte RGB palette. */
function drawIndexed(ctx, pixels, width, height, palette, transparentIndex = -1) {
    const image = ctx.createImageData(width, height);
    const data = image.data;
    for (let i = 0; i < pixels.length; i++) {
        const index = pixels[i];
        const offset = i * 4;
        if (index === transparentIndex) {
            data[offset + 3] = 0;
            continue;
        }
        data[offset] = palette[index * 3] ?? 0;
        data[offset + 1] = palette[index * 3 + 1] ?? 0;
        data[offset + 2] = palette[index * 3 + 2] ?? 0;
        data[offset + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
}
/**
 * Lay a linear sprite strip out as a numbered-in-status grid so individual
 * animation frames can be inspected on the 320x200 viewer canvas.
 */
function drawFrameGrid(ctx, pixels, palette, options) {
    const { frameSize, frameCount, sourceColumns } = options;
    const gridColumns = options.gridColumns ?? 8;
    const scale = options.scale ?? 2;
    const transparentIndex = options.transparentIndex ?? 0;
    const gridRows = Math.ceil(frameCount / gridColumns);
    const width = gridColumns * frameSize * scale;
    const height = gridRows * frameSize * scale;
    const buffer = new Uint8Array(width * height);
    const sourceWidth = sourceColumns * frameSize;
    for (let frame = 0; frame < frameCount; frame++) {
        const gridX = (frame % gridColumns) * frameSize * scale;
        const gridY = Math.floor(frame / gridColumns) * frameSize * scale;
        const sourceX = (frame % sourceColumns) * frameSize;
        const sourceY = Math.floor(frame / sourceColumns) * frameSize;
        for (let y = 0; y < frameSize; y++) {
            for (let x = 0; x < frameSize; x++) {
                const value = pixels[(sourceY + y) * sourceWidth + sourceX + x];
                if (value === transparentIndex)
                    continue;
                for (let sy = 0; sy < scale; sy++) {
                    for (let sx = 0; sx < scale; sx++) {
                        buffer[(gridY + y * scale + sy) * width + gridX + x * scale + sx] = value;
                    }
                }
            }
        }
    }
    const image = ctx.createImageData(width, height);
    for (let i = 0; i < buffer.length; i++) {
        const index = buffer[i];
        const offset = i * 4;
        image.data[offset] = palette[index * 3] ?? 0;
        image.data[offset + 1] = palette[index * 3 + 1] ?? 0;
        image.data[offset + 2] = palette[index * 3 + 2] ?? 0;
        image.data[offset + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
}
