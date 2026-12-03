import { AbstractSimulationComponentLogic, IPin, IWireConnection } from '@cirkit/simulation/logic';

// Power slide switch (SS12D00, SPDT), drawn with a 3-pin rocker image.
// "Acc" is the common pin (to the boost converter IN+). ON joins it to "12v +" (TP4056 OUT+);
// OFF joins it to "Ground", so the boost input is held at 0 V instead of floating.
// Click the part, or use the "Power" toggle in its simulation panel.
export class SimulationComponentLogic extends AbstractSimulationComponentLogic {
  private common!: IPin;
  private on!: IPin;
  private off!: IPin;
  private contact: IWireConnection | null = null;

  public init(): void {
    const pin = this.simulation.api.pin;
    this.off = pin.createInputPin('Ground');
    this.common = pin.createInputPin('Acc');
    this.on = pin.createInputPin('12v +');

    const state = this.simulation.runtimeState;
    this.apply(state.getBooleanState('on'));
    state.subscribeToBooleanStateUpdates('on', (isOn: boolean) => this.apply(isOn));
  }

  private apply(isOn: boolean): void {
    const conn = this.simulation.api.connection;
    if (this.contact) conn.removeWire(this.contact);
    this.contact = conn.addWire(this.common, isOn ? this.on : this.off);
  }
}
