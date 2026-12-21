import { expect, test, type Page } from '@playwright/test';

type Seg = [number, number, number, number, string];

const TRUSS: Seg[] = [
  [0, 0, 2, 0, 'road'],
  [2, 0, 4, 0, 'road'],
  [4, 0, 6, 0, 'road'],
  [0, 0, 1, 1.5, 'wood'],
  [1, 1.5, 2, 0, 'wood'],
  [2, 0, 3, 1.5, 'wood'],
  [3, 1.5, 4, 0, 'wood'],
  [4, 0, 5, 1.5, 'wood'],
  [5, 1.5, 6, 0, 'wood'],
  [1, 1.5, 3, 1.5, 'wood'],
  [3, 1.5, 5, 1.5, 'wood'],
];

/** Fails the test on any uncaught error or console error in the page. */
function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

/** Builds members by dragging with the mouse, as a player would. Uses the `?test` hooks to find world points. */
async function buildWithMouse(page: Page, segs: Seg[]): Promise<void> {
  for (const [x1, y1, x2, y2, material] of segs) {
    await page.evaluate(m => window.__bridge!.material(m), material);
    const a = await page.evaluate(([x, y]) => window.__bridge!.toScreen(x!, y!), [x1, y1]);
    const b = await page.evaluate(([x, y]) => window.__bridge!.toScreen(x!, y!), [x2, y2]);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 6 });
    await page.mouse.up();
  }
}

test('the menu shows the levels over a running demo', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await expect(page.locator('#game')).toHaveAttribute('data-scene', 'menu');
  await expect(page.locator('.plate')).toHaveCount(8);
  await expect(page.locator('.plate').first()).toBeEnabled();
  await expect(page.locator('.plate').nth(1)).toBeDisabled();
  expect(errors).toEqual([]);
});

test.describe('on a computer', () => {
  test.skip(({ isMobile }) => isMobile, 'mouse building');

  test('a wood truss gets the car across level 1', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/?test');
    await page.locator('.plate').first().click();
    const canvas = page.locator('#game');
    await expect(canvas).toHaveAttribute('data-mode', 'build');

    await buildWithMouse(page, TRUSS);
    expect(await page.evaluate(() => window.__bridge!.members())).toBe(TRUSS.length);
    await expect(page.locator('.budget')).toContainText('$3,420 of $4,500');

    await page.getByRole('button', { name: 'Test bridge' }).click();
    await expect(canvas).toHaveAttribute('data-mode', 'test');
    await expect(canvas).toHaveAttribute('data-result', 'passed', { timeout: 20_000 });
    await expect(page.getByRole('dialog')).toContainText('The bridge held');

    // the level now counts as done, and level 2 is open
    await page.getByRole('button', { name: 'Next level' }).click();
    await expect(page.locator('.level-title')).toContainText('Over the River');
    expect(errors).toEqual([]);
  });

  test('a bare road collapses, and undo and erase work', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/?level=1&test');
    await buildWithMouse(page, TRUSS.slice(0, 3));
    expect(await page.evaluate(() => window.__bridge!.members())).toBe(3);

    const members = () => page.evaluate(() => window.__bridge!.members());
    await page.keyboard.press('Control+z');
    await expect.poll(members).toBe(2);
    await page.keyboard.press('Control+y');
    await expect.poll(members).toBe(3);

    await page.keyboard.press('Space');
    await expect(page.locator('#game')).toHaveAttribute('data-result', 'failed', { timeout: 20_000 });
    await expect(page.getByRole('dialog')).toContainText('The bridge gave way');
    await page.getByRole('dialog').getByRole('button', { name: 'Edit bridge' }).click();
    await expect(page.locator('#game')).toHaveAttribute('data-mode', 'build');

    // erase the middle road with a right-click
    const mid = await page.evaluate(() => window.__bridge!.toScreen(3, -0.1));
    await page.mouse.click(mid.x, mid.y, { button: 'right' });
    await expect.poll(members).toBe(2);
    expect(errors).toEqual([]);
  });

  test('a member longer than the material allows is cut to its maximum', async ({ page }) => {
    await page.goto('/?level=1&test');
    const a = await page.evaluate(() => window.__bridge!.toScreen(0, 0));
    const far = await page.evaluate(() => window.__bridge!.toScreen(5, 0));
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(far.x, far.y, { steps: 6 });
    await page.mouse.up();
    // road reaches 2 m: one member, ending at (2, 0)
    expect(await page.evaluate(() => window.__bridge!.cost())).toBe(400);
  });
});

test.describe('on a phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch building');

  test('opens a level and builds with a finger', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/?level=1&test');
    await expect(page.locator('#game')).toHaveAttribute('data-mode', 'build');
    await page.getByRole('button', { name: 'Got it' }).click();

    const a = await page.evaluate(() => window.__bridge!.toScreen(0, 0));
    const b = await page.evaluate(() => window.__bridge!.toScreen(2, 0));
    // a one-finger drag, sent as touch pointer events
    const canvas = page.locator('#game');
    const touch = { pointerType: 'touch', pointerId: 7, isPrimary: true, bubbles: true };
    await canvas.dispatchEvent('pointerdown', { ...touch, clientX: a.x, clientY: a.y, button: 0, buttons: 1 });
    for (let i = 1; i <= 6; i++) {
      const t = i / 6;
      await canvas.dispatchEvent('pointermove', {
        ...touch,
        clientX: a.x + (b.x - a.x) * t,
        clientY: a.y + (b.y - a.y) * t,
        buttons: 1,
      });
    }
    await canvas.dispatchEvent('pointerup', { ...touch, clientX: b.x, clientY: b.y, button: 0, buttons: 0 });
    expect(await page.evaluate(() => window.__bridge!.members())).toBe(1);

    await page.getByRole('button', { name: 'Test bridge' }).tap();
    await expect(page.locator('#game')).toHaveAttribute('data-mode', 'test');
    expect(errors).toEqual([]);
  });
});

declare global {
  interface Window {
    __bridge?: {
      toScreen(x: number, y: number): { x: number; y: number };
      material(id: string): void;
      cost(): number;
      members(): number;
      simTime(): number;
    };
  }
}
