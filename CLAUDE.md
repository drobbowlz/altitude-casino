# Altitude Casino: notes for Claude

The owner (Danny) is newer to tech: explain new terms in one plain sentence, ship something he can open every session.

## Layout
- `src/engine.js`: pure rules engine (also `require`-able in Node). Keep game logic here, never in `app.js`.
- `src/app.js`: UI. `DESKTOP` mode (set by the launcher) switches storage to the save file and enables the updater UI.
- `desktop/launcher/*.go`: the Windows launcher plus auto-updater. Its update URL is `https://github.com/drobbowlz/altitude-casino/releases/latest/download/manifest.json`.

## Ship an update (players get it automatically)
1. Make the change. Run `python3 build.py`, then check it: `node test/eval.js`, `node test/uth_settle.js`, `python3 test/ui.py`, `python3 test/special.py`.
2. In `version.json`, always bump `version` and write one player-facing line in `notes`. If you changed anything in `desktop/launcher/`, also bump `launcher_version`. Set `min_launcher` to the launcher version the new content needs (only raise it if the page now relies on a new launcher API).
3. If the launcher changed, run `python3 test/update_test.py`. It tests a full update against a local fake server.
4. Commit and push to `main`, then run `python3 release.py`. It builds the exe with Go, stamps the icon with Node, and uploads the release through `gh api` (REST only; GraphQL is unavailable in Claude sessions).
5. Tags are `v<version>`. Never reuse or delete a published release: installed copies may be mid-download.

## Rules accuracy
Rule claims shown in the app are backed by `test/sim.js` (blackjack house edge) and exact combinatorics in `engine.js`. If you change rules or payouts, re-run the simulations and update any numbers quoted in `app.js`.
