import { AbstractSimulationComponentLogic, IPin, ITimer } from '@cirkit/simulation/logic';

// SSD1309 128x64 monochrome OLED on I2C. Pins: GND, VDD, SCL, SDA.
const WIDTH = 128;
const HEIGHT = 64;
const PAGES = HEIGHT / 8;
// SA0 tied low on most 2.42" modules; the resistor jumper on the back moves it to 0x3D.
const I2C_ADDRESS = 0x3c;
// Module has an onboard regulator; below this VDD-GND the panel is treated as unpowered.
const MIN_SUPPLY_V = 2.5;
const REFRESH_US = 33333; // ~30 fps
const PIXEL_RGB: [number, number, number] = [110, 204, 218];

// Argument bytes that follow each multi-byte command (SSD1306/SSD1309 datasheets).
// shortcut: scroll commands (0x26/0x27/0x29/0x2A/0xA3) are parsed and ignored, not animated; implement if the firmware uses hardware scroll.
const ARG_COUNT: Record<number, number> = {
  0x20: 1, 0x21: 2, 0x22: 2, 0x26: 6, 0x27: 6, 0x29: 5, 0x2a: 5, 0x81: 1, 0x8d: 1,
  0xa3: 2, 0xa8: 1, 0xd3: 1, 0xd5: 1, 0xd8: 1, 0xd9: 1, 0xda: 1, 0xdb: 1, 0xfd: 1,
};

export class SimulationComponentLogic extends AbstractSimulationComponentLogic {
  private vdd!: IPin;
  private gnd!: IPin;
  private timer!: ITimer;
  private powered = false;
  private dirty = true;

  // GDDRAM: 8 pages x 128 columns, bit 0 = top row of the page.
  private ram = new Uint8Array(WIDTH * PAGES);
  private cmd: number[] = [];
  private expectControl = true;
  private singleByte = false;
  private isData = false;

  private addrMode = 2;
  private col = 0;
  private colStart = 0;
  private colEnd = WIDTH - 1;
  private page = 0;
  private pageStart = 0;
  private pageEnd = PAGES - 1;
  private startLine = 0;
  private offset = 0;
  private segRemap = false;
  private comReverse = false;
  private inverted = false;
  private entireOn = false;
  private displayOn = false;

  public init(): void {
    const pin = this.simulation.api.pin;
    this.gnd = pin.createInputPin('GND');
    this.vdd = pin.createInputPin('VDD');
    const scl = pin.createInputPin('SCL');
    const sda = pin.createInputPin('SDA');

    this.simulation.api.i2c.createI2CSlave(I2C_ADDRESS, scl, sda, {
      connect: () => {
        if (!this.powered) return false; // unpowered chip NACKs
        this.expectControl = true;
        return true;
      },
      writeByte: (b: number) => {
        this.writeByte(b);
        return true;
      },
      // I2C mode only exposes the status byte; bit 6 set = display off.
      readByte: () => (this.displayOn ? 0x00 : 0x40),
    });

    this.timer = this.simulation.api.timer.createTimer(() => this.tick());
    this.simulation.api.timer.startTimer(this.timer, REFRESH_US, true);
    this.tick();
  }

  public writeByte(b: number): void {
    if (this.expectControl) {
      // Control byte: bit 7 Co (only one byte follows), bit 6 D/C#.
      this.singleByte = (b & 0x80) !== 0;
      this.isData = (b & 0x40) !== 0;
      this.expectControl = false;
      return;
    }
    if (this.isData) this.writeData(b);
    else this.writeCommand(b);
    if (this.singleByte) this.expectControl = true;
  }

  private writeCommand(b: number): void {
    this.cmd.push(b);
    if (this.cmd.length <= (ARG_COUNT[this.cmd[0]] ?? 0)) return;
    const [c, a = 0, b2 = 0] = this.cmd;
    this.cmd = [];
    this.dirty = true;

    if (c <= 0x0f) this.col = (this.col & 0x70) | c;
    else if (c <= 0x1f) this.col = ((c & 0x07) << 4) | (this.col & 0x0f);
    else if (c === 0x20) this.addrMode = a & 0x03;
    else if (c === 0x21) { this.colStart = this.col = a & 0x7f; this.colEnd = b2 & 0x7f; }
    else if (c === 0x22) { this.pageStart = this.page = a & 0x07; this.pageEnd = b2 & 0x07; }
    else if (c >= 0x40 && c <= 0x7f) this.startLine = c & 0x3f;
    else if (c === 0xa0 || c === 0xa1) this.segRemap = c === 0xa1;
    else if (c === 0xa4 || c === 0xa5) this.entireOn = c === 0xa5;
    else if (c === 0xa6 || c === 0xa7) this.inverted = c === 0xa7;
    else if (c === 0xae || c === 0xaf) this.displayOn = c === 0xaf;
    else if (c >= 0xb0 && c <= 0xb7) this.page = c & 0x07;
    else if (c >= 0xc0 && c <= 0xcf) this.comReverse = (c & 0x08) !== 0;
    else if (c === 0xd3) this.offset = a & 0x3f;
    // Everything else (contrast, clock, precharge, VCOMH, charge pump, lock) has no visible effect here.
  }

  private writeData(b: number): void {
    this.ram[this.page * WIDTH + (this.col & 0x7f)] = b;
    this.dirty = true;

    const colWrap = this.col >= this.colEnd;
    const pageWrap = this.page >= this.pageEnd;
    if (this.addrMode === 0) {
      // Horizontal: column first, then next page.
      this.col = colWrap ? this.colStart : this.col + 1;
      if (colWrap) this.page = pageWrap ? this.pageStart : this.page + 1;
    } else if (this.addrMode === 1) {
      // Vertical: page first, then next column.
      this.page = pageWrap ? this.pageStart : this.page + 1;
      if (pageWrap) this.col = colWrap ? this.colStart : this.col + 1;
    } else {
      // Page mode (also the reset default): column only, page stays.
      this.col = colWrap ? this.colStart : this.col + 1;
    }
  }

  private tick(): void {
    const pin = this.simulation.api.pin;
    const powered = pin.readAnalog(this.vdd) - pin.readAnalog(this.gnd) >= MIN_SUPPLY_V;
    if (powered !== this.powered) {
      this.powered = powered;
      this.reset();
    }
    if (this.dirty) this.render();
  }

  private reset(): void {
    this.ram.fill(0);
    this.cmd = [];
    this.expectControl = true;
    this.addrMode = 2;
    this.col = this.colStart = 0;
    this.colEnd = WIDTH - 1;
    this.page = this.pageStart = 0;
    this.pageEnd = PAGES - 1;
    this.startLine = this.offset = 0;
    this.segRemap = this.comReverse = this.inverted = this.entireOn = this.displayOn = false;
    this.dirty = true;
  }

  // Lit state of a pixel as seen on the glass (x left to right, y top to bottom).
  public isLit(x: number, y: number): boolean {
    if (!this.powered || !this.displayOn) return false;
    // Panels are mounted so the usual init (0xA1 segment remap + 0xC8 COM reverse) reads upright;
    // the reset defaults (0xA0/0xC0) show the image rotated 180 degrees, as on the real module.
    const col = this.segRemap ? x : WIDTH - 1 - x;
    const line = this.comReverse ? y : HEIGHT - 1 - y;
    const row = (line + this.startLine + this.offset) & 0x3f;
    const on = this.entireOn || ((this.ram[(row >> 3) * WIDTH + col] >> (row & 7)) & 1) === 1;
    return on !== this.inverted;
  }

  private render(): void {
    this.dirty = false;
    const fb = this.simulation.runtimeState.getFrameBuffer('screen');
    if (!fb) return;
    const [r, g, b] = PIXEL_RGB;
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) fb.setPixel(x, y, r, g, b, this.isLit(x, y) ? 255 : 0);
    }
    this.simulation.outputs.sendEvent('frame');
  }
}
