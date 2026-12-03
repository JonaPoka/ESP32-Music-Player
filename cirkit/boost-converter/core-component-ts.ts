import { AbstractSimulationComponentLogic, IPin, IVoltageSourceHandle } from '@cirkit/simulation/logic';

// Mini DC-DC boost module (MT3608-style: IN+/IN-/OUT+/OUT-, trimmer-set output).
// - IN- and OUT- are the same ground trace.
// - Running (input above UVLO): output regulates to the set voltage. A boost can't step down, so an
//   input above the set point passes through the Schottky diode instead.
// - Stopped: the inductor and diode still conduct, so the output sits one diode drop below the input.
// The output is an ideal source behind a small resistance, so it can share a net with other drivers
// (such as the ESP32's 5V pin) without a solver conflict.
// shortcut: the input isn't loaded by the output current (no efficiency or battery-draw model) and
// there's no current limit; add an input load resistor fed from the output current if that matters.
const DIODE_DROP_V = 0.4;
const UVLO_ON_V = 2.0;    // starts once the input rises above this
const UVLO_OFF_V = 1.9;   // stops once it falls below this
const OUTPUT_OHMS = 0.1;
const CHECK_US = 10000;

export function boostOutput(running: boolean, vin: number, vset: number): number {
  const passThrough = Math.max(0, vin - DIODE_DROP_V);
  return running ? Math.max(vset, passThrough) : passThrough;
}

export function boostRunning(wasRunning: boolean, vin: number): boolean {
  return wasRunning ? vin >= UVLO_OFF_V : vin >= UVLO_ON_V;
}

export class SimulationComponentLogic extends AbstractSimulationComponentLogic {
  private inPlus!: IPin;
  private inMinus!: IPin;
  private source: IVoltageSourceHandle | null = null;
  private running = false;
  private vset = 5;

  public init(): void {
    const pin = this.simulation.api.pin;
    const conn = this.simulation.api.connection;
    this.inPlus = pin.createInputPin('IN+');
    this.inMinus = pin.createInputPin('IN-');
    const outPlus = pin.createInputPin('OUT+');
    const outMinus = pin.createInputPin('OUT-');
    const emf = pin.createInputPin('__EMF');

    conn.addWire(this.inMinus, outMinus);
    this.source = conn.addVoltageSource(emf, outMinus, { voltage: 0 });
    conn.addResistor(emf, outPlus, OUTPUT_OHMS);
    if (!this.source) this.simulation.log('Boost converter: could not create its output source');

    this.vset = this.readSetVoltage();
    const timer = this.simulation.api.timer.createTimer(() => this.check());
    this.simulation.api.timer.startTimer(timer, CHECK_US, true);
  }

  // The "outputVoltage" property, or 5 V when the part doesn't define it.
  private readSetVoltage(): number {
    try {
      const v = this.simulation.componentProperties.getDecimalComponentProperty('outputVoltage');
      if (Number.isFinite(v) && v > 0) return v;
    } catch {
      // property not defined on this part
    }
    return 5;
  }

  public check(): void {
    const pin = this.simulation.api.pin;
    const vin = pin.readAnalog(this.inPlus) - pin.readAnalog(this.inMinus);
    this.running = boostRunning(this.running, vin);
    const vout = boostOutput(this.running, vin, this.vset);
    if (this.source && Math.abs(this.source.getVoltage() - vout) > 0.001) this.source.setVoltage(vout);

    const state = this.simulation.runtimeState;
    state.updateBooleanState('running', this.running);
    state.updateDecimalState('outputVolts', Math.round(vout * 100) / 100);
  }
}
