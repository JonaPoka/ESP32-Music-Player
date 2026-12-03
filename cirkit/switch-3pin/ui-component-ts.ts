import { AbstractSimulationComponentUI } from '@cirkit/simulation/ui';

export class SimulationComponentUI extends AbstractSimulationComponentUI {
  public on = true;

  public init(): void {
    const state = this.simulation.runtimeState;
    this.on = state.getBooleanState('on');
    state.subscribeToBooleanStateUpdates('on', (isOn: boolean) => {
      this.on = isOn;
      this.simulation.api.triggerUIRefresh();
    });
  }

  public toggle(): void {
    this.simulation.runtimeState.updateBooleanState('on', !this.on);
  }
}
