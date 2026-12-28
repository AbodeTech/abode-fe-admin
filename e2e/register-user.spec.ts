import { expect, loginAs, test } from './fixtures';

test('a viewer can list users without registration or resend actions', async ({ page }) => {
  await loginAs(page, 'as-viewer@abode.ng');
  await page.goto('/users');
  await expect(page.getByRole('heading', { name: 'Users', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Register User|Resend activation/ })).toHaveCount(0);
});

test('finance can correct a referrer and retry delivery without registering twice', async ({ page }) => {
  await loginAs(page, 'as-finance_member@abode.ng');
  await page.goto('/users');
  await page.getByRole('button', { name: 'Register User' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('First Name').fill('Ada');
  await dialog.getByLabel('Last Name').fill('Example');
  await dialog.getByLabel('Email').fill('ada+fail@example.com');
  await dialog.getByLabel('Phone Number').fill('08012345678');
  await dialog.getByLabel('Username', { exact: true }).fill('adaexample');
  const referral = dialog.getByLabel(/Referrer's username/);
  await referral.fill('missing-referrer');
  const create = dialog.getByRole('button', { name: 'Create User' });
  await create.click();
  await expect(dialog.getByRole('alert')).toContainText('Referrer not found');
  await referral.fill('johnokafor');
  await create.click();
  await expect(dialog.getByText('User created')).toBeVisible();
  await expect(create).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Resend activation email' }).click();
  await expect(dialog).toBeHidden();
  const row = page.getByRole('row').filter({ hasText: 'ada+fail@example.com' });
  await expect(row).toHaveCount(1);
  await expect(row.getByRole('button', { name: 'Resend activation' })).toBeVisible();
});
