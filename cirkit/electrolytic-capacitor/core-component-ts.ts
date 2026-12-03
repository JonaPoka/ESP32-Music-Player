import { AbstractSimulationComponentLogic, IPin } from '@cirkit/simulation/logic';

// 470 uF electrolytic on the 5 V rail. Modelled at DC as an open circuit (the simulator has no
// capacitor element), plus the one failure that matters when wiring it: reverse polarity.
// shortcut: no ripple filtering or inrush current; revisit if a circuit depends on RC timing.
const REVERSE_LIMIT_V = 0.5; // electrolytics tolerate only a small reverse voltage
const CHECK_US = 100000;

export class SimulationComponentLogic extends AbstractSimulationComponentLogic {
  private plus!: IPin;
  private minus!: IPin;
  public reversed = false;

  public init(): void {
    this.plus = this.simulation.api.pin.createInputPin('+');
    this.minus = this.simulation.api.pin.createInputPin('-');
    const timer = this.simulation.api.timer.createTimer(() => this.check());
    this.simulation.api.timer.startTimer(timer, CHECK_US, true);
  }

  public check(): void {
    const pin = this.simulation.api.pin;
    const reversed = pin.readAnalog(this.minus) - pin.readAnalog(this.plus) > REVERSE_LIMIT_V;
    if (reversed && !this.reversed) {
      this.simulation.log('Electrolytic capacitor is reverse-biased: swap its + and - leads.');
    }
    this.reversed = reversed;
  }
}
