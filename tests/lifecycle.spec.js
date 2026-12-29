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
