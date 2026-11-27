# Altitude Casino

Blackjack and Ultimate Texas Hold'em with real casino rules, real odds, animated tables, and a coach. Play money only.

## Play

**Windows:** download `AltitudeCasino-Windows.zip` from the [latest release](https://github.com/drobbowlz/altitude-casino/releases/latest), unzip it, and run `AltitudeCasino.exe`. It updates itself after that.

## The Altitude Launcher
The Windows app opens a launcher first: a library page with what's new, your career numbers and the jackpot, quick-launch tiles for each table, a Downloads page with progress and update history, and Settings. When a release is out, the big button turns into **Update**; after a launcher update it offers **Restart to finish**.

## Stakes levels
Every limit has its own look: low stakes on classic felt in a carpeted room, the main floor with padded leather rails, high limit with burgundy and navy felts in a wood-paneled room, and the high roller salon in black and gold under chandelier light.

## Saves
Each save has its own table name, profile picture (24 casino badges), cash, chips and stats. A new save starts with $100 in cash: build it up from there. Click your name in the lobby to switch saves, start a new one, or reset a save's money or stats, or delete it.

## Roulette
American double-zero roulette from a $10 minimum: a real wheel order, every inside and outside bet (straight, split, street, corner, top line, six line, dozens, columns, even money), table limits the way casinos post them, an optional Atlantic City surrender rule, and a results board with hot and cold numbers. Every payout is checked against all 38 pockets in `test/roulette.js`.

## Promotions and the Altitude Jackpot
Lucky hands pay cash bonuses: suited blackjack, 7-7-7, four of a kind, straight flush, roulette's hot number of the day and back-to-back hits. The rarest hands (suited 7-7-7, a royal flush, or 0 and 00 back to back) win the progressive Altitude Jackpot.

## Cash, chips and the Cashier
You hold **cash** and **chips** separately, like in a real casino. Buy chips at the Cashier in the lobby (or hand cash to the dealer at a table and they change it for you), play with those chips, and when you stand up you carry them away colored up into the fewest chips. Keep them in your tray for the next table, or cash them out at the Cashier. At the table your chip rack shows every stack with its count beside it, and the dealer breaks a bigger chip when you need change. Use **Change chips** on your rack to break a chip into smaller ones or color up. The Cashier's Rewards tab has a daily $25 allowance, comps earned from play, and $25 comeback cash if you go broke.

## What's inside

| Path | What it is |
|---|---|
| `src/engine.js` | Rules engine: shoe, blackjack, poker hand evaluation, Ultimate Texas Hold'em, strategy, odds. No UI. |
| `src/app.js`, `src/style.css`, `src/index.html` | Lobby, tables, animations, sound, stats and odds screens. |
| `src/host.js` | The table host, which acts as referee: seats, bets, timers, turn order and hidden cards. The same code runs solo tables in the app and online tables on the server. |
| `server/` | The multiplayer server (Node + WebSocket). Render deploys it from `render.yaml`. |
| `desktop/launcher/` | Go program that becomes `AltitudeCasino.exe`: serves the game, opens an Edge/Chrome app window, keeps saves in `%APPDATA%\AltitudeCasino`, and auto-updates. |
| `build.py` | Builds `dist/index.html` (web) and `desktop/launcher/casino.html` (desktop, fonts embedded). |
| `release.py` | Builds everything and publishes a GitHub release that installed copies update to. |
| `test/` | Rule simulations and browser tests. |

## Multiplayer

Open a private table and share its 6-character join code, or open a public table anyone can join. Tables seat 5. The server deals every card and settles every bet, so no player's computer can change a result. Each player only ever receives their own hidden cards. Testing covers 3,000 rounds of each game with players joining, leaving and dropping their connection, and chips balance to the cent.

## How updates work

Each release has a `manifest.json` that lists the game file and the `.exe` with SHA-256 checksums. On launch, and every 6 hours, the app reads the latest manifest.

- **New game content:** it downloads `casino.html`, checks the checksum, and shows **Update now** in the lobby. The update applies on a reload, with no restart.
- **New launcher:** it downloads the `.exe`, checks it, and swaps it in by renaming. The new launcher runs the next time the casino is opened.

Downloads are only accepted from github.com over HTTPS, and anything that fails its checksum is discarded.

## Verified numbers

- Blackjack (6 decks, H17, DAS, late surrender, 3:2): 20 million simulated rounds lost **0.549% ± 0.026%**. The published estimate is 0.52%.
- Ultimate Texas Hold'em: the Coach's strategy bets **4.154** units per hand, versus the published optimum of 4.152. The house edge is 2.185% of the Ante.
