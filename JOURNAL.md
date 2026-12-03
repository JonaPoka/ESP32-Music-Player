---
title: "Portable Music Player"
github: "https://github.com/JonaPoka/ESP32-Music-Player"
description: "ESP32 S3 powered portable music/mp3 player with an oled screen inspired by car radios from the early 2000s. "
created_at: "2026-12-03"
total_time: "4h"
---

# December 3, 2026: Coming up with the plan and finding the parts
<!-- fabricate:entry 4491 -->

## Dec 3, 2026: planning and getting the parts

Finalized the hardware architecture and parts list for the portable player. The goal is a slim, clean, pocket-sized player with tactile controls.

**Key decisions made**:
- **Main board**: Chose an unsoldered ESP32-S3 N16R8 (16 MB Flash / 8 MB PSRAM). Skipping pre-soldered headers will keep the enclosure thin and let me solder thin silicone wires directly to the board.
- **Audio**: Initially I was planning on using a PCM5102A DAC with a separate amplifier but ended up choosing the TLV320DAC3100, which combines an I2S DAC and a stereo headphone amp on one tiny board.
- **Physical controls**: Found a WH148 B10K 41-step potentiometer for the volume knob. It has both the physical stops and tactile clicks which are perfect.
- **Power**: Instead of paying extra for an ESP32 board with a built-in LiPo port, I'm building a compact separate power chain: 3.7V 2000 mAh LiPo → USB-C TP4056 (with protection) → SS12D00 slide switch → 5V boost converter → ESP32-S3 5VIN. Also grabbed a basic resistor/capacitor kit for filtering and battery voltage reading.

For the shell I will most likely use a 3D printer (my friend could borrow his). I might be able to use a CNC machine which would allow me to create custom metallic parts which would be even better.

![](https://fabricate.hackclub-assets.com/ccf7f52dad46547385c0ad687901a3aba4e5afd6604a355ffe41140abd5596ae/image-png/image.png)


**Next steps**: Save enough money to order the parts and wait for shipping. Meanwhile I will study ESP32 development and learn soldering. This is my first hardware project!

**Total time spent: 2h**

# December 3, 2026 (entry 2): Pinout, Wiring Diagram & OLED Simulation
<!-- fabricate:entry 4520 -->

## Dec 3, 2026, Part 2: connecting our parts to a wiring diagram and simulating the screen

Since I had never done a wiring diagram before I had to first find a software to do it in. ChatGPT recommended Crikit Designer to me so I went with that. It is really intuitive and easy to use and I enjoyed putting all the pieces together. Some of the components I chose weren't in Cirkit so I had to create custom components for the TLV320DAC3100 DAC and our OLED screen. Additionally I wanted to simulate software for the OLED screen to figure out what kind UI we will write for it so I created custom simulation logic with the help of Claude so it will act just like a real one.

### Key Progress
- **Full Circuit Wired**: Connected the complete power chain (3.7V 2000 mAh LiPo → TP4056 → power switch → 5V boost converter → ESP32-S3 5V), MicroSD SPI (`GPIO 10, 15, 16, 17`), TLV320DAC3100 I2S + RST (`GPIO 7, 11–14`), B10K volume potentiometer (`GPIO 1`) with a `100 nF` smoothing cap, `470 µF` power-rail filter cap, and three tactile playback buttons (`GPIO 4, 5, 6`).

![](https://fabricate.hackclub-assets.com/7bfb9339cce7cd066184125f1a45914812a5b6c3ebf81138c099444a57668e31/image-png/wiring_diagram.png)


- **Simulated OLED UI**: Added custom I2C SSD1309 simulation behavior to the OLED component and ran a 6-step display verification test. All 6/6 tests passed, including a live "Now playing" UI mockup with a progress bar and timer.

![](https://fabricate.hackclub-assets.com/d94536398427635fc20ad84c135a919ccdfdfa64cfa179f93a664a69b677edb7/image-png/image.png)

**Next steps**: 
- Write a starter firmware for the ESP32. I can't really test audio playback with Cirkit simulation but I will design the systems now.
- 3D model the shell and plan internal component layout.

**Total time spent: 2h**
