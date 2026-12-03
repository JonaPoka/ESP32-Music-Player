---
title: "Portable Music Player"
github: "https://github.com/JonaPoka/ESP32-Music-Player"
description: "ESP32 S3 powered portable music/mp3 player with an oled screen inspired by car radios from the early 2000s. "
created_at: "2026-12-03"
total_time: "2h"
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
