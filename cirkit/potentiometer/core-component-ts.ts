import { AbstractSimulationComponentLogic, IResistorConnection } from '@cirkit/simulation/logic';

// WH148 B10K: 10 kOhm linear ("B" taper) track with 41 click detents.
// The wiper splits the track into two resistors, VCC-OUTPUT and OUTPUT-GND.
// Turn it with the "Knob position" slider in the part's simulation panel.
const TOTAL_OHMS = 10000;
const DETENTS = 41;
const END_OHMS = 1; // contact resistance at the track ends; keeps both resistors non-zero

// Wiper fraction (0 = GND end, 1 = VCC end), snapped to the nearest detent.
export function wiperFraction(positionPct: number): number {
  const clamped = Math.min(100, Math.max(0, positionPct));
  return Math.round((clamped / 100) * (DETENTS - 1)) / (DETENTS - 1);
}

export class SimulationComponentLogic extends AbstractSimulationComponentLogic {
  private upper!: IResistorConnection;
  private lower!: IResistorConnection;

  public init(): void {
    const pin = this.simulation.api.pin;
    const conn = this.simulation.api.connection;
    const vcc = pin.createInputPin('VCC');
    const out = pin.createInputPin('OUTPUT');
    const gnd = pin.createInputPin('GND');
    this.upper = conn.addResistor(vcc, out, TOTAL_OHMS / 2);
    this.lower = conn.addResistor(out, gnd, TOTAL_OHMS / 2);

    const state = this.simulation.runtimeState;
    this.apply(state.getDecimalState('position'));
    state.subscribeToDecimalStateUpdates('position', (pct: number) => this.apply(pct));
  }

  private apply(positionPct: number): void {
    const f = wiperFraction(positionPct);
    const conn = this.simulation.api.connection;
    conn.updateResistor(this.upper, Math.max(END_OHMS, TOTAL_OHMS * (1 - f)));
    conn.updateResistor(this.lower, Math.max(END_OHMS, TOTAL_OHMS * f));
  }
}
