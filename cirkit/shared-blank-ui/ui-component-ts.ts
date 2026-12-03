import { AbstractSimulationComponentUI } from '@cirkit/simulation/ui';

// For parts with no visual change while simulating (capacitors, potentiometer, TP4056).
export class SimulationComponentUI extends AbstractSimulationComponentUI {
  public init(): void {}
}
