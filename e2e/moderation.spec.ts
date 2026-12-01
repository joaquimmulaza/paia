// F4b1 · Moderação ponta a ponta, em desktop: uma administradora (conta criada aqui) resolve
// uma denúncia de produto e oculta-o (some do catálogo e o dono é avisado), suspende e reativa
// uma loja, oculta e volta a mostrar uma avaliação (a média muda e volta). Corre contra o
// Supabase local; no fim, tudo volta ao estado do seed.
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, localSql } from './support';

const GELADOS = 'b0000000-0000-4000-8000-000000000005';
const MIMOS = 'b0000000-0000-4000-8000-000000000004';
const SARA = 'a0000000-0000-4000-8000-000000000008';
const GELADO = 'Gelado de múcua';
const admin = { email: `moderadora+${Date.now()}@exemplo.test`, password: randomUUID() };
const adminIds = `(select id from auth.users where email like 'moderadora+%@exemplo.test')`;

test.describe.configure({ mode: 'serial' });
test.use({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false });

const productId = () => localSql(`select id from public.products where name = '${GELADO}'`);

function cleanUp() {
  localSql(`
    delete from public.notifications where type::text in
      ('product_hidden', 'product_shown', 'store_suspended', 'store_reactivated', 'report_resolved');
    delete from public.moderation_actions where admin_id in ${adminIds};
    delete from public.reports where reporter_id = '${SARA}' or resolved_by in ${adminIds};
    delete from public.store_decisions where admin_id in ${adminIds};
    update public.products set moderation_status = 'visible', moderation_reason = null
     where name = '${GELADO}';
    update public.reviews set moderation_status = 'visible', moderation_reason = null
     where store_id = '${MIMOS}';
    select private.recalc_store_rating('${MIMOS}');
    update public.stores set status = 'approved', decided_by = 'a0000000-0000-4000-8000-000000000007'
     where id = '${GELADOS}';
    delete from public.admin_users where user_id in ${adminIds};
    delete from auth.users where email like 'moderadora+%@exemplo.test';
  `);
}

test.beforeAll(() => {
  cleanUp();
  localSql(`
    insert into public.reports (reporter_id, product_id, reason, description)
    values ('${SARA}', '${productId()}', 'expired', 'O gelado veio derretido e com a data passada.');
  `);
});
test.afterAll(cleanUp);

async function signUpAdmin(page: Page) {
  await page.goto('/criar-conta');
  await page.getByLabel('Nome completo').fill('Moderadora de Teste');
  await page.getByLabel('Email').fill(admin.email);
  await page.getByLabel('Telefone').fill('923456784');
  await page.getByLabel('Palavra-passe').fill(admin.password);
  await page.getByRole('radio', { name: 'Funcionário ou colaborador' }).check();
  await page.getByRole('checkbox', { name: /Aceito os Termos/ }).check();
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page).toHaveURL(/\/perfil$/);
  localSql(
    `insert into public.admin_users (user_id) select id from auth.users where email = '${admin.email}'`,
  );
}

test('denúncia de produto, suspensão de loja e moderação de avaliação', async ({ page }) => {
  test.setTimeout(180_000);
  await signUpAdmin(page);

  // 1. A04: a denúncia aparece; ocultar o produto resolve-a.
  await page.goto('/admin/denuncias');
  await expect(page.getByRole('link', { name: /^Denúncias\s*, 1 aberta$/ })).toBeVisible();
  const box = page.getByRole('region', { name: new RegExp(`${GELADO} · Gelados Fresquinhos`) });
  await expect(box.getByText('O gelado veio derretido e com a data passada.')).toBeVisible();
  await expectNoAxeViolations(page);
  await box.getByRole('radio', { name: /Ocultar o produto/ }).click();
  await box.getByLabel('Motivo para o dono').fill('Produto fora da validade');
  await box.getByRole('button', { name: 'Resolver denúncia' }).click();
  await expect(page.getByText('Resolvemos 1 denúncia.')).toBeVisible();
  await expect(page.getByText('Não há denúncias abertas.')).toBeVisible();
  expect(localSql(`select moderation_status from public.products where name = '${GELADO}'`)).toBe(
    'hidden',
  );
  expect(
    localSql(`select count(*) from public.notifications where type::text = 'product_hidden'`),
  ).toBe('1');
  await page.goto(`/produto/${productId()}`);
  await expect(
    page.getByRole('heading', { name: 'Não encontrámos o que procuras.' }),
  ).toBeVisible();

  // 2. A03: o produto está nos ocultos; voltar a mostrá-lo.
  await page.goto('/admin/produtos');
  await page.getByRole('combobox', { name: 'Filtro' }).selectOption('hidden');
  await page.getByRole('button', { name: `Mostrar ${GELADO}` }).click();
  const show = page.getByRole('alertdialog', { name: 'Mostrar o produto?' });
  await expectNoAxeViolations(page);
  await show.getByRole('button', { name: 'Mostrar produto' }).click();
  await expect(show).toBeHidden();
  expect(localSql(`select moderation_status from public.products where name = '${GELADO}'`)).toBe(
    'visible',
  );

  // 3. A03b: ocultar a avaliação com comentário da Mimos da Teresa; a média muda e volta.
  await page.goto('/admin/produtos?ver=avaliacoes');
  await page.getByRole('combobox', { name: 'Filtro' }).selectOption('all');
  await page.getByRole('button', { name: 'Ocultar a avaliação de 5 de 5' }).click();
  const hide = page.getByRole('alertdialog', { name: 'Ocultar a avaliação?' });
  await hide.getByLabel('Motivo').fill('Teste de moderação');
  await expectNoAxeViolations(page);
  await hide.getByRole('button', { name: 'Ocultar avaliação' }).click();
  await expect(hide).toBeHidden();
  expect(
    localSql(`select rating_avg || '·' || rating_count from public.stores where id = '${MIMOS}'`),
  ).toBe('4.0·1');
  await page.getByRole('button', { name: 'Mostrar a avaliação de 5 de 5' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Mostrar avaliação' }).click();
  await expect(page.getByRole('alertdialog')).toBeHidden();
  expect(
    localSql(`select rating_avg || '·' || rating_count from public.stores where id = '${MIMOS}'`),
  ).toBe('4.5·2');

  // 4. A02: suspender e reativar a Gelados Fresquinhos.
  await page.goto('/admin/lojas');
  await page.getByRole('button', { name: 'Suspender Gelados Fresquinhos' }).click();
  const suspend = page.getByRole('alertdialog', { name: 'Suspender Gelados Fresquinhos?' });
  await suspend.getByRole('radio', { name: 'Denúncias confirmadas' }).click();
  await suspend.getByLabel(/Nota para o dono/).fill('Fala connosco para reativar.');
  await expectNoAxeViolations(page);
  await suspend.getByRole('button', { name: 'Suspender loja' }).click();
  await expect(page.getByText('Gelados Fresquinhos foi suspensa.')).toBeVisible();
  expect(localSql(`select status from public.stores where id = '${GELADOS}'`)).toBe('suspended');
  await page.goto('/lojas');
  await expect(page.getByRole('heading', { name: 'Doces da Ana' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Gelados Fresquinhos' })).toHaveCount(0);
  await page.goto('/admin/lojas');
  await page.getByRole('button', { name: 'Reativar Gelados Fresquinhos' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Reativar loja' }).click();
  await expect(page.getByText('Gelados Fresquinhos foi reativada.')).toBeVisible();
  await expectNoAxeViolations(page);
  expect(localSql(`select status from public.stores where id = '${GELADOS}'`)).toBe('approved');
});
