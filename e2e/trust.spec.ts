// F4a · Avaliações e denúncias ponta a ponta: uma compradora nova recebe um pedido da Mimos da
// Teresa (preparado pelas funções do servidor), avalia-o no K05 e vê o comentário na página da
// loja; denuncia um produto (e a repetida é recusada); a vendedora denuncia a compradora a
// partir do pedido. Corre contra o Supabase local. No fim, tudo volta ao estado do seed.
import { randomUUID } from 'node:crypto';
import { devices, expect, test, type Browser, type Page } from '@playwright/test';
import { expectNoAxeViolations, localSql } from './support';

const stamp = Date.now();
const buyer = { email: `avaliadora+${stamp}@exemplo.test`, password: randomUUID() };
const teresa = { email: 'teresa@exemplo.test', password: randomUUID() };
const MIMOS = 'b0000000-0000-4000-8000-000000000004';
const BOLACHAS = 'Bolachas de manteiga (10)';
const GELADO = 'Gelado de múcua';
const COMMENT = 'Chegaram ainda mornas. Muito boas!';

const contextOptions = {
  ...devices['Pixel 7'],
  baseURL: 'http://localhost:5173',
  locale: 'pt-AO',
};

test.describe.configure({ mode: 'serial' });

const stockOf = (name: string) =>
  Number(localSql(`select stock from public.products where name = '${name}'`));
let initialStock = 0;

const testBuyers = `(select id from auth.users where email like 'avaliadora+%@exemplo.test')`;

function cleanUp() {
  localSql(`
    delete from public.reports where reporter_id in ${testBuyers} or reported_user_id in ${testBuyers};
    delete from public.reviews where buyer_id in ${testBuyers};
    delete from public.order_events where order_id in (select id from public.orders where buyer_id in ${testBuyers});
    delete from public.delivery_proposals where order_id in (select id from public.orders where buyer_id in ${testBuyers});
    delete from public.orders where buyer_id in ${testBuyers};
    delete from public.checkout_groups where buyer_id in ${testBuyers};
    delete from auth.users where email like 'avaliadora+%@exemplo.test';
    select private.recalc_store_rating('${MIMOS}');
  `);
}

test.beforeAll(() => {
  cleanUp();
  initialStock = stockOf(BOLACHAS);
  localSql(`
    update auth.users
       set encrypted_password = extensions.crypt('${teresa.password}', extensions.gen_salt('bf')),
           email_confirmed_at = now()
     where email = '${teresa.email}';
  `);
});

test.afterAll(() => {
  cleanUp();
  localSql(`update public.products set stock = ${initialStock} where name = '${BOLACHAS}'`);
  localSql(`
    update auth.users
       set encrypted_password = extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')),
           email_confirmed_at = null
     where email = '${teresa.email}';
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
  await page.getByLabel('Nome completo').fill('Avaliadora de Teste');
  await page.getByLabel('Email').fill(buyer.email);
  await page.getByLabel('Telefone').fill('923456783');
  await page.getByLabel('Palavra-passe').fill(buyer.password);
  await page.getByRole('radio', { name: 'Funcionário ou colaborador' }).check();
  await page.getByRole('checkbox', { name: /Aceito os Termos/ }).check();
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page).toHaveURL(/\/perfil$/);
}

/** Um pedido da compradora à Mimos da Teresa, levado até «Concluído» pelas funções do servidor. */
function completedOrder(): string {
  return localSql(`
    do $$
    declare
      v_buyer uuid := (select id from auth.users where email = '${buyer.email}');
      v_group uuid;
      v_order uuid;
      v_proposal bigint;
    begin
      perform set_config('request.jwt.claims', json_build_object('sub', v_buyer, 'role', 'authenticated')::text, true);
      perform public.add_to_cart((select id from public.products where store_id = '${MIMOS}' and name = '${BOLACHAS}'), 1);
      v_group := public.create_checkout(gen_random_uuid(), jsonb_build_array(jsonb_build_object(
        'store_id', '${MIMOS}', 'expected_total_kz', 1000, 'mode', 'meeting_point', 'meeting_point', 'Biblioteca')));
      select id into v_order from public.orders where checkout_group_id = v_group;
      select max(id) into v_proposal from public.delivery_proposals where order_id = v_order;
      perform set_config('request.jwt.claims', json_build_object('sub', (select owner_id from public.stores where id = '${MIMOS}'), 'role', 'authenticated')::text, true);
      perform public.accept_order(v_order, true, null, v_proposal);
      perform public.mark_ready(v_order);
      perform public.mark_delivered(v_order);
      perform set_config('request.jwt.claims', json_build_object('sub', v_buyer, 'role', 'authenticated')::text, true);
      perform public.confirm_received(v_order);
    end;
    $$;
    select o.code from public.orders o join auth.users u on u.id = o.buyer_id where u.email = '${buyer.email}';
  `);
}

test('avaliar, ver na loja, denunciar um produto e o vendedor denunciar o comprador', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const context = await browser.newContext(contextOptions);
  const shopper = await context.newPage();
  await signUpBuyer(shopper);
  const code = completedOrder();

  // 1. O pedido concluído convida a avaliar (C14); o K05 publica e volta ao pedido.
  await shopper.goto(`/pedidos/${code}`);
  await expect(shopper.getByRole('heading', { level: 2, name: 'Como correu?' })).toBeVisible();
  await expectNoAxeViolations(shopper);
  await shopper.getByRole('link', { name: 'Avaliar esta compra' }).click();
  await expect(shopper).toHaveURL(new RegExp(`/pedidos/${code}/avaliar$`));
  await expectNoAxeViolations(shopper);
  await shopper.getByRole('button', { name: '4 de 5' }).click();
  await shopper.getByLabel(/Comentário/).fill(COMMENT);
  await shopper.getByRole('button', { name: 'Publicar avaliação' }).click();
  await expect(shopper.getByText('Avaliação publicada. Obrigado!')).toBeVisible();
  await expect(shopper).toHaveURL(new RegExp(`/pedidos/${code}$`));
  await expect(shopper.getByRole('heading', { name: 'A tua avaliação' })).toBeVisible();

  // 2. A página da loja mostra a avaliação, e a lista completa também (C04b, C04c).
  await shopper.goto('/loja/mimos-da-teresa');
  const reviews = shopper.getByRole('region', { name: 'Avaliações' });
  await expect(reviews.getByText(COMMENT)).toBeVisible();
  await expect(reviews.getByText('A tua avaliação')).toBeVisible();
  await expectNoAxeViolations(shopper);
  await reviews.getByRole('link', { name: 'Ver todas' }).click();
  await expect(shopper.getByRole('heading', { level: 1, name: 'Avaliações' })).toBeVisible();
  await expect(shopper.getByText(COMMENT)).toBeVisible();
  await expectNoAxeViolations(shopper);

  // 3. Denuncia um produto (R01, R02); a repetida fica recusada dentro da folha.
  const geladoId = localSql(`select id from public.products where name = '${GELADO}'`);
  await shopper.goto(`/produto/${geladoId}`);
  await shopper.getByRole('button', { name: 'Denunciar produto' }).click();
  const sheet = shopper.getByRole('dialog', { name: 'Denunciar produto' });
  await sheet.getByRole('radio', { name: 'Fora da validade ou estragado' }).click();
  await expectNoAxeViolations(shopper);
  await sheet.getByRole('button', { name: 'Enviar denúncia' }).click();
  await expect(
    shopper.getByText('Recebemos a tua denúncia. A equipa do PAIÁ vai analisá-la.'),
  ).toBeVisible();
  await shopper.getByRole('button', { name: 'Denunciar produto' }).click();
  await sheet.getByRole('radio', { name: 'Produto não permitido' }).click();
  await sheet.getByRole('button', { name: 'Enviar denúncia' }).click();
  await expect(sheet.getByRole('alert')).toHaveText(
    'Já denunciaste isto. A equipa está a analisar.',
  );
  await sheet.getByRole('button', { name: 'Fechar' }).click();

  // 4. A vendedora vê a avaliação e denuncia a compradora a partir do pedido (V09d).
  const seller = await signIn(browser, teresa);
  await seller.goto(`/vender/pedidos/${code}`);
  await expect(seller.getByRole('heading', { name: 'Avaliação recebida' })).toBeVisible();
  await expectNoAxeViolations(seller);
  await seller.getByRole('button', { name: 'Denunciar o comprador' }).click();
  const sellerSheet = seller.getByRole('dialog', { name: 'Denunciar o comprador' });
  await sellerSheet.getByRole('radio', { name: 'Outro' }).click();
  await sellerSheet.getByRole('button', { name: 'Enviar denúncia' }).click();
  await expect(sellerSheet.getByText('Descreve o que aconteceu.')).toBeVisible();
  await sellerSheet
    .getByLabel('Conta o que aconteceu')
    .fill('Mensagens ofensivas no dia da entrega.');
  await sellerSheet.getByRole('button', { name: 'Enviar denúncia' }).click();
  await expect(
    seller.getByText('Recebemos a tua denúncia. A equipa do PAIÁ vai analisá-la.'),
  ).toBeVisible();

  expect(
    Number(localSql(`select count(*) from public.reports where reporter_id in ${testBuyers}`)),
  ).toBe(1);
  expect(
    Number(localSql(`select count(*) from public.reports where reported_user_id in ${testBuyers}`)),
  ).toBe(1);
});
