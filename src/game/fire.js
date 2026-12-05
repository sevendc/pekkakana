/**
 * Animated fire buffer recovered from PKANA.EXE 0xFAD0-0xFC7B.
 *
 * The game keeps a 20x20 grid at DS:0xA96 with one extra seed row. Each frame
 * the seed row is refilled with 0x74 + DS:0xA1B + random(3) + random(16), then
 * every visible cell becomes the rounded-down average of three cells in the
 * row below it. Only values above 0x80 are painted, which makes bright specks
 * rise upward.
 *
 * The missing DS:0xA1B term was the reason an earlier port version looked
 * unlit: the loader sets it to 9 at file offset 0x37FC, so the real seed range
 * is 0x7D..0x8E rather than 0x74..0x83. Event types 0x08/0x09 mutate that byte
 * at runtime, so both seeding entry points accept the current heat.
 */
const FIRE_SIZE = 20;
const FIRE_SEED_ROW = FIRE_SIZE;
const FIRE_LENGTH = FIRE_SIZE * (FIRE_SIZE + 1);
/** DS:0xA1B after the ENEMYS/level loader finishes (PKANA.EXE 0x37FC). */
const FIRE_HEAT = 9;
function createFire(random = Math.random, heat = FIRE_HEAT) {
    const fire = new Uint8Array(FIRE_LENGTH);
    seedFire(fire, random, heat);
    return fire;
}
function seedFire(fire, random, heat) {
    // PKANA.EXE 0xFAD0: random(3) + DS:0xA1B is sampled once per frame, then
    // random(16) is sampled once per seed cell. Event types 0x08/0x09 lower and
    // raise DS:0xA1B between 0 and 9, so the heat is a live parameter.
    const base = 0x74 + heat + Math.floor(random() * 3);
    for (let x = 0; x < FIRE_SIZE; x++) {
        fire[FIRE_SEED_ROW * FIRE_SIZE + x] = base + Math.floor(random() * 16);
    }
}
function at(fire, index) {
    return index >= 0 && index < fire.length ? fire[index] : 0;
}
/** Advance the cellular automaton one frame. */
function stepFire(fire, random = Math.random, heat = FIRE_HEAT) {
    seedFire(fire, random, heat);
    for (let x = 0; x < FIRE_SIZE; x++) {
        for (let y = 0; y < FIRE_SIZE; y++) {
            const index = y * FIRE_SIZE + x;
            let neighbours;
            if (x === 0) {
                neighbours = at(fire, index + 21) + at(fire, index + 39) + at(fire, index + 20);
            }
            else if (x === FIRE_SIZE - 1) {
                neighbours = at(fire, index - FIRE_SIZE) + at(fire, index + 19) + at(fire, index + 20);
            }
            else {
                neighbours = at(fire, index + 21) + at(fire, index + 19) + at(fire, index + 20);
            }
            fire[index] = Math.floor(neighbours / 3);
        }
    }
}
