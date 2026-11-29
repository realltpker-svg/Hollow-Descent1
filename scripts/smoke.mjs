import { chromium } from 'playwright';
import { mkdirSync } from 'fs';

mkdirSync('artifacts', { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});

await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
await page.screenshot({ path: 'artifacts/01-main-menu.png' });

// Character
await page.click('text=Character');
await page.waitForTimeout(300);
await page.screenshot({ path: 'artifacts/02-character.png' });
const plus = page.locator('[data-attr="strength"]');
if (await plus.count()) {
  // may be disabled with 0 points — ok
}
await page.click('text=Back');

// Inventory
await page.click('text=Inventory');
await page.waitForTimeout(300);
await page.screenshot({ path: 'artifacts/03-inventory.png' });
const item = page.locator('.inv-item').first();
if (await item.count()) {
  await item.click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: 'artifacts/03b-item-detail.png' });
}
await page.click('text=Back');

// Forge
await page.click('text=The Forge');
await page.waitForTimeout(300);
await page.screenshot({ path: 'artifacts/04-forge.png' });
await page.click('text=Back');

// Settings
await page.click('text=Settings');
await page.waitForTimeout(300);
await page.screenshot({ path: 'artifacts/05-settings.png' });
await page.click('text=Back');

// Start run
await page.click('text=Enter the Crypt');
await page.waitForTimeout(200);
await page.click('text=Descend');
await page.waitForTimeout(1000);
await page.screenshot({ path: 'artifacts/06-gameplay.png' });

// Combat inputs
await page.keyboard.down('KeyD');
await page.waitForTimeout(600);
await page.keyboard.up('KeyD');
await page.keyboard.down('KeyW');
await page.waitForTimeout(400);
await page.keyboard.up('KeyW');
for (let i = 0; i < 5; i++) {
  await page.keyboard.press('KeyJ');
  await page.waitForTimeout(180);
}
await page.keyboard.press('KeyK');
await page.waitForTimeout(400);
await page.keyboard.press('ShiftLeft');
await page.waitForTimeout(300);
await page.screenshot({ path: 'artifacts/07-combat.png' });

// Pause
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.screenshot({ path: 'artifacts/08-paused.png' });
await page.click('text=Resume');
await page.waitForTimeout(400);

// Explore further toward dungeon
for (let i = 0; i < 25; i++) {
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(200);
  await page.keyboard.up('KeyD');
  await page.keyboard.press('KeyJ');
  await page.waitForTimeout(100);
}
await page.screenshot({ path: 'artifacts/09-explore.png' });

// Save persistence: reload
const before = await page.evaluate(() => localStorage.getItem('hollow-descent-v1'));
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(600);
const after = await page.evaluate(() => localStorage.getItem('hollow-descent-v1'));
await page.screenshot({ path: 'artifacts/10-after-reload.png' });

const saveOk = !!(before && after && before.length > 50 && after.length > 50);

console.log(JSON.stringify({
  errors,
  saveOk,
  saveLen: after?.length ?? 0,
  screenshots: 10,
}, null, 2));

if (errors.length) {
  console.error('PAGE ERRORS', errors);
  process.exitCode = 1;
}
if (!saveOk) {
  console.error('SAVE FAILED');
  process.exitCode = 1;
}

await browser.close();
