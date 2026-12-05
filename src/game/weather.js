/**
 * Level weather recovered from PKANA.EXE 0xE323-0xE7A2 (behind the map) and
 * 0xF57B-0xFA3F (after sprites, before water/HUD).
 *
 * The original keeps one pool of 6-byte particle records at DS:0x2272. The
 * header writes the intensity byte DS:0xA1A and the subtype byte DS:0xA1C;
 * subtype 0/1/4 split the pool between the two draw passes (indices below
 * `type >> 1` are behind the map, the rest in front), subtype 2 draws three
 * horizontal wind layers in pass 1, and subtype 3 draws rising sparks in pass 2.
 *
 * Passes also advance their own particles in the original: each record is drawn
 * at its current position and then stepped. The port advances the whole pool
 * once per simulation step and lets the two render passes read the result, so a
 * particle is at most one frame ahead of the binary while both layers stay in
 * the recovered order.
 */
const WEATHER_PARTICLE_COUNT = 0x100;
/** DS:0xA1B after the level loader finishes (PKANA.EXE 0x37FC). */
const DEFAULT_FIRE_HEAT = 9;
/** `random(n)` from 0x1272:0x3D70, returning 0..n-1. */
function rand(random, n) {
    return Math.floor(random() * n);
}
function createWeather(type = 0, subtype = 0, fireHeat = DEFAULT_FIRE_HEAT, extraFlag = false) {
    return {
        type: type & 0xff,
        subtype: subtype & 0xff,
        extraFlag,
        fireHeat: Math.max(0, Math.min(9, Math.floor(fireHeat))),
        particles: Array.from({ length: WEATHER_PARTICLE_COUNT }, () => ({ x: 0, y: 0, age: 0 })),
    };
}
/** 0xDF47: top edge or right edge, chosen by random(2). */
function resetDiagonal(particle, random) {
    if (rand(random, 2) === 0) {
        particle.x = rand(random, 0x13f);
        particle.y = 0;
    }
    else {
        particle.x = 0x13f;
        particle.y = rand(random, 0xc7);
    }
}
/** 0xDFC6: above the screen, drifting down. */
function resetRain(particle, random) {
    particle.x = rand(random, 0x154);
    particle.y = -20;
}
/** 0xE006: right edge, blown left. */
function resetWind(particle, random) {
    particle.x = 0x140;
    particle.y = rand(random, 0xc7);
}
/** 0xE046: bottom edge, rising spark. */
function resetSpark(particle, random) {
    particle.x = rand(random, 0x140);
    particle.y = 0xc8;
}
/** 0xE086: right edge with a fresh flicker age. */
function resetFlicker(particle, random) {
    particle.x = rand(random, 0x140);
    particle.y = rand(random, 0xc8);
    particle.age = 0;
}
function passesThroughDiagonal(particle) {
    return particle.x < 0 || particle.y > 0xc7;
}
function passesThroughRain(particle) {
    return particle.y > 0xc7 || particle.x < 0 || particle.x > 0x154;
}
/** Subtype 4's alternating horizontal jitter and slight vertical drift. */
function stepFlicker(particle, index, random) {
    if (index % 2 === 0)
        particle.x += rand(random, 2);
    else
        particle.x -= rand(random, 2);
    particle.y += 1 - rand(random, 3);
    particle.age++;
}
/**
 * Advance every active weather particle once. Mirrors the loop bounds and
 * per-layer updates in the two original draw passes, including subtype 2's
 * shared boundary index (2 * (type / 3)), which is stepped twice per frame.
 */
function stepWeather(state, random = Math.random) {
    const type = state.type & 0xff;
    if (type === 0)
        return;
    const particles = state.particles;
    const split = type >> 1;
    switch (state.subtype & 0xff) {
        case 0:
            for (let i = 0; i < split; i++) {
                const particle = particles[i];
                if (passesThroughDiagonal(particle))
                    resetDiagonal(particle, random);
                particle.x -= 5;
                particle.y += 5;
            }
            for (let i = split; i <= type; i++) {
                const particle = particles[i];
                if (passesThroughDiagonal(particle))
                    resetDiagonal(particle, random);
                particle.x -= 7;
                particle.y += 7;
            }
            break;
        case 1:
            for (let i = 0; i < split; i++) {
                const particle = particles[i];
                if (passesThroughRain(particle))
                    resetRain(particle, random);
                particle.y += 1;
            }
            for (let i = split; i <= type; i++) {
                const particle = particles[i];
                if (passesThroughRain(particle))
                    resetRain(particle, random);
                particle.x += 1 - rand(random, 3);
                particle.y += 2 - rand(random, 2);
            }
            break;
        case 2: {
            const count = Math.floor(type / 3);
            for (let i = 0; i <= count; i++) {
                const particle = particles[i];
                if (particle.x < 0)
                    resetWind(particle, random);
                particle.x -= 1;
            }
            for (let i = count + 1; i <= count * 2; i++) {
                const particle = particles[i];
                if (particle.x < 0)
                    resetWind(particle, random);
                particle.x -= 2;
            }
            for (let i = count * 2; i <= type; i++) {
                const particle = particles[i];
                if (particle.x < 0)
                    resetWind(particle, random);
                particle.x -= 3;
            }
            break;
        }
        case 3:
            for (let i = 0; i <= type; i++) {
                const particle = particles[i];
                if (particle.y < 0)
                    resetSpark(particle, random);
                // 5 - random(y / 20), so sparks accelerate as they rise.
                particle.y -= 5 - rand(random, Math.floor(particle.y / 20));
            }
            break;
        case 4:
            for (let i = 0; i < split; i++) {
                const particle = particles[i];
                if (particle.age > 0x10)
                    resetFlicker(particle, random);
                stepFlicker(particle, i, random);
            }
            for (let i = split; i <= type; i++) {
                const particle = particles[i];
                if (particle.age > 0x20)
                    resetFlicker(particle, random);
                stepFlicker(particle, i, random);
            }
            break;
        default:
            break;
    }
}
/**
 * Event-pass controls at 0x557A-0x563A. Returns true when the event type was a
 * weather/fire control so the caller can skip the exit and portal branches.
 */
function applyWeatherEvent(state, eventType) {
    switch (eventType) {
        case 0x08:
            if (state.fireHeat !== 0)
                state.fireHeat--;
            return true;
        case 0x09:
            if (state.fireHeat !== 9)
                state.fireHeat++;
            return true;
        case 0x0a:
            state.type = 0;
            return true;
        case 0x0b:
            state.type = 0x0a;
            return true;
        case 0x0c:
            state.type = 0x64;
            return true;
        case 0x0d:
            state.type = 0xff;
            return true;
        case 0x0e:
            state.extraFlag = true;
            return true;
        case 0x0f:
            state.extraFlag = false;
            return true;
        default:
            return false;
    }
}
function putPixel(buffer, width, height, x, y, color) {
    if (x < 0 || x >= width || y < 0 || y >= height)
        return;
    buffer[y * width + x] = color & 0xff;
}
/**
 * Weather pass at 0xE323-0xE7A2. The original runs it inside the background
 * renderer, so these particles sit behind the level tiles.
 */
function drawWeatherPass1(buffer, width, height, weather) {
    const type = weather.type & 0xff;
    if (type === 0)
        return;
    const particles = weather.particles;
    const split = type >> 1;
    switch (weather.subtype & 0xff) {
        case 0:
            for (let i = 0; i < split; i++) {
                const { x, y } = particles[i];
                for (let layer = 0; layer <= 5; layer++) {
                    putPixel(buffer, width, height, x - layer, y + layer, 0x28 + layer);
                }
            }
            break;
        case 1:
            for (let i = 0; i < split; i++) {
                putPixel(buffer, width, height, particles[i].x, particles[i].y, 0x79);
            }
            break;
        case 2: {
            const count = Math.floor(type / 3);
            for (let i = 0; i <= count; i++) {
                putPixel(buffer, width, height, particles[i].x, particles[i].y, 0x73);
            }
            for (let i = count + 1; i <= count * 2; i++) {
                putPixel(buffer, width, height, particles[i].x, particles[i].y, 0x7b);
            }
            for (let i = count * 2; i <= type; i++) {
                putPixel(buffer, width, height, particles[i].x, particles[i].y, 0x7f);
            }
            break;
        }
        case 3:
            // Subtype 3 has no behind-the-map layer.
            break;
        case 4:
            for (let i = 0; i < split; i++) {
                const particle = particles[i];
                const color = particle.age < 8 ? 0x80 + particle.age : 0x90 - particle.age;
                putPixel(buffer, width, height, particle.x, particle.y, color);
            }
            break;
        default:
            break;
    }
}
/**
 * Weather pass at 0xF57B-0xFA3F, called after sprites/effects and before the
 * water reflection and HUD.
 */
function drawWeatherPass2(buffer, width, height, weather) {
    const type = weather.type & 0xff;
    if (type === 0)
        return;
    const particles = weather.particles;
    const split = type >> 1;
    switch (weather.subtype & 0xff) {
        case 0:
            for (let i = split; i <= type; i++) {
                const { x, y } = particles[i];
                for (let layer = 0; layer <= 7; layer++) {
                    putPixel(buffer, width, height, x - layer, y + layer, 0x2a + layer);
                }
            }
            break;
        case 1:
            for (let i = split; i <= type; i++) {
                putPixel(buffer, width, height, particles[i].x, particles[i].y, 0x7f);
            }
            break;
        case 2:
            // All subtype 2 particles belong to pass 1.
            break;
        case 3:
            for (let i = 0; i <= type; i++) {
                const { x, y } = particles[i];
                const inside = x >= 0 && x < width && y >= 0 && y < height;
                const sample = inside ? buffer[y * width + x] : 0;
                // 0x11DE:0x11E samples the composited pixel, then the five putpixels at
                // 0xF7E8-0xF8B0 draw a plus: bright centre, sample+1 arms.
                putPixel(buffer, width, height, x, y, sample + 3);
                putPixel(buffer, width, height, x + 1, y, sample + 1);
                putPixel(buffer, width, height, x - 1, y, sample + 1);
                putPixel(buffer, width, height, x, y + 1, sample + 1);
                putPixel(buffer, width, height, x, y - 1, sample + 1);
            }
            break;
        case 4:
            for (let i = split; i <= type; i++) {
                const particle = particles[i];
                const color = particle.age < 0x10 ? 0x80 + particle.age : 0xa0 - particle.age;
                putPixel(buffer, width, height, particle.x, particle.y, color);
            }
            break;
        default:
            break;
    }
}
