import { test, expect } from '@playwright/test';

test('generic CSV preserves arbitrary columns, filters links and tracks opened status without job writes', async ({ page, context }) => {
  const prefix = 'https://example.test/generic-csv/';
  const csv = ['Full Name,Class,Link,Marks',
    ...Array.from({ length: 12 }, (_, i) => 'Student ' + String(i).padStart(2, '0') + ',10A,' + prefix + String(i).padStart(2, '0') + ',85'),
    'Student Other,10B,' + prefix + 'other,90',
    'Invalid Student,10A,javascript:alert(1),95',
  ].join('\n');
  let jobWrites = 0;
  page.on('request', r => { if (r.method() === 'POST' && /\/(upload|rows\/\d+\/click)(\?|$)/.test(r.url())) jobWrites++; });
  await context.route('https://example.test/**', route => route.fulfill({ contentType: 'text/html', body: '<h1>Link</h1>' }));
  await page.goto('/');
  await page.getByRole('link', { name: 'CSV Links', exact: true }).click();
  await page.getByLabel('Choose CSV file (UTF-8, up to 2 MiB)').setInputFiles({ name: 'students.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await expect(page.getByRole('table', { name: 'CSV import preview' })).toBeVisible();
  await expect(page.getByLabel('URL column (required)')).toHaveValue('2');
  await page.getByLabel('Display name column (optional)').selectOption('0');
  await page.getByRole('button', { name: 'Import CSV', exact: true }).click();
  const table = page.getByRole('table', { name: 'CSV links', exact: true });
  await expect(table.getByRole('columnheader', { name: /Full Name.*Name/ })).toBeVisible();
  await expect(table.getByRole('columnheader', { name: /Marks/ })).toBeVisible();
  await expect(table.getByRole('row').filter({ hasText: 'Invalid Student' }).getByRole('button', { name: /Open Invalid Student/ })).toBeDisabled();
  await page.getByLabel('Search CSV').fill('10A');
  const ten = page.getByRole('button', { name: 'Open top 10 unopened', exact: true });
  const five = page.getByRole('button', { name: 'Open top 5 unopened', exact: true });
  await ten.click();
  await expect(page.getByRole('status').filter({ hasText: 'Opened 10 links.' })).toBeVisible();
  await expect.poll(() => context.pages().filter(p => p !== page && p.url().startsWith(prefix)).map(p => p.url()).sort()).toEqual(Array.from({length: 10}, (_, i) => prefix + String(i).padStart(2, '0')));
  for (const popup of context.pages().filter(p => p !== page)) {
    expect(await popup.evaluate(() => window.opener)).toBeNull();
    await popup.close();
  }
  await page.reload();
  await expect(page.getByRole('heading', { name: 'students.csv' })).toBeVisible();
  await page.getByLabel('Search CSV').fill('10A');
  await five.click();
  await expect(page.getByRole('status').filter({ hasText: 'Opened 2 links.' })).toBeVisible();
  await expect.poll(() => context.pages().filter(p => p !== page && p.url().startsWith(prefix)).map(p => p.url()).sort()).toEqual([prefix + '10', prefix + '11']);
  for (const popup of context.pages().filter(p => p !== page)) await popup.close();
  await expect(ten).toBeDisabled();
  await page.getByLabel('Link status').selectOption('opened');
  await expect(table.getByRole('row')).toHaveCount(13);
  expect(jobWrites).toBe(0);
});

test('manual mapping is required when headers are ambiguous; bad imports and blocked tabs preserve data', async ({ page }) => {
  await page.goto('/csv-links');
  const file = page.getByLabel('Choose CSV file (UTF-8, up to 2 MiB)');
  await file.setInputFiles({ name: 'ambiguous.csv', mimeType: 'text/csv', buffer: Buffer.from('Link,Link,Other\nhttps://example.test/a,https://example.test/b,hello') });
  await expect(page.getByRole('button', { name: 'Import CSV', exact: true })).toBeDisabled();
  await page.getByLabel('URL column (required)').selectOption('1');
  await page.getByRole('button', { name: 'Import CSV', exact: true }).click();
  await page.evaluate(() => { window.open = () => null; });
  await page.getByRole('button', { name: 'Open top 10 unopened', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Allow pop-ups' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'CSV links', exact: true }).getByText('Unopened', { exact: true })).toBeVisible();
  await file.setInputFiles({ name: 'bad.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1') });
  await expect(page.getByRole('alert').filter({ hasText: 'same number of columns' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'ambiguous.csv' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'ambiguous.csv' })).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Clear CSV', exact: true }).click();
  await page.reload();
  await expect(page.getByText('No CSV imported yet.')).toBeVisible();
});
