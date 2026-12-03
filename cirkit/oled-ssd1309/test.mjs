// Self-check for the SSD1309 logic script against a mocked Cirkit API.
// Run: node --experimental-strip-types cirkit/oled-ssd1309/test.mjs   (Node >= 22.6)
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'ssd1309-'));
writeFileSync(join(dir, 'mock.mjs'), `export class AbstractSimulationComponentLogic {} export const IPin = 0, ITimer = 0;`);
const src = readFileSync(new URL('./core-component-ts.ts', import.meta.url), 'utf8').replace("'@cirkit/simulation/logic'", "'./mock.mjs'");
writeFileSync(join(dir, 'logic.ts'), src);
const { SimulationComponentLogic } = await import(join(dir, 'logic.ts'));

let slave, tick, frames = 0, vdd = 3.3;
const fb = { px: new Map(), setPixel(x, y, r, g, b, a) { this.px.set(`${x},${y}`, a); } };
const logic = new SimulationComponentLogic();
logic.simulation = {
  api: {
    pin: { createInputPin: (name) => ({ name }), readAnalog: (p) => (p.name === 'VDD' ? vdd : 0) },
    i2c: { createI2CSlave: (addr, scl, sda, cb) => { assert.equal(addr, 0x3c); slave = cb; } },
    timer: { createTimer: (cb) => { tick = cb; return {}; }, startTimer() {} },
  },
  runtimeState: { getFrameBuffer: (id) => (id === 'screen' ? fb : null) },
  outputs: { sendEvent: (id) => { assert.equal(id, 'frame'); frames++; } },
};
logic.init();

const send = (...bytes) => { assert.ok(slave.connect(0x3c, true)); for (const b of bytes) slave.writeByte(b); };
const lit = (x, y) => fb.px.get(`${x},${y}`) === 255;

// U8g2 SSD1309 128x64 init sequence (upright: 0xA1 + 0xC8), then display on.
send(0x00, 0xae, 0xd5, 0xa0, 0xa8, 0x3f, 0xd3, 0x00, 0x40, 0xa1, 0xc8, 0xda, 0x12, 0x81, 0xdf, 0xd9, 0x82, 0xdb, 0x34, 0xa4, 0xa6, 0xaf);

// Page mode: page 0, column 0, byte 0x01 -> top-left pixel.
send(0x00, 0xb0, 0x00, 0x10);
send(0x40, 0x01);
// Horizontal mode across the full screen: last byte 0x80 lands at column 127 page 7 -> bottom-right pixel.
send(0x00, 0x20, 0x00, 0x21, 0x00, 0x7f, 0x22, 0x07, 0x07);
send(0x40, ...new Array(127).fill(0), 0x80);
// Co=1 single-byte framing (Adafruit style): set page 3, column 5 via separate control bytes, write 0xff.
send(0x80, 0x20, 0x80, 0x02, 0x80, 0xb3, 0x80, 0x05, 0x80, 0x10, 0xc0, 0xff);
tick();

assert.ok(lit(0, 0), 'top-left');
assert.ok(lit(127, 63), 'bottom-right');
for (let y = 24; y < 32; y++) assert.ok(lit(5, y), `column 5 row ${y}`);
assert.ok(!lit(1, 0) && !lit(126, 63) && !lit(6, 24), 'neighbours stay dark');
assert.ok(frames > 0);

// Invert, then 180-degree defaults flip the image.
send(0x00, 0xa7); tick();
assert.ok(!lit(0, 0) && lit(1, 0), 'inverted');
send(0x00, 0xa6, 0xa0, 0xc0); tick();
assert.ok(lit(127, 63) && lit(0, 0), 'rotated 180: corners swap');

// Power loss: NACK and dark screen; power back: RAM cleared, display off until 0xAF.
vdd = 0; tick();
assert.equal(slave.connect(0x3c, true), false);
assert.ok(!lit(0, 0));
vdd = 3.3; tick();
send(0x00, 0xaf); tick();
assert.ok(!lit(0, 0) && !lit(127, 63), 'RAM cleared after power cycle');

console.log('ssd1309 logic: all checks passed');
