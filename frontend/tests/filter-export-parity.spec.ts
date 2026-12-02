import { test, expect } from '@playwright/test';

const API_URL = 'http://localhost:8000';

async function resetAndLogin(request) {
  await request.post(`${API_URL}/test/reset`);
  await request.post(`${API_URL}/test/seed`);
  const login = await request.post(`${API_URL}/auth/dev-login`, {
    data: { email: 'test@jobgrid.dev' },
  });
  expect(login.ok()).toBeTruthy();
}

test.describe('JG-007 browser/export query parity', () => {
  test.beforeAll(async ({ request }) => {
    await resetAndLogin(request);
  });

  test('dashboard saved-view URL survives reload and filtered export uses the same query', async ({ page }) => {
    const browseRequest = page.waitForRequest((request) => {
      if (!request.url().includes('/rows?')) return false;
      return new URL(request.url()).searchParams.get('q') === 'Parity';
    });

    await page.goto('/?q=Parity&unopened_only=true&opened_only=false&sort_by=title&sort_dir=asc');
    const browse = new URL((await browseRequest).url()).searchParams;

    expect(browse.get('q')).toBe('Parity');
    expect(browse.get('unopened_only')).toBe('true');
    expect(browse.get('opened_only')).toBe('false');
    expect(browse.get('sort_by')).toBe('title');
    expect(browse.get('sort_dir')).toBe('asc');

    await page.reload();
    await expect(page.locator('#search-filter')).toHaveValue('Parity');

    await page.locator('.export-bar select').nth(1).selectOption('filtered');
    const exportRequest = page.waitForRequest((request) => request.url().includes('/crm/export/dashboard?'));
    await page.locator('.export-bar button', { hasText: 'Download' }).click();
    const exported = new URL((await exportRequest).url()).searchParams;

    expect(exported.get('scope')).toBe('filtered');
    expect(exported.get('q')).toBe('Parity');
    expect(exported.get('unopened_only')).toBe('true');
    expect(exported.get('opened_only')).toBe('false');
    expect(exported.get('sort_by')).toBe('title');
    expect(exported.get('sort_dir')).toBe('asc');
    expect(exported.has('page')).toBeFalsy();
    expect(exported.has('page_size')).toBeFalsy();
  });

  test('unique-company and confirmed-USA filters survive navigation and reach top-five', async ({ page }) => {
    const initialRequest = page.waitForRequest((request) => {
      if (!request.url().includes('/rows?')) return false;
      const params = new URL(request.url()).searchParams;
      return params.get('unique_company') === 'true' && params.get('confirmed_usa') === 'true';
    });

    await page.goto('/?ats_group=ashby&unique_company=true&confirmed_usa=true');
    const initial = new URL((await initialRequest).url()).searchParams;
    expect(initial.get('ats_group')).toBe('ashby');
    expect(initial.get('unique_company')).toBe('true');
    expect(initial.get('confirmed_usa')).toBe('true');
    await expect(page.getByLabel('Unique company')).toBeChecked();
    await expect(page.getByLabel('Confirmed USA')).toBeChecked();

    const topFiveRequest = page.waitForRequest((request) => {
      if (!request.url().includes('/rows?')) return false;
      const params = new URL(request.url()).searchParams;
      return params.get('unopened_only') === 'true' && params.get('openable_only') === 'true';
    });
    await page.getByRole('button', { name: 'Open top 5 unopened' }).click();
    const topFive = new URL((await topFiveRequest).url()).searchParams;
    expect(topFive.get('ats_group')).toBe('ashby');
    expect(topFive.get('unique_company')).toBe('true');
    expect(topFive.get('confirmed_usa')).toBe('true');
    expect(topFive.get('page')).toBe('1');
    expect(topFive.get('page_size')).toBe('5');

    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.getByLabel('Unique company')).not.toBeChecked();
    await expect(page.getByLabel('Confirmed USA')).not.toBeChecked();
  });

  test('new dashboard filters are included in filtered export query parity', async ({ page }) => {
    await page.goto('/?unique_company=true&confirmed_usa=true');
    await expect(page.getByLabel('Unique company')).toBeChecked();
    await expect(page.getByLabel('Confirmed USA')).toBeChecked();

    await page.locator('.export-bar select').nth(1).selectOption('filtered');
    const exportRequest = page.waitForRequest((request) => request.url().includes('/crm/export/dashboard?'));
    await page.locator('.export-bar button', { hasText: 'Download' }).click();
    const exported = new URL((await exportRequest).url()).searchParams;

    expect(exported.get('scope')).toBe('filtered');
    expect(exported.get('unique_company')).toBe('true');
    expect(exported.get('confirmed_usa')).toBe('true');
  });

  test('applications saved-view URL and filtered export share the same query contract', async ({ page }) => {
    const browseRequest = page.waitForRequest((request) => {
      if (!request.url().includes('/crm/applications')) return false;
      return new URL(request.url()).searchParams.get('q') === 'ParityApp';
    });

    await page.goto('/applications?q=ParityApp&follow_up_due=false&opened_not_applied=true&sort_by=company&sort_dir=asc');
    const browse = new URL((await browseRequest).url()).searchParams;

    expect(browse.get('q')).toBe('ParityApp');
    expect(browse.get('follow_up_due')).toBe('false');
    expect(browse.get('opened_not_applied')).toBe('true');
    expect(browse.get('sort_by')).toBe('company');
    expect(browse.get('sort_dir')).toBe('asc');

    await expect(page.getByPlaceholder('Title, company, URL')).toHaveValue('ParityApp');
    await page.locator('.export-bar select').nth(1).selectOption('filtered');

    const exportRequest = page.waitForRequest((request) => request.url().includes('/crm/export/applications?'));
    await page.locator('.export-bar button', { hasText: 'Download' }).click();
    const exported = new URL((await exportRequest).url()).searchParams;

    expect(exported.get('scope')).toBe('filtered');
    expect(exported.get('q')).toBe('ParityApp');
    expect(exported.get('follow_up_due')).toBe('false');
    expect(exported.get('opened_not_applied')).toBe('true');
    expect(exported.get('sort_by')).toBe('company');
    expect(exported.get('sort_dir')).toBe('asc');
    expect(exported.has('page')).toBeFalsy();
    expect(exported.has('page_size')).toBeFalsy();
  });

  test('selected dashboard export sends exactly the selected row ids', async ({ page }) => {
    const responsePromise = page.waitForResponse((response) => response.url().includes('/rows?') && response.status() === 200);
    await page.goto('/');
    const payload = await (await responsePromise).json();
    expect(payload.rows.length).toBeGreaterThanOrEqual(2);
    const selectedIds = payload.rows.slice(0, 2).map((row) => row.id);

    for (const id of selectedIds) {
      await page.getByLabel(`Select row ${id}`).check();
    }

    await page.locator('.export-bar select').nth(1).selectOption('selected');
    const exportRequest = page.waitForRequest((request) => request.url().includes('/crm/export/dashboard?'));
    await page.locator('.export-bar button', { hasText: 'Download' }).click();
    const exported = new URL((await exportRequest).url()).searchParams;

    expect(exported.get('scope')).toBe('selected');
    expect(exported.get('row_ids')?.split(',').map(Number)).toEqual(selectedIds);
  });

  test('sort changes are serialized into filtered export ordering parameters', async ({ page }) => {
    await page.goto('/');
    await page.locator('#sort-column').selectOption('title');
    await page.locator('#sort-direction').selectOption('asc');
    await expect(page.locator('.export-bar button', { hasText: 'Download' })).toBeEnabled();

    await page.locator('.export-bar select').nth(1).selectOption('filtered');
    const exportRequest = page.waitForRequest((request) => request.url().includes('/crm/export/dashboard?'));
    await page.locator('.export-bar button', { hasText: 'Download' }).click();
    const exported = new URL((await exportRequest).url()).searchParams;

    expect(exported.get('sort_by')).toBe('title');
    expect(exported.get('sort_dir')).toBe('asc');
  });

  test('unsupported saved-view query keys show a recoverable error', async ({ page }) => {
    await page.goto('/?unsupported_saved_key=1');
    await expect(page.locator('[role="alert"]')).toContainText('Unsupported saved-view keys');
    await page.getByRole('button', { name: 'Clear saved-view filters' }).click();
    await expect(page.locator('[role="alert"]')).toHaveCount(0);
    expect(new URL(page.url()).search).toBe('');
  });

  test('export error response is surfaced and never reported as a downloaded file', async ({ page }) => {
    await page.goto('/');
    await page.locator('.export-bar select').nth(1).selectOption('filtered');
    await page.route('**/crm/export/dashboard?**', async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'synthetic failure' }),
      });
    });

    await page.locator('.export-bar button', { hasText: 'Download' }).click();
    await expect(page.getByText('Export failed. No file was downloaded. Please retry.')).toBeVisible();
    await expect(page.getByText('Export downloaded')).toHaveCount(0);
  });

  test('Ever applied is independent of stage and exclusive with opened-not-applied', async ({ page }) => {
    const firstRequest = page.waitForRequest((request) => {
      if (!request.url().includes('/crm/applications?')) return false;
      const qs = new URL(request.url()).searchParams;
      return qs.get('applied_only') === 'true' && qs.get('status') === 'interview';
    });

    await page.goto('/applications?applied_only=true&status=interview');
    const initial = new URL((await firstRequest).url()).searchParams;
    expect(initial.get('applied_only')).toBe('true');
    expect(initial.get('status')).toBe('interview');
    await expect(page.getByLabel('Ever applied (any status)')).toBeChecked();
    await expect(page.locator('.table-controls select').first()).toHaveValue('interview');

    const switchRequest = page.waitForRequest((request) => {
      if (!request.url().includes('/crm/applications?')) return false;
      return new URL(request.url()).searchParams.get('opened_not_applied') === 'true';
    });
    await page.getByLabel('Opened, not applied').check();
    const switched = new URL((await switchRequest).url()).searchParams;
    expect(switched.get('applied_only')).toBe('false');
    await expect(page.getByLabel('Ever applied (any status)')).not.toBeChecked();
  });

  test('applied-date controls send UTC bounds separately from opened dates', async ({ page }) => {
    await page.goto('/applications');
    const lower = page.getByLabel('Applied from');
    const upper = page.getByLabel('Applied before');
    await expect(lower).toBeVisible();
    await expect(upper).toBeVisible();

    const since = '2026-09-15T09:30';
    const fromRequest = page.waitForRequest((request) => {
      if (!request.url().includes('/crm/applications?')) return false;
      return new URL(request.url()).searchParams.has('date_applied_from');
    });
    await lower.fill(since);
    const fromQuery = new URL((await fromRequest).url()).searchParams;
    expect(fromQuery.get('date_applied_from')).toBe(new Date(since).toISOString());
    expect(fromQuery.has('date_from')).toBeFalsy();

    const before = '2026-10-01T12:00';
    const toRequest = page.waitForRequest((request) => {
      if (!request.url().includes('/crm/applications?')) return false;
      return new URL(request.url()).searchParams.has('date_applied_to');
    });
    await upper.fill(before);
    const toQuery = new URL((await toRequest).url()).searchParams;
    expect(toQuery.get('date_applied_to')).toBe(new Date(before).toISOString());
    expect(toQuery.get('date_applied_from')).toBe(new Date(since).toISOString());
    await expect(page.getByLabel('Opened range')).toHaveValue('');
  });

  test('ever-applied export preserves search and applied date while removing stage restriction', async ({ page }) => {
    await page.goto('/applications?status=interview&company=Acme&date_applied_from=2026-09-15T09%3A00%3A00.000Z');
    await expect(page.locator('.export-bar button', { hasText: 'Download' })).toBeEnabled();
    await page.locator('.export-bar select').nth(1).selectOption('applied');

    const exportRequest = page.waitForRequest((request) => request.url().includes('/crm/export/applications?'));
    await page.locator('.export-bar button', { hasText: 'Download' }).click();
    const exported = new URL((await exportRequest).url()).searchParams;

    expect(exported.get('scope')).toBe('filtered');
    expect(exported.get('applied_only')).toBe('true');
    expect(exported.get('status')).toBeNull();
    expect(exported.get('company')).toBe('Acme');
    expect(exported.get('date_applied_from')).toBe('2026-09-15T09:00:00.000Z');
    expect(exported.has('page')).toBeFalsy();
    expect(exported.has('page_size')).toBeFalsy();
  });

  test('Anmol view keeps the App Status column visible', async ({ page }) => {
    await page.goto('/');
    const preset = page.getByRole('button', { name: "Anmol's View" });
    if (!await preset.isVisible().catch(() => false)) {
      await page.getByRole('button', { name: /Show, hide, and rearrange columns/ }).click();
    }
    await expect(preset).toBeVisible();
    await preset.click();
    await expect(page.getByRole('columnheader', { name: 'App Status' })).toBeVisible();
  });
});

test.describe('Issue #219 country filter parity', () => {
  test.beforeAll(async ({ request }) => { await resetAndLogin(request) })

  test('country exclusion, mode switching, search, export and top-five share the row contract', async ({ page }) => {
    const upload = await page.request.post(`${API_URL}/upload`, {
      multipart: { file: { name: 'country-filter-e2e.csv', mimeType: 'text/csv', buffer: Buffer.from(
        'url,title,country,city\n' +
        'https://country-e2e.example/in,CountryParity A,India,Delhi\n' +
        'https://country-e2e.example/multi,CountryParity B,"Canada; India",Toronto\n' +
        'https://country-e2e.example/ca,CountryParity C,Canada,Toronto\n' +
        'https://country-e2e.example/de,CountryParity D,Germany,Berlin\n' +
        'https://country-e2e.example/unknown,CountryParity E,,Toronto\n'
      ) } },
    })
    expect(upload.ok()).toBeTruthy()
    await page.goto('/?q=CountryParity&sort_by=title&sort_dir=asc')
    await expect(page.getByLabel('Country mode')).toHaveValue('all')
    const select = page.locator('#country-filter')
    const mode = page.getByLabel('Country mode')
    await mode.selectOption('exclude')
    await page.getByLabel('Search countries').fill('ind')
    await expect(select.locator('option[value="India"]')).toHaveCount(1)
    await expect(select.locator('option[value="Germany"]')).toHaveCount(0)
    await select.selectOption('India')
    await expect(page.getByRole('button', {name: 'Remove India'})).toBeVisible()
    const response = page.waitForResponse(resp => {
      const url = new URL(resp.url())
      return url.pathname.endsWith('/rows') && url.searchParams.get('location_countries') === 'India;Germany' && resp.ok()
    })
    await select.selectOption('Germany')
    const result = await (await response).json()
    expect(result.total_count).toBe(2)
    expect(result.rows.map((row: any) => row.data.title)).toEqual(['CountryParity C', 'CountryParity E'])
    await expect(page.getByRole('status').filter({hasText: 'Excluding 2 countries'})).toBeVisible()
    await expect(page.locator('.export-bar button', {hasText: 'Download'})).toBeEnabled()
    await page.locator('.export-bar select').nth(1).selectOption('filtered')
    const exportResponse = page.waitForResponse(resp => resp.url().includes('/crm/export/dashboard?') && resp.ok())
    await page.locator('.export-bar button', {hasText: 'Download'}).click()
    const exported = await exportResponse
    const exportParams = new URL(exported.url()).searchParams
    expect(exportParams.get('location_country_mode')).toBe('exclude')
    expect(exportParams.get('location_countries')).toBe('India;Germany')
    expect(await exported.text()).not.toContain('CountryParity A')
    expect(await exported.text()).toContain('CountryParity C')
    const topFive = page.waitForResponse(resp => {
      const url = new URL(resp.url())
      return url.pathname.endsWith('/rows') && url.searchParams.get('openable_only') === 'true' && url.searchParams.get('page_size') === '5' && resp.ok()
    })
    await page.getByRole('button', {name: 'Open top 5 unopened'}).click()
    const candidates = await (await topFive).json()
    expect(candidates.rows.map((row: any) => row.data.title)).toEqual(['CountryParity C', 'CountryParity E'])
    await expect(mode).toBeEnabled()
    const included = page.waitForResponse(resp => {
      const url = new URL(resp.url())
      return url.pathname.endsWith('/rows') && url.searchParams.get('location_country_mode') === 'include' && url.searchParams.get('location_countries') === 'India;Germany' && resp.ok()
    })
    await mode.selectOption('include')
    expect((await (await included).json()).total_count).toBe(3)
    await page.getByRole('button', {name: 'Remove Germany'}).click()
    await expect(page.getByRole('button', {name: 'Remove Germany'})).toHaveCount(0)
    await page.getByRole('button', {name: 'Clear country filter'}).click()
    await expect(mode).toHaveValue('all')
    await expect(page.getByRole('button', {name: 'Remove India'})).toHaveCount(0)
  })

  test('country controls remain keyboard operable and contained at a narrow viewport', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/?location_country_mode=exclude&location_countries=India%3BGermany')
    const control = page.locator('.country-filter-control')
    const search = page.getByLabel('Search countries')
    const chip = page.getByRole('button', { name: 'Remove India' })
    await expect(chip).toBeEnabled()
    await search.focus()
    await expect(search).toBeFocused()
    await search.press('a')
    await expect(search).toHaveValue('a')
    const layout = await control.evaluate(element => {
      const bounds = element.getBoundingClientRect()
      return Array.from(element.querySelectorAll('select, input, button')).every(child => {
        const rect = child.getBoundingClientRect()
        return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1
      })
    })
    expect(layout).toBe(true)
    await chip.focus()
    await expect(chip).toBeFocused()
    await chip.press('Enter')
    await expect(chip).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Remove Germany' })).toBeVisible()
    await expect(page.getByRole('status').filter({ hasText: 'Excluding 1 country' })).toBeVisible()
  })

  test('invalid restored country query does not load or export unrestricted jobs', async ({ page }) => {
    const requests: string[] = []
    page.on('request', req => {
      if (new URL(req.url()).pathname.endsWith('/rows')) requests.push(req.url())
    })
    await page.goto('/?location_country_mode=exclude&location_countries=India%3B%3BCanada')
    await expect(page.getByRole('button', {name: 'Clear saved-view filters'})).toBeVisible()
    await expect(page.locator('.export-bar button', {hasText: 'Download'})).toBeDisabled()
    await expect(page.getByRole('button', {name: 'Open top 5 unopened'})).toBeDisabled()
    await expect(page.getByRole('button', {name: 'Open top 10 unopened'})).toBeDisabled()
    expect(requests).toEqual([])
    await page.getByRole('button', {name: 'Clear saved-view filters'}).click()
    await expect(page.getByLabel('Country mode')).toHaveValue('all')
  })

  test('saved exclusion URL restores selections and backend capability failure is visible', async ({ page }) => {
    await page.goto('/?location_country_mode=exclude&location_countries=India%3BGermany')
    await expect(page.getByLabel('Country mode')).toHaveValue('exclude')
    await expect(page.getByRole('button', {name: 'Remove India'})).toBeVisible()
    await expect(page.getByRole('button', {name: 'Remove Germany'})).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Country mode')).toHaveValue('exclude')
    await page.route('**/rows?**', async route => {
      const response = await route.fetch()
      const body = await response.json()
      delete body.country_filter_version
      await route.fulfill({response, json: body})
    })
    await page.reload()
    await expect(page.getByText('Multi-country filtering is unavailable on this backend.')).toBeVisible()
    await expect(page.locator('.export-bar button', {hasText: 'Download'})).toBeDisabled()
    await expect(page.getByRole('button', {name: 'Open top 5 unopened'})).toBeDisabled()
    await expect(page.getByRole('button', {name: 'Open top 10 unopened'})).toBeDisabled()
  })
})
