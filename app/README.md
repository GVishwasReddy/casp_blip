# CLASP app

The phone app for CLASP Dot, for Android and iPhone from one Kotlin codebase (Compose Multiplatform). It has a demo Dot inside, so all of it works without a device.

    ./gradlew :androidApp:installDebug      Android, on a connected phone
    open iosApp/iosApp.xcodeproj            iPhone, from Xcode (choose your team under Signing first)
    ./gradlew :shared:jvmTest               the checks

Android needs `local.properties` with `sdk.dir=<your Android SDK>`.

| Folder | What it is |
|---|---|
| `shared/.../link` | The messages, in the format of `simulator/core/link.h` |
| `shared/.../device` | State, Bluetooth, the demo Dot, what the phone can tell Dot |
| `shared/.../ui` | Everything on screen. `Kao.kt` is the only place a face is drawn |
| `androidApp`, `iosApp` | The thin shells. Android's also reads notifications and music, if allowed |
| `tools/make_fonts.py` | Makes the small fonts from the simulator's; run it after changing `simulator/core/faces.h` (and copy the change to `Mood.kt`) |
| `tools/device/render.mjs` | Makes the pictures of the device from the website's 3D model and light; run it after the model changes, and copy the numbers it prints to `Device.kt` |
| `tools/dotcore` | Dot's real C++ code as a small program, to test the app against |

## Checks
`DOT_CORE=$(tools/dotcore/build.sh) SHOTS=/some/folder ./gradlew :shared:jvmTest --rerun` also talks to Dot's real code, and saves a picture of the app at slab, fold and flip sizes. Without `--rerun` Gradle may reuse an old result.

## Screen shapes
`shapeOf` in `App.kt` picks one from the window's size and the crease, never from the phone's model: **Stacked** (slab, open flip), **Split** (open fold, tablet, any phone on its side; the seam follows the crease), **Tabletop** (half-folded: Dot above the crease, controls below), **Cover** (outside of a flip: just Dot, swipe to change its face).

## What the device still needs
The app uses the simulator's messages as they are, and adds three. Today's device code acknowledges and ignores them.

| Message | Meaning |
|---|---|
| `FACE\|cool\|0` | Show this face until told otherwise. A number of seconds makes it a short reaction. `FACE\|auto\|0` goes back to normal |
| `MOMENT\|shake\|wow` | From now on make this face when this happens. Ids are in `Mood.kt` (`Moment`) |
| `OWN\|own-1\|> woo\|(^o^)\|(-.-)` | A face the person made: id, line (can be empty), then 1 to 3 versions to go round. Sent before a `FACE` or `MOMENT` that uses the id, and again if it changes |

- **Bluetooth:** the app looks for a serial-port style service and sends the link's lines over it. The ids in `Ble.kt` (`DotService`) are placeholders until the device has its own.
- **Faces of your own** use only the characters in Dot's face font (from `faces.h`), at most 18 in a face and 20 in the line, so the device can draw them as they are.
- **Focus, the toys and friendship** stay on Dot: it does not tell the phone that it is focusing, the best score or how close you are, so the app explains them and shows no numbers.
- **Dots say hi** (`PEER`) needs the owner's name on the device. No message sets it yet, so the app does not ask for one.
- **Do not disturb** can be changed on Dot itself, but Dot does not tell the phone, so the app's switch can be out of date.
- **iPhone** does not let apps read other apps' notifications or music. There the device has to get them from the system itself. It rings when Dot looks for it, but on silent it only vibrates.
