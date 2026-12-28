# Dice Tray for Grid Zero

Roll dice on the floor of a Grid Zero space, aim a throw or pick up a settled die and toss it again. Dice Tray is a free, standalone client module adapted from the Grid Zero trailer.

## Install from GitHub

**Upgrading from `ext.dice-tray`?** Grid treats the new ID as a separate module. Uninstall the old module before installing this one to avoid duplicate commands. Saved preferences, the circular launcher position and custom drawer pins stay with the old ID. Reapply them after installing.

1. Open **Cyberdeck → Modules → Browse → Registries and GitHub**.
2. Paste `https://github.com/TheCuriousNerd/grid-dice-tray` into **GitHub module URL** and select **Find modules**.
3. On **Dice Tray**, select **Review & install**. Review the source, then select **Install ext.thecuriousnerd.dice-tray**. Grid client modules run with full access. Only install code you trust.
4. Open **Dice Tray** from the installed modules list or enter `roll 2d6+3` in the console.

For offline installation, download this repository and import **index.js** using **Cyberdeck → Modules → Installed / Runtime → File…**. Avoid enabling the trailer’s Tabletop module at the same time. Both register the same roll command.

## Roll dice

The initial selection is one d20. Tap × to start a different pool, tap dice to add them, and right-click to subtract one. An empty selection defaults to a d20. Use + and − to adjust the total. Turn off **Keep dice** to replace previous throws. **Clear dice** also cancels a throw in progress.

Supported dice are d4, d6, d8, d10, d12, d20 and d100. Try `roll d20 + d4 - 2` or `roll d%`. A d100 uses two d10s, with double zero counting as 100. Each throw allows 40 physical dice and the scene holds 60. The result comes from the orientation of the simulated body, using the bottom face for a d4. After nine seconds of simulation a moving die is read in its current orientation.

Dice and history are local to the session. Size and keep preferences use Grid's profile-local module storage. No server add-on, network calls, telemetry or external assets are required. Grid supplies Three.js, scene, UI, physics and console services. Audio is optional. Rolls are for casual play and are not authenticated multiplayer results.

## Pick up and rethrow

With **Select** active, use the primary mouse button on a settled die. Click to toss it in place, drag and release to throw, or pause briefly before releasing to drop it gently. Escape returns the die to its starting position. A roll must finish before you can pick up its dice.

In the **Dice Tray** drawer, **Choose dice** opens a quick picker. Click dice to add them, right-click to subtract, and adjust the modifier or roll directly. **Open Dice Tray** opens the full window. Both buttons preserve your pointer mode and can be pinned in custom drawers. The tray’s **Settings** button jumps to **Settings → UI → Buttons** where you can enable the optional Dice Tray circle. It starts hidden.

On Grid clients without toolbar actions, use Cyberdeck or the settings button for **Throw dice** to open the tray.

Select **Throw dice** to aim. Click open space to roll the tray selection or drag a settled die to throw it again. You can add this tool to a custom drawer alongside tools from other modules.

Rethrowing one die keeps the other dice and records a new result without reapplying the original modifier. The original history entry stays intact. Picking up either half of a percentile roll moves both halves and records a single d100 result.

## Verification

Grid Zero 0.0.42 supports the tray and console rolls. The quick picker, toolbar launchers and direct link to the button settings require [Grid toolbar actions](https://github.com/TheCuriousNerd/grid/pull/501). Use a checkout containing that change for the full smoke test. No build step. Run `npm test` with Node 24 or later. For the browser test, run `npm run dev -- --host 127.0.0.1 --port 5379 --strictPort` in Grid. In this checkout run:

```sh
npm install --no-save --package-lock=false playwright@1.58.2
npx playwright install chromium
npm run smoke
```

The smoke test uses a disposable browser profile, imports the file in Cyberdeck, rolls each die type, checks reload and disable behavior, restarts the page and uninstalls the module.

## Registry maintenance

Run `npm run --silent catalog` to generate a minimal v1 catalog pinned to the committed client. For the official directory, follow the [registry submission guide](https://github.com/TheCuriousNerd/grid-module-registry/blob/main/CONTRIBUTING.md) to supply the additional publisher, licensing, compatibility and privacy fields.

## License

[MIT](LICENSE.md) © 2026 Alex Strupinski.
