-- Testes pgTAP de F4b1 · Moderação. Task 2: o esquema (secção a). Task 3:
-- ocultar, mostrar, suspender e reativar (secção b). Task 4: a fila e a
-- decisão das denúncias e as leituras da administração (secção c). A
-- preparação é a do f4a_trust_test.sql; 4...09 é administradora.
-- Corre com `npm run db:test` (supabase test db), só contra a base local.
-- Tudo corre numa transação que termina em rollback: nada fica gravado.
begin;

create extension if not exists pgtap with schema extensions;

select plan(112);

-- Os testes não dependem do seed (o rollback final repõe-no).
delete from public.reports;
delete from public.reviews;
delete from public.notifications;
delete from public.cart_items;
delete from public.order_events;
delete from public.delivery_proposals;
delete from public.order_delivery_details;
delete from public.order_items;
delete from public.orders;
delete from public.checkout_groups;
delete from public.store_decisions;
delete from public.store_features;
delete from public.product_images;
delete from public.products;
delete from public.stores;

create function pg_temp.signup(p_id uuid, p_email text, p_affiliation text)
returns void
language sql
as $$
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email, '',
          jsonb_build_object(
            'full_name', 'Pessoa Teste', 'phone', '912345678', 'affiliation', p_affiliation, 'terms_accepted', true,
            'academic', jsonb_build_object(
              'course', 'Curso de exemplo', 'curricular_year', '2.º ano', 'shift', 'Manhã', 'class_group', 'A')),
          now(), now());
$$;

create function pg_temp.as_user(p_id uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;
grant execute on function pg_temp.as_user(uuid) to authenticated, anon;

-- Um pedido feito diretamente (como postgres), no estado pedido. p_age é há
-- quanto tempo o pedido acabou (concluído ou cancelado); p_accepted diz se
-- um cancelado chegou a ser aceite.
create function pg_temp.mk_order(
  p_id uuid, p_buyer uuid, p_store uuid, p_status public.order_status,
  p_age interval default interval '1 hour', p_accepted boolean default true)
returns void
language plpgsql
as $$
declare
  v_group uuid := gen_random_uuid();
  v_end timestamptz := now() - p_age;
  v_acc timestamptz := case
    when p_status in ('pending_seller', 'rejected') then null
    when p_status = 'cancelled' and not p_accepted then null
    else v_end - interval '3 hours' end;
  v_ready timestamptz := case when p_status in ('ready_for_handover', 'delivered', 'completed')
    then v_end - interval '2 hours' end;
  v_dlv timestamptz := case when p_status in ('delivered', 'completed') then v_end - interval '1 hour' end;
begin
  insert into public.checkout_groups (id, buyer_id, request_id) values (v_group, p_buyer, gen_random_uuid());
  insert into public.orders (
    id, code, checkout_group_id, buyer_id, store_id, buyer_display_name, status, total_kz,
    accepted_at, ready_at, delivered_at, completed_at, completed_by, cancelled_at, cancelled_by, created_at)
  values (
    p_id, private.new_order_code(), v_group, p_buyer, p_store, 'Carla T.', p_status, 1000,
    v_acc, v_ready, v_dlv,
    case when p_status = 'completed' then v_end end,
    case when p_status = 'completed' then 'buyer'::public.completed_by end,
    case when p_status = 'cancelled' then v_end end,
    case when p_status = 'cancelled' then 'buyer'::public.order_party end,
    v_end - interval '4 hours');
  insert into public.order_delivery_details (order_id, mode, agreement_status, agreed_at)
  values (p_id, 'arrange', 'buyer_proposed', null);
end;
$$;

-- ===========================================================================
-- Preparação (como postgres)
--   * 4...01 vende na «Doces da Ana» (approved); 4...02 na «Bolos do Bruno»
--     (approved); 4...05 tem a «Loja Parada» (suspended).
--   * 4...03 e 4...04 compram.
--   * Produtos: a1 «Bolo» (loja 01, publicado), a2 «Oculto» (loja 01,
--     moderação hidden), a3 «Bolacha» (loja 02, publicado).
-- ===========================================================================
select pg_temp.signup('40000000-0000-0000-0000-000000000001', 'f4.ana@exemplo.test', 'student');
select pg_temp.signup('40000000-0000-0000-0000-000000000002', 'f4.bruno@exemplo.test', 'student');
select pg_temp.signup('40000000-0000-0000-0000-000000000003', 'f4.carla@exemplo.test', 'student');
select pg_temp.signup('40000000-0000-0000-0000-000000000004', 'f4.dina@exemplo.test', 'teacher');
select pg_temp.signup('40000000-0000-0000-0000-000000000005', 'f4.eva@exemplo.test', 'student');
select pg_temp.signup('40000000-0000-0000-0000-000000000009', 'f4.admin@exemplo.test', 'staff');

insert into public.stores (id, owner_id, name, slug, description, category_id, logo_path, status, submitted_at, decided_at, decided_by)
values
  ('4b000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'Doces da Ana', 'doces-da-ana',
   'Bolos', (select id from public.categories where slug = 'doces'), 'stores/x/logo.webp', 'approved', now(), now(),
   '40000000-0000-0000-0000-000000000009'),
  ('4b000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000002', 'Bolos do Bruno', 'bolos-do-bruno',
   'Bolos', (select id from public.categories where slug = 'doces'), 'stores/y/logo.webp', 'approved', now(), now(),
   '40000000-0000-0000-0000-000000000009'),
  ('4b000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000005', 'Loja Parada', 'loja-parada',
   'Parada', (select id from public.categories where slug = 'doces'), 'stores/z/logo.webp', 'suspended', now(), now(),
   '40000000-0000-0000-0000-000000000009');

insert into public.products (id, store_id, category_id, name, price_kz, stock, is_published)
values
  ('4a000000-0000-0000-0000-000000000001', '4b000000-0000-0000-0000-000000000001',
   (select id from public.categories where slug = 'doces'), 'Bolo', 1000, 5, true),
  ('4a000000-0000-0000-0000-000000000002', '4b000000-0000-0000-0000-000000000001',
   (select id from public.categories where slug = 'doces'), 'Oculto', 500, 3, true),
  ('4a000000-0000-0000-0000-000000000003', '4b000000-0000-0000-0000-000000000002',
   (select id from public.categories where slug = 'doces'), 'Bolacha', 200, 10, true);
insert into public.product_images (product_id, path, position)
values ('4a000000-0000-0000-0000-000000000001', 'products/x/a/main.webp', 0),
       ('4a000000-0000-0000-0000-000000000002', 'products/x/b/main.webp', 0),
       ('4a000000-0000-0000-0000-000000000003', 'products/y/c/main.webp', 0);
update public.products set moderation_status = 'hidden', moderation_reason = 'Teste'
 where id = '4a000000-0000-0000-0000-000000000002';

-- Pedidos (ids 4c…): c1 concluído (Carla, loja 01), c2 concluído (Dina,
-- loja 01), c3 entregue (Carla, loja 01).
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000001', 'completed');
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000004',
                        '4b000000-0000-0000-0000-000000000001', 'completed');
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000001', 'delivered');

insert into public.admin_users (user_id) values ('40000000-0000-0000-0000-000000000009');

-- ===========================================================================
-- (a) Esquema
-- ===========================================================================
select enum_has_labels('public', 'moderation_action', array['hide', 'show'], '(a) moderation_action');
select enum_has_labels('public', 'suspension_reason',
  array['confirmed_reports', 'forbidden_products', 'owner_request', 'other'], '(a) suspension_reason');
select enum_has_labels('public', 'report_resolution',
  array['hidden', 'suspended', 'warning', 'no_action'], '(a) report_resolution');
select ok(array['product_hidden', 'product_shown', 'store_suspended', 'store_reactivated', 'report_resolved']
          <@ enum_range(null::public.notification_type)::text[], '(a) tipos de notificação novos');
select has_table('public', 'moderation_actions', '(a) tabela moderation_actions');
select ok((select relrowsecurity from pg_class where oid = 'public.moderation_actions'::regclass), '(a) RLS');
select has_column('public', 'store_decisions', 'suspension_reason', '(a) store_decisions.suspension_reason');
select has_column('public', 'reports', 'resolution_code', '(a) reports.resolution_code');
select has_column('public', 'notifications', 'product_id', '(a) notifications.product_id');

select throws_ok($$
  insert into public.moderation_actions (admin_id, action, reason) values ('40000000-0000-0000-0000-000000000009', 'show', null)
$$, '23514', null, '(a) ação sem alvo recusada');
select throws_ok($$
  insert into public.moderation_actions (admin_id, product_id, review_id, action)
  values ('40000000-0000-0000-0000-000000000009', '4a000000-0000-0000-0000-000000000001', '4d000000-0000-0000-0000-000000000001', 'show')
$$, '23514', null, '(a) ação com dois alvos recusada');
select throws_ok($$
  insert into public.moderation_actions (admin_id, product_id, action)
  values ('40000000-0000-0000-0000-000000000009', '4a000000-0000-0000-0000-000000000001', 'hide')
$$, '23514', null, '(a) ocultar sem motivo recusado');
select lives_ok($$
  insert into public.moderation_actions (admin_id, product_id, action, reason)
  values ('40000000-0000-0000-0000-000000000009', '4a000000-0000-0000-0000-000000000001', 'hide', 'Fora da validade')
$$, '(a) ocultar com motivo grava');

select throws_ok($$
  insert into public.store_decisions (store_id, admin_id, decision, message)
  values ('4b000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000009', 'suspended', 'x')
$$, '23514', null, '(a) suspensão sem motivo recusada');
select throws_ok($$
  insert into public.store_decisions (store_id, admin_id, decision, suspension_reason)
  values ('4b000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000009', 'reactivated', 'other')
$$, '23514', null, '(a) motivo de suspensão noutra decisão recusado');

insert into public.reports (id, reporter_id, product_id, reason)
values ('4e000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003',
        '4a000000-0000-0000-0000-000000000003', 'expired');
select throws_ok($$
  update public.reports set status = 'resolved', resolved_by = '40000000-0000-0000-0000-000000000009', resolved_at = now()
   where id = '4e000000-0000-0000-0000-000000000001'
$$, '23514', null, '(a) resolvida sem decisão recusada');
select lives_ok($$
  update public.reports set status = 'resolved', resolved_by = '40000000-0000-0000-0000-000000000009',
         resolved_at = now(), resolution_code = 'no_action', resolution = 'Sem fundamento'
   where id = '4e000000-0000-0000-0000-000000000001'
$$, '(a) resolvida com decisão grava');

select lives_ok($$
  insert into public.notifications (user_id, type) values ('40000000-0000-0000-0000-000000000003', 'report_resolved')
$$, '(a) report_resolved sem alvo');
select throws_ok($$
  insert into public.notifications (user_id, type, store_id) values ('40000000-0000-0000-0000-000000000002', 'product_hidden', '4b000000-0000-0000-0000-000000000002')
$$, '23514', null, '(a) product_hidden sem produto recusada');
select lives_ok($$
  insert into public.notifications (user_id, type, store_id, product_id)
  values ('40000000-0000-0000-0000-000000000002', 'product_hidden', '4b000000-0000-0000-0000-000000000002', '4a000000-0000-0000-0000-000000000003')
$$, '(a) product_hidden com produto e loja');
select throws_ok($$
  insert into public.notifications (user_id, type, store_id) values ('40000000-0000-0000-0000-000000000003', 'report_resolved', '4b000000-0000-0000-0000-000000000002')
$$, '23514', null, '(a) report_resolved com alvo recusada');
select lives_ok($$
  insert into public.notifications (user_id, type, store_id) values ('40000000-0000-0000-0000-000000000002', 'store_suspended', '4b000000-0000-0000-0000-000000000002')
$$, '(a) store_suspended com loja');

select pg_temp.as_user('40000000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select * from public.moderation_actions $$, '42501', null, '(a) authenticated não lê moderation_actions');
select throws_ok($$
  insert into public.moderation_actions (admin_id, product_id, action) values ('40000000-0000-0000-0000-000000000003', '4a000000-0000-0000-0000-000000000003', 'show')
$$, '42501', null, '(a) authenticated não escreve moderation_actions');
reset role;
set local role anon;
select throws_ok($$ select * from public.moderation_actions $$, '42501', null, '(a) anon não lê moderation_actions');
reset role;

-- list_my_notifications devolve o produto das notificações de produto.
select pg_temp.as_user('40000000-0000-0000-0000-000000000002');
set local role authenticated;
select is((select product_name from public.list_my_notifications() where type::text = 'product_hidden'),
  'Bolacha', '(a) a notificação de produto traz o nome do produto');
select is((select product_id from public.list_my_notifications() where type::text = 'product_hidden'),
  '4a000000-0000-0000-0000-000000000003'::uuid, '(a) e o id do produto');
reset role;

-- ===========================================================================
-- (b) Ocultar, mostrar, suspender e reativar (Task 3).
--   Denúncias abertas: a3 (Carla e Dina), loja 02 geral (Carla), loja 02
--   no pedido c4 (Carla). Avaliação r1 de c1 (loja 01, nota 4). Loja 06
--   pendente (dona 4...07). c4 aceite e c5 à espera, na loja 02.
-- ===========================================================================
select pg_temp.signup('40000000-0000-0000-0000-000000000007', 'f4.gina@exemplo.test', 'student');
insert into public.stores (id, owner_id, name, slug, description, category_id, logo_path, status, submitted_at)
values ('4b000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000007', 'Loja Nova', 'loja-nova',
        'Nova', (select id from public.categories where slug = 'doces'), 'stores/n/logo.webp', 'pending_approval', now());
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000002', 'accepted');
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000004',
                        '4b000000-0000-0000-0000-000000000002', 'pending_seller');
update public.order_delivery_details set agreement_status = 'agreed', agreed_at = now()
 where order_id = '4c000000-0000-0000-0000-000000000004';
insert into public.reviews (id, order_id, store_id, buyer_id, rating, comment)
values ('4d000000-0000-0000-0000-000000000001', '4c000000-0000-0000-0000-000000000001',
        '4b000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003', 4, 'Bom');
select private.recalc_store_rating('4b000000-0000-0000-0000-000000000001');
insert into public.reports (reporter_id, product_id, reason) values
  ('40000000-0000-0000-0000-000000000003', '4a000000-0000-0000-0000-000000000003', 'misleading'),
  ('40000000-0000-0000-0000-000000000004', '4a000000-0000-0000-0000-000000000003', 'expired');
insert into public.reports (reporter_id, store_id, reason) values
  ('40000000-0000-0000-0000-000000000003', '4b000000-0000-0000-0000-000000000002', 'scam');
insert into public.reports (reporter_id, store_id, order_id, reason) values
  ('40000000-0000-0000-0000-000000000003', '4b000000-0000-0000-0000-000000000002',
   '4c000000-0000-0000-0000-000000000004', 'quality');
delete from public.notifications;

-- Quem não é administrador.
select pg_temp.as_user('40000000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select public.admin_moderate_product('4a000000-0000-0000-0000-000000000003', 'hidden', 'x') $$,
  'P0001', 'NOT_ALLOWED', '(b) não administrador não oculta produtos');
select throws_ok($$ select public.admin_moderate_review('4d000000-0000-0000-0000-000000000001', 'hidden', 'x') $$,
  'P0001', 'NOT_ALLOWED', '(b) não administrador não oculta avaliações');
select throws_ok($$ select public.admin_set_store_suspension('4b000000-0000-0000-0000-000000000002', true, 'other', 'x', 'approved') $$,
  'P0001', 'NOT_ALLOWED', '(b) não administrador não suspende lojas');
reset role;
set local role anon;
select throws_ok($$ select public.admin_moderate_product('4a000000-0000-0000-0000-000000000003', 'hidden', 'x') $$,
  '42501', null, '(b) anon não executa');
reset role;

-- Produto.
select pg_temp.as_user('40000000-0000-0000-0000-000000000009');
set local role authenticated;
select throws_ok($$ select public.admin_moderate_product('4a000000-0000-0000-0000-000000000003', 'hidden', '  ') $$,
  'P0001', 'REASON_REQUIRED', '(b) ocultar sem motivo');
select throws_ok($$ select public.admin_moderate_product('4a000000-0000-0000-0000-0000000000ff', 'hidden', 'x') $$,
  'P0001', 'NOT_FOUND', '(b) produto inexistente');
select lives_ok($$ select public.admin_moderate_product('4a000000-0000-0000-0000-000000000003', 'hidden', 'Fora da validade', 'Duas denúncias') $$,
  '(b) a administradora oculta o produto');
reset role;
select is((select (moderation_status, moderation_reason)::text from public.products where id = '4a000000-0000-0000-0000-000000000003'),
  '(hidden,"Fora da validade")', '(b) produto oculto com o motivo');
select is((select count(*)::integer from public.moderation_actions where product_id = '4a000000-0000-0000-0000-000000000003' and action = 'hide'),
  1, '(b) a ação fica registada');
select is((select count(*)::integer from public.notifications
            where user_id = '40000000-0000-0000-0000-000000000002' and type::text = 'product_hidden'
              and product_id = '4a000000-0000-0000-0000-000000000003' and store_id = '4b000000-0000-0000-0000-000000000002'),
  1, '(b) o dono recebe product_hidden');
select is((select count(*)::integer from public.reports where product_id = '4a000000-0000-0000-0000-000000000003'
            and status = 'resolved' and resolution_code = 'hidden'), 2, '(b) as 2 denúncias do produto fecham');
select is((select count(*)::integer from public.notifications where type::text = 'report_resolved'), 2,
  '(b) cada denunciante recebe report_resolved');
select pg_temp.as_user('40000000-0000-0000-0000-000000000009');
set local role authenticated;
select lives_ok($$ select public.admin_moderate_product('4a000000-0000-0000-0000-000000000003', 'hidden', 'Outra vez') $$,
  '(b) repetir ocultar não falha');
reset role;
select is((select count(*)::integer from public.moderation_actions where product_id = '4a000000-0000-0000-0000-000000000003'),
  1, '(b) repetir não regista outra ação');
select is((select count(*)::integer from public.notifications), 3, '(b) repetir não notifica');

-- O dono não volta a mostrar o produto editando.
select pg_temp.as_user('40000000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ update public.products set moderation_status = 'visible' where id = '4a000000-0000-0000-0000-000000000003' $$,
  '42501', null, '(b) o dono não muda moderation_status');
reset role;

select pg_temp.as_user('40000000-0000-0000-0000-000000000009');
set local role authenticated;
select lives_ok($$ select public.admin_moderate_product('4a000000-0000-0000-0000-000000000003', 'visible') $$,
  '(b) a administradora volta a mostrar o produto');
reset role;
select is((select (moderation_status, moderation_reason)::text from public.products where id = '4a000000-0000-0000-0000-000000000003'),
  '(visible,)', '(b) produto visível sem motivo');
select is((select count(*)::integer from public.notifications where type::text = 'product_shown'), 1, '(b) product_shown ao dono');

-- Avaliação: ocultar a única visível deixa a loja sem média.
select pg_temp.as_user('40000000-0000-0000-0000-000000000009');
set local role authenticated;
select lives_ok($$ select public.admin_moderate_review('4d000000-0000-0000-0000-000000000001', 'hidden', 'Tem dados pessoais') $$,
  '(b) ocultar a avaliação');
reset role;
select is((select (rating_avg, rating_count)::text from public.stores where id = '4b000000-0000-0000-0000-000000000001'),
  '(,0)', '(b) sem avaliações visíveis: média nula e 0');
select is((select count(*)::integer from public.notifications where type::text not in ('report_resolved', 'product_hidden', 'product_shown')),
  0, '(b) ocultar uma avaliação não avisa ninguém');
select pg_temp.as_user('40000000-0000-0000-0000-000000000009');
set local role authenticated;
select lives_ok($$ select public.admin_moderate_review('4d000000-0000-0000-0000-000000000001', 'visible') $$,
  '(b) mostrar a avaliação');
reset role;
select is((select (rating_avg, rating_count)::text from public.stores where id = '4b000000-0000-0000-0000-000000000001'),
  '(4.0,1)', '(b) a média volta');

-- Loja.
select pg_temp.as_user('40000000-0000-0000-0000-000000000009');
set local role authenticated;
select throws_ok($$ select public.admin_set_store_suspension('4b000000-0000-0000-0000-000000000002', true, null, null, 'approved') $$,
  'P0001', 'REASON_REQUIRED', '(b) suspender sem motivo');
select throws_ok($$ select public.admin_set_store_suspension('4b000000-0000-0000-0000-000000000002', true, 'other', null, 'approved') $$,
  'P0001', 'MESSAGE_REQUIRED', '(b) «Outro» sem nota');
select throws_ok($$ select public.admin_set_store_suspension('4b000000-0000-0000-0000-000000000002', true, 'other', 'x', 'suspended') $$,
  'P0001', 'ALREADY_DECIDED', '(b) estado esperado desatualizado');
select throws_ok($$ select public.admin_set_store_suspension('4b000000-0000-0000-0000-000000000006', true, 'other', 'x', 'pending_approval') $$,
  'P0001', 'INVALID_TRANSITION', '(b) loja pendente não se suspende');
select is(public.admin_set_store_suspension('4b000000-0000-0000-0000-000000000002', true, 'confirmed_reports',
            'Fala connosco para reativar.', 'approved')::text, 'suspended', '(b) suspende a loja');
reset role;
select is((select (decision, suspension_reason, message)::text from public.store_decisions
            where store_id = '4b000000-0000-0000-0000-000000000002' order by id desc limit 1),
  '(suspended,confirmed_reports,"Fala connosco para reativar.")', '(b) a decisão fica registada');
select is((select count(*)::integer from public.notifications where type::text = 'store_suspended'
            and user_id = '40000000-0000-0000-0000-000000000002' and store_id = '4b000000-0000-0000-0000-000000000002'),
  1, '(b) o dono recebe store_suspended');
select is((select count(*)::integer from public.reports where store_id = '4b000000-0000-0000-0000-000000000002'
            and status = 'resolved' and resolution_code = 'suspended'), 2, '(b) as denúncias da loja (geral e do pedido) fecham');

-- Os pedidos em curso continuam; aceitar novos não.
create temp table t_prop as
  select max(id) as id from public.delivery_proposals where order_id = '4c000000-0000-0000-0000-000000000005';
grant select on t_prop to authenticated;
select pg_temp.as_user('40000000-0000-0000-0000-000000000002');
set local role authenticated;
select lives_ok($$ select public.mark_ready('4c000000-0000-0000-0000-000000000004') $$,
  '(b) loja suspensa: o pedido aceite fica pronto');
select throws_ok($$ select public.accept_order('4c000000-0000-0000-0000-000000000005', true, null,
    (select id from t_prop)) $$,
  'P0001', 'STORE_NOT_APPROVED', '(b) loja suspensa: não aceita pedidos novos');
reset role;

select pg_temp.as_user('40000000-0000-0000-0000-000000000009');
set local role authenticated;
select is(public.admin_set_store_suspension('4b000000-0000-0000-0000-000000000002', false, null, null, 'suspended')::text,
  'approved', '(b) reativa a loja');
reset role;
select is((select decision::text from public.store_decisions where store_id = '4b000000-0000-0000-0000-000000000002' order by id desc limit 1),
  'reactivated', '(b) reativação registada');
select is((select count(*)::integer from public.notifications where type::text = 'store_reactivated'), 1, '(b) store_reactivated ao dono');

-- ===========================================================================
-- (c) Fila e decisão das denúncias e leituras da administração (Task 4).
--   Denúncias abertas (por ordem de chegada): produto a1 (Carla, Dina),
--   avaliação r1 (Bruno), Carla no pedido c1 (Ana), Carla no pedido c3
--   (Ana), loja 01 no pedido c3 (Carla), loja 01 geral (Dina).
-- ===========================================================================
delete from public.notifications;
insert into public.reports (id, reporter_id, product_id, store_id, reported_user_id, review_id, order_id, reason, description, created_at)
values
  ('4e000000-0000-0000-0000-000000000011', '40000000-0000-0000-0000-000000000003', '4a000000-0000-0000-0000-000000000001', null, null, null, null, 'expired', null, now() - interval '7 hours'),
  ('4e000000-0000-0000-0000-000000000012', '40000000-0000-0000-0000-000000000004', '4a000000-0000-0000-0000-000000000001', null, null, null, null, 'misleading', null, now() - interval '6 hours'),
  ('4e000000-0000-0000-0000-000000000013', '40000000-0000-0000-0000-000000000002', null, null, null, '4d000000-0000-0000-0000-000000000001', null, 'personal_data', null, now() - interval '5 hours'),
  ('4e000000-0000-0000-0000-000000000014', '40000000-0000-0000-0000-000000000001', null, null, '40000000-0000-0000-0000-000000000003', null, '4c000000-0000-0000-0000-000000000001', 'no_show', null, now() - interval '4 hours'),
  ('4e000000-0000-0000-0000-000000000015', '40000000-0000-0000-0000-000000000001', null, null, '40000000-0000-0000-0000-000000000003', null, '4c000000-0000-0000-0000-000000000003', 'offensive', null, now() - interval '3 hours'),
  ('4e000000-0000-0000-0000-000000000016', '40000000-0000-0000-0000-000000000003', null, '4b000000-0000-0000-0000-000000000001', null, null, '4c000000-0000-0000-0000-000000000003', 'quality', 'Veio partido', now() - interval '2 hours'),
  ('4e000000-0000-0000-0000-000000000017', '40000000-0000-0000-0000-000000000004', null, '4b000000-0000-0000-0000-000000000001', null, null, null, 'scam', null, now() - interval '1 hour');

-- Só administradores.
select pg_temp.as_user('40000000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select * from public.admin_list_reports('open') $$, 'P0001', 'NOT_ALLOWED', '(c) lista: só administradores');
select throws_ok($$ select public.admin_get_report('4e000000-0000-0000-0000-000000000011') $$, 'P0001', 'NOT_ALLOWED', '(c) detalhe: só administradores');
select throws_ok($$ select public.admin_resolve_report('4e000000-0000-0000-0000-000000000011', 'no_action', null, null, 'x') $$, 'P0001', 'NOT_ALLOWED', '(c) decidir: só administradores');
select throws_ok($$ select public.admin_count_open_reports() $$, 'P0001', 'NOT_ALLOWED', '(c) contador: só administradores');
select throws_ok($$ select * from public.admin_list_stores() $$, 'P0001', 'NOT_ALLOWED', '(c) lojas: só administradores');
select throws_ok($$ select * from public.admin_list_moderation_products('all') $$, 'P0001', 'NOT_ALLOWED', '(c) produtos: só administradores');
select throws_ok($$ select * from public.admin_list_moderation_reviews('all') $$, 'P0001', 'NOT_ALLOWED', '(c) avaliações: só administradores');
reset role;

-- Nenhuma leitura devolve quem denunciou.
select is((select count(*)::integer from information_schema.parameters p
             join information_schema.routines r on r.specific_name = p.specific_name
            where r.routine_schema = 'public' and r.routine_name like 'admin_%'
              and p.parameter_mode = 'OUT' and p.parameter_name in ('reporter_id', 'buyer_id')),
  0, '(c) nenhuma função da administração devolve reporter_id nem buyer_id');

select pg_temp.as_user('40000000-0000-0000-0000-000000000009');
set local role authenticated;
select is(public.admin_count_open_reports(), 7, '(c) 7 denúncias abertas');
select is((select array_agg(target_kind order by created_at) from public.admin_list_reports('open')),
  array['product', 'product', 'review', 'user', 'user', 'order_store', 'store'], '(c) abertas da mais antiga');
select is((select target_label from public.admin_list_reports('open') where id = '4e000000-0000-0000-0000-000000000014'),
  'Carla T.', '(c) a pessoa aparece pelo nome curto do pedido');
select is((public.admin_get_report('4e000000-0000-0000-0000-000000000011') ->> 'others_open')::integer, 1,
  '(c) outra denúncia aberta sobre o mesmo produto');
select is((public.admin_get_report('4e000000-0000-0000-0000-000000000014') ->> 'context_open')::integer, 1,
  '(c) a mesma pessoa noutro pedido');
select is((public.admin_get_report('4e000000-0000-0000-0000-000000000016') -> 'order' ->> 'status'), 'delivered',
  '(c) o detalhe traz o pedido ligado');
select ok(not (public.admin_get_report('4e000000-0000-0000-0000-000000000011') ? 'reporter_id'), '(c) o detalhe não traz quem denunciou');

-- Leituras.
select is((select open_reports from public.admin_list_stores('doces') where id = '4b000000-0000-0000-0000-000000000001'),
  2, '(c) lojas: pesquisa e denúncias abertas (geral e do pedido)');
select ok(not exists (select 1 from public.admin_list_stores() where status = 'pending_approval'), '(c) lojas: só aprovadas e suspensas');
select is((select open_reports from public.admin_list_moderation_products('reported') where id = '4a000000-0000-0000-0000-000000000001'),
  2, '(c) produtos com denúncias');
select ok(exists (select 1 from public.admin_list_moderation_products('hidden') where id = '4a000000-0000-0000-0000-000000000002'), '(c) produtos ocultos');
select throws_ok($$ select * from public.admin_list_moderation_products('x') $$, 'P0001', 'INVALID_FILTER', '(c) filtro desconhecido');
select is((select open_reports from public.admin_list_moderation_reviews('reported') where id = '4d000000-0000-0000-0000-000000000001'),
  1, '(c) avaliações com denúncias');

-- Decidir.
select throws_ok($$ select public.admin_resolve_report('4e000000-0000-0000-0000-000000000011', 'no_action') $$,
  'P0001', 'NOTE_REQUIRED', '(c) «Sem ação» sem nota');
select throws_ok($$ select public.admin_resolve_report('4e000000-0000-0000-0000-000000000011', 'warning', null, null, 'x') $$,
  'P0001', 'INVALID_RESOLUTION', '(c) aviso num produto');
select throws_ok($$ select public.admin_resolve_report('4e000000-0000-0000-0000-000000000011', 'hidden') $$,
  'P0001', 'REASON_REQUIRED', '(c) ocultar sem motivo para o dono');
select is(public.admin_resolve_report('4e000000-0000-0000-0000-000000000011', 'hidden', 'Fora da validade', null, 'Confirmado'),
  2, '(c) ocultar resolve as 2 denúncias do produto');
select throws_ok($$ select public.admin_resolve_report('4e000000-0000-0000-0000-000000000012', 'no_action', null, null, 'x') $$,
  'P0001', 'ALREADY_DECIDED', '(c) a segunda decisão sobre a mesma denúncia');
select is(public.admin_resolve_report('4e000000-0000-0000-0000-000000000016', 'no_action', null, null, 'Resolvido entre eles'),
  1, '(c) «Tive um problema» resolve-se sozinho');
select is(public.admin_resolve_report('4e000000-0000-0000-0000-000000000014', 'warning', null, null, 'Primeiro aviso'),
  1, '(c) aviso à pessoa só no mesmo pedido');
reset role;
select is((select (moderation_status)::text from public.products where id = '4a000000-0000-0000-0000-000000000001'), 'hidden', '(c) o produto ficou oculto');
select is((select count(*)::integer from public.moderation_actions where product_id = '4a000000-0000-0000-0000-000000000001'
            and report_id = '4e000000-0000-0000-0000-000000000011'), 1, '(c) a ação liga-se à denúncia (só a nova)');
select is((select status::text from public.reports where id = '4e000000-0000-0000-0000-000000000017'), 'open', '(c) a denúncia geral da loja continua aberta');
select is((select status::text from public.reports where id = '4e000000-0000-0000-0000-000000000015'), 'open', '(c) a da mesma pessoa noutro pedido continua aberta');
select is((select count(*)::integer from public.notifications where type::text = 'report_resolved'), 4,
  '(c) report_resolved a cada denunciante (2 do produto, 1 do pedido, 1 da pessoa)');
select is((select count(*)::integer from public.notifications where user_id = '40000000-0000-0000-0000-000000000003'
            and type::text <> 'report_resolved'), 0, '(c) a pessoa avisada não recebe nada');

select pg_temp.as_user('40000000-0000-0000-0000-000000000009');
set local role authenticated;
select is(public.admin_resolve_report('4e000000-0000-0000-0000-000000000017', 'suspended', null, 'confirmed_reports', 'Nota interna X'),
  1, '(c) suspender a loja a partir da denúncia');
select is(public.admin_count_open_reports(), 2, '(c) ficam 2 abertas');
select is((select count(*)::integer from public.admin_list_reports('resolved')), 10, '(c) resolvidas (5 das secções a e b, 5 desta)');
reset role;
select is((select status::text from public.stores where id = '4b000000-0000-0000-0000-000000000001'), 'suspended', '(c) a loja ficou suspensa');
select is((select resolution from public.reports where id = '4e000000-0000-0000-0000-000000000017'), 'Nota interna X',
  '(c) a nota interna fica na denúncia resolvida por suspensão');

-- O dono lê o motivo da suspensão.
select pg_temp.as_user('40000000-0000-0000-0000-000000000001');
set local role authenticated;
select is((select suspension_reason::text from public.get_my_store_decisions() limit 1), 'confirmed_reports',
  '(c) o dono vê o motivo da suspensão');
reset role;

-- ===========================================================================
-- (d) Correções da revisão final.
-- ===========================================================================
-- Quem não é administrador recebe NOT_ALLOWED antes de qualquer validação do texto.
select pg_temp.as_user('40000000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select public.admin_moderate_product('4a000000-0000-0000-0000-000000000003', 'hidden', repeat('x', 400)) $$,
  'P0001', 'NOT_ALLOWED', '(d) produto: NOT_ALLOWED antes de INVALID_TEXT');
select throws_ok($$ select public.admin_moderate_review('4d000000-0000-0000-0000-000000000001', 'hidden', repeat('x', 400)) $$,
  'P0001', 'NOT_ALLOWED', '(d) avaliação: NOT_ALLOWED antes de INVALID_TEXT');
reset role;

-- Um administrador não decide denúncias sobre a própria loja nem sobre si.
insert into public.admin_users (user_id)
values ('40000000-0000-0000-0000-000000000001'), ('40000000-0000-0000-0000-000000000003');
select pg_temp.as_user('40000000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ select public.admin_resolve_report('4e000000-0000-0000-0000-000000000015', 'no_action', null, null, 'x') $$,
  'P0001', 'NOT_ALLOWED', '(d) o dono da loja não arquiva uma denúncia ligada à sua loja');
select throws_ok($$ select public.admin_resolve_report('4e000000-0000-0000-0000-000000000013', 'no_action', null, null, 'x') $$,
  'P0001', 'NOT_ALLOWED', '(d) nem uma denúncia de avaliação da sua loja');
reset role;
select pg_temp.as_user('40000000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select public.admin_resolve_report('4e000000-0000-0000-0000-000000000015', 'warning', null, null, 'x') $$,
  'P0001', 'NOT_ALLOWED', '(d) a pessoa denunciada não decide a denúncia sobre si');
reset role;
delete from public.admin_users
 where user_id in ('40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003');

-- Ocultar o que já está oculto só fecha, sem pedir motivo.
insert into public.reports (id, reporter_id, product_id, reason)
values ('4e000000-0000-0000-0000-000000000018', '40000000-0000-0000-0000-000000000004',
        '4a000000-0000-0000-0000-000000000001', 'expired');
select pg_temp.as_user('40000000-0000-0000-0000-000000000009');
set local role authenticated;
select lives_ok($$ select public.admin_moderate_product('4a000000-0000-0000-0000-000000000001', 'hidden') $$,
  '(d) ocultar um produto já oculto não pede motivo');
select is(public.admin_resolve_report('4e000000-0000-0000-0000-000000000018', 'hidden'), 1,
  '(d) resolver como oculto um produto já oculto só fecha');
reset role;

-- Um produto com ações de moderação não se apaga (o mesmo erro dos produtos com pedidos ou denúncias).
select pg_temp.as_user('40000000-0000-0000-0000-000000000009');
set local role authenticated;
select public.admin_moderate_product('4a000000-0000-0000-0000-000000000002', 'visible');
reset role;
select throws_ok($$ delete from public.products where id = '4a000000-0000-0000-0000-000000000002' $$,
  'P0001', 'PRODUCT_HAS_ORDERS', '(d) produto moderado não se apaga');

select * from finish();
rollback;
