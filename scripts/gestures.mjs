import assert from 'node:assert/strict';

// Use the actual drawer controls and pointer routing with a second, unrelated
// module. This fixture exists only in the disposable smoke profile.
export async function checkGestures(page) {
  const bar = page.locator('[data-widget-kind="core.ui:canvas-tools"]');
  const toggle = bar.locator('[data-drawer-switch]');
  const tool = (id) => bar.locator('[data-tool="' + id + '"]');
  const spawn = 'ext.thecuriousnerd.dice-tray:throw-dice';
  const choose = 'ext.thecuriousnerd.dice-tray:choose-dice',
    open = 'ext.thecuriousnerd.dice-tray:open-tray';
  const inspect = () =>
    page.evaluate(() => {
      const tray = window.grid.modules.get('ext.thecuriousnerd.dice-tray');
      return { held: !!tray.hold, dice: tray.api.getDice(), history: tray.api.getHistory() };
    });
  const center = async (index = 0) =>
    page.evaluate((i) => {
      const m = window.grid.modules,
        scene = m.get('core.scene');
      const pt = new window.THREE.Vector3(...m.get('ext.thecuriousnerd.dice-tray').api.getDice()[i].position).project(
        scene.api.getInteractionCamera(),
      );
      return [((pt.x + 1) * innerWidth) / 2, ((1 - pt.y) * innerHeight) / 2];
    }, index);
  const settle = () =>
    page.waitForFunction(() => !window.grid.modules.get('ext.thecuriousnerd.dice-tray').api.isRolling(), null, {
      timeout: 30000,
    });
  const startDrag = async (index = 0) => {
    const [x, y] = await center(index);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 64, y + 35, { steps: 6 });
    assert.ok((await inspect()).held, 'press captures a settled die');
  };
  await page.evaluate(async () => {
    const m = window.grid.modules;
    for (const w of [...m.get('core.ui').windowManager.windows])
      if (['cyberdeck', 'ext.thecuriousnerd.dice-tray:tray', 'pointer-tools'].includes(w.kind)) w.close();
    m.get('core.scene').api.setViewMode('flatland');
    m.get('ext.thecuriousnerd.dice-tray').api.clear();
    await m.installFromCode(
      `
      export const manifest={id:'ext.pointer-probe',name:'Probe',version:'1.0.0',dependencies:['core.ui']};
      export default {onLoad(grid,ctx){
        this.calls=0;
        ctx.use(grid.modules.get('core.ui').api.registerPointerTool({
          id:'mark',label:'Probe',icon:'ruler',onStart:()=>{this.calls++}
        },{owner:grid.moduleId}));
      }};
    `,
      { id: 'ext.pointer-probe' },
    );
  });
  await toggle.click({ button: 'right' });
  await page.getByText('Manage drawers…', { exact: true }).click();
  const editor = page.locator('.grid-window [data-drawer-editor]');
  await editor.locator('[aria-label="Active drawer"]').selectOption({ label: 'Dice Tray' });
  assert.deepEqual(
    await bar
      .locator('[data-row=drawing] [data-tool]')
      .evaluateAll((nodes) => nodes.map((n) => n.dataset.tool)),
    [choose, open, spawn],
  );
  await editor.locator('input').fill('Game night');
  await editor.locator('input').press('Enter');
  for (const id of ['ext.pointer-probe:mark', spawn, choose, open, 'draw']) {
    await editor.locator('[aria-label="Add tool to drawer"]').selectOption(id);
  }
  await page.evaluate(() => {
    for (const w of [...window.grid.modules.get('core.ui').windowManager.windows])
      if (w.kind === 'pointer-tools') w.close();
  });
  const popup = page.locator('.grid-dice-picker');
  const tray = page.locator('.grid-dice-tray:not(.grid-dice-picker)');
  await tool('default').click();
  await tool(choose).click();
  const d6 = popup.getByLabel('Add a d6');
  await d6.click({ clickCount: 3 });
  await d6.click({ button: 'right' });
  assert.equal(await popup.locator('.grid-dice-formula').innerText(), '2d6');
  assert.equal(await tray.count(), 0);
  await popup.locator('.grid-dice-roll').click();
  await settle();
  assert.equal((await inspect()).dice.length, 2);
  await page.keyboard.press('Escape');
  await popup.waitFor({ state: 'detached' });
  await tool(open).click();
  assert.equal(await tray.locator('.grid-dice-formula').innerText(), '2d6');
  await tray.locator('.grid-dice-undo').click();
  await tray.getByLabel('Dice Tray button settings').click();
  const checkbox = page.locator('input[data-widget-id="ext.thecuriousnerd.dice-tray:launcher"]');
  assert.equal(await checkbox.isChecked(), false);
  await checkbox.check();
  const closeWindows = () =>
    page.evaluate(() => {
      for (const w of [...window.grid.modules.get('core.ui').windowManager.windows])
        if (['cyberdeck', 'ext.thecuriousnerd.dice-tray:tray'].includes(w.kind)) w.close();
    });
  await closeWindows();
  await page.locator('.grid-dice-launcher').click();
  await tray.waitFor();
  await closeWindows();
  await tool(choose).click({ button: 'right' });
  await popup.waitFor();
  await tool(choose).click();
  await popup.waitFor({ state: 'detached' });
  assert.equal(await tool('default').getAttribute('aria-pressed'), 'true');
  await page.evaluate(() => window.grid.modules.get('ext.thecuriousnerd.dice-tray').api.clear());
  console.log('Quick rolls, tray, circle and custom drawer actions preserve Select');
  await tool(spawn).press('Alt+ArrowLeft');
  assert.equal(await bar.locator('[data-row=drawing] [data-tool]').first().getAttribute('data-tool'), spawn);
  await tool(spawn).click();
  assert.equal(
    await page.evaluate(() => document.elementFromPoint(540, 460)?.className),
    'grid-scene-canvas',
  );
  await page.mouse.click(540, 460);
  await settle();
  const first = await inspect();
  assert.equal(first.dice.length, 1);
  await startDrag();
  await page.mouse.up();
  await settle();
  const rerolled = await inspect();
  assert.equal(rerolled.dice.length, 1);
  assert.deepEqual(rerolled.history[1], first.history[0]);
  assert.equal(rerolled.history[0].total, rerolled.dice[0].value);
  console.log('Throw dice reuses a die, appends a result and preserves the prior roll');
  await tool('ext.pointer-probe:mark').click();
  await page.mouse.click(...(await center()));
  assert.equal(await page.evaluate(() => window.grid.modules.get('ext.pointer-probe').calls), 1);
  assert.deepEqual((await inspect()).history, rerolled.history);
  await tool('default').click();
  await startDrag();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  const cancelled = await inspect();
  assert.equal(cancelled.held, false);
  assert.deepEqual(cancelled.history, rerolled.history);
  assert.ok(cancelled.dice[0].position.every((n, i) => Math.abs(n - rerolled.dice[0].position[i]) < 0.1));
  await page.mouse.click(180, 300);
  assert.equal((await inspect()).dice.length, 1);
  await page.evaluate(() =>
    window.grid.modules.get('ext.thecuriousnerd.dice-tray').api.roll('d100+7', {
      keep: false,
      from: { x: -2, y: 1.8, z: 12 },
      target: { x: -2, y: 0, z: 9 },
      power: 0.45,
    }),
  );
  await startDrag(1);
  await page.waitForTimeout(200);
  await page.mouse.up();
  await settle();
  const pair = await inspect();
  assert.equal(pair.dice.length, 2);
  assert.equal(pair.history[0].notation, '1d100');
  assert.equal(pair.history[0].total, pair.dice[0].value + pair.dice[1].value || 100);
  assert.equal(pair.history[1].modifier, 7);
  console.log('Custom tool isolation, Select cancellation and paired percentile reroll passed');
  await startDrag();
  await page.evaluate(async () => {
    const m = window.grid.modules;
    await m.setEnabled('ext.thecuriousnerd.dice-tray', false);
  });
  await page.mouse.up();
  assert.equal((await inspect()).held, false);
  assert.equal(await tool(spawn).count(), 0);
  assert.equal(await tool(choose).count(), 0);
  assert.equal(await tool(open).count(), 0);
  await page.locator('.grid-dice-launcher').waitFor({ state: 'hidden' });
  assert.equal(await tool('ext.pointer-probe:mark').count(), 1);
  await page.evaluate(async () => {
    const m = window.grid.modules;
    await m.setEnabled('ext.thecuriousnerd.dice-tray', true);
    await m.reloadModule('core.ui');
    await m.uninstall('ext.pointer-probe');
  });
  await tool(spawn).waitFor();
  await page.locator('.grid-dice-launcher').waitFor();
  await tool(choose).press('ArrowDown');
  await popup.waitFor();
  await page.keyboard.press('Escape');
  await popup.waitFor({ state: 'detached' });
  assert.equal(await bar.locator('[data-row=drawing] [data-tool]').first().getAttribute('data-tool'), spawn);
  assert.equal(await tool('ext.pointer-probe:mark').count(), 0);
  console.log('Disable while held, re-enable, UI reload and custom drawer order passed');
}
