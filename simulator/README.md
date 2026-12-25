# CLASP Dot simulator

Dot's behaviour running on a Windows PC, with a pretend phone beside it.

    .\build.ps1 -Test -Run      build, run the checks, open http://localhost:5190

Needs g++ (MinGW-w64) on PATH. If Windows refuses to run the script, use `powershell -ExecutionPolicy Bypass -File build.ps1 -Test -Run`.

| Folder | What it is |
|---|---|
| `core/` | What Dot does and draws. Plain C++17. What it says in the toys is in `lines.h`. |
| `sim/` | The pretend device and phone, and the page that shows them. |
| `tests/` | `test_core.cpp` checks the logic. `sim.check.mjs` uses the simulator with a real mouse: `node tests/sim.check.mjs <folder with node_modules/playwright> <output folder>`. |
| `tools/` | `bake_fonts.py` makes `core/fonts.cpp`; run it after changing `core/faces.h` or the app icons. `ease.py` prints the easing tables in `core/boot.cpp`. |

In `core/`: `app` (what Dot does), `kao` (the face), `motion` (pick up, shake, double tap), `link` (messages), `gfx` (drawing), `boot` (power-on animation).

## How it behaves
![Six things Dot can do: answer a question, a game, focus, ring your phone, greet a friend, friendship](docs/features.png)

- Power on plays the website's enter animation once. Waking from sleep does not. A press skips it.
- The side button moves between the face, the clock, the toys and music. Holding it for 2 s is do not disturb, except on the clock, where it rings your phone.
- **Flip to focus.** Put it face down and it keeps quiet: 25 minutes, or the time you choose. Messages wait, and only your favourite person comes through, as a buzz. It hums when it starts and buzzes when the time is up. Pick it up and it says how long you focused, up to the time you chose, then shows what you missed.
- **Ask Dot.** On the toys card, ask a yes or no question and shake it.
- **Catch.** On the toys card, double tap, then lean it left and right. A heart is 1 point, a cookie is 2, and three misses end the game. The best score is kept.
- **Ring my phone.** Hold the button on the clock. It stops after 30 s, at a press, or when you pick the phone up.
- **Dots say hi.** Near a friend's CLASP, both light up and greet each other by name, once each time you meet. Dot remembers the last eight it met.
- **Friendship.** Picking it up each day, petting it, focusing and meeting others bring you closer, in five steps. The first pick up of the day gets a greeting, and Dot counts the days in a row. It all survives a power off.
- When a song starts, Dot dances for a moment and then the record comes up by itself, unless you are looking at something else.
- With a song loaded, on the music screen a press plays or pauses, a double tap is next and a 2 s hold is previous. The icons show this; they are not touch buttons. To get back to the face, shake it, or let it sleep and press.
- The record's label is the song's album cover, sent over the same link in about 3 seconds. The sample songs have made-up covers; "Use my own cover" loads any picture from your PC.
- Emoji are left out of messages, and letters its fonts do not have (Hindi, for example) show as `?`.

## Fonts
DejaVu (Bitstream Vera licence), Source Han Sans JP and Noto Sans Thai (SIL OFL). Licence texts are in `tools/fonts/`.
