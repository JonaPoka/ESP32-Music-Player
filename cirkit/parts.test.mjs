// Self-check for the passive/power part simulations against a mocked Cirkit API.
// Run: node --experimental-strip-types cirkit/parts.test.mjs   (Node >= 22.6)
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'cirkit-parts-'));
writeFileSync(join(dir, 'mock.mjs'),
  'export class AbstractSimulationComponentLogic {} export const IPin = 0, IResistorConnection = 0, IWireConnection = 0, IVoltageSourceHandle = 0;');

async function load(part) {
  const src = readFileSync(new URL(`./${part}/core-component-ts.ts`, import.meta.url), 'utf8')
    .replace("'@cirkit/simulation/logic'", "'./mock.mjs'");
  writeFileSync(join(dir, `${part}.ts`), src);
  return import(join(dir, `${part}.ts`));
}

// Mock simulation: records resistors/wires, lets the test set pin voltages and runtime state.
function mount(Logic, initialState = {}, props = {}) {
  const volts = {}, state = { ...initialState }, subs = {}, logs = [], wires = new Set(), timers = [], sources = [];
  const logic = new Logic();
  logic.simulation = {
    api: {
      pin: { createInputPin: (name) => ({ name }), readAnalog: (p) => volts[p.name] ?? 0 },
      connection: {
        addResistor: (a, b, r) => ({ a: a.name, b: b.name, r }),
        updateResistor: (h, r) => { h.r = r; return true; },
        addWire: (a, b) => { const w = `${a.name}-${b.name}`; wires.add(w); return w; },
        removeWire: (w) => wires.delete(w),
        addVoltageSource: (p, ref, o) => {
          const s = { pos: p.name, ref: ref.name, v: o.voltage, getVoltage() { return this.v; }, setVoltage(v) { this.v = v; } };
          sources.push(s);
          return s;
        },
      },
      timer: { createTimer: (cb) => { timers.push(cb); return {}; }, startTimer() {} },
    },
    runtimeState: {
      getDecimalState: (k) => state[k], getBooleanState: (k) => state[k],
      updateBooleanState: (k, v) => { state[k] = v; (subs[k] ?? []).forEach((cb) => cb(v)); },
      updateDecimalState: (k, v) => { state[k] = v; },
      subscribeToDecimalStateUpdates: (k, cb) => (subs[k] ??= []).push(cb),
      subscribeToBooleanStateUpdates: (k, cb) => (subs[k] ??= []).push(cb),
    },
    componentProperties: {
      getDecimalComponentProperty: (k) => { if (!(k in props)) throw new Error(`no property ${k}`); return props[k]; },
    },
    log: (m) => logs.push(m),
  };
  logic.init();
  const set = (k, v) => { state[k] = v; (subs[k] ?? []).forEach((cb) => cb(v)); };
  const tick = () => timers.forEach((cb) => cb());
  return { logic, volts, state, set, tick, logs, wires, sources };
}

// Boost converter: regulates when running, passes input minus a diode drop otherwise, UVLO hysteresis.
{
  const { SimulationComponentLogic, boostOutput, boostRunning } = await load('boost-converter');
  assert.equal(boostOutput(true, 3.7, 5), 5);
  assert.equal(boostOutput(true, 6, 5), 5.6);    // can't step down: diode pass-through
  assert.equal(boostOutput(false, 1.5, 5), 1.1);
  assert.equal(boostOutput(false, 0, 5), 0);
  assert.equal(boostRunning(false, 1.95), false);
  assert.equal(boostRunning(false, 2.0), true);
  assert.equal(boostRunning(true, 1.95), true);   // stays on until 1.9 V
  assert.equal(boostRunning(true, 1.85), false);

  const b = mount(SimulationComponentLogic, {}, { outputVoltage: 5.1 });
  assert.ok(b.wires.has('IN--OUT-'));
  assert.deepEqual([b.sources[0].pos, b.sources[0].ref], ['__EMF', 'OUT-']);
  Object.assign(b.volts, { 'IN+': 3.7, 'IN-': 0 });
  b.tick();
  assert.deepEqual([b.state.running, b.sources[0].v, b.state.outputVolts], [true, 5.1, 5.1]);
  b.volts['IN+'] = 0;  // switch off
  b.tick();
  assert.deepEqual([b.state.running, b.sources[0].v], [false, 0]);

  const d = mount(SimulationComponentLogic);  // no property on the part: 5 V default
  d.volts['IN+'] = 4.2;
  d.tick();
  assert.equal(d.sources[0].v, 5);
}

// Potentiometer: divider follows the knob, snapped to 41 detents, never a zero resistor.
{
  const { SimulationComponentLogic, wiperFraction } = await load('potentiometer');
  assert.equal(wiperFraction(0), 0);
  assert.equal(wiperFraction(100), 1);
  assert.equal(wiperFraction(150), 1);
  assert.equal(wiperFraction(51), 0.5);    // 51 % snaps to detent 20 of 40
  assert.equal(wiperFraction(1.2), 0);     // under half a detent from the end
  assert.equal(wiperFraction(1.3), 1 / 40);
  const p = mount(SimulationComponentLogic, { position: 25 });
  const [upper, lower] = [p.logic.upper, p.logic.lower];
  assert.equal(upper.r, 7500);
  assert.equal(lower.r, 2500);
  p.set('position', 0);
  assert.equal(lower.r, 1);
  assert.equal(upper.r, 10000);
}

// Switch: Acc joins 12v+ when on, Ground when off, never both.
{
  const { SimulationComponentLogic } = await load('switch-3pin');
  const s = mount(SimulationComponentLogic, { on: true });
  assert.deepEqual([...s.wires], ['Acc-12v +']);
  s.set('on', false);
  assert.deepEqual([...s.wires], ['Acc-Ground']);
  s.set('on', true);
  assert.deepEqual([...s.wires], ['Acc-12v +']);
}

// TP4056: protection trips and releases with hysteresis; LEDs follow USB and cell voltage.
{
  const { SimulationComponentLogic, protectionOn } = await load('tp4056');
  assert.equal(protectionOn(true, 3.7), true);
  assert.equal(protectionOn(true, 2.3), false);
  assert.equal(protectionOn(false, 2.8), false);  // stays off until 3.0 V
  assert.equal(protectionOn(false, 3.0), true);
  assert.equal(protectionOn(true, 4.35), false);
  assert.equal(protectionOn(false, 4.2), false);  // stays off until 4.1 V
  const t = mount(SimulationComponentLogic);
  assert.ok(t.wires.has('B+-OUT+'));
  Object.assign(t.volts, { 'B+': 3.7, 'B-': 0 });
  t.tick();
  assert.equal(t.logic.fets.r, 0.05);
  assert.deepEqual([t.state.outputOn, t.state.charging, t.state.charged], [true, false, false]);
  t.volts['IN+'] = 5;
  t.tick();
  assert.equal(t.state.charging, true);
  t.volts['B+'] = 4.2;
  t.tick();
  assert.deepEqual([t.state.charging, t.state.charged], [false, true]);
  t.volts['B+'] = 2.3;
  t.tick();
  assert.equal(t.logic.fets.r, 10e6);
  assert.equal(t.state.outputOn, false);
  assert.match(t.logs.at(-1), /tripped at 2.30 V/);
}

// Electrolytic: one warning when reverse-biased.
{
  const { SimulationComponentLogic } = await load('electrolytic-capacitor');
  const c = mount(SimulationComponentLogic);
  Object.assign(c.volts, { '+': 5, '-': 0 });
  c.tick();
  assert.equal(c.logs.length, 0);
  Object.assign(c.volts, { '+': 0, '-': 5 });
  c.tick();
  c.tick();
  assert.equal(c.logs.length, 1);
}

// Ceramic: just registers its pins.
{
  const { SimulationComponentLogic } = await load('ceramic-capacitor');
  mount(SimulationComponentLogic);
}

console.log('cirkit parts: all checks passed');
