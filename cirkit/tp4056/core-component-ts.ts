import { AbstractSimulationComponentLogic, IPin, IResistorConnection } from '@cirkit/simulation/logic';

// TP4056 USB-C charger module with DW01A + FS8205A battery protection.
// - B+ and OUT+ are the same trace on the board.
// - B- reaches OUT- through the protection MOSFETs, which open on over-discharge or over-charge.
// - With 5 V on IN+/IN-, the charge LEDs follow the cell voltage (red charging, blue full).
// shortcut: the simulator's LiPo is an ideal source, so charging can't raise its voltage and no charge
// current is drawn from USB; over-current/short protection isn't modelled. Revisit with a battery model.
const FET_ON_OHMS = 0.05;     // two FS8205A channels in series
const FET_OFF_OHMS = 10e6;    // open, but keeps the cell referenced so the solver has no floating node
const OVERDISCHARGE_V = 2.4;  // DW01A trip / release thresholds
const OVERDISCHARGE_RELEASE_V = 3.0;
const OVERCHARGE_V = 4.3;
const OVERCHARGE_RELEASE_V = 4.1;
const USB_PRESENT_V = 4.0;
const CHARGE_DONE_V = 4.15;   // the TP4056 terminates at 4.2 V; the cell sits just below once full
const CHECK_US = 50000;

// Next protection state from the cell voltage (true = MOSFETs on).
export function protectionOn(wasOn: boolean, cellV: number): boolean {
  if (wasOn) return cellV > OVERDISCHARGE_V && cellV < OVERCHARGE_V;
  return cellV >= OVERDISCHARGE_RELEASE_V && cellV <= OVERCHARGE_RELEASE_V;
}

export class SimulationComponentLogic extends AbstractSimulationComponentLogic {
  private bPlus!: IPin;
  private bMinus!: IPin;
  private inPlus!: IPin;
  private inMinus!: IPin;
  private fets!: IResistorConnection;
  private fetsOn = true;

  public init(): void {
    const pin = this.simulation.api.pin;
    const conn = this.simulation.api.connection;
    this.bPlus = pin.createInputPin('B+');
    this.bMinus = pin.createInputPin('B-');
    this.inPlus = pin.createInputPin('IN+');
    this.inMinus = pin.createInputPin('IN-');
    conn.addWire(this.bPlus, pin.createInputPin('OUT+'));
    this.fets = conn.addResistor(this.bMinus, pin.createInputPin('OUT-'), FET_ON_OHMS);

    const timer = this.simulation.api.timer.createTimer(() => this.check());
    this.simulation.api.timer.startTimer(timer, CHECK_US, true);
  }

  public check(): void {
    const pin = this.simulation.api.pin;
    const state = this.simulation.runtimeState;
    const cellV = pin.readAnalog(this.bPlus) - pin.readAnalog(this.bMinus);

    const on = protectionOn(this.fetsOn, cellV);
    if (on !== this.fetsOn) {
      this.fetsOn = on;
      this.simulation.api.connection.updateResistor(this.fets, on ? FET_ON_OHMS : FET_OFF_OHMS);
      this.simulation.log(on ? 'TP4056: protection released' : `TP4056: protection tripped at ${cellV.toFixed(2)} V`);
    }

    const usb = pin.readAnalog(this.inPlus) - pin.readAnalog(this.inMinus) >= USB_PRESENT_V;
    state.updateBooleanState('charging', usb && cellV < CHARGE_DONE_V);
    state.updateBooleanState('charged', usb && cellV >= CHARGE_DONE_V);
    state.updateBooleanState('outputOn', on);
  }
}
