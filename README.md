# Dice Tray for Grid Zero

Roll physical dice where you look, or choose **Throw dice** in Pointer Tools and click a landing spot. This is the dice portion of the Grid Zero trailer's Tabletop module. It runs independently of the tour and battle map. Avoid loading the trailer's Tabletop module alongside it because both register the same command and pointer tool.

## Install privately

1. Open **Cyberdeck → Modules → Installed / Runtime → File…** and select **index.js** from this checkout. You can also drop it on the Modules tab.
2. Review the source and select **Install ext.dice-tray**. This uses Grid's full-access client runtime. Only install a copy you trust.
3. Open **Dice Tray** from the installed modules list, or enter `roll 2d6+3` in the console.

The initial selection is one d20. Tap × to start a different pool, tap dice to add them, and right-click to subtract one. An empty selection defaults to a d20. Use + and − to adjust the total. Turn off **Keep dice** to replace previous throws. **Clear dice** also cancels a throw in progress.

Supported dice are d4, d6, d8, d10, d12, d20 and d100. Try `roll d20 + d4 - 2` or `roll d%`. A d100 uses two d10s, with double zero counting as 100. Each throw allows 40 physical dice and the scene holds 60. The result comes from the orientation of the simulated body, using the bottom face for a d4. After nine seconds of simulation a moving die is read in its current orientation.

Dice and history are local to the session. Size and keep preferences use Grid's profile-local module storage. No server add-on, network calls, telemetry or external assets are required. Grid supplies Three.js, scene, UI, physics and console services. Audio is optional. Rolls are for casual play and are not authenticated multiplayer results.

## Verification

Tested with Grid 0.0.43 (5db81145) in standalone Chromium. No build step. Run `npm test` with Node 24 or later. For the browser test, run `npm run dev -- --host 127.0.0.1 --port 5379 --strictPort` in Grid. In this checkout run:

```sh
npm install --no-save --package-lock=false playwright@1.58.2
npx playwright install chromium
npm run smoke
```

The smoke test uses a disposable browser profile, imports the file in Cyberdeck, rolls each die type, checks reload and disable behavior, restarts the page and uninstalls the module.

## Future catalog listing

Grid fetches GitHub content anonymously. This private repository cannot serve installs or automatic updates from Browse. Keep tokens out of URLs. For private testing use the file import above.

Run `npm run --silent catalog` to print a draft v1 catalog for the committed HEAD. The script pins the Git revision and hashes the committed client bytes. It never publishes. Before listing, decide on licensing and an anonymously accessible distribution location, regenerate the entry for that location and verify a live install. Keep addon.json, package.json and the client manifest version aligned.
