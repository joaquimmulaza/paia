// F3 · Recuperar a palavra-passe ponta a ponta (K01b, K01c): pedir a ligação, abri-la a partir
// do email no Mailpit do Supabase local, escolher a palavra-passe nova e entrar com ela.
// A conta é criada aqui e apagada no fim.
import { randomUUID } from 'node:crypto';
import { devices, expect, test } from '@playwright/test';
import { expectNoAxeViolations, lastEmailLink, localSql } from './support';

const who = { email: `recuperar+${Date.now()}@exemplo.test`, password: randomUUID() };
const newPassword = randomUUID();

const contextOptions = {
  ...devices['Pixel 7'],
  baseURL: 'http://localhost:5173',
  locale: 'pt-AO',
};

const removeAccounts = () =>
  localSql(`delete from auth.users where email like 'recuperar+%@exemplo.test'`);

test.beforeAll(removeAccounts);
test.afterAll(removeAccounts);

test('pede a ligação, muda a palavra-passe e entra com a nova', async ({ browser }) => {
  // A conta, criada pelo formulário do F0.
  const setup = await browser.newContext(contextOptions);
  const page = await setup.newPage();
  await page.goto('/criar-conta');
  await page.getByLabel('Nome completo').fill('Conta de Recuperação');
  await page.getByLabel('Email').fill(who.email);
  await page.getByLabel('Telefone').fill('923456783');
  await page.getByLabel('Palavra-passe').fill(who.password);
  await page.getByRole('radio', { name: 'Funcionário ou colaborador' }).check();
  await page.getByRole('checkbox', { name: /Aceito os Termos/ }).check();
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page).toHaveURL(/\/perfil$/);
  await setup.close();

  // K01b: sem sessão, pede a ligação.
  const context = await browser.newContext(contextOptions);
  const guest = await context.newPage();
  await guest.goto('/esqueci');
  await expectNoAxeViolations(guest);
  await guest.getByLabel('Email').fill(who.email);
  await guest.getByRole('button', { name: 'Enviar ligação' }).click();
  await expect(guest.getByText('Vê o teu email')).toBeVisible();

  // K01c: a ligação do email abre /recuperar com a sessão de recuperação.
  await guest.goto(await lastEmailLink(who.email));
  await expect(guest).toHaveURL(/\/recuperar/);
  await expect(guest.getByLabel('Palavra-passe nova')).toBeVisible();
  await expectNoAxeViolations(guest);
  await guest.getByLabel('Palavra-passe nova').fill(newPassword);
  await guest.getByRole('button', { name: 'Guardar palavra-passe' }).click();
  await expect(guest).toHaveURL(/\/$/);
  await context.close();

  // Entra noutro aparelho com a palavra-passe nova.
  const other = await (await browser.newContext(contextOptions)).newPage();
  await other.goto('/entrar');
  await other.getByLabel('Email').fill(who.email);
  await other.getByLabel('Palavra-passe', { exact: true }).fill(newPassword);
  await other.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(other).toHaveURL(/\/perfil$/);
});
