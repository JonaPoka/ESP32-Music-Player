import { AbstractSimulationComponentLogic } from '@cirkit/simulation/logic';

// 100 nF ceramic capacitor. The simulator has no capacitor element, so the part is modelled at DC:
// an open circuit, which is what a decoupling or smoothing capacitor is once the circuit settles.
// shortcut: no charge/discharge transients or noise filtering; revisit if firmware depends on RC timing.
export class SimulationComponentLogic extends AbstractSimulationComponentLogic {
  public init(): void {
    this.simulation.api.pin.createInputPin('pin0');
    this.simulation.api.pin.createInputPin('pin1');
  }
}
