import { AbstractSimulationComponentUI } from '@cirkit/simulation/ui';

export class SimulationComponentUI extends AbstractSimulationComponentUI {
  // SVG path of the lit pixels, one rectangle per horizontal run, in display-pixel units.
  public pixels = '';

  public init(): void {
    this.simulation.outputs.subscribeToEvent('frame', () => this.redraw());
  }

  private redraw(): void {
    const fb = this.simulation.runtimeState.getFrameBuffer('screen');
    if (!fb) return;
    const w = fb.getWidth();
    const h = fb.getHeight();
    let d = '';
    for (let y = 0; y < h; y++) {
      let start = -1;
      for (let x = 0; x <= w; x++) {
        const on = x < w && fb.getPixel(x, y).a > 0;
        if (on && start < 0) start = x;
        if (!on && start >= 0) {
          d += `M${start} ${y}h${x - start}v1h${start - x}z`;
          start = -1;
        }
      }
    }
    this.pixels = d;
    this.simulation.api.triggerUIRefresh();
  }
}
