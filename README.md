# Citadel MFD

Cockpit instruments for Star Citizen, on whatever screens you have: over the game, on a second monitor, on a USB case
display, or on the phone lying next to your keyboard.

![The overlay on its Map tab](docs/overlay.jpg)

The app reads the telemetry service that Star Citizen 5.0 opens on your own PC, plus the game's log file. It does not
inject anything, read the game's memory or play for you.

The [Citadel website](https://www.citadelsc.com) uses the same instruments. Its code is in
[citadel-sc](https://github.com/thibault60000/citadel-sc).

There is no public installer yet. For now you build it yourself, which takes two commands once Rust and Node are
installed.

## Screens

Each screen has its own widgets, tabs, theme and size, and you arrange it directly on the display.

- **Overlay** on top of the game, folded or unfolded with a hotkey. The game must run in borderless windowed mode.
- **Extra monitors**, up to four, including narrow touch strips such as the Xeneon Edge.
- **Trofeo Vision**, Thermalright's USB case display, driven directly.
- **Phones and tablets**. Scan a QR code and your PC serves the page over your local network. Nothing to install on the
  device, no account, and that traffic stays on your network.

| Phone | Touch strip |
| --- | --- |
| ![Flight page on a phone](docs/phone.jpg) | ![Widgets on a 32:9 strip](docs/strip.jpg) |

Ten themes change the look, and each screen can have its own:

| Brass | Phosphor |
| --- | --- |
| ![Brass theme](docs/theme-brass.jpg) | ![Phosphor theme](docs/theme-phosphor.jpg) |

Tabs can follow what you are doing: one in a ship, one on foot, one in a ground vehicle.

## Getting started

You need [Node](https://nodejs.org) 22.12 or later, [Rust](https://rustup.rs) and
[Tauri's prerequisites](https://tauri.app/start/prerequisites/) for your system.

```sh
npm install
npm run bundle
```

That builds the Windows installer. On Linux, ask for an AppImage: `npm run bundle -- --bundles appimage`. Either way the
result is in `src-tauri/target/release/bundle`.

To work on the interface you need neither Rust nor the game:

```sh
npm run preview:ui
```

Then open <http://localhost:1421/preview.html?telemetry=live>. Everything runs in the browser against a simulated game. The
comment at the top of `src/preview/main.ts` lists the other scenarios.

## Connecting the game

In Star Citizen, open Options, then FOIP, and scroll to the bottom:

| Option | Value |
| --- | --- |
| Game Telemetry | Enable |
| Game Telemetry Actions | Enable, if you want buttons that act on the ship |
| Game Telemetry Debug Info | Enable, for FPS, ping and server |
| Game Telemetry Passphrase | Click to copy it, then paste it into the app's settings |
| Local Services Access | Local Only |

`External` opens the service to your whole network. Use it only if the game runs on another PC.

On 4.10 the service is read-only and has to be switched on from the app's Diagnostic panel. If nothing shows up, that same
panel tells you which step is missing.

Buttons go through the game's own list of allowed actions. Dangerous ones (ejecting, cutting all power) have to be
enabled first and are never available from a phone. Self-destruct is never sent. Some functions the service does not offer can be sent as key presses instead. That is off by default, Windows only, and works
only while the game is in the foreground.

## What goes online

Telemetry stays on your PC, with one exception: the friends feature. While the overlay runs, it sends your player name,
friend code, server, ship and location to citadelsc.com, so that friends can see you and distress beacons reach people on
the same server. Turn off "Friends, invites & in-game banners" in the settings and nothing is sent.

## Without a citadelsc.com key

Ship specs, prices and the search come from [citadelsc.com](https://www.citadelsc.com), which only answers builds signed
with its key. Your own build uses the small data set in `src/sample` instead, and draws ships without their 3D model.
Live instruments are not affected.

## Code

| | |
| --- | --- |
| `core/` | Widgets, themes, screen layouts and the telemetry model. The website uses this code too, so it must not import from `src/` or Tauri |
| `src/` | The app's own screens, and the phone page in `src/phone` |
| `src-tauri/` | Windows, hotkeys, log reading, the phone server, the USB display |
| `src-tauri/telemetry/` | The telemetry client, a separate crate with a [simulated game](src-tauri/telemetry/README.md) |

Texts are written in English in the code. Translations live in `core/i18n/messages`.

`npm run check` runs the type checker, linter, formatter, dead code search and tests. For Rust, run `cargo test` in
`src-tauri`, and `cargo test --features mock` in `src-tauri/telemetry`.

Bug reports and pull requests are welcome. For a bug in an instrument, a capture recorded from the Diagnostic panel helps
a lot.

## Linux

Citadel looks for the game in the usual Wine and Proton prefixes. Wayland has no global hotkey, so the overlay is toggled
from the app, and nothing can be drawn over the game inside gamescope.

## License

The code is under the [MIT license](LICENSE). Fonts, game content and the Citadel name and logo are not:
[THIRD-PARTY.md](THIRD-PARTY.md) has the details.

This is an unofficial fan project, not endorsed by or affiliated with the Cloud Imperium or Roberts Space Industries group
of companies. Star Citizen®, Roberts Space Industries® and Cloud Imperium® are registered trademarks of Cloud Imperium
Rights LLC.
