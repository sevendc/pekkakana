/**
 * Level-finish transition built from the original F7 `filter:smooth` pass.
 *
 * The finished frame is frozen and the filter is reapplied more and more times
 * so it softens and darkens toward black. The next band is loaded at maximum
 * darkening while the two frames cross-fade, then the filter is applied fewer
 * times to reveal it. There is no black curtain: the smooth effect itself hides
 * the level swap.
 */
const TRANSITION_HALF_MS = 420;
/** Maximum number of original smooth-filter passes at the midpoint. */
const MAX_SMOOTH_PASSES = 12;
/** Time spent swapping between the two equally smoothed/darkened frames. */
const CROSSFADE_MS = 90;
function smoothstep(value) {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
}
function transitionTiming(elapsedMs, halfMs = TRANSITION_HALF_MS) {
    const elapsed = Math.max(0, elapsedMs);
    if (elapsed >= halfMs * 2) {
        return { phase: 'done', progress: 1, passes: 0 };
    }
    const blurringIn = elapsed < halfMs;
    const progress = smoothstep(blurringIn ? elapsed / halfMs : (elapsed - halfMs) / halfMs);
    const amount = blurringIn ? progress : 1 - progress;
    return {
        phase: blurringIn ? 'blur-in' : 'blur-out',
        progress,
        passes: Math.round(amount * MAX_SMOOTH_PASSES),
    };
}
/** Draw one indexed frame after applying the smooth filter `passes` times. */
function drawBlurredFrame(ctx, frame, palette, passes) {
    const output = ctx.createImageData(frame.width, frame.height);
    const rgba = new Uint8ClampedArray(frame.data.length * 4);
    indexedToRgba(frame.data, palette, rgba, frame.width, frame.height);
    smoothRgbaPasses(rgba, output.data, frame.width, frame.height, passes);
    ctx.putImageData(output, 0, 0);
}
/**
 * Cross-fade two frames while both carry the same smooth-filter strength.
 * `mix` is the weight of `to` (0 = only `from`, 1 = only `to`).
 */
function drawBlurredBlend(ctx, from, to, palette, passes, mix) {
    const output = ctx.createImageData(from.width, from.height);
    const fromRgba = new Uint8ClampedArray(from.data.length * 4);
    const toRgba = new Uint8ClampedArray(to.data.length * 4);
    const fromBlur = new Uint8ClampedArray(fromRgba.length);
    const toBlur = new Uint8ClampedArray(toRgba.length);
    indexedToRgba(from.data, palette, fromRgba, from.width, from.height);
    indexedToRgba(to.data, palette, toRgba, to.width, to.height);
    smoothRgbaPasses(fromRgba, fromBlur, from.width, from.height, passes);
    smoothRgbaPasses(toRgba, toBlur, to.width, to.height, passes);
    const weight = Math.max(0, Math.min(1, mix));
    for (let i = 0; i < output.data.length; i++) {
        output.data[i] = fromBlur[i] + (toBlur[i] - fromBlur[i]) * weight;
    }
    ctx.putImageData(output, 0, 0);
}
