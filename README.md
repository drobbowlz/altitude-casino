# Altitude Casino

Blackjack and Ultimate Texas Hold'em with real casino rules, real odds, animated tables, and a coach. Play money only.

## Play

**Windows:** download `AltitudeCasino-Windows.zip` from the [latest release](https://github.com/drobbowlz/altitude-casino/releases/latest), unzip it, and run `AltitudeCasino.exe`. It updates itself after that.

## What's inside

| Path | What it is |
|---|---|
| `src/engine.js` | Rules engine: shoe, blackjack, poker hand evaluation, Ultimate Texas Hold'em, strategy, odds. No UI. |
| `src/app.js`, `src/style.css`, `src/index.html` | Lobby, tables, animations, sound, stats and odds screens. |
| `desktop/launcher/` | Go program that becomes `AltitudeCasino.exe`: serves the game, opens an Edge/Chrome app window, keeps saves in `%APPDATA%\AltitudeCasino`, and auto-updates. |
| `build.py` | Builds `dist/index.html` (web) and `desktop/launcher/casino.html` (desktop, fonts embedded). |
| `release.py` | Builds everything and publishes a GitHub release that installed copies update to. |
| `test/` | Rule simulations and browser tests. |

## How updates work

Each release has a `manifest.json` that lists the game file and the `.exe` with SHA-256 checksums. On launch, and every 6 hours, the app reads the latest manifest.

- **New game content:** it downloads `casino.html`, checks the checksum, and shows **Update now** in the lobby. The update applies on a reload, with no restart.
- **New launcher:** it downloads the `.exe`, checks it, and swaps it in by renaming. The new launcher runs the next time the casino is opened.

Downloads are only accepted from github.com over HTTPS, and anything that fails its checksum is discarded.

## Verified numbers

- Blackjack (6 decks, H17, DAS, late surrender, 3:2): 20 million simulated rounds lost **0.549% ± 0.026%**. The published estimate is 0.52%.
- Ultimate Texas Hold'em: the Coach's strategy bets **4.154** units per hand, versus the published optimum of 4.152. The house edge is 2.185% of the Ante.
