# CLASP Dot simulator

Dot's behaviour running on a Windows PC, with a pretend phone beside it.

    .\build.ps1 -Test -Run      build, run the checks, open http://localhost:5190

Needs g++ (MinGW-w64) on PATH. If Windows refuses to run the script, use `powershell -ExecutionPolicy Bypass -File build.ps1 -Test -Run`.

| Folder | What it is |
|---|---|
| `core/` | What Dot does and draws. Plain C++17. |
| `sim/` | The pretend device and phone, and the page that shows them. |
| `tests/` | `test_core.cpp` checks the logic. `sim.check.mjs` uses the simulator with a real mouse: `node tests/sim.check.mjs <folder with node_modules/playwright> <output folder>`. |
| `tools/` | `bake_fonts.py` makes `core/fonts.cpp`; run it after changing `core/faces.h` or the app icons. `ease.py` prints the easing tables in `core/boot.cpp`. |

In `core/`: `app` (what Dot does), `kao` (the face), `motion` (pick up, shake, double tap), `link` (messages), `gfx` (drawing), `boot` (power-on animation).

## How it behaves
- Power on plays the website's enter animation once. Waking from sleep does not. A press skips it.
- The side button moves between the face, the clock and music. Holding it for 2 s is do not disturb.
- With a song loaded, on the music screen a press plays or pauses, a double tap is next and a 2 s hold is previous. The icons show this; they are not touch buttons. To get back to the face, let it sleep and press.
- The record's label is the song's album cover, sent over the same link in about 3 seconds. The sample songs have made-up covers; "Use my own cover" loads any picture from your PC.
- Emoji are left out of messages, and letters its fonts do not have (Hindi, for example) show as `?`.

## Fonts
DejaVu (Bitstream Vera licence), Source Han Sans JP and Noto Sans Thai (SIL OFL). Licence texts are in `tools/fonts/`.
