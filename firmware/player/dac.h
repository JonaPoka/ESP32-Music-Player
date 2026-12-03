#pragma once

#include <Adafruit_TLV320DAC3100.h>
#include "pins.h"

inline Adafruit_TLV320DAC3100 codec;

// The ESP32 drives MCLK = 256 x 44.1 kHz (audio output is resampled to a fixed 44.1 kHz),
// so the codec runs straight from MCLK with the PLL off:
//   DAC_fs = MCLK / (NDAC 1 * MDAC 2 * DOSR 128) = 44.1 kHz
//   MDAC * DOSR / 32 = 8 meets the PRB_P1 resource class; DAC_MOD_CLK 5.6 MHz is under the 6.76 MHz max.
// Output goes to the headphone jack; the class-D speaker amp stays off to save power.
inline bool dacBegin() {
  pinMode(PIN_DAC_RST, OUTPUT);
  digitalWrite(PIN_DAC_RST, LOW);
  delay(10);
  digitalWrite(PIN_DAC_RST, HIGH);
  delay(10);

  return codec.begin()
      && codec.setCodecInterface(TLV320DAC3100_FORMAT_I2S, TLV320DAC3100_DATA_LEN_32)  // 32-bit slots from the audio library
      && codec.setCodecClockInput(TLV320DAC3100_CODEC_CLKIN_MCLK)
      && codec.setNDAC(true, 1) && codec.setMDAC(true, 2) && codec.setDOSR(128)
      && codec.setDACDataPath(true, true)
      && codec.configureAnalogInputs(TLV320_DAC_ROUTE_MIXER, TLV320_DAC_ROUTE_MIXER)
      && codec.setDACVolumeControl(false, false)
      && codec.setChannelVolume(false, 0) && codec.setChannelVolume(true, 0)  // 0 dB; user volume is digital in the audio library
      && codec.configureHeadphoneDriver(true, true)
      && codec.configureHPL_PGA(0, true) && codec.configureHPR_PGA(0, true)
      && codec.setHPLVolume(true, 0) && codec.setHPRVolume(true, 0)
      && codec.enableSpeaker(false);
}
