import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const DEMO_URL = 'https://ca-contractdemo-prod.yellowbeach-8e367f78.centralus.azurecontainerapps.io';
const RECORD_PATTERN = 'https://raw.githubusercontent.com/iangchan/QAsample/main/**';

const record = {
  name: 'prod',
  deployment: {
    version: '0.2.18',
    commitSha: '34670c4008deb19f9a82b7c3317da095b7c0b7a9',
    deployedAt: '2026-12-19T01:10:33Z',
    workflowRun: 'https://github.com/iangchan/QAsample/actions/runs/50423064879',
  },
};

// Answer every outside request here, so the tests check the page and not the internet.
// Each test can override the deployment record's answer.
async function stubOutside(page, recordResponse = { json: record }, { badgeLoads = true } = {}) {
  const wakes = [];
  await page.route(`${DEMO_URL}/**`, (route) => {
    wakes.push(route.request().url());
    return route.fulfill({ status: 200, body: 'Healthy' });
  });
  await page.route('https://github.com/**', (route) => badgeLoads
    ? route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="20"/>' })
    : route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not Found' }));
  await page.route(RECORD_PATTERN, (route) =>
    recordResponse === 'abort' ? route.abort() : route.fulfill(recordResponse));
  return wakes;
}

test.describe('Header and calls to action', () => {
  test('names the project and links to the demo and the code', async ({ page }) => {
    await stubOutside(page);
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('ContractDemo');
    await expect(page.getByTestId('demo-link')).toHaveAttribute('href', DEMO_URL);
    await expect(page.getByTestId('repo-link')).toHaveAttribute('href', 'https://github.com/iangchan/QAsample');
    await expect(page.getByTestId('test-report-link')).toHaveAttribute('href', 'https://iangchan.github.io/QAsample/');
  });

  test('opening the page wakes the demo before the visitor clicks', async ({ page }) => {
    const wakes = await stubOutside(page);
    await page.goto('/');

    await expect.poll(() => wakes).toContain(`${DEMO_URL}/health/ready`);
  });

  test('the skip link moves focus to the main content', async ({ page, browserName }, testInfo) => {
    test.skip(testInfo.project.name === 'phone', 'No keyboard on a phone');
    test.skip(browserName === 'webkit', 'Safari only tabs to links when the user turns that on');
    await stubOutside(page);
    await page.goto('/');

    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main$/);
  });
});

test.describe('Status strip', () => {
  test('shows what prod runs, from the deployment record', async ({ page }) => {
    await stubOutside(page);
    await page.goto('/');

    const strip = page.getByTestId('status-strip');
    await expect(strip).toBeVisible();
    await expect(strip).toContainText('Production runs 0.2.18');
    await expect(strip.getByRole('link', { name: '0.2.18' })).toHaveAttribute('href', record.deployment.workflowRun);
    await expect(strip.getByRole('link', { name: 'CI status' })).toBeVisible();
    await expect(strip.locator('time')).toHaveAttribute('datetime', '2026-12-19T01:10:33.000Z');
    const commit = strip.locator('[data-field="commit"]');
    await expect(commit).toHaveText('34670c4');
    await expect(commit).toHaveAttribute('href', `https://github.com/iangchan/QAsample/commit/${record.deployment.commitSha}`);
  });

  test('links the version only to a deploy run in the QAsample repository', async ({ page }) => {
    await stubOutside(page, { json: { deployment: { ...record.deployment, workflowRun: 'https://example.com/run/1' } } });
    await page.goto('/');

    const strip = page.getByTestId('status-strip');
    await expect(strip).toContainText('Production runs 0.2.18');
    await expect(strip.locator('[data-field="version"]')).not.toHaveAttribute('href', /.*/);
  });

  test('removes the CI badge when it fails to load, instead of showing a broken image', async ({ page }) => {
    await stubOutside(page, undefined, { badgeLoads: false });
    await page.goto('/');

    const strip = page.getByTestId('status-strip');
    await expect(strip).toContainText('Production runs 0.2.18');
    await expect(strip.locator('[data-field="badge"]')).toHaveCount(0);
  });

  const failures = [
    ['the record is missing', { status: 404, body: 'Not Found' }],
    ['the record is not JSON', { status: 200, body: '<html>rate limited</html>' }],
    ['the record has no deployment', { json: { name: 'prod' } }],
    ['the deploy time is not a date', { json: { deployment: { ...record.deployment, deployedAt: 'soon' } } }],
    ['the request fails', 'abort'],
  ];
  for (const [why, response] of failures) {
    test(`stays hidden when ${why}`, async ({ page }) => {
      const errors = [];
      page.on('pageerror', (error) => errors.push(error));
      await stubOutside(page, response);
      const recordRequest = page.waitForRequest(RECORD_PATTERN);
      await page.goto('/');
      await recordRequest;
      await page.waitForLoadState('networkidle');

      await expect(page.getByTestId('status-strip')).toBeHidden();
      expect(errors).toEqual([]);
    });
  }
});

test.describe('Content', () => {
  test('every case study and evidence link points at the QAsample repository', async ({ page }) => {
    await stubOutside(page);
    await page.goto('/');

    const caseLinks = page.locator('.case a');
    await expect(caseLinks).toHaveCount(3);
    for (const href of await caseLinks.evaluateAll((links) => links.map((a) => a.href))) {
      expect(href).toMatch(/^https:\/\/github\.com\/iangchan\/QAsample\/blob\/main\/docs\/case-studies\/000\d-[a-z0-9-]+\.md$/);
    }
  });

  test('no link is left empty or pointing nowhere', async ({ page }) => {
    await stubOutside(page);
    await page.goto('/');

    const hrefs = await page.locator('a:visible').evaluateAll((links) => links.map((a) => a.getAttribute('href')));
    for (const href of hrefs) {
      expect(href, 'a visible link has no destination').toBeTruthy();
      expect(href).not.toBe('#');
    }
  });

  test('the page lists no phone number or email address', async ({ page }) => {
    await stubOutside(page);
    await page.goto('/');

    const html = await page.content();
    expect(html).not.toMatch(/mailto:|tel:/i);
    expect(html).not.toMatch(/\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/);
    expect(html).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
  });

  test('fits the screen without scrolling sideways', async ({ page }) => {
    await stubOutside(page);
    await page.goto('/');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe('Theme toggle', () => {
  const background = (page) => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);

  for (const scheme of ['light', 'dark']) {
    test(`follows a ${scheme} system setting until the visitor picks a theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await stubOutside(page);
      await page.goto('/');

      const toggle = page.getByRole('button', { name: 'Dark theme' });
      await expect(toggle).toBeVisible();
      await expect(toggle).toHaveAttribute('aria-pressed', String(scheme === 'dark'));
      await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);
    });
  }

  test('switches the theme, and remembers it on the next visit', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await stubOutside(page);
    await page.goto('/');
    const lightBackground = await background(page);

    const toggle = page.getByRole('button', { name: 'Dark theme' });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const darkBackground = await background(page);
    expect(darkBackground).not.toBe(lightBackground);

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(await background(page)).toBe(darkBackground);

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(await background(page)).toBe(lightBackground);
  });

  test('a picked theme overrides the system setting', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await stubOutside(page);
    await page.goto('/');

    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', 'false');
  });
});

test.describe('Accessibility', () => {
  for (const scheme of ['light', 'dark']) {
    test(`axe finds no violations in the ${scheme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await stubOutside(page);
      await page.goto('/');
      await expect(page.getByTestId('status-strip')).toBeVisible();

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
        .analyze();
      expect(results.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target.join(' ')) }))).toEqual([]);
    });
  }
});
