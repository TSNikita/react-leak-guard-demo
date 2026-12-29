import { test, expect } from '@playwright/test';

test('compares cleanup using actual npm package', async ({ page }) => {
  await page.goto('/');
  const metric = label => page.locator('.metric').filter({ hasText: label }).locator('b');
  for (const [name, expected] of [['React Leak Guard', '0'], ['React + useEffect', '0'], ['Без очистки', '10']]) {
    await page.getByRole('button', { name: new RegExp(name.replace('+', '\\+')) }).click();
    await page.getByRole('button', { name: 'Запустить проверку' }).click();
    await expect(metric('Активные таймеры')).toHaveText(expected);
    await expect(metric('Активные подписки')).toHaveText(expected);
    await expect(metric('Завершено циклов')).toHaveText('10');
  }
  await page.getByRole('button', { name: 'Сбросить' }).click();
  await expect(metric('Активные таймеры')).toHaveText('0');
  await expect(metric('Активные подписки')).toHaveText('0');
});

test('runs real fetch, WebSocket, Worker and diagnostics for both approaches', async ({ page }) => {
  await page.goto('/');
  const log = page.locator('.event-log');
  const open = () => page.getByRole('button', { name: 'Открыть сценарий' }).click();
  const close = () => page.getByRole('button', { name: 'Закрыть сценарий' }).click();
  for (const mode of ['Leak Guard', 'React вручную']) {
    await page.getByRole('group', { name: 'Подход' }).getByRole('button', { name: mode }).click();
    await page.getByRole('button', { name: 'Загрузка заказа' }).click();
    await open(); await expect(log.getByText('Заголовки получены, тело читается')).toBeVisible();
    await close();
    if (mode === 'Leak Guard') {
      await expect(log.getByText(/Запрос отменён|Ошибка чтения/)).toBeVisible();
    } else {
      await expect(log.getByText('Запрос отменён')).toBeVisible();
    }
    await page.getByRole('button', { name: 'Канал обновлений' }).click();
    await open(); await expect(log.getByText('WebSocket подключён')).toBeVisible();
    await close(); await expect(log.getByText('WebSocket закрыт')).toBeVisible();
    await page.getByRole('button', { name: 'Фоновая обработка' }).click();
    await open(); await expect(log.getByText('Worker обработал сообщение').first()).toBeVisible();
    await close(); await expect(log.getByText('Worker остановлен')).toBeVisible();
  }
  await page.getByRole('group', { name: 'Подход' }).getByRole('button', { name: 'Leak Guard' }).click();
  await page.getByRole('button', { name: 'Позднее обновление' }).click();
  await open(); await expect(log.getByText('Setter создан')).toBeVisible();
  await close(); await page.getByRole('button', { name: 'Вызвать поздний setter' }).click();
  await expect(log.getByText('Попытка заблокирована и записана в отчёт')).toBeVisible();
  await expect(page.locator('.lab-summary tbody tr')).toHaveCount(7);
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Скачать JSON' }).click();
  expect((await downloadPromise).suggestedFilename()).toBe('pulsedesk-results.json');
});

test('compares all approaches on the same chart', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Сравнить все три' }).click();
  const chart = page.locator('#comparison-chart');
  const rows = chart.locator('.compare-row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0).locator('.compare-line b')).toHaveText(['0', '0']);
  await expect(rows.nth(1).locator('.compare-line b')).toHaveText(['0', '0']);
  await expect(rows.nth(2).locator('.compare-line b')).toHaveText(['10', '10']);
});
