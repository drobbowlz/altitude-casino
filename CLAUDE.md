# Altitude Casino: notes for Claude

The owner (Danny) is newer to tech: explain new terms in one plain sentence, ship something he can open every session.

## Layout
- `src/engine.js`: pure rules engine (also `require`-able in Node). Keep game logic here, never in `app.js`. Blackjack and `UTHTable` support many players, each with their own bankroll.
- `src/host.js`: the table host and lobby, which acts as referee. It runs seats, bets, timers and turn order, decides what each player may see, and handles join codes and chat. The **same file** runs on the multiplayer server and inside the page for solo play (a solo table is a private table with no timers).
- `server/server.js`: Node WebSocket server around `host.js`. Render deploys it from `render.yaml` and redeploys on every push to `main`. The free plan sleeps after 15 idle minutes (about a minute to wake up), and its disk is wiped on restart, so the server keeps nothing permanent.
- `src/app.js`: UI only. It draws what the host reports and sends player actions. `TableView` is the shared base; `BJView` and `UTHView` are the two tables. `DESKTOP` mode (set by the launcher) switches storage to the save file and enables the updater UI.
- Money lives on the player's PC as **cash** (`wallet`) and **chips** (`chips`, a count per denomination, from 50¢ up to $5K). The Cashier (lobby) is the only place chips turn back into cash; cash turns into chips at the Cashier or from a dealer at a table (`tableMix` picks a realistic mix). Sitting down moves the chosen chips and cash into an "escrow" record. Leaving colors the table total up (fewest chips) and puts it back in the tray. If the server loses the table (restart or crash), the escrow refunds the chips held before the hand began. The server only tracks amounts and trusts the buy-in until accounts exist. The rack (chips by denomination at the table) is client-side and `reconcile()` keeps it equal to the server's amount.
- **Saves**: `saves` (global key) lists named saves `{id, name, avatar}`; each save's own keys are stored as `s.<id>.<key>` for `wallet, chips, econ, stats, profile, escrow, chip` (see `SCOPED`/`store` in `app.js`). Settings stay global. A new save starts with `START_CASH` ($25); daily allowance and comeback are $25. Pre-1.4 data (top-level `wallet` etc.) migrates into a first save on load, which is also how tests seed a bankroll (`localStorage['altcasino.wallet']` or `{"wallet":5000}` in the desktop `save.json`). Avatars are `AVATARS` in `app.js`; `cleanAvatar` in `host.js` must allow the same index range.
- Flow: lobby → `openSetup` (stakes and house rules) → `openSeatDialog` (chips and cash to bring) → table. Rules can't change at the table. Tables only draw occupied seats (`seatEls`/`hid`), plus open seats while you're standing.
- `test/economy.py` walks cashier → sit down → dealer change → hands → buy at table → leave → cash out, and checks nothing is created or lost.
- `PROTOCOL` in `app.js` and `server.js` must change together whenever messages change incompatibly.
- `desktop/launcher/*.go`: the Windows launcher plus auto-updater. Its update URL is `https://github.com/drobbowlz/altitude-casino/releases/latest/download/manifest.json`.

## Ship an update (players get it automatically)
1. Make the change. Run `python3 build.py`, then check it: `node test/eval.js`, `node test/uth_settle.js`, `node test/host_sim.js` (multiplayer chip balance and hidden cards), `python3 test/ui.py`, `python3 test/special.py`, `python3 test/economy.py`, `python3 test/mp_browser.py bj` and `uth` (three browsers through a local server).
2. In `version.json`, always bump `version` and write one player-facing line in `notes`. If you changed anything in `desktop/launcher/`, also bump `launcher_version`. Set `min_launcher` to the launcher version the new content needs (only raise it if the page now relies on a new launcher API).
3. If the launcher changed, run `python3 test/update_test.py`. It tests a full update against a local fake server.
4. Commit and push to `main`. Changes to `server/` or `src/host.js` go live on Render automatically. Claude sessions cannot create GitHub releases, so build them with `python3 release.py --dry-run` (output in `release/`) and hand the files to Danny. Publishing (manual upload, or a GitHub Action that Danny adds himself) is still his decision; don't add a workflow yourself.
5. Tags are `v<version>`. Never reuse or delete a published release: installed copies may be mid-download.

## Rules accuracy
Rule claims shown in the app are backed by `test/sim.js` (blackjack house edge) and exact combinatorics in `engine.js`. If you change rules or payouts, re-run the simulations and update any numbers quoted in `app.js`.
