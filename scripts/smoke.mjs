import { checkGestures } from './gestures.mjs';
import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const p = await b.newPage({ viewport: { width: 1150, height: 800 } });
  p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => console.error(e.message));
  p.on('console', (m) => {
    if (/dice-tray|failed to load module/i.test(m.text())) console.log(m.text().slice(0, 300));
  });
  await p.route('**/*', (r) =>
    r.request().url().startsWith('http://127.0.0.1:5379/') ? r.continue() : r.abort(),
  );
  await p.goto('http://127.0.0.1:5379/?guest=1&standalone=1');
  await p.waitForFunction(() => window.grid?.modules.get('core.feedback'));
  await p.getByText('Skip tour', { exact: true }).click();
  await p.evaluate(() => {
    window.grid.modules.get('core.ui').api.openCyberdeck('modules');
  });
  await p.waitForTimeout(700);
  await p
    .locator('.cyb-mod-import-input')
    .first()
    .setInputFiles(process.cwd() + '/index.js');
  await p.locator('.cyb-mod-review-install').click();
  await p.waitForFunction(() => window.grid.modules.get('ext.thecuriousnerd.dice-tray')?.api);
  await p.evaluate(() => {
    window.grid.modules.get('ext.thecuriousnerd.dice-tray').api.openTray();
  });
  await p.locator('.grid-dice-roll').click();
  await p.waitForFunction(() => window.grid.modules.get('ext.thecuriousnerd.dice-tray').api.getHistory().length);
  console.log(await p.locator('.grid-dice-tray').innerText());
  await p.locator('.grid-dice-undo').click();
  await p.locator('[aria-label="Add a d6"]').click();
  await p.locator('[aria-label="Raise the modifier"]').click();
  if ((await p.locator('.grid-dice-formula').innerText()) !== '1d6 + 1') throw Error('selection');
  await p.locator('.grid-dice-undo').click();
  console.log(
    await p.evaluate(async () => {
      const m = window.grid.modules,
        id = 'ext.thecuriousnerd.dice-tray',
        api = () => m.get(id).api;
      const mixed = await api().roll('d4+d6+d8+d10+d12+d20+d100-3');
      if (
        !mixed.values.every((v, i) => v >= 1 && v <= [4, 6, 8, 10, 12, 20, 100][i]) ||
        mixed.total !== mixed.values.reduce((a, x) => a + x, -3)
      )
        throw Error('bad result');
      await m.reloadModule(id);
      if (api().getHistory().length !== 2 || api().getDice().length) throw Error('bad reload');
      const pending = api()
        .roll('2d6')
        .catch((e) => e.message);
      await m.setEnabled(id, false);
      if ((await pending) !== 'Dice cleared' || api().getDice().length || api().openTray())
        throw Error('bad disable');
      await m.setEnabled(id, true);
      for (const core of ['core.physics', 'core.scene', 'core.ui']) await m.reloadModule(core);
      api().openTray();
      const after = await api().roll('2d6+3');
      return { mixed, after };
    }),
  );
  await checkGestures(p);
  await p.reload();
  await p.waitForFunction(() => window.grid?.modules.get('ext.thecuriousnerd.dice-tray')?.api);
  console.log(
    await p.evaluate(async () => {
      const m = window.grid.modules,
        id = 'ext.thecuriousnerd.dice-tray';
      m.get(id).api.openTray();
      await m.uninstall(id);
      if (m.get(id) || document.querySelector('.grid-dice-tray,#grid-dice-styles')) throw Error('cleanup');
      return 'restart and uninstall passed';
    }),
  );
} finally {
  await b.close();
}
