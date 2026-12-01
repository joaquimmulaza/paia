// F4b2 · Gestão e suporte ponta a ponta, em desktop: uma administradora (conta criada aqui)
// cria e esconde uma categoria, cancela um pedido preso com motivo (a compradora vê-o
// cancelado pela equipa) e vê os contactos de uma pessoa com motivo (o acesso fica na lista).
// Corre contra o Supabase local; no fim, tudo volta ao estado do seed.
import { randomUUID } from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { expectNoAxeViolations, localSql } from './support';

const SARA = 'a0000000-0000-4000-8000-000000000008';
const DOCES = 'b0000000-0000-4000-8000-000000000001';
const ORDER = 'c0f4b200-0000-4000-8000-000000000001';
const GROUP = 'c0f4b200-0000-4000-8000-0000000000aa';
const CODE = 'T9E2E2';
const CATEGORY = 'Teste F4b2';
const admin = { email: `suporte+${Date.now()}@exemplo.test`, password: randomUUID() };
const sara = { email: 'sara@exemplo.test', password: randomUUID() };
const adminIds = `(select id from auth.users where email like 'suporte+%@exemplo.test')`;

test.describe.configure({ mode: 'serial' });
const desktop = { viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false };
test.use(desktop);

function cleanUp() {
  localSql(`
    delete from public.notifications where order_id = '${ORDER}';
    delete from public.order_events where order_id = '${ORDER}';
    delete from public.order_delivery_details where order_id = '${ORDER}';
    delete from public.orders where id = '${ORDER}';
    delete from public.checkout_groups where id = '${GROUP}';
    delete from public.categories where name = '${CATEGORY}';
    delete from public.admin_access_log where admin_id in ${adminIds};
    delete from public.admin_users where user_id in ${adminIds};
    delete from auth.users where email like 'suporte+%@exemplo.test';
    update auth.users
       set encrypted_password = extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')),
           email_confirmed_at = null
     where email = '${sara.email}';
  `);
}

test.beforeAll(() => {
  cleanUp();
  // Um pedido «Por aceitar» da Sara na Doces da Ana, sem itens (o stock não muda).
  localSql(`
    insert into public.checkout_groups (id, buyer_id, request_id) values ('${GROUP}', '${SARA}', gen_random_uuid());
    insert into public.orders (id, code, checkout_group_id, buyer_id, store_id, buyer_display_name, status, total_kz)
    values ('${ORDER}', '${CODE}', '${GROUP}', '${SARA}', '${DOCES}', 'Sara E.', 'pending_seller', 1000);
    insert into public.order_delivery_details (order_id, mode, agreement_status) values ('${ORDER}', 'arrange', 'buyer_proposed');
    update auth.users
       set encrypted_password = extensions.crypt('${sara.password}', extensions.gen_salt('bf')),
           email_confirmed_at = now()
     where email = '${sara.email}';
  `);
});
test.afterAll(cleanUp);

async function signUpAdmin(page: Page) {
  await page.goto('/criar-conta');
  await page.getByLabel('Nome completo').fill('Suporte de Teste');
  await page.getByLabel('Email').fill(admin.email);
  await page.getByLabel('Telefone').fill('923456785');
  await page.getByLabel('Palavra-passe').fill(admin.password);
  await page.getByRole('radio', { name: 'Funcionário ou colaborador' }).check();
  await page.getByRole('checkbox', { name: /Aceito os Termos/ }).check();
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page).toHaveURL(/\/perfil$/);
  localSql(
    `insert into public.admin_users (user_id) select id from auth.users where email = '${admin.email}'`,
  );
}

async function signIn(browser: Browser, who: { email: string; password: string }) {
  const context = await browser.newContext(desktop);
  const page = await context.newPage();
  await page.goto('/entrar');
  await page.getByLabel('Email').fill(who.email);
  await page.getByLabel('Palavra-passe', { exact: true }).fill(who.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/perfil$/);
  return page;
}

test('categorias, cancelar um pedido preso e ver contactos com motivo', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  await signUpAdmin(page);

  // 1. A05r: criar e esconder uma categoria; o Início deixa de a mostrar.
  await page.goto('/admin/categorias');
  await page.getByRole('textbox', { name: 'Nova categoria' }).fill(CATEGORY);
  await page.getByRole('button', { name: 'Adicionar' }).click();
  await expect(page.getByText('Categoria adicionada.')).toBeVisible();
  await expect(page.getByRole('switch', { name: `${CATEGORY} visível` })).toBeChecked();
  await expectNoAxeViolations(page);
  await page.getByRole('switch', { name: `${CATEGORY} visível` }).click();
  await expect(page.getByText(`${CATEGORY} está escondida.`)).toBeVisible();
  expect(localSql(`select is_visible from public.categories where name = '${CATEGORY}'`)).toBe('f');
  await page.goto('/');
  await expect(page.getByText('Doces', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(CATEGORY)).toHaveCount(0);

  // 2. A06/A06b: o pedido preso cancela-se com motivo.
  await page.goto('/admin/suporte');
  await page.getByRole('searchbox', { name: 'Código do pedido' }).fill(CODE.toLowerCase());
  await page.getByRole('button', { name: `#${CODE}` }).click();
  const box = page.getByRole('region', { name: `Pedido #${CODE}` });
  await expect(box.getByRole('link', { name: 'Sara E.' })).toBeVisible();
  await expectNoAxeViolations(page);
  await box.getByRole('button', { name: 'Cancelar pedido' }).click();
  const dialog = page.getByRole('alertdialog', { name: `Cancelar o pedido #${CODE}?` });
  await dialog.getByRole('textbox', { name: 'Motivo' }).fill('O vendedor não respondeu ao pedido.');
  await expectNoAxeViolations(page);
  await dialog.getByRole('button', { name: 'Cancelar pedido' }).click();
  await expect(page.getByText(`Cancelámos o pedido #${CODE}.`)).toBeVisible();
  expect(
    localSql(`select status || '·' || cancelled_by from public.orders where id = '${ORDER}'`),
  ).toBe('cancelled·admin');

  // A compradora vê o pedido cancelado pela equipa, com o motivo.
  const buyer = await signIn(browser, sara);
  await buyer.goto(`/pedidos/${CODE}`);
  await expect(
    buyer.getByText('A equipa do PAIÁ cancelou este pedido. Não tens nada a pagar.'),
  ).toBeVisible();
  await expect(buyer.getByText(/O vendedor não respondeu ao pedido\./)).toBeVisible();
  await expectNoAxeViolations(buyer);
  await buyer.context().close();

  // 3. A06c: ver os contactos da Sara com motivo; o acesso fica na lista.
  await page.goto('/admin/suporte?ver=utilizadores');
  await page.getByRole('searchbox', { name: 'Pesquisar pelo nome' }).fill('sara');
  await page.getByRole('button', { name: 'Sara E.' }).click();
  const person = page.getByRole('region', { name: 'Sara E.' });
  await expect(person.getByText('Ninguém viu os contactos desta pessoa.')).toBeVisible();
  await person.getByRole('button', { name: 'Ver contactos' }).click();
  const ask = page.getByRole('alertdialog', { name: 'Ver os contactos de Sara E.?' });
  await ask.getByRole('textbox', { name: 'Motivo' }).fill('Confirmar o cancelamento do pedido');
  await ask.getByRole('button', { name: 'Ver contactos' }).click();
  await expect(person.getByText(sara.email)).toBeVisible();
  await expect(person.getByText(/«Confirmar o cancelamento do pedido»/)).toBeVisible();
  await expectNoAxeViolations(page);
  expect(
    localSql(
      `select count(*) from public.admin_access_log where user_id = '${SARA}' and admin_id in ${adminIds}`,
    ),
  ).toBe('1');
});
