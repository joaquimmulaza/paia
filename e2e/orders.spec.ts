// F3 · Pedidos ponta a ponta: a compradora junta produtos de 2 lojas e envia 2 pedidos; o
// vendedor dos Salgados do Bloco aceita com outro local, a compradora aceita, o vendedor marca
// pronto e entregue e a compradora confirma; a Doces da Ana rejeita e o stock volta.
// Corre contra o Supabase local. A compradora é criada aqui; os vendedores são contas do seed,
// com uma palavra-passe gerada aqui só durante o teste. No fim, tudo volta ao estado do seed.
import { randomUUID } from 'node:crypto';
import { devices, expect, test, type Browser, type Page } from '@playwright/test';
import { expectNoAxeViolations, localSql } from './support';

const stamp = Date.now();
const buyer = { email: `compradora+${stamp}@exemplo.test`, password: randomUUID() };
const sellers = {
  bloco: { email: 'bloco@exemplo.test', password: randomUUID() },
  ana: { email: 'ana@exemplo.test', password: randomUUID() },
};
const FATIA = 'Fatia de bolo de chocolate';
const PASTEIS = 'Pastéis de carne (3)';

const contextOptions = {
  ...devices['Pixel 7'],
  baseURL: 'http://localhost:5173',
  locale: 'pt-AO',
};

test.describe.configure({ mode: 'serial' });

const productId = (name: string) =>
  localSql(`select id from public.products where name = '${name}'`);
const stockOf = (name: string) =>
  Number(localSql(`select stock from public.products where name = '${name}'`));

let initialStock: Record<string, number> = {};

function removeTestOrders() {
  // Os pedidos da compradora de teste e o que deles depende, e depois a conta.
  localSql(`
    with b as (select id from auth.users where email like 'compradora+%@exemplo.test'),
         o as (select id from public.orders where buyer_id in (select id from b))
    delete from public.order_events where order_id in (select id from o);
    with o as (select id from public.orders where buyer_id in
                 (select id from auth.users where email like 'compradora+%@exemplo.test'))
    delete from public.delivery_proposals where order_id in (select id from o);
    delete from public.orders where buyer_id in
      (select id from auth.users where email like 'compradora+%@exemplo.test');
    delete from public.checkout_groups where buyer_id in
      (select id from auth.users where email like 'compradora+%@exemplo.test');
    delete from auth.users where email like 'compradora+%@exemplo.test';
  `);
}

test.beforeAll(() => {
  removeTestOrders();
  initialStock = { [FATIA]: stockOf(FATIA), [PASTEIS]: stockOf(PASTEIS) };
  for (const s of Object.values(sellers)) {
    localSql(`
      update auth.users
         set encrypted_password = extensions.crypt('${s.password}', extensions.gen_salt('bf')),
             email_confirmed_at = now()
       where email = '${s.email}';
    `);
  }
});

test.afterAll(() => {
  removeTestOrders();
  for (const [name, stock] of Object.entries(initialStock)) {
    localSql(`update public.products set stock = ${stock} where name = '${name}'`);
  }
  // As contas do seed voltam a não servir para entrar.
  localSql(`
    update auth.users
       set encrypted_password = extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')),
           email_confirmed_at = null
     where email in ('${sellers.bloco.email}', '${sellers.ana.email}');
  `);
});

async function signIn(browser: Browser, who: { email: string; password: string }) {
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  await page.goto('/entrar');
  await page.getByLabel('Email').fill(who.email);
  await page.getByLabel('Palavra-passe', { exact: true }).fill(who.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/perfil$/);
  return page;
}

async function signUpBuyer(page: Page) {
  await page.goto('/criar-conta');
  await page.getByLabel('Nome completo').fill('Compradora de Teste');
  await page.getByLabel('Email').fill(buyer.email);
  await page.getByLabel('Telefone').fill('923456782');
  await page.getByLabel('Palavra-passe').fill(buyer.password);
  await page.getByRole('radio', { name: 'Funcionário ou colaborador' }).check();
  await page.getByRole('checkbox', { name: /Aceito os Termos/ }).check();
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page).toHaveURL(/\/perfil$/);
}

const orderCode = (store: string) =>
  localSql(`
    select o.code from public.orders o
      join public.stores s on s.id = o.store_id
      join auth.users u on u.id = o.buyer_id
     where u.email = '${buyer.email}' and s.name = '${store}'`);

const statusWord = (page: Page, word: string) =>
  expect(page.getByRole('heading', { level: 2, name: word, exact: true })).toBeVisible();

test('dois pedidos, contraproposta, entrega, confirmação e rejeição', async ({ browser }) => {
  test.setTimeout(180_000);
  const buyerContext = await browser.newContext(contextOptions);
  const shopper = await buyerContext.newPage();
  await signUpBuyer(shopper);

  // 1. Junta um produto de cada loja e envia os 2 pedidos (C07, C08, C09).
  for (const name of [FATIA, PASTEIS]) {
    await shopper.goto(`/produto/${productId(name)}`);
    await shopper.getByRole('button', { name: 'Adicionar ao carrinho' }).click();
    await expect(shopper.getByText('Adicionado ao carrinho.')).toBeVisible();
  }
  await shopper.goto('/carrinho');
  await expect(shopper.getByText('Total · 2 pedidos')).toBeVisible();
  await expectNoAxeViolations(shopper);
  await shopper.getByRole('button', { name: 'Continuar para a entrega' }).click();
  await expect(shopper).toHaveURL(/\/checkout\/entrega$/);
  for (const store of ['Doces da Ana', 'Salgados do Bloco']) {
    const section = shopper.getByRole('region', { name: new RegExp(`^${store}`) });
    await section.getByLabel('Bloco', { exact: true }).fill('B');
    await section.getByLabel('Sala', { exact: true }).fill('12');
  }
  await expectNoAxeViolations(shopper);
  await shopper.getByRole('button', { name: 'Enviar 2 pedidos' }).click();
  await expect(shopper.getByRole('heading', { level: 1, name: 'Pedidos enviados' })).toBeVisible();
  await expectNoAxeViolations(shopper);
  const blocoCode = orderCode('Salgados do Bloco');
  const anaCode = orderCode('Doces da Ana');
  expect(stockOf(FATIA)).toBe(initialStock[FATIA]! - 1);

  await shopper.goto('/pedidos');
  await expect(shopper.getByRole('link', { name: new RegExp(`#${blocoCode}`) })).toBeVisible();
  await expectNoAxeViolations(shopper);

  // 2. O vendedor dos Salgados aceita e propõe outra sala (V04, V07, V08).
  const bloco = await signIn(browser, sellers.bloco);
  await bloco.goto('/vender/loja');
  await expect(bloco.getByRole('link', { name: /Pedidos novos/ })).toBeVisible();
  await expectNoAxeViolations(bloco);
  await bloco.goto('/vender/pedidos');
  await expect(bloco.getByRole('link', { name: new RegExp(`#${blocoCode}`) })).toBeVisible();
  await expectNoAxeViolations(bloco);
  await bloco.goto(`/vender/pedidos/${blocoCode}`);
  await expect(
    bloco.getByRole('heading', { level: 1, name: `Pedido #${blocoCode}` }),
  ).toBeVisible();
  await expectNoAxeViolations(bloco);
  await bloco.getByRole('radio', { name: /Proponho outro/ }).click();
  await bloco.getByLabel('Sala', { exact: true }).fill('20');
  await bloco.getByRole('button', { name: 'Aceitar e propor local' }).click();
  await statusWord(bloco, 'Aceite');
  await expect(bloco.getByRole('region', { name: 'A tua proposta' })).toBeVisible();

  // 3. A compradora aceita o local (C11).
  await shopper.goto(`/pedidos/${blocoCode}`);
  await expect(shopper.getByRole('region', { name: 'Proposta do vendedor' })).toBeVisible();
  await expectNoAxeViolations(shopper);
  await shopper.getByRole('button', { name: 'Aceitar' }).click();
  await expect(shopper.getByRole('region', { name: 'Local combinado' })).toBeVisible();

  // 4. O vendedor marca pronto e entregue (V09).
  await bloco.reload();
  await bloco.getByRole('button', { name: 'Marcar como pronto' }).click();
  await statusWord(bloco, 'Pronto');
  await expectNoAxeViolations(bloco);
  await bloco.getByRole('button', { name: 'Marcar como entregue' }).click();
  await statusWord(bloco, 'Entregue');

  // 5. A compradora confirma (C12) e o pedido fica concluído; o sino tem as notificações.
  await shopper.goto('/');
  await expect(shopper.getByRole('link', { name: /^Notificações, \d+ por ler$/ })).toBeVisible();
  await shopper.goto(`/pedidos/${blocoCode}`);
  await statusWord(shopper, 'Entregue');
  await expectNoAxeViolations(shopper);
  await shopper.getByRole('button', { name: 'Confirmar que recebi' }).click();
  await statusWord(shopper, 'Concluído');
  await shopper.goto('/notificacoes');
  await expect(
    shopper.getByText(`Salgados do Bloco marcou o pedido #${blocoCode} como entregue.`),
  ).toBeVisible();
  await expectNoAxeViolations(shopper);

  // 6. A Doces da Ana rejeita com motivo e o stock volta (V08b, C13).
  const ana = await signIn(browser, sellers.ana);
  await ana.goto(`/vender/pedidos/${anaCode}`);
  await ana.getByRole('button', { name: 'Rejeitar pedido' }).click();
  const sheet = ana.getByRole('dialog', { name: 'Rejeitar o pedido?' });
  await sheet.getByLabel(/Porquê\?/).fill('Hoje já não temos bolo.');
  await sheet.getByRole('button', { name: 'Rejeitar pedido' }).click();
  await statusWord(ana, 'Rejeitado');
  await expectNoAxeViolations(ana);
  expect(stockOf(FATIA)).toBe(initialStock[FATIA]);

  await shopper.goto(`/pedidos/${anaCode}`);
  await statusWord(shopper, 'Rejeitado');
  await expect(shopper.getByText('Hoje já não temos bolo.')).toBeVisible();
  await expectNoAxeViolations(shopper);

  // O vendedor vê o pedido entregue como concluído na lista dos terminados.
  await bloco.goto('/vender/pedidos?ver=terminados');
  await expect(
    bloco.getByRole('link', { name: new RegExp(`#${blocoCode}.*Concluído`) }),
  ).toBeVisible();
});
