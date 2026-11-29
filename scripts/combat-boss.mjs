import { chromium } from 'playwright';
import { mkdirSync } from 'fs';

mkdirSync('artifacts', { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto('http://127.0.0.1:5173/?boss=1', { waitUntil: 'networkidle' });
await page.waitForTimeout(500);

await page.click('text=Enter the Crypt');
await page.waitForTimeout(200);
await page.click('text=Descend');
await page.waitForTimeout(2500); // boss intro
await page.screenshot({ path: 'artifacts/boss-01-intro.png' });

// Fight: approach and attack / dodge / block cycle
for (let round = 0; round < 40; round++) {
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(120);
  await page.keyboard.up('KeyD');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(80);
  await page.keyboard.up('KeyW');

  if (round % 5 === 0) {
    await page.keyboard.down('KeyB');
    await page.waitForTimeout(200);
    await page.keyboard.up('KeyB');
  }
  if (round % 4 === 0) await page.keyboard.press('ShiftLeft');
  if (round % 7 === 0) await page.keyboard.press('KeyI');
  await page.keyboard.press('KeyJ');
  await page.waitForTimeout(100);
  await page.keyboard.press('KeyJ');
  await page.waitForTimeout(100);
  await page.keyboard.press('KeyK');
  await page.waitForTimeout(180);
}

await page.screenshot({ path: 'artifacts/boss-02-fight.png' });

// Switch weapons via pause? Use character stance before - for now continue
// Try to finish boss with sustained DPS
for (let round = 0; round < 80; round++) {
  await page.keyboard.press('KeyJ');
  await page.waitForTimeout(90);
  if (round % 3 === 0) await page.keyboard.press('KeyK');
  if (round % 6 === 0) await page.keyboard.press('KeyI');
  if (round % 5 === 0) await page.keyboard.press('ShiftLeft');
  await page.keyboard.down('KeyA');
  await page.waitForTimeout(50);
  await page.keyboard.up('KeyA');
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(50);
  await page.keyboard.up('KeyD');
}

await page.waitForTimeout(500);
await page.screenshot({ path: 'artifacts/boss-03-late.png' });

// Check if victory or still fighting or death
const victory = await page.locator('text=The Bone King Falls').count();
const death = await page.locator('text=You Have Fallen').count();
const bossBar = await page.locator('.boss-name').count();

console.log(JSON.stringify({ errors, victory, death, bossBar }, null, 2));
await browser.close();
if (errors.length) process.exitCode = 1;
