-- Testes pgTAP de F3 · Pedidos. Tarefa 2: o esquema dos pedidos (tipos,
-- tabelas, CHECKs das invariantes), o carrinho por RPC, as RLS e os grants
-- das tabelas novas, o Realtime das notificações e a proteção dos produtos
-- com pedidos. Tarefa 3: o checkout (secção j). Tarefa 4: o ciclo do
-- pedido, o acordo de local, os contactos e a conclusão automática (secção
-- k). Tarefa 5: as leituras dos pedidos e as notificações (secção l).
-- Corre com `npm run db:test` (supabase test db), só contra a base local.
-- Tudo corre numa transação que termina em rollback: nada fica gravado.
-- O estado é preparado como postgres; cada bloco troca de papel com
-- `set local role` e volta com `reset role`.
begin;

create extension if not exists pgtap with schema extensions;

select plan(428);

-- Os testes não dependem do seed: dentro desta transação apagam-se as
-- linhas que o seed criou (o rollback final repõe-nas). As FKs para
-- stores e products são restrict.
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

-- Utilitários de teste, como em f2_seller_test.sql.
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

create temp table t_ret (n integer);
grant insert, select, delete on t_ret to authenticated;

-- ===========================================================================
-- Preparação (como postgres)
--   * 3...01 vende na loja «Doces da Ana» (approved); 3...02 na «Bolos do
--     Bruno» (approved).
--   * 3...03 e 3...04 compram (3...04 é docente: qualquer vínculo compra).
--   * Produtos (ids 3a…):
--       a1 «Bolo», 1000 Kz, stock 5, publicado, loja 01
--       a2 «Pudim», 500 Kz, stock 3, publicado, loja 01
--       a3 «Rascunho», não publicado, loja 01
--       a4 «Bolacha», 200 Kz, stock 9999, publicado, loja 02
--       a5 «Sem pedidos», publicado, loja 02 (para apagar)
-- ===========================================================================
select pg_temp.signup('30000000-0000-0000-0000-000000000001', 'f3.ana@exemplo.test', 'student');
select pg_temp.signup('30000000-0000-0000-0000-000000000002', 'f3.bruno@exemplo.test', 'student');
select pg_temp.signup('30000000-0000-0000-0000-000000000003', 'f3.carla@exemplo.test', 'student');
select pg_temp.signup('30000000-0000-0000-0000-000000000004', 'f3.dina@exemplo.test', 'teacher');
select pg_temp.signup('30000000-0000-0000-0000-000000000009', 'f3.admin@exemplo.test', 'staff');

insert into public.stores (id, owner_id, name, slug, description, category_id, logo_path, status, submitted_at, decided_at, decided_by)
values
  ('3b000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'Doces da Ana', 'doces-da-ana',
   'Bolos', (select id from public.categories where slug = 'doces'), 'stores/x/logo.webp', 'approved', now(), now(),
   '30000000-0000-0000-0000-000000000009'),
  ('3b000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002', 'Bolos do Bruno', 'bolos-do-bruno',
   'Bolos', (select id from public.categories where slug = 'doces'), 'stores/y/logo.webp', 'approved', now(), now(),
   '30000000-0000-0000-0000-000000000009');

insert into public.products (id, store_id, category_id, name, price_kz, stock, is_published)
values
  ('3a000000-0000-0000-0000-000000000001', '3b000000-0000-0000-0000-000000000001',
   (select id from public.categories where slug = 'doces'), 'Bolo', 1000, 5, true),
  ('3a000000-0000-0000-0000-000000000002', '3b000000-0000-0000-0000-000000000001',
   (select id from public.categories where slug = 'doces'), 'Pudim', 500, 3, true),
  ('3a000000-0000-0000-0000-000000000003', '3b000000-0000-0000-0000-000000000001',
   (select id from public.categories where slug = 'doces'), 'Rascunho', 700, 5, false),
  ('3a000000-0000-0000-0000-000000000004', '3b000000-0000-0000-0000-000000000002',
   (select id from public.categories where slug = 'doces'), 'Bolacha', 200, 9999, true),
  ('3a000000-0000-0000-0000-000000000005', '3b000000-0000-0000-0000-000000000002',
   (select id from public.categories where slug = 'doces'), 'Sem pedidos', 300, 1, true);

insert into public.product_images (product_id, path, position)
values ('3a000000-0000-0000-0000-000000000001', 'products/x/y/main.webp', 0),
       ('3a000000-0000-0000-0000-000000000001', 'products/x/y/second.webp', 1);

-- ===========================================================================
-- (a) Tabelas novas com RLS ligada
-- ===========================================================================
select ok((select relrowsecurity from pg_class where oid = 'public.cart_items'::regclass), '(a) cart_items tem RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.checkout_groups'::regclass), '(a) checkout_groups tem RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.orders'::regclass), '(a) orders tem RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.order_items'::regclass), '(a) order_items tem RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.order_delivery_details'::regclass), '(a) order_delivery_details tem RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.delivery_proposals'::regclass), '(a) delivery_proposals tem RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.order_events'::regclass), '(a) order_events tem RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.notifications'::regclass), '(a) notifications tem RLS');

-- ===========================================================================
-- (b) add_to_cart
-- ===========================================================================
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000003');
select is(public.add_to_cart('3a000000-0000-0000-0000-000000000001', 2), 2, '(b) a primeira vez cria a linha com 2');
select is(public.add_to_cart('3a000000-0000-0000-0000-000000000001', 3), 5, '(b) a segunda vez soma (2 + 3 = 5)');
select is(public.add_to_cart('3a000000-0000-0000-0000-000000000004'), 1, '(b) sem quantidade, junta 1');
select throws_ok($$ select public.add_to_cart('3a000000-0000-0000-0000-000000000004', 100) $$,
  'P0001', 'INVALID_QUANTITY', '(b) p_quantity 100 dá INVALID_QUANTITY');
select throws_ok($$ select public.add_to_cart('3a000000-0000-0000-0000-000000000004', 0) $$,
  'P0001', 'INVALID_QUANTITY', '(b) p_quantity 0 dá INVALID_QUANTITY');
select throws_ok($$ select public.add_to_cart('3a000000-0000-0000-0000-000000000004', null) $$,
  'P0001', 'INVALID_QUANTITY', '(b) p_quantity nulo dá INVALID_QUANTITY');
select is(public.add_to_cart('3a000000-0000-0000-0000-000000000004', 98), 99, '(b) chega a 99 numa linha');
select throws_ok($$ select public.add_to_cart('3a000000-0000-0000-0000-000000000004', 1) $$,
  'P0001', 'INVALID_QUANTITY', '(b) passar de 99 na soma dá INVALID_QUANTITY');
select throws_ok($$ select public.add_to_cart('3a000000-0000-0000-0000-000000000001', 1) $$,
  'P0001', 'OUT_OF_STOCK', '(b) a soma acima do stock (5 + 1 > 5) dá OUT_OF_STOCK');
select throws_ok($$ select public.add_to_cart('3a000000-0000-0000-0000-000000000002', 4) $$,
  'P0001', 'OUT_OF_STOCK', '(b) uma linha nova acima do stock dá OUT_OF_STOCK');
select throws_ok($$ select public.add_to_cart('3a000000-0000-0000-0000-000000000003', 1) $$,
  'P0001', 'PRODUCT_UNAVAILABLE', '(b) um produto oculto dá PRODUCT_UNAVAILABLE');
select throws_ok($$ select public.add_to_cart(gen_random_uuid(), 1) $$,
  'P0001', 'PRODUCT_UNAVAILABLE', '(b) um produto que não existe dá PRODUCT_UNAVAILABLE');
reset role;

select is((select quantity from public.cart_items
            where user_id = '30000000-0000-0000-0000-000000000003' and product_id = '3a000000-0000-0000-0000-000000000001'),
  5, '(b) os erros não mudaram a linha do Bolo');
select is((select count(*)::int from public.cart_items where product_id = '3a000000-0000-0000-0000-000000000002'),
  0, '(b) OUT_OF_STOCK numa linha nova não a cria');

set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.add_to_cart('3a000000-0000-0000-0000-000000000001', 1) $$,
  'P0001', 'OWN_STORE', '(b) um produto da própria loja dá OWN_STORE');
select throws_ok($$ select public.set_cart_quantity('3a000000-0000-0000-0000-000000000001', 1) $$,
  'P0001', 'OWN_STORE', '(b) set_cart_quantity num produto da própria loja dá OWN_STORE');
-- O vendedor compra noutra loja.
select is(public.add_to_cart('3a000000-0000-0000-0000-000000000004', 1), 1, '(b) o vendedor compra noutra loja');
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
select throws_ok($$ select public.add_to_cart('3a000000-0000-0000-0000-000000000004', 1) $$,
  'P0001', 'NOT_AUTHENTICATED', '(b) sem sessão dá NOT_AUTHENTICATED');
reset role;

-- O detail de PRODUCT_UNAVAILABLE é o id do produto, nunca a mensagem.
create function pg_temp.err_detail(p_sql text)
returns text
language plpgsql
as $$
declare
  v_detail text;
begin
  execute p_sql;
  return null;
exception when others then
  get stacked diagnostics v_detail = pg_exception_detail;
  return v_detail;
end;
$$;
grant execute on function pg_temp.err_detail(text) to authenticated;
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000003');
select is(pg_temp.err_detail($$ select public.add_to_cart('3a000000-0000-0000-0000-000000000003', 1) $$),
  '3a000000-0000-0000-0000-000000000003', '(b) PRODUCT_UNAVAILABLE traz o id do produto em detail');
reset role;

-- ===========================================================================
-- (c) set_cart_quantity e remove_from_cart
-- ===========================================================================
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000003');
select lives_ok($$ select public.set_cart_quantity('3a000000-0000-0000-0000-000000000001', 3) $$,
  '(c) set_cart_quantity 3 é aceite');
select throws_ok($$ select public.set_cart_quantity('3a000000-0000-0000-0000-000000000001', 6) $$,
  'P0001', 'OUT_OF_STOCK', '(c) acima do stock dá OUT_OF_STOCK');
select throws_ok($$ select public.set_cart_quantity('3a000000-0000-0000-0000-000000000001', 100) $$,
  'P0001', 'INVALID_QUANTITY', '(c) 100 dá INVALID_QUANTITY');
select throws_ok($$ select public.set_cart_quantity('3a000000-0000-0000-0000-000000000001', -1) $$,
  'P0001', 'INVALID_QUANTITY', '(c) negativo dá INVALID_QUANTITY');
select throws_ok($$ select public.set_cart_quantity('3a000000-0000-0000-0000-000000000003', 1) $$,
  'P0001', 'PRODUCT_UNAVAILABLE', '(c) num produto oculto dá PRODUCT_UNAVAILABLE');
reset role;
select is((select quantity from public.cart_items
            where user_id = '30000000-0000-0000-0000-000000000003' and product_id = '3a000000-0000-0000-0000-000000000001'),
  3, '(c) a quantidade fica 3');

set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000003');
select lives_ok($$ select public.set_cart_quantity('3a000000-0000-0000-0000-000000000004', 0) $$,
  '(c) set_cart_quantity 0 é aceite');
reset role;
select is((select count(*)::int from public.cart_items
            where user_id = '30000000-0000-0000-0000-000000000003' and product_id = '3a000000-0000-0000-0000-000000000004'),
  0, '(c) set_cart_quantity 0 apaga a linha');

set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000003');
select public.add_to_cart('3a000000-0000-0000-0000-000000000004', 2);
select public.add_to_cart('3a000000-0000-0000-0000-000000000002', 1);
select lives_ok($$ select public.remove_from_cart('3a000000-0000-0000-0000-000000000002') $$,
  '(c) remove_from_cart é aceite');
select lives_ok($$ select public.remove_from_cart('3a000000-0000-0000-0000-000000000002') $$,
  '(c) remove_from_cart de uma linha que já não existe não dá erro');
reset role;
select is((select count(*)::int from public.cart_items
            where user_id = '30000000-0000-0000-0000-000000000003' and product_id = '3a000000-0000-0000-0000-000000000002'),
  0, '(c) remove_from_cart apaga a linha');

-- ===========================================================================
-- (d) get_my_cart
--     O carrinho de 3...03: Bolo × 3 (Doces da Ana) e Bolacha × 2 (Bolos do
--     Bruno). Ordem por store_name: Bolos do Bruno primeiro.
-- ===========================================================================
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.get_my_cart()), 2, '(d) o comprador vê as suas 2 linhas');
select is((select array_agg(product_name) from public.get_my_cart()), array['Bolacha', 'Bolo'],
  '(d) as linhas vêm por store_name');
select results_eq(
  $$ select product_id, product_name, unit_price_kz, stock, quantity, main_image_path,
            store_id, store_name, store_slug, available
       from public.get_my_cart() where product_name = 'Bolo' $$,
  $$ values ('3a000000-0000-0000-0000-000000000001'::uuid, 'Bolo'::text, 1000, 5, 3, 'products/x/y/main.webp'::text,
             '3b000000-0000-0000-0000-000000000001'::uuid, 'Doces da Ana'::text, 'doces-da-ana'::text, true) $$,
  '(d) a linha do Bolo traz o produto, a foto principal, a loja e available');
select ok((select added_at is not null from public.get_my_cart() where product_name = 'Bolo'), '(d) traz added_at');

select pg_temp.as_user('30000000-0000-0000-0000-000000000004');
select is((select count(*)::int from public.get_my_cart()), 0, '(d) outro utilizador não vê as linhas do primeiro');
select is((select count(*)::int from public.cart_items), 0, '(d) outro utilizador não lê as linhas do primeiro em cart_items');
select pg_temp.as_user('30000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.cart_items), 2, '(d) o comprador lê as suas linhas em cart_items');
reset role;

-- O Bolo passa a oculto pelo vendedor: continua no carrinho, indisponível.
update public.products set is_published = false where id = '3a000000-0000-0000-0000-000000000001';
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000003');
select is((select available from public.get_my_cart() where product_name = 'Bolo'), false,
  '(d) um produto que passa a oculto aparece com available = false');
select is((select product_name from public.get_my_cart() where product_name = 'Bolo'), 'Bolo',
  '(d) o produto oculto continua a mostrar o nome');
select results_eq(
  $$ select unit_price_kz, stock, main_image_path, store_name, store_slug
       from public.get_my_cart() where product_name = 'Bolo' $$,
  $$ values (null::integer, null::integer, null::text, 'Doces da Ana'::text, 'doces-da-ana'::text) $$,
  '(d) indisponível: sem preço, stock nem foto; a loja continua');
select lives_ok($$ select public.set_cart_quantity('3a000000-0000-0000-0000-000000000001', 0) $$,
  '(d) set_cart_quantity 0 num produto que ficou oculto é aceite');
select is((select count(*)::int from public.cart_items where product_id = '3a000000-0000-0000-0000-000000000001'),
  0, '(d) set_cart_quantity 0 apaga a linha do produto oculto');
reset role;
update public.products set is_published = true where id = '3a000000-0000-0000-0000-000000000001';

-- ===========================================================================
-- (e) Pedidos de exemplo (como postgres) e os CHECK das invariantes
-- ===========================================================================
insert into public.checkout_groups (id, buyer_id, request_id)
values ('3c000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003', gen_random_uuid());

select lives_ok($$
  insert into public.orders (id, code, checkout_group_id, buyer_id, store_id, buyer_display_name, total_kz)
  values ('3d000000-0000-0000-0000-000000000001', 'A3F2K9', '3c000000-0000-0000-0000-000000000001',
          '30000000-0000-0000-0000-000000000003', '3b000000-0000-0000-0000-000000000001', 'Carla T.', 1000) $$,
  '(e) um pedido pending_seller válido é aceite');
select is((select status from public.orders where id = '3d000000-0000-0000-0000-000000000001'),
  'pending_seller'::public.order_status, '(e) o estado por omissão é pending_seller');
select lives_ok($$
  insert into public.order_items (order_id, store_id, product_id, product_name, unit_price_kz, quantity)
  values ('3d000000-0000-0000-0000-000000000001', '3b000000-0000-0000-0000-000000000001',
          '3a000000-0000-0000-0000-000000000001', 'Bolo', 1000, 1) $$,
  '(e) um item válido é aceite');
select throws_ok($$
  insert into public.order_items (order_id, store_id, product_id, product_name, unit_price_kz, quantity)
  values ('3d000000-0000-0000-0000-000000000001', '3b000000-0000-0000-0000-000000000001',
          '3a000000-0000-0000-0000-000000000004', 'Bolacha', 200, 1) $$,
  '23503', null, '(e) um item cujo produto é de outra loja é recusado (FK do produto)');
select throws_ok($$
  insert into public.order_items (order_id, store_id, product_id, product_name, unit_price_kz, quantity)
  values ('3d000000-0000-0000-0000-000000000001', '3b000000-0000-0000-0000-000000000002',
          '3a000000-0000-0000-0000-000000000004', 'Bolacha', 200, 1) $$,
  '23503', null, '(e) um item de outra loja num pedido é recusado (FK do pedido)');
select lives_ok($$
  insert into public.order_delivery_details (order_id, mode, building, room)
  values ('3d000000-0000-0000-0000-000000000001', 'classroom', 'Bloco B', '12') $$,
  '(e) uma entrega na sala com bloco e sala é aceite');
select lives_ok($$
  insert into public.delivery_proposals (order_id, by_role, mode, building, room)
  values ('3d000000-0000-0000-0000-000000000001', 'buyer', 'classroom', 'Bloco B', '12') $$,
  '(e) uma proposta válida é aceite');
select lives_ok($$
  insert into public.order_events (order_id, actor_id, actor_role, type, to_status)
  values ('3d000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003', 'buyer', 'created', 'pending_seller') $$,
  '(e) um evento válido é aceite');

select throws_ok($$
  insert into public.orders (code, checkout_group_id, buyer_id, store_id, buyer_display_name, total_kz, status, accepted_at, ready_at)
  values ('B3F2K9', '3c000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003',
          '3b000000-0000-0000-0000-000000000002', 'Carla T.', 1000, 'delivered', now(), now()) $$,
  '23514', null, '(e) status delivered com delivered_at nulo é recusado');
select throws_ok($$
  insert into public.orders (code, checkout_group_id, buyer_id, store_id, buyer_display_name, total_kz, status)
  values ('B3F2K9', '3c000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003',
          '3b000000-0000-0000-0000-000000000002', 'Carla T.', 1000, 'accepted') $$,
  '23514', null, '(e) status accepted com accepted_at nulo é recusado');
select throws_ok($$
  insert into public.orders (code, checkout_group_id, buyer_id, store_id, buyer_display_name, total_kz, status, cancelled_at, cancelled_by)
  values ('B3F2K9', '3c000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003',
          '3b000000-0000-0000-0000-000000000002', 'Carla T.', 1000, 'cancelled', now(), 'seller') $$,
  '23514', null, '(e) cancelado pelo vendedor sem cancel_reason_code é recusado');
select throws_ok($$
  insert into public.orders (code, checkout_group_id, buyer_id, store_id, buyer_display_name, total_kz, status, accepted_at, ready_at, delivered_at, completed_at)
  values ('B3F2K9', '3c000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003',
          '3b000000-0000-0000-0000-000000000002', 'Carla T.', 1000, 'completed', now(), now(), now(), now()) $$,
  '23514', null, '(e) completed sem completed_by é recusado');
select throws_ok($$
  insert into public.orders (code, checkout_group_id, buyer_id, store_id, buyer_display_name, total_kz)
  values ('B3F2K9', '3c000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003',
          '3b000000-0000-0000-0000-000000000002', 'Carla T.', 0) $$,
  '23514', null, '(e) total_kz 0 é recusado');
select throws_ok($$
  insert into public.orders (code, checkout_group_id, buyer_id, store_id, buyer_display_name, total_kz)
  values ('L3F2K9', '3c000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003',
          '3b000000-0000-0000-0000-000000000002', 'Carla T.', 1000) $$,
  '23514', null, '(e) um código com L é recusado');
select throws_ok($$
  insert into public.orders (code, checkout_group_id, buyer_id, store_id, buyer_display_name, total_kz)
  values ('B3F2K0', '3c000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003',
          '3b000000-0000-0000-0000-000000000002', 'Carla T.', 1000) $$,
  '23514', null, '(e) um código com 0 é recusado');
select throws_ok($$
  insert into public.orders (code, checkout_group_id, buyer_id, store_id, buyer_display_name, total_kz)
  values ('A3F2K9', '3c000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003',
          '3b000000-0000-0000-0000-000000000002', 'Carla T.', 1000) $$,
  '23505', null, '(e) o código é único');
select throws_ok($$
  insert into public.orders (code, checkout_group_id, buyer_id, store_id, buyer_display_name, total_kz)
  values ('B3F2K9', '3c000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000004',
          '3b000000-0000-0000-0000-000000000002', 'Dina T.', 1000) $$,
  '23503', null, '(e) o comprador do pedido é o do grupo de checkout');
select throws_ok($$
  insert into public.order_delivery_details (order_id, mode, building)
  values ('3d000000-0000-0000-0000-000000000001', 'classroom', 'Bloco B') $$,
  '23514', null, '(e) classroom sem sala é recusado');
select throws_ok($$
  insert into public.delivery_proposals (order_id, by_role, mode)
  values ('3d000000-0000-0000-0000-000000000001', 'seller', 'meeting_point') $$,
  '23514', null, '(e) meeting_point sem ponto de encontro é recusado');
select throws_ok($$
  update public.order_delivery_details set agreement_status = 'agreed'
   where order_id = '3d000000-0000-0000-0000-000000000001' $$,
  '23514', null, '(e) agreed sem agreed_at é recusado');
select throws_ok($$
  insert into public.order_items (order_id, store_id, product_id, product_name, unit_price_kz, quantity)
  values ('3d000000-0000-0000-0000-000000000001', '3b000000-0000-0000-0000-000000000001',
          '3a000000-0000-0000-0000-000000000002', 'Pudim', 500, 0) $$,
  '23514', null, '(e) um item com quantidade 0 é recusado');
select throws_ok($$
  insert into public.notifications (user_id, type)
  values ('30000000-0000-0000-0000-000000000001', 'order_new') $$,
  '23514', null, '(e) uma notificação de pedido sem order_id é recusada');
select throws_ok($$
  insert into public.notifications (user_id, type, order_id, store_id)
  values ('30000000-0000-0000-0000-000000000001', 'order_new', '3d000000-0000-0000-0000-000000000001',
          '3b000000-0000-0000-0000-000000000001') $$,
  '23514', null, '(e) uma notificação de pedido com store_id é recusada');
select throws_ok($$
  insert into public.orders (code, checkout_group_id, buyer_id, store_id, buyer_display_name, total_kz, status, accepted_at, ready_at)
  values ('B3F2K9', '3c000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003',
          '3b000000-0000-0000-0000-000000000002', 'Carla T.', 1000, 'accepted', now(), now()) $$,
  '23514', null, '(e) ready_at preenchido em accepted é recusado');
select throws_ok($$
  insert into public.orders (code, checkout_group_id, buyer_id, store_id, buyer_display_name, total_kz, status, accepted_at, ready_at, delivered_at)
  values ('B3F2K9', '3c000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003',
          '3b000000-0000-0000-0000-000000000002', 'Carla T.', 1000, 'ready_for_handover', now(), now(), now()) $$,
  '23514', null, '(e) delivered_at preenchido em ready_for_handover é recusado');
select throws_ok($$
  insert into public.orders (code, checkout_group_id, buyer_id, store_id, buyer_display_name, total_kz, status, accepted_at, ready_at)
  values ('B3F2K9', '3c000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003',
          '3b000000-0000-0000-0000-000000000002', 'Carla T.', 1000, 'ready_for_handover', now(), now() - interval '1 hour') $$,
  '23514', null, '(e) ready_at antes de accepted_at é recusado');
select throws_ok($$
  insert into public.orders (code, checkout_group_id, buyer_id, store_id, buyer_display_name, total_kz, status, accepted_at, ready_at, delivered_at, completed_at, completed_by)
  values ('B3F2K9', '3c000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003',
          '3b000000-0000-0000-0000-000000000002', 'Carla T.', 1000, 'completed', now(), now(), now(), now() - interval '1 hour', 'buyer') $$,
  '23514', null, '(e) completed_at antes de delivered_at é recusado');
select lives_ok($$
  insert into public.orders (code, checkout_group_id, buyer_id, store_id, buyer_display_name, total_kz, status, ready_at, cancelled_at, cancelled_by)
  values ('C3F2K9', '3c000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003',
          '3b000000-0000-0000-0000-000000000002', 'Carla T.', 1000, 'cancelled', now(), now(), 'buyer') $$,
  '(e) um cancelado pode guardar ready_at');

-- ===========================================================================
-- (f) Produtos com pedidos não se apagam
-- ===========================================================================
select throws_ok($$ delete from public.products where id = '3a000000-0000-0000-0000-000000000001' $$,
  'P0001', 'PRODUCT_HAS_ORDERS', '(f) apagar um produto com order_items dá PRODUCT_HAS_ORDERS (postgres)');
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000001');
select throws_ok($$ delete from public.products where id = '3a000000-0000-0000-0000-000000000001' $$,
  'P0001', 'PRODUCT_HAS_ORDERS', '(f) o vendedor também recebe PRODUCT_HAS_ORDERS');
reset role;
select lives_ok($$ delete from public.products where id = '3a000000-0000-0000-0000-000000000005' $$,
  '(f) um produto sem pedidos continua a apagar');
select is((select count(*)::int from public.products where id = '3a000000-0000-0000-0000-000000000005'), 0,
  '(f) o produto sem pedidos foi apagado');

-- ===========================================================================
-- (g) Grants: anon não lê nada; authenticated não lê os pedidos nem escreve
--     no carrinho ou nas notificações.
-- ===========================================================================
insert into public.notifications (user_id, type, store_id)
values ('30000000-0000-0000-0000-000000000003', 'store_approved', '3b000000-0000-0000-0000-000000000001'),
       ('30000000-0000-0000-0000-000000000004', 'store_approved', '3b000000-0000-0000-0000-000000000001');

set local role anon;
select throws_ok($$ select 1 from public.cart_items $$, '42501', null, '(g) anon não lê cart_items');
select throws_ok($$ select 1 from public.checkout_groups $$, '42501', null, '(g) anon não lê checkout_groups');
select throws_ok($$ select 1 from public.orders $$, '42501', null, '(g) anon não lê orders');
select throws_ok($$ select 1 from public.order_items $$, '42501', null, '(g) anon não lê order_items');
select throws_ok($$ select 1 from public.order_delivery_details $$, '42501', null, '(g) anon não lê order_delivery_details');
select throws_ok($$ select 1 from public.delivery_proposals $$, '42501', null, '(g) anon não lê delivery_proposals');
select throws_ok($$ select 1 from public.order_events $$, '42501', null, '(g) anon não lê order_events');
select throws_ok($$ select 1 from public.notifications $$, '42501', null, '(g) anon não lê notifications');
select throws_ok($$ select public.add_to_cart('3a000000-0000-0000-0000-000000000004', 1) $$,
  '42501', null, '(g) anon não executa add_to_cart');
reset role;

set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000003');
select throws_ok($$ select 1 from public.orders $$, '42501', null, '(g) authenticated não lê orders');
select throws_ok($$ select 1 from public.order_items $$, '42501', null, '(g) authenticated não lê order_items');
select throws_ok($$ select 1 from public.order_delivery_details $$, '42501', null, '(g) authenticated não lê order_delivery_details');
select throws_ok($$ select 1 from public.delivery_proposals $$, '42501', null, '(g) authenticated não lê delivery_proposals');
select throws_ok($$ select 1 from public.order_events $$, '42501', null, '(g) authenticated não lê order_events');
select throws_ok($$ select 1 from public.checkout_groups $$, '42501', null, '(g) authenticated não lê checkout_groups');
select throws_ok($$ insert into public.cart_items (user_id, product_id, quantity)
                    values ('30000000-0000-0000-0000-000000000003', '3a000000-0000-0000-0000-000000000002', 1) $$,
  '42501', null, '(g) authenticated não insere em cart_items');
select throws_ok($$ update public.cart_items set quantity = 1 $$, '42501', null, '(g) authenticated não altera cart_items');
select throws_ok($$ delete from public.cart_items $$, '42501', null, '(g) authenticated não apaga cart_items');
select throws_ok($$ insert into public.notifications (user_id, type, store_id)
                    values ('30000000-0000-0000-0000-000000000003', 'store_approved', '3b000000-0000-0000-0000-000000000001') $$,
  '42501', null, '(g) authenticated não insere em notifications');
select throws_ok($$ update public.notifications set read_at = now() $$, '42501', null, '(g) authenticated não altera notifications');
select throws_ok($$ delete from public.notifications $$, '42501', null, '(g) authenticated não apaga notifications');
select is((select count(*)::int from public.notifications), 1, '(g) authenticated lê só as próprias notifications');
select is((select user_id from public.notifications), '30000000-0000-0000-0000-000000000003'::uuid,
  '(g) a notificação lida é a do próprio');
reset role;

-- O histórico só acrescenta, também para o service_role.
set local role service_role;
select throws_ok($$ delete from public.order_events $$, '42501', null, '(g) service_role não apaga order_events');
reset role;

-- ===========================================================================
-- (h) No máximo 50 linhas no carrinho
-- ===========================================================================
insert into public.products (id, store_id, category_id, name, price_kz, stock, is_published)
select ('3e000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, '3b000000-0000-0000-0000-000000000002',
       (select id from public.categories where slug = 'doces'), 'Produto ' || n, 100, 10, true
  from generate_series(1, 51) as n;

set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000004');
select is(
  (select count(*)::int from generate_series(1, 50) as n,
     lateral public.add_to_cart(('3e000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 1)),
  50, '(h) 50 linhas são aceites');
select throws_ok($$ select public.add_to_cart('3e000000-0000-0000-0000-000000000051', 1) $$,
  'P0001', 'CART_FULL', '(h) a 51.ª linha em add_to_cart dá CART_FULL');
select throws_ok($$ select public.set_cart_quantity('3e000000-0000-0000-0000-000000000051', 1) $$,
  'P0001', 'CART_FULL', '(h) a 51.ª linha em set_cart_quantity dá CART_FULL');
select is(public.add_to_cart('3e000000-0000-0000-0000-000000000001', 1), 2,
  '(h) com o carrinho cheio, somar a uma linha existente continua aceite');
reset role;

-- ===========================================================================
-- (i) Realtime
-- ===========================================================================
select ok(
  exists (select 1 from pg_publication_tables
           where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'),
  '(i) a publicação supabase_realtime inclui public.notifications');

-- ===========================================================================
-- (j) Checkout (Task 3): create_checkout e as auxiliares new_order_code,
--     luanda_end_of_today e validate_delivery.
--   * Compradores novos, para não contar os grupos nem os carrinhos das
--     secções anteriores: 3...05 «Marta Sousa Exemplo», 3...06 e 3...07.
--   * Produto novo a6 «Último», 300 Kz, stock 1, loja 01.
--   * Estado dos produtos neste ponto: a1 Bolo 1000 Kz stock 5, a2 Pudim,
--     a4 Bolacha 200 Kz stock 9999 (a5 foi apagado em (f)).
--   * A concorrência «dois compradores pelo último item» é testada em
--     sequência: o pgTAP corre numa só sessão. O segundo checkout encontra o
--     stock já descontado pelo primeiro.
-- ===========================================================================
select pg_temp.signup('30000000-0000-0000-0000-000000000005', 'f3.marta@exemplo.test', 'student');
select pg_temp.signup('30000000-0000-0000-0000-000000000006', 'f3.eva@exemplo.test', 'student');
select pg_temp.signup('30000000-0000-0000-0000-000000000007', 'f3.filipe@exemplo.test', 'staff');
update public.profiles set full_name = 'Marta Sousa Exemplo' where id = '30000000-0000-0000-0000-000000000005';
update public.profiles set full_name = 'Eva' where id = '30000000-0000-0000-0000-000000000006';

insert into public.products (id, store_id, category_id, name, price_kz, stock, is_published)
values ('3a000000-0000-0000-0000-000000000006', '3b000000-0000-0000-0000-000000000001',
        (select id from public.categories where slug = 'doces'), 'Último', 300, 1, true);

-- Um objeto de p_deliveries.
create function pg_temp.dlv(
  p_store uuid, p_total integer, p_mode text, p_building text default null, p_room text default null,
  p_meeting_point text default null, p_at timestamptz default null, p_notes text default null)
returns jsonb
language sql
as $$
  select jsonb_build_object(
    'store_id', p_store, 'expected_total_kz', p_total, 'mode', p_mode, 'building', p_building, 'room', p_room,
    'meeting_point', p_meeting_point, 'preferred_at', p_at, 'notes', p_notes);
$$;
grant execute on function pg_temp.dlv(uuid, integer, text, text, text, text, timestamptz, text) to authenticated;

-- (j.1) Auxiliares (como postgres)
select is((private.luanda_end_of_today() at time zone 'Africa/Luanda')::time, '00:00'::time,
  '(j) luanda_end_of_today é uma meia-noite em Luanda');
select ok(private.luanda_end_of_today() > now() and private.luanda_end_of_today() <= now() + interval '1 day',
  '(j) luanda_end_of_today é a próxima meia-noite em Luanda');
select ok((select bool_and(private.new_order_code() ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$')
             from generate_series(1, 200)),
  '(j) new_order_code dá 6 caracteres do alfabeto sem 0, O, 1, I nem L');

select is(private.validate_delivery('{"mode": "classroom", "building": "  Bloco   B ", "room": "12", "meeting_point": "Cantina"}'),
  jsonb_build_object('mode', 'classroom', 'building', 'Bloco B', 'room', '12', 'meeting_point', null,
                     'preferred_at', null, 'notes', null, 'message', null),
  '(j) validate_delivery normaliza o texto e põe a nulo os campos de outra modalidade');
select is(private.validate_delivery('{"mode": "arrange", "building": "Bloco B", "room": "12", "meeting_point": "Cantina", "notes": "  Liga-me \n\n\n antes "}'),
  jsonb_build_object('mode', 'arrange', 'building', null, 'room', null, 'meeting_point', null,
                     'preferred_at', null, 'notes', E'Liga-me\n\nantes', 'message', null),
  '(j) arrange fica sem local; as observações são normalizadas');
select is(private.validate_delivery('{"mode": "meeting_point", "meeting_point": "Cantina", "message": " Pode ser? ", "notes": "   "}')
            -> 'message',
  '"Pode ser?"'::jsonb, '(j) validate_delivery normaliza a mensagem das propostas; texto vazio fica nulo');
select throws_ok($$ select private.validate_delivery('{"mode": "classroom", "building": "Bloco B"}') $$,
  'P0001', 'INVALID_DELIVERY', '(j) classroom sem sala dá INVALID_DELIVERY');
select throws_ok($$ select private.validate_delivery('{"mode": "meeting_point", "meeting_point": "   "}') $$,
  'P0001', 'INVALID_DELIVERY', '(j) meeting_point só com espaços dá INVALID_DELIVERY');
select throws_ok($$ select private.validate_delivery(jsonb_build_object('mode', 'classroom', 'building', repeat('b', 41), 'room', '1')) $$,
  'P0001', 'INVALID_DELIVERY', '(j) bloco com 41 caracteres dá INVALID_DELIVERY');
select throws_ok($$ select private.validate_delivery(jsonb_build_object('mode', 'meeting_point', 'meeting_point', repeat('p', 121))) $$,
  'P0001', 'INVALID_DELIVERY', '(j) ponto de encontro com 121 caracteres dá INVALID_DELIVERY');
select throws_ok($$ select private.validate_delivery(jsonb_build_object('mode', 'arrange', 'notes', repeat('n', 281))) $$,
  'P0001', 'INVALID_DELIVERY', '(j) observações com 281 caracteres dão INVALID_DELIVERY');
select throws_ok($$ select private.validate_delivery(jsonb_build_object('mode', 'arrange', 'notes', E'a\u0007b')) $$,
  'P0001', 'INVALID_DELIVERY', '(j) caracteres de controlo dão INVALID_DELIVERY');
select throws_ok($$ select private.validate_delivery('{"mode": "drone"}') $$,
  'P0001', 'INVALID_DELIVERY', '(j) uma modalidade desconhecida dá INVALID_DELIVERY');
select throws_ok($$ select private.validate_delivery('["classroom"]') $$,
  'P0001', 'INVALID_DELIVERY', '(j) um valor que não é objeto dá INVALID_DELIVERY');
select throws_ok($$ select private.validate_delivery('{"mode": "classroom", "building": 7, "room": "12"}') $$,
  'P0001', 'INVALID_DELIVERY', '(j) um campo de texto que não é texto dá INVALID_DELIVERY');
select throws_ok($$ select private.validate_delivery('{"mode": "arrange", "preferred_at": "2026-11-28 12:00"}') $$,
  'P0001', 'INVALID_TIME', '(j) uma hora sem fuso dá INVALID_TIME');
select throws_ok($$ select private.validate_delivery('{"mode": "arrange", "preferred_at": "amanhã"}') $$,
  'P0001', 'INVALID_TIME', '(j) uma hora ilegível dá INVALID_TIME');
select throws_ok($$ select private.validate_delivery('{"mode": "arrange", "preferred_at": "2026-11-30T10:00+16"}') $$,
  'P0001', 'INVALID_TIME', '(j) um fuso fora do intervalo (+16) dá INVALID_TIME, sem 22009 cru');
select throws_ok($$ select private.validate_delivery(jsonb_build_object('mode', 'arrange', 'preferred_at', private.luanda_end_of_today())) $$,
  'P0001', 'INVALID_TIME', '(j) a meia-noite de hoje em Luanda já é amanhã: INVALID_TIME');
select is((private.validate_delivery(jsonb_build_object('mode', 'arrange', 'preferred_at', now())) ->> 'preferred_at')::timestamptz,
  now(), '(j) uma hora entre agora e o fim do dia é aceite');

-- (j.2) Sem sessão, anon e carrinho vazio
set local role authenticated;
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
select throws_ok($$ select public.create_checkout(gen_random_uuid(), '[]') $$,
  'P0001', 'NOT_AUTHENTICATED', '(j) create_checkout sem sessão dá NOT_AUTHENTICATED');
select pg_temp.as_user('30000000-0000-0000-0000-000000000007');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), '[]') $$,
  'P0001', 'CART_EMPTY', '(j) um carrinho vazio dá CART_EMPTY');
reset role;
set local role anon;
select throws_ok($$ select public.create_checkout(gen_random_uuid(), '[]') $$,
  '42501', null, '(j) anon não executa create_checkout');
reset role;

-- (j.3) Checkout com 2 lojas: Marta compra Bolo × 2 (Doces da Ana, 2000 Kz)
--       e Bolacha × 3 (Bolos do Bruno, 600 Kz).
create temp table t_group (id uuid);
create temp table t_replay (id uuid);
grant insert, select on t_group, t_replay to authenticated;
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000005');
select public.add_to_cart('3a000000-0000-0000-0000-000000000001', 2);
select public.add_to_cart('3a000000-0000-0000-0000-000000000004', 3);
insert into t_group
select public.create_checkout('3f000000-0000-0000-0000-000000000001', jsonb_build_array(
  pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 2000, 'classroom', 'Bloco B', '12', 'Cantina', null, 'Toca à porta'),
  pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 600, 'meeting_point', 'Bloco C', null, 'Cantina', now())));
reset role;

select is((select g.buyer_id from public.checkout_groups g join t_group t on t.id = g.id),
  '30000000-0000-0000-0000-000000000005'::uuid, '(j) devolve o id do grupo criado para o comprador');
select is((select count(*)::int from public.orders o join t_group t on t.id = o.checkout_group_id), 2,
  '(j) 2 lojas dão 2 pedidos no mesmo grupo');
select results_eq(
  $$ select o.store_id, o.status, o.total_kz, o.buyer_display_name, o.buyer_id
       from public.orders o join t_group t on t.id = o.checkout_group_id order by o.store_id $$,
  $$ values ('3b000000-0000-0000-0000-000000000001'::uuid, 'pending_seller'::public.order_status, 2000, 'Marta S.'::text,
             '30000000-0000-0000-0000-000000000005'::uuid),
            ('3b000000-0000-0000-0000-000000000002'::uuid, 'pending_seller'::public.order_status, 600, 'Marta S.'::text,
             '30000000-0000-0000-0000-000000000005'::uuid) $$,
  '(j) cada pedido fica pending_seller, com o total da loja e «Marta S.»');
select ok((select bool_and(o.code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$')
             from public.orders o join t_group t on t.id = o.checkout_group_id),
  '(j) os códigos usam o alfabeto sem 0, O, 1, I nem L');
select results_eq(
  $$ select i.store_id, i.product_id, i.product_name, i.unit_price_kz, i.quantity
       from public.order_items i join public.orders o on o.id = i.order_id join t_group t on t.id = o.checkout_group_id
      order by i.store_id $$,
  $$ values ('3b000000-0000-0000-0000-000000000001'::uuid, '3a000000-0000-0000-0000-000000000001'::uuid, 'Bolo'::text, 1000, 2),
            ('3b000000-0000-0000-0000-000000000002'::uuid, '3a000000-0000-0000-0000-000000000004'::uuid, 'Bolacha'::text, 200, 3) $$,
  '(j) os itens copiam o nome, o preço e a quantidade, com a loja');
select results_eq(
  $$ select p.id, p.stock from public.products p
      where p.id in ('3a000000-0000-0000-0000-000000000001', '3a000000-0000-0000-0000-000000000004') order by p.id $$,
  $$ values ('3a000000-0000-0000-0000-000000000001'::uuid, 3), ('3a000000-0000-0000-0000-000000000004'::uuid, 9996) $$,
  '(j) o stock é descontado (5 - 2 = 3; 9999 - 3 = 9996)');
select is((select count(*)::int from public.cart_items where user_id = '30000000-0000-0000-0000-000000000005'), 0,
  '(j) o carrinho fica vazio');
select results_eq(
  $$ select d.mode, d.building, d.room, d.meeting_point, d.preferred_at, d.notes, d.agreement_status, d.agreed_at
       from public.order_delivery_details d join public.orders o on o.id = d.order_id
       join t_group t on t.id = o.checkout_group_id order by o.store_id $$,
  $$ values ('classroom'::public.delivery_mode, 'Bloco B'::text, '12'::text, null::text, null::timestamptz,
             'Toca à porta'::text, 'buyer_proposed'::public.agreement_status, null::timestamptz),
            ('meeting_point'::public.delivery_mode, null, null, 'Cantina', now(), null, 'buyer_proposed', null) $$,
  '(j) a entrega fica buyer_proposed, sem os campos de outra modalidade');
select results_eq(
  $$ select p.by_role, p.mode, p.building, p.room, p.meeting_point, p.time_at, p.message
       from public.delivery_proposals p join public.orders o on o.id = p.order_id
       join t_group t on t.id = o.checkout_group_id order by o.store_id $$,
  $$ values ('buyer'::public.order_party, 'classroom'::public.delivery_mode, 'Bloco B'::text, '12'::text, null::text,
             null::timestamptz, null::text),
            ('buyer', 'meeting_point', null, null, 'Cantina', now(), null) $$,
  '(j) a primeira proposta é do comprador, com o mesmo local e a mesma hora');
select results_eq(
  $$ select e.actor_id, e.actor_role, e.type, e.from_status, e.to_status
       from public.order_events e join public.orders o on o.id = e.order_id
       join t_group t on t.id = o.checkout_group_id order by o.store_id $$,
  $$ values ('30000000-0000-0000-0000-000000000005'::uuid, 'buyer'::public.order_actor, 'created'::text,
             null::public.order_status, 'pending_seller'::public.order_status),
            ('30000000-0000-0000-0000-000000000005'::uuid, 'buyer', 'created', null, 'pending_seller') $$,
  '(j) um evento created por pedido, do comprador');
select results_eq(
  $$ select n.user_id, n.type, n.store_id, n.read_at
       from public.notifications n join public.orders o on o.id = n.order_id
       join t_group t on t.id = o.checkout_group_id order by o.store_id $$,
  $$ values ('30000000-0000-0000-0000-000000000001'::uuid, 'order_new'::public.notification_type, null::uuid, null::timestamptz),
            ('30000000-0000-0000-0000-000000000002'::uuid, 'order_new', null, null) $$,
  '(j) uma notificação order_new ao dono de cada loja, só com o pedido');

-- (j.3b) Um full_name com espaços repetidos (gravado aqui sem os triggers,
--        que normalizariam o nome) dá na mesma «Marta S.».
select pg_temp.signup('30000000-0000-0000-0000-000000000008', 'f3.marta2@exemplo.test', 'student');
set local session_replication_role = replica;
update public.profiles set full_name = 'Marta   Sousa' where id = '30000000-0000-0000-0000-000000000008';
set local session_replication_role = origin;
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000008');
select public.add_to_cart('3a000000-0000-0000-0000-000000000004', 1);
select lives_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange'))) $$,
  '(j) o checkout com um nome de espaços repetidos é aceite');
reset role;
select is((select buyer_display_name from public.orders where buyer_id = '30000000-0000-0000-0000-000000000008'),
  'Marta S.', '(j) «Marta  Sousa» (espaços repetidos) dá «Marta S.»');
update public.products set stock = 9996 where id = '3a000000-0000-0000-0000-000000000004';

-- (j.4) A mesma chamada repetida (duplo toque): o mesmo grupo, nada de novo.
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000005');
select public.add_to_cart('3a000000-0000-0000-0000-000000000004', 1);
select is(public.create_checkout('3f000000-0000-0000-0000-000000000001', jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 2000, 'classroom', 'Bloco B', '12'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 600, 'arrange'))),
  (select id from t_group), '(j) o mesmo request_id devolve o mesmo grupo');
reset role;
select is((select count(*)::int from public.orders where buyer_id = '30000000-0000-0000-0000-000000000005'), 2,
  '(j) a repetição não cria pedidos');
select is((select count(*)::int from public.checkout_groups where buyer_id = '30000000-0000-0000-0000-000000000005'), 1,
  '(j) a repetição não cria grupos');
select is((select stock from public.products where id = '3a000000-0000-0000-0000-000000000004'), 9996,
  '(j) a repetição não desconta o stock outra vez');
select is((select quantity from public.cart_items
            where user_id = '30000000-0000-0000-0000-000000000005' and product_id = '3a000000-0000-0000-0000-000000000004'),
  1, '(j) a repetição não mexe no carrinho novo');

-- (j.5) Erros de entrega: nada é criado. Eva tem Bolo × 1 e Último × 1
--       (Doces da Ana, 1300 Kz) e Bolacha × 1 (Bolos do Bruno, 200 Kz).
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000006');
select public.add_to_cart('3a000000-0000-0000-0000-000000000001', 1);
select public.add_to_cart('3a000000-0000-0000-0000-000000000006', 1);
select public.add_to_cart('3a000000-0000-0000-0000-000000000004', 1);
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 1300, 'arrange'))) $$,
  'P0001', 'INVALID_DELIVERY', '(j) faltar uma loja em p_deliveries dá INVALID_DELIVERY');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 1300, 'arrange'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange'),
    pg_temp.dlv(gen_random_uuid(), 100, 'arrange'))) $$,
  'P0001', 'INVALID_DELIVERY', '(j) uma loja a mais em p_deliveries dá INVALID_DELIVERY');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 1300, 'arrange'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange', p_at => now() - interval '1 day'),
    pg_temp.dlv(gen_random_uuid(), 100, 'arrange'))) $$,
  'P0001', 'INVALID_DELIVERY', '(j) mais elementos do que lojas no carrinho dá INVALID_DELIVERY antes de validar cada um');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 1300, 'arrange'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 1300, 'arrange'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange'))) $$,
  'P0001', 'INVALID_DELIVERY', '(j) uma loja repetida em p_deliveries dá INVALID_DELIVERY');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), '{"store_id": "x"}') $$,
  'P0001', 'INVALID_DELIVERY', '(j) p_deliveries que não é uma lista dá INVALID_DELIVERY');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    jsonb_build_object('store_id', 'loja', 'expected_total_kz', 1300, 'mode', 'arrange'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange'))) $$,
  'P0001', 'INVALID_DELIVERY', '(j) um store_id que não é uuid dá INVALID_DELIVERY');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    jsonb_build_object('store_id', '3b000000-0000-0000-0000-000000000001', 'expected_total_kz', '1300', 'mode', 'arrange'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange'))) $$,
  'P0001', 'INVALID_DELIVERY', '(j) um expected_total_kz que não é número dá INVALID_DELIVERY');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 0, 'arrange'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange'))) $$,
  'P0001', 'INVALID_DELIVERY', '(j) um expected_total_kz 0 dá INVALID_DELIVERY');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    jsonb_build_object('store_id', '3b000000-0000-0000-0000-000000000001', 'expected_total_kz', 'abc', 'mode', 'arrange'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange'))) $$,
  'P0001', 'INVALID_DELIVERY', '(j) um expected_total_kz ilegível dá INVALID_DELIVERY (sem erro de cast)');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 1300, 'arrange'),
    to_jsonb('loja'::text))) $$,
  'P0001', 'INVALID_DELIVERY', '(j) um elemento que não é objeto dá INVALID_DELIVERY');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 1300, 'classroom', 'Bloco B'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange'))) $$,
  'P0001', 'INVALID_DELIVERY', '(j) classroom sem sala dá INVALID_DELIVERY');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 1300, 'arrange', p_at => now() - interval '1 day'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange'))) $$,
  'P0001', 'INVALID_TIME', '(j) preferred_at ontem dá INVALID_TIME');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 1300, 'arrange'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange',
      p_at => (date_trunc('day', now() at time zone 'Africa/Luanda') + interval '1 day 10 hours') at time zone 'Africa/Luanda'))) $$,
  'P0001', 'INVALID_TIME', '(j) preferred_at amanhã em Luanda dá INVALID_TIME');
select throws_ok($$ select public.create_checkout(null, jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 1300, 'arrange'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange'))) $$,
  'P0001', 'INVALID_DELIVERY', '(j) sem request_id dá INVALID_DELIVERY');
reset role;

-- (j.6) Preço mudado entre o carrinho e o checkout: PRICE_CHANGED com a
--       Bolacha em detail, e nada é criado.
update public.products set price_kz = 250 where id = '3a000000-0000-0000-0000-000000000004';
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000006');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 1300, 'arrange'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange'))) $$,
  'P0001', 'PRICE_CHANGED', '(j) um preço mudado dá PRICE_CHANGED');
select is(pg_temp.err_detail($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 1300, 'arrange'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange'))) $$),
  '3a000000-0000-0000-0000-000000000004', '(j) PRICE_CHANGED traz o produto em detail');
reset role;
update public.products set price_kz = 200 where id = '3a000000-0000-0000-0000-000000000004';

-- (j.7) Produto que deixou de estar à venda: PRODUCT_UNAVAILABLE com o id.
update public.products set is_published = false where id = '3a000000-0000-0000-0000-000000000006';
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000006');
select is(pg_temp.err_detail($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 1300, 'arrange'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange'))) $$),
  '3a000000-0000-0000-0000-000000000006', '(j) PRODUCT_UNAVAILABLE traz o produto em detail');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 1300, 'arrange'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange'))) $$,
  'P0001', 'PRODUCT_UNAVAILABLE', '(j) um produto oculto no carrinho dá PRODUCT_UNAVAILABLE');
reset role;
update public.products set is_published = true where id = '3a000000-0000-0000-0000-000000000006';

select is((select count(*)::int from public.checkout_groups where buyer_id = '30000000-0000-0000-0000-000000000006'), 0,
  '(j) depois dos erros, Eva não tem grupos');
select results_eq(
  $$ select p.id, p.stock from public.products p
      where p.id in ('3a000000-0000-0000-0000-000000000001', '3a000000-0000-0000-0000-000000000004',
                     '3a000000-0000-0000-0000-000000000006') order by p.id $$,
  $$ values ('3a000000-0000-0000-0000-000000000001'::uuid, 3), ('3a000000-0000-0000-0000-000000000004'::uuid, 9996),
            ('3a000000-0000-0000-0000-000000000006'::uuid, 1) $$,
  '(j) depois dos erros, o stock não mudou');
select is((select count(*)::int from public.cart_items where user_id = '30000000-0000-0000-0000-000000000006'), 3,
  '(j) depois dos erros, o carrinho de Eva continua com 3 linhas');

-- (j.8) Produto da própria loja (a linha entrou antes de a loja ser dela,
--       aqui como postgres): OWN_STORE com o id. Ana tem a Bolacha desde (b).
insert into public.cart_items (user_id, product_id, quantity)
values ('30000000-0000-0000-0000-000000000001', '3a000000-0000-0000-0000-000000000001', 1);
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 1000, 'arrange'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange'))) $$,
  'P0001', 'OWN_STORE', '(j) um produto da própria loja dá OWN_STORE');
select is(pg_temp.err_detail($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 1000, 'arrange'),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange'))) $$),
  '3a000000-0000-0000-0000-000000000001', '(j) OWN_STORE traz o produto em detail');
reset role;
delete from public.cart_items
 where user_id = '30000000-0000-0000-0000-000000000001' and product_id = '3a000000-0000-0000-0000-000000000001';

-- (j.9) O último item: Eva e Filipe têm o «Último» (stock 1) no carrinho.
--       Eva compra primeiro; o Filipe recebe OUT_OF_STOCK e o stock fica 0.
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000007');
select public.add_to_cart('3a000000-0000-0000-0000-000000000006', 1);
select pg_temp.as_user('30000000-0000-0000-0000-000000000006');
select lives_ok($$ select public.create_checkout('3f000000-0000-0000-0000-000000000002', jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 1300, 'arrange', p_at => null),
    pg_temp.dlv('3b000000-0000-0000-0000-000000000002', 200, 'arrange'))) $$,
  '(j) Eva compra o último (preferred_at nulo é aceite)');
select pg_temp.as_user('30000000-0000-0000-0000-000000000007');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 300, 'arrange'))) $$,
  'P0001', 'OUT_OF_STOCK', '(j) o segundo comprador do último item recebe OUT_OF_STOCK');
select is(pg_temp.err_detail($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 300, 'arrange'))) $$),
  '3a000000-0000-0000-0000-000000000006', '(j) OUT_OF_STOCK traz o produto em detail');
reset role;
select is((select stock from public.products where id = '3a000000-0000-0000-0000-000000000006'), 0,
  '(j) o stock do último fica 0, nunca negativo');
select is((select count(*)::int from public.orders where buyer_id = '30000000-0000-0000-0000-000000000006'), 2,
  '(j) Eva tem os seus 2 pedidos');
select is((select count(*)::int from public.checkout_groups where buyer_id = '30000000-0000-0000-0000-000000000007'), 0,
  '(j) o Filipe não tem grupos');
select is((select count(*)::int from public.cart_items where user_id = '30000000-0000-0000-0000-000000000007'), 1,
  '(j) o carrinho do Filipe fica como estava');

-- (j.10) Limite: 10 checkouts por hora. Os grupos entram como postgres. Um
--        grupo com mais de uma hora não conta.
insert into public.checkout_groups (buyer_id, request_id, created_at)
select '30000000-0000-0000-0000-000000000007', gen_random_uuid(), now() - interval '2 hours';
insert into public.checkout_groups (buyer_id, request_id, created_at)
select '30000000-0000-0000-0000-000000000007', ('3f100000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid,
       now() - interval '30 minutes'
  from generate_series(1, 9) as n;
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000007');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 300, 'arrange'))) $$,
  'P0001', 'OUT_OF_STOCK', '(j) com 9 grupos na última hora (e 1 mais antigo) o limite ainda não se aplica');
reset role;
insert into public.checkout_groups (buyer_id, request_id, created_at)
values ('30000000-0000-0000-0000-000000000007', '3f100000-0000-0000-0000-000000000010', now() - interval '59 minutes');
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000007');
select throws_ok($$ select public.create_checkout(gen_random_uuid(), jsonb_build_array(
    pg_temp.dlv('3b000000-0000-0000-0000-000000000001', 300, 'arrange'))) $$,
  'P0001', 'RATE_LIMITED', '(j) o 11.º checkout na hora dá RATE_LIMITED');
insert into t_replay select public.create_checkout('3f100000-0000-0000-0000-000000000003', '[]');
reset role;
select is((select id from t_replay),
  (select id from public.checkout_groups where request_id = '3f100000-0000-0000-0000-000000000003'),
  '(j) a repetição de um request_id já usado é verificada antes do limite');

-- ===========================================================================
-- (k) Ciclo do pedido, acordo de local, contactos e conclusão automática
--     (Task 4).
--   * Vendedor: Bruno (3...02), loja «Bolos do Bruno» (02), aqui com o nome
--     «Bruno Costa» e o telefone 934567890. A Ana (3...01) é a outra
--     vendedora.
--   * Compradores novos: Joana (3...0a, «Joana Silva», 923456789), Rui
--     (3...0b) e Sara (3...0c, alheia a todos os pedidos).
--   * Produto novo b1 «Queque», 100 Kz, stock 50, loja 02.
--   * Os pedidos são criados com create_checkout (como postgres, com a
--     sessão do comprador) e o grupo é recuado 2 horas, para o limite de
--     checkouts não contar. Ficam em t_ord pelo nome.
--   * now() é a hora da transação: é a mesma em todo o ficheiro. Uma hora
--     «já passada» é gravada à mão (como postgres).
-- ===========================================================================
select pg_temp.signup('30000000-0000-0000-0000-00000000000a', 'f3.joana@exemplo.test', 'student');
select pg_temp.signup('30000000-0000-0000-0000-00000000000b', 'f3.rui@exemplo.test', 'student');
select pg_temp.signup('30000000-0000-0000-0000-00000000000c', 'f3.sara@exemplo.test', 'student');
update public.profiles set full_name = 'Joana Silva', phone = '923456789' where id = '30000000-0000-0000-0000-00000000000a';
update public.profiles set full_name = 'Bruno Costa', phone = '934567890' where id = '30000000-0000-0000-0000-000000000002';

insert into public.products (id, store_id, category_id, name, price_kz, stock, is_published)
values ('3a000000-0000-0000-0000-0000000000b1', '3b000000-0000-0000-0000-000000000002',
        (select id from public.categories where slug = 'doces'), 'Queque', 100, 50, true);

create temp table t_ord (name text primary key, id uuid not null);
grant select on t_ord to authenticated, anon;

create function pg_temp.o(p_name text)
returns uuid
language sql
stable
as $$
  select id from t_ord where name = p_name;
$$;
grant execute on function pg_temp.o(text) to authenticated, anon;

-- O id da última proposta de local do pedido (o que o ecrã mostrou).
create function pg_temp.lp(p_name text)
returns bigint
language sql
stable
security definer
as $$
  select max(p.id) from public.delivery_proposals p where p.order_id = (select id from t_ord where name = p_name);
$$;
grant execute on function pg_temp.lp(text) to authenticated, anon;

-- Um pedido de p_qty «Queque», com a entrega p_delivery (sem loja nem total).
create function pg_temp.mk_order(p_name text, p_buyer uuid, p_qty integer, p_delivery jsonb)
returns void
language plpgsql
as $$
declare
  v_group uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_buyer, 'role', 'authenticated')::text, true);
  perform public.add_to_cart('3a000000-0000-0000-0000-0000000000b1', p_qty);
  v_group := public.create_checkout(gen_random_uuid(), jsonb_build_array(p_delivery || jsonb_build_object(
    'store_id', '3b000000-0000-0000-0000-000000000002', 'expected_total_kz', 100 * p_qty)));
  update public.checkout_groups set created_at = now() - interval '2 hours' where id = v_group;
  insert into t_ord select p_name, o.id from public.orders o where o.checkout_group_id = v_group;
  perform set_config('request.jwt.claims', '{}', true);
end;
$$;

-- Uma proposta de local.
create function pg_temp.prop(
  p_mode text, p_building text default null, p_room text default null, p_meeting_point text default null,
  p_at timestamptz default null, p_message text default null)
returns jsonb
language sql
as $$
  select jsonb_build_object('mode', p_mode, 'building', p_building, 'room', p_room,
                            'meeting_point', p_meeting_point, 'preferred_at', p_at, 'message', p_message);
$$;
grant execute on function pg_temp.prop(text, text, text, text, timestamptz, text) to authenticated;

-- Quantas notificações p_type tem p_user sobre o pedido p_name.
create function pg_temp.n(p_user uuid, p_name text, p_type text)
returns integer
language sql
stable
as $$
  select count(*)::int from public.notifications n
   where n.user_id = p_user and n.order_id = pg_temp.o(p_name) and n.type::text = p_type;
$$;

-- Quantos eventos p_type tem o pedido p_name.
create function pg_temp.ev(p_name text, p_type text)
returns integer
language sql
stable
as $$
  select count(*)::int from public.order_events e where e.order_id = pg_temp.o(p_name) and e.type = p_type;
$$;

create function pg_temp.stock()
returns integer
language sql
stable
as $$
  select stock from public.products where id = '3a000000-0000-0000-0000-0000000000b1';
$$;

select pg_temp.mk_order('happy', '30000000-0000-0000-0000-00000000000a', 1,
  pg_temp.prop('classroom', 'Bloco B', '12'));
select pg_temp.mk_order('rej', '30000000-0000-0000-0000-00000000000a', 3, pg_temp.prop('arrange'));
select pg_temp.mk_order('bcancel', '30000000-0000-0000-0000-00000000000a', 4, pg_temp.prop('arrange'));
select pg_temp.mk_order('scancel', '30000000-0000-0000-0000-00000000000a', 5,
  pg_temp.prop('meeting_point', p_meeting_point => 'Cantina'));
select pg_temp.mk_order('nego', '30000000-0000-0000-0000-00000000000a', 1,
  pg_temp.prop('meeting_point', p_meeting_point => 'Cantina'));
select pg_temp.mk_order('arr', '30000000-0000-0000-0000-00000000000a', 1, pg_temp.prop('arrange'));
select pg_temp.mk_order('past', '30000000-0000-0000-0000-00000000000a', 1,
  pg_temp.prop('meeting_point', p_meeting_point => 'Cantina', p_at => now()));
select pg_temp.mk_order('pastc', '30000000-0000-0000-0000-00000000000a', 1,
  pg_temp.prop('meeting_point', p_meeting_point => 'Cantina'));
select pg_temp.mk_order('cap', '30000000-0000-0000-0000-00000000000a', 2, pg_temp.prop('arrange'));
select pg_temp.mk_order('auto_old', '30000000-0000-0000-0000-00000000000b', 1,
  pg_temp.prop('classroom', 'Bloco A', '1'));
select pg_temp.mk_order('auto_new', '30000000-0000-0000-0000-00000000000b', 1,
  pg_temp.prop('classroom', 'Bloco A', '1'));
select is(pg_temp.stock(), 29, '(k) depois dos 11 pedidos, o stock do Queque é 50 - 21 = 29');

-- (k.1) Caminho feliz: pending_seller → accepted (confirma) → ready → delivered → completed.
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.accept_order(pg_temp.o('happy'), true, null, pg_temp.lp('happy')) $$, '(k) o vendedor aceita e confirma o local');
reset role;
select results_eq(
  $$ select o.status, o.accepted_at, d.agreement_status, d.agreed_at
       from public.orders o join public.order_delivery_details d on d.order_id = o.id where o.id = pg_temp.o('happy') $$,
  $$ values ('accepted'::public.order_status, now(), 'agreed'::public.agreement_status, now()) $$,
  '(k) aceite: accepted_at preenchido e o local agreed');
select is(pg_temp.n('30000000-0000-0000-0000-00000000000a', 'happy', 'order_accepted'), 1,
  '(k) aceitar notifica o comprador (order_accepted)');

set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.mark_ready(pg_temp.o('happy')) $$, '(k) mark_ready com o local agreed é aceite');
reset role;
select results_eq(
  $$ select status, ready_at from public.orders where id = pg_temp.o('happy') $$,
  $$ values ('ready_for_handover'::public.order_status, now()) $$, '(k) pronto: ready_at preenchido');
select is(pg_temp.n('30000000-0000-0000-0000-00000000000a', 'happy', 'order_ready'), 1,
  '(k) pronto notifica o comprador (order_ready)');

set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.mark_delivered(pg_temp.o('happy')) $$, '(k) mark_delivered é aceite');
select lives_ok($$ select public.mark_delivered(pg_temp.o('happy')) $$, '(k) mark_delivered repetido não dá erro');
reset role;
select results_eq(
  $$ select status, delivered_at from public.orders where id = pg_temp.o('happy') $$,
  $$ values ('delivered'::public.order_status, now()) $$, '(k) entregue: delivered_at preenchido');
select is(pg_temp.n('30000000-0000-0000-0000-00000000000a', 'happy', 'order_delivered'), 1,
  '(k) entregue notifica o comprador uma só vez (a repetição não notifica)');
select is(pg_temp.ev('happy', 'delivered'), 1, '(k) mark_delivered repetido não escreve um segundo evento');

set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select lives_ok($$ select public.confirm_received(pg_temp.o('happy')) $$, '(k) o comprador confirma a receção');
reset role;
select results_eq(
  $$ select status, completed_at, completed_by from public.orders where id = pg_temp.o('happy') $$,
  $$ values ('completed'::public.order_status, now(), 'buyer'::public.completed_by) $$,
  '(k) concluído pelo comprador, com a data');
select is(pg_temp.n('30000000-0000-0000-0000-000000000002', 'happy', 'order_completed'), 1,
  '(k) concluir notifica o vendedor (order_completed)');
select results_eq(
  $$ select type, from_status, to_status, actor_role from public.order_events
      where order_id = pg_temp.o('happy') order by id $$,
  $$ values ('created'::text, null::public.order_status, 'pending_seller'::public.order_status, 'buyer'::public.order_actor),
            ('accepted', 'pending_seller', 'accepted', 'seller'),
            ('location_agreed', null, null, 'seller'),
            ('ready', 'accepted', 'ready_for_handover', 'seller'),
            ('delivered', 'ready_for_handover', 'delivered', 'seller'),
            ('completed', 'delivered', 'completed', 'buyer') $$,
  '(k) os eventos do caminho feliz, por ordem');
select is((select count(*)::int from public.order_events
            where order_id = pg_temp.o('happy') and actor_role = 'seller'
              and actor_id is distinct from '30000000-0000-0000-0000-000000000002'), 0,
  '(k) os eventos do vendedor têm o id do vendedor');

-- (k.2) Transições recusadas
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.mark_delivered(pg_temp.o('nego')) $$,
  'P0001', 'INVALID_TRANSITION', '(k) mark_delivered em pending_seller dá INVALID_TRANSITION');
select throws_ok($$ select public.mark_ready(pg_temp.o('nego')) $$,
  'P0001', 'INVALID_TRANSITION', '(k) mark_ready em pending_seller dá INVALID_TRANSITION');
select throws_ok($$ select public.reject_order(pg_temp.o('happy')) $$,
  'P0001', 'INVALID_TRANSITION', '(k) reject_order em completed dá INVALID_TRANSITION');
select throws_ok($$ select public.accept_order(pg_temp.o('happy'), true, null, pg_temp.lp('happy')) $$,
  'P0001', 'INVALID_TRANSITION', '(k) accept_order em completed dá INVALID_TRANSITION');
select throws_ok($$ select public.mark_ready(pg_temp.o('happy')) $$,
  'P0001', 'INVALID_TRANSITION', '(k) mark_ready em completed dá INVALID_TRANSITION');
select throws_ok($$ select public.cancel_order_as_seller(pg_temp.o('bcancel'), 'buyer_gave_up') $$,
  'P0001', 'INVALID_TRANSITION', '(k) cancelar como vendedor em pending_seller dá INVALID_TRANSITION');
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select throws_ok($$ select public.confirm_received(pg_temp.o('nego')) $$,
  'P0001', 'INVALID_TRANSITION', '(k) confirm_received em pending_seller dá INVALID_TRANSITION');
select throws_ok($$ select public.cancel_order_as_buyer(pg_temp.o('happy')) $$,
  'P0001', 'INVALID_TRANSITION', '(k) cancelar como comprador em completed dá INVALID_TRANSITION');
reset role;

-- (k.3) Rejeitar e cancelar repõem o stock
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.reject_order(pg_temp.o('rej'), repeat('x', 281)) $$,
  'P0001', 'INVALID_TEXT', '(k) um motivo com 281 caracteres dá INVALID_TEXT');
select lives_ok($$ select public.reject_order(pg_temp.o('rej'), '  Sem   ovos  ') $$, '(k) o vendedor rejeita com motivo');
select lives_ok($$ select public.reject_order(pg_temp.o('rej'), 'Outro') $$, '(k) rejeitar outra vez não dá erro');
reset role;
select results_eq(
  $$ select status, rejected_reason, accepted_at from public.orders where id = pg_temp.o('rej') $$,
  $$ values ('rejected'::public.order_status, 'Sem ovos'::text, null::timestamptz) $$,
  '(k) rejeitado, com o motivo normalizado (a repetição não o muda)');
select is(pg_temp.stock(), 32, '(k) rejeitar repõe o stock exatamente (29 + 3)');
select is(pg_temp.n('30000000-0000-0000-0000-00000000000a', 'rej', 'order_rejected'), 1,
  '(k) rejeitar notifica o comprador uma só vez');
select is(pg_temp.ev('rej', 'rejected'), 1, '(k) rejeitar outra vez não escreve um segundo evento');

set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select lives_ok($$ select public.cancel_order_as_buyer(pg_temp.o('bcancel'), 'Já não preciso') $$,
  '(k) o comprador cancela em pending_seller');
reset role;
select results_eq(
  $$ select status, cancelled_at, cancelled_by, cancel_reason_code, cancel_reason_text
       from public.orders where id = pg_temp.o('bcancel') $$,
  $$ values ('cancelled'::public.order_status, now(), 'buyer'::public.order_party, null::public.seller_cancel_reason,
             'Já não preciso'::text) $$,
  '(k) cancelado pelo comprador, sem código de motivo');
select is(pg_temp.stock(), 36, '(k) cancelar como comprador repõe o stock (32 + 4)');
select is(pg_temp.n('30000000-0000-0000-0000-000000000002', 'bcancel', 'order_cancelled'), 1,
  '(k) o cancelamento do comprador notifica o vendedor');

set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select public.accept_order(pg_temp.o('scancel'), true, null, pg_temp.lp('scancel'));
select throws_ok($$ select public.mark_delivered(pg_temp.o('scancel')) $$,
  'P0001', 'INVALID_TRANSITION', '(k) mark_delivered em accepted dá INVALID_TRANSITION');
select throws_ok($$ select public.cancel_order_as_seller(pg_temp.o('scancel'), null) $$,
  'P0001', 'REASON_REQUIRED', '(k) cancelar como vendedor sem motivo dá REASON_REQUIRED');
select throws_ok($$ select public.cancel_order_as_seller(pg_temp.o('scancel'), 'buyer_was_rude') $$,
  'P0001', 'REASON_REQUIRED', '(k) um código de motivo desconhecido dá REASON_REQUIRED (sem 22P02)');
select throws_ok($$ select public.cancel_order_as_seller(pg_temp.o('scancel'), '  ') $$,
  'P0001', 'REASON_REQUIRED', '(k) um código de motivo vazio dá REASON_REQUIRED');
select lives_ok($$ select public.cancel_order_as_seller(pg_temp.o('scancel'), 'buyer_no_show', ' Não apareceu ') $$,
  '(k) o vendedor cancela um pedido aceite, com motivo');
reset role;
select results_eq(
  $$ select status, cancelled_by, cancel_reason_code, cancel_reason_text from public.orders where id = pg_temp.o('scancel') $$,
  $$ values ('cancelled'::public.order_status, 'seller'::public.order_party,
             'buyer_no_show'::public.seller_cancel_reason, 'Não apareceu'::text) $$,
  '(k) cancelado pelo vendedor, com o código e o texto');
select is(pg_temp.stock(), 41, '(k) cancelar como vendedor repõe o stock (36 + 5)');
select is(pg_temp.n('30000000-0000-0000-0000-00000000000a', 'scancel', 'order_cancelled'), 1,
  '(k) o cancelamento do vendedor notifica o comprador');

-- Repor nunca passa do máximo do stock (9999).
update public.products set stock = 9998 where id = '3a000000-0000-0000-0000-0000000000b1';
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select lives_ok($$ select public.cancel_order_as_buyer(pg_temp.o('cap')) $$,
  '(k) cancelar com o stock quase no máximo não dá erro');
reset role;
select is(pg_temp.stock(), 9999, '(k) a reposição fica no máximo de 9999');
update public.products set stock = 41 where id = '3a000000-0000-0000-0000-0000000000b1';

-- Cancelar depois de aceitar e de pronto repõe o stock; mark_ready repetido
-- não faz nada; os contactos em ready_for_handover e cancelled.
select pg_temp.mk_order('bacc', '30000000-0000-0000-0000-00000000000a', 2, pg_temp.prop('classroom', 'Bloco A', '1'));
select pg_temp.mk_order('brdy', '30000000-0000-0000-0000-00000000000a', 2, pg_temp.prop('classroom', 'Bloco A', '1'));
select pg_temp.mk_order('srdy', '30000000-0000-0000-0000-00000000000a', 2, pg_temp.prop('classroom', 'Bloco A', '1'));
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select public.accept_order(pg_temp.o('bacc'), true, null, pg_temp.lp('bacc'));
select public.accept_order(pg_temp.o('brdy'), true, null, pg_temp.lp('brdy'));
select public.accept_order(pg_temp.o('srdy'), true, null, pg_temp.lp('srdy'));
select public.mark_ready(pg_temp.o('brdy'));
select public.mark_ready(pg_temp.o('srdy'));
select lives_ok($$ select public.mark_ready(pg_temp.o('brdy')) $$, '(k) mark_ready repetido em ready_for_handover não dá erro');
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select results_eq($$ select first_name, phone from public.get_order_contacts(pg_temp.o('brdy')) $$,
  $$ values ('Bruno'::text, '934567890'::text) $$, '(k) em ready_for_handover, o comprador vê os contactos');
reset role;
select is(pg_temp.ev('brdy', 'ready'), 1, '(k) mark_ready repetido não escreve outro evento');
select is(pg_temp.n('30000000-0000-0000-0000-00000000000a', 'brdy', 'order_ready'), 1,
  '(k) mark_ready repetido não notifica outra vez');
select is(pg_temp.stock(), 35, '(k) os 3 pedidos novos descontam 6 (41 - 6)');
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select lives_ok($$ select public.cancel_order_as_buyer(pg_temp.o('bacc')) $$, '(k) o comprador cancela em accepted');
reset role;
select is(pg_temp.stock(), 37, '(k) cancelar como comprador em accepted repõe o stock (35 + 2)');
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select lives_ok($$ select public.cancel_order_as_buyer(pg_temp.o('brdy')) $$, '(k) o comprador cancela em ready_for_handover');
reset role;
select is(pg_temp.stock(), 39, '(k) cancelar como comprador em ready_for_handover repõe o stock (37 + 2)');
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.cancel_order_as_seller(pg_temp.o('srdy'), 'buyer_gave_up') $$,
  '(k) o vendedor cancela em ready_for_handover');
reset role;
select is(pg_temp.stock(), 41, '(k) cancelar como vendedor em ready_for_handover repõe o stock (39 + 2)');
select results_eq(
  $$ select o.status, o.cancelled_by, o.ready_at is not null from public.orders o
      where o.id in (pg_temp.o('bacc'), pg_temp.o('brdy'), pg_temp.o('srdy')) order by o.cancelled_by, o.ready_at nulls first $$,
  $$ values ('cancelled'::public.order_status, 'buyer'::public.order_party, false),
            ('cancelled', 'buyer', true), ('cancelled', 'seller', true) $$,
  '(k) os 3 ficam cancelled, com o autor; os que passaram por pronto guardam ready_at');
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select throws_ok($$ select * from public.get_order_contacts(pg_temp.o('brdy')) $$,
  'P0001', 'NOT_ALLOWED', '(k) num cancelado, os contactos não aparecem');
reset role;

-- (k.4) Acordo de local (nego: o comprador pediu «Cantina»)
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.accept_order(pg_temp.o('nego'), false) $$,
  'P0001', 'INVALID_DELIVERY', '(k) aceitar sem confirmar e sem proposta dá INVALID_DELIVERY');
select throws_ok($$ select public.accept_order(pg_temp.o('nego'), false, pg_temp.prop('arrange')) $$,
  'P0001', 'INVALID_DELIVERY', '(k) o vendedor não contrapõe «Combinar»: INVALID_DELIVERY');
select throws_ok($$ select public.accept_order(pg_temp.o('nego'), false,
                      pg_temp.prop('classroom', 'Bloco A', '3', p_at => now() - interval '1 hour')) $$,
  'P0001', 'INVALID_TIME', '(k) uma contraproposta com a hora passada dá INVALID_TIME');
select lives_ok($$ select public.accept_order(pg_temp.o('nego'), false,
                     pg_temp.prop('classroom', ' Bloco A ', '3', 'Cantina', p_message => 'Estou na aula')) $$,
  '(k) o vendedor aceita com uma contraproposta');
select throws_ok($$ select public.mark_ready(pg_temp.o('nego')) $$,
  'P0001', 'LOCATION_NOT_AGREED', '(k) mark_ready antes de agreed dá LOCATION_NOT_AGREED');
reset role;
select results_eq(
  $$ select o.status, d.agreement_status, d.mode, d.building, d.room, d.meeting_point, d.agreed_at
       from public.orders o join public.order_delivery_details d on d.order_id = o.id where o.id = pg_temp.o('nego') $$,
  $$ values ('accepted'::public.order_status, 'seller_counter'::public.agreement_status, 'classroom'::public.delivery_mode,
             'Bloco A'::text, '3'::text, null::text, null::timestamptz) $$,
  '(k) contraproposta: seller_counter e o local novo nos detalhes');
select results_eq(
  $$ select by_role, mode, building, room, message from public.delivery_proposals
      where order_id = pg_temp.o('nego') order by id desc limit 1 $$,
  $$ values ('seller'::public.order_party, 'classroom'::public.delivery_mode, 'Bloco A'::text, '3'::text, 'Estou na aula'::text) $$,
  '(k) a contraproposta fica em delivery_proposals, do vendedor');
select is(pg_temp.n('30000000-0000-0000-0000-00000000000a', 'nego', 'order_accepted'), 1,
  '(k) aceitar com contraproposta notifica o comprador uma vez');

set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select lives_ok($$ select public.agree_location(pg_temp.o('nego'), pg_temp.lp('nego')) $$, '(k) o comprador aceita a contraproposta');
select lives_ok($$ select public.agree_location(pg_temp.o('nego'), pg_temp.lp('nego')) $$, '(k) aceitar outra vez não dá erro');
select throws_ok($$ select public.agree_location(pg_temp.o('nego'), pg_temp.lp('nego') - 1) $$,
  'P0001', 'STALE_PROPOSAL', '(k) a repetição com outra proposta esperada dá STALE_PROPOSAL');
select throws_ok($$ select public.agree_location(pg_temp.o('nego'), null) $$,
  'P0001', 'STALE_PROPOSAL', '(k) agree_location sem a proposta esperada dá STALE_PROPOSAL');
reset role;
select results_eq(
  $$ select agreement_status, agreed_at from public.order_delivery_details where order_id = pg_temp.o('nego') $$,
  $$ values ('agreed'::public.agreement_status, now()) $$, '(k) agree_location dá agreed');
select is(pg_temp.n('30000000-0000-0000-0000-000000000002', 'nego', 'location_agreed'), 1,
  '(k) agree_location notifica o vendedor uma vez');
select is(pg_temp.ev('nego', 'location_agreed'), 1, '(k) agree_location repetido não escreve outro evento');

set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select lives_ok($$ select public.propose_location(pg_temp.o('nego'), pg_temp.prop('meeting_point', p_meeting_point => 'Biblioteca')) $$,
  '(k) o comprador muda o local já combinado, em accepted');
select lives_ok($$ select public.propose_location(pg_temp.o('nego'), pg_temp.prop('meeting_point', p_meeting_point => ' Biblioteca ')) $$,
  '(k) a mesma proposta outra vez não dá erro');
reset role;
select results_eq(
  $$ select agreement_status, agreed_at, mode, building, meeting_point
       from public.order_delivery_details where order_id = pg_temp.o('nego') $$,
  $$ values ('buyer_proposed'::public.agreement_status, null::timestamptz, 'meeting_point'::public.delivery_mode,
             null::text, 'Biblioteca'::text) $$,
  '(k) a proposta do comprador reabre a negociação (buyer_proposed)');
select is((select count(*)::int from public.delivery_proposals where order_id = pg_temp.o('nego')), 3,
  '(k) a proposta repetida igual não cria outra linha');
select is(pg_temp.n('30000000-0000-0000-0000-000000000002', 'nego', 'location_proposed'), 1,
  '(k) a proposta do comprador notifica o vendedor uma vez');

set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.confirm_location(pg_temp.o('nego'), pg_temp.lp('nego') - 1) $$,
  'P0001', 'STALE_PROPOSAL', '(k) o vendedor confirma a sua contraproposta antiga (o ecrã desatualizado): STALE_PROPOSAL');
reset role;
select is((select agreement_status from public.order_delivery_details where order_id = pg_temp.o('nego')),
  'buyer_proposed'::public.agreement_status, '(k) STALE_PROPOSAL não muda o acordo');
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.confirm_location(pg_temp.o('nego'), pg_temp.lp('nego')) $$, '(k) o vendedor confirma a proposta do comprador');
reset role;
select is((select agreement_status from public.order_delivery_details where order_id = pg_temp.o('nego')),
  'agreed'::public.agreement_status, '(k) confirm_location dá agreed');
select is(pg_temp.n('30000000-0000-0000-0000-00000000000a', 'nego', 'location_agreed'), 1,
  '(k) confirm_location notifica o comprador');

set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.propose_location(pg_temp.o('nego'), pg_temp.prop('classroom', 'Bloco C', '1')) $$,
  '(k) o vendedor muda o local já combinado, em accepted');
reset role;
select is((select agreement_status from public.order_delivery_details where order_id = pg_temp.o('nego')),
  'seller_counter'::public.agreement_status, '(k) a proposta do vendedor dá seller_counter');
select is(pg_temp.n('30000000-0000-0000-0000-00000000000a', 'nego', 'location_proposed'), 1,
  '(k) a proposta do vendedor notifica o comprador');

set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select throws_ok($$ select public.agree_location(pg_temp.o('nego'), pg_temp.lp('nego') - 1) $$,
  'P0001', 'STALE_PROPOSAL', '(k) o vendedor propôs outra vez: aceitar a proposta antiga dá STALE_PROPOSAL');
reset role;
select results_eq(
  $$ select agreement_status, building, agreed_at from public.order_delivery_details where order_id = pg_temp.o('nego') $$,
  $$ values ('seller_counter'::public.agreement_status, 'Bloco C'::text, null::timestamptz) $$,
  '(k) depois de STALE_PROPOSAL, o acordo fica como estava');
select is(pg_temp.ev('nego', 'location_agreed'), 2, '(k) STALE_PROPOSAL não escreve evento');
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select lives_ok($$ select public.agree_location(pg_temp.o('nego'), pg_temp.lp('nego')) $$,
  '(k) com o id da última proposta, agree_location é aceite');
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.mark_ready(pg_temp.o('nego')) $$, '(k) com o local agreed, mark_ready é aceite');
select throws_ok($$ select public.propose_location(pg_temp.o('nego'), pg_temp.prop('classroom', 'Bloco D', '2')) $$,
  'P0001', 'LOCATION_LOCKED', '(k) o vendedor não muda o local em ready_for_handover: LOCATION_LOCKED');
select throws_ok($$ select public.confirm_location(pg_temp.o('arr'), pg_temp.lp('arr')) $$,
  'P0001', 'INVALID_TRANSITION', '(k) confirm_location em pending_seller dá INVALID_TRANSITION');
select throws_ok($$ select public.propose_location(pg_temp.o('arr'), pg_temp.prop('classroom', 'Bloco D', '2')) $$,
  'P0001', 'INVALID_TRANSITION', '(k) o vendedor não propõe em pending_seller (usa accept_order): INVALID_TRANSITION');
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select throws_ok($$ select public.propose_location(pg_temp.o('nego'), pg_temp.prop('classroom', 'Bloco D', '2')) $$,
  'P0001', 'LOCATION_LOCKED', '(k) o comprador não muda o local em ready_for_handover: LOCATION_LOCKED');
select throws_ok($$ select public.propose_location(pg_temp.o('happy'), pg_temp.prop('classroom', 'Bloco D', '2')) $$,
  'P0001', 'LOCATION_LOCKED', '(k) nem em completed: LOCATION_LOCKED');
select throws_ok($$ select public.propose_location(pg_temp.o('rej'), pg_temp.prop('classroom', 'Bloco D', '2')) $$,
  'P0001', 'INVALID_TRANSITION', '(k) num pedido rejeitado, propor dá INVALID_TRANSITION');
select throws_ok($$ select public.agree_location(pg_temp.o('arr'), pg_temp.lp('arr')) $$,
  'P0001', 'INVALID_TRANSITION', '(k) o comprador não aceita a própria proposta: INVALID_TRANSITION');
select throws_ok($$ select public.propose_location(pg_temp.o('arr'), pg_temp.prop('classroom', 'Bloco D')) $$,
  'P0001', 'INVALID_DELIVERY', '(k) uma proposta inválida dá INVALID_DELIVERY');
select lives_ok($$ select public.propose_location(pg_temp.o('arr'), pg_temp.prop('classroom', 'Bloco D', '2')) $$,
  '(k) em pending_seller, o comprador muda a sua proposta');
reset role;
select results_eq(
  $$ select o.status, d.agreement_status, d.mode, d.building, d.room
       from public.orders o join public.order_delivery_details d on d.order_id = o.id where o.id = pg_temp.o('arr') $$,
  $$ values ('pending_seller'::public.order_status, 'buyer_proposed'::public.agreement_status,
             'classroom'::public.delivery_mode, 'Bloco D'::text, '2'::text) $$,
  '(k) a proposta nova do comprador fica nos detalhes, em pending_seller');
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select lives_ok($$ select public.propose_location(pg_temp.o('arr'), pg_temp.prop('arrange')) $$,
  '(k) o comprador pode voltar a «Combinar com o vendedor»');
reset role;

-- (k.5) «Combinar» e horas passadas
update public.order_delivery_details set preferred_at = now() - interval '1 hour' where order_id = pg_temp.o('past');
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.accept_order(pg_temp.o('arr'), true, null, pg_temp.lp('arr')) $$,
  'P0001', 'INVALID_DELIVERY', '(k) confirmar ao aceitar em «Combinar» dá INVALID_DELIVERY');
select throws_ok($$ select public.accept_order(pg_temp.o('past'), true, null, pg_temp.lp('past')) $$,
  'P0001', 'INVALID_TIME', '(k) confirmar ao aceitar com a hora já passada dá INVALID_TIME');
select throws_ok($$ select public.accept_order(pg_temp.o('pastc'), true) $$,
  'P0001', 'STALE_PROPOSAL', '(k) confirmar ao aceitar sem a proposta esperada dá STALE_PROPOSAL');
select throws_ok($$ select public.accept_order(pg_temp.o('pastc'), true, null, pg_temp.lp('pastc') - 1) $$,
  'P0001', 'STALE_PROPOSAL', '(k) confirmar ao aceitar com outra proposta dá STALE_PROPOSAL');
select lives_ok($$ select public.accept_order(pg_temp.o('pastc'), false,
                     pg_temp.prop('meeting_point', p_meeting_point => 'Reitoria', p_at => now())) $$,
  '(k) aceitar com uma contraproposta para agora');
reset role;
select is((select status from public.orders where id = pg_temp.o('past')), 'pending_seller'::public.order_status,
  '(k) o pedido com a hora passada continua pending_seller');
update public.order_delivery_details set preferred_at = now() - interval '1 hour' where order_id = pg_temp.o('pastc');
update public.delivery_proposals set time_at = now() - interval '1 hour'
 where id = (select max(id) from public.delivery_proposals where order_id = pg_temp.o('pastc'));
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select throws_ok($$ select public.agree_location(pg_temp.o('pastc'), pg_temp.lp('pastc')) $$,
  'P0001', 'INVALID_TIME', '(k) agree_location com a hora da contraproposta já passada dá INVALID_TIME');
select lives_ok($$ select public.propose_location(pg_temp.o('pastc'),
                     pg_temp.prop('meeting_point', p_meeting_point => 'Reitoria', p_at => now())) $$,
  '(k) o comprador propõe outra vez, para agora');
reset role;
update public.order_delivery_details set preferred_at = now() - interval '1 hour' where order_id = pg_temp.o('pastc');
update public.delivery_proposals set time_at = now() - interval '1 hour'
 where id = (select max(id) from public.delivery_proposals where order_id = pg_temp.o('pastc'));
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.confirm_location(pg_temp.o('pastc'), pg_temp.lp('pastc')) $$,
  'P0001', 'INVALID_TIME', '(k) confirm_location com a hora da proposta já passada dá INVALID_TIME');
reset role;

-- (k.6) Pedidos alheios: NOT_FOUND em todas as RPCs
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.accept_order(pg_temp.o('arr'), false, pg_temp.prop('classroom', 'B', '1')) $$,
  'P0001', 'NOT_FOUND', '(k) outra vendedora: accept_order dá NOT_FOUND');
select throws_ok($$ select public.reject_order(pg_temp.o('arr')) $$,
  'P0001', 'NOT_FOUND', '(k) outra vendedora: reject_order dá NOT_FOUND');
select throws_ok($$ select public.cancel_order_as_seller(pg_temp.o('pastc'), 'buyer_gave_up') $$,
  'P0001', 'NOT_FOUND', '(k) outra vendedora: cancel_order_as_seller dá NOT_FOUND');
select throws_ok($$ select public.propose_location(pg_temp.o('pastc'), pg_temp.prop('classroom', 'B', '1')) $$,
  'P0001', 'NOT_FOUND', '(k) outra vendedora: propose_location dá NOT_FOUND');
select throws_ok($$ select public.confirm_location(pg_temp.o('pastc'), pg_temp.lp('pastc')) $$,
  'P0001', 'NOT_FOUND', '(k) outra vendedora: confirm_location dá NOT_FOUND');
select throws_ok($$ select public.mark_ready(pg_temp.o('pastc')) $$,
  'P0001', 'NOT_FOUND', '(k) outra vendedora: mark_ready dá NOT_FOUND');
select throws_ok($$ select public.mark_delivered(pg_temp.o('nego')) $$,
  'P0001', 'NOT_FOUND', '(k) outra vendedora: mark_delivered dá NOT_FOUND');
select throws_ok($$ select * from public.get_order_contacts(pg_temp.o('pastc')) $$,
  'P0001', 'NOT_FOUND', '(k) outra vendedora: get_order_contacts dá NOT_FOUND');
select pg_temp.as_user('30000000-0000-0000-0000-00000000000c');
select throws_ok($$ select public.cancel_order_as_buyer(pg_temp.o('arr')) $$,
  'P0001', 'NOT_FOUND', '(k) outro comprador: cancel_order_as_buyer dá NOT_FOUND');
select throws_ok($$ select public.agree_location(pg_temp.o('pastc'), pg_temp.lp('pastc')) $$,
  'P0001', 'NOT_FOUND', '(k) outro comprador: agree_location dá NOT_FOUND');
select throws_ok($$ select public.propose_location(pg_temp.o('arr'), pg_temp.prop('classroom', 'B', '1')) $$,
  'P0001', 'NOT_FOUND', '(k) outro comprador: propose_location dá NOT_FOUND');
select throws_ok($$ select public.confirm_received(pg_temp.o('arr')) $$,
  'P0001', 'NOT_FOUND', '(k) outro comprador: confirm_received dá NOT_FOUND');
select throws_ok($$ select * from public.get_order_contacts(pg_temp.o('pastc')) $$,
  'P0001', 'NOT_FOUND', '(k) outro comprador: get_order_contacts dá NOT_FOUND');
select throws_ok($$ select public.accept_order(gen_random_uuid(), true) $$,
  'P0001', 'NOT_FOUND', '(k) um pedido que não existe dá NOT_FOUND');
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.cancel_order_as_buyer(pg_temp.o('arr')) $$,
  'P0001', 'NOT_FOUND', '(k) o vendedor do pedido: cancel_order_as_buyer dá NOT_FOUND');
select throws_ok($$ select public.confirm_received(pg_temp.o('arr')) $$,
  'P0001', 'NOT_FOUND', '(k) o vendedor do pedido: confirm_received dá NOT_FOUND');
select throws_ok($$ select public.agree_location(pg_temp.o('pastc'), pg_temp.lp('pastc')) $$,
  'P0001', 'NOT_FOUND', '(k) o vendedor do pedido: agree_location dá NOT_FOUND');
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select throws_ok($$ select public.accept_order(pg_temp.o('arr'), false, pg_temp.prop('classroom', 'B', '1')) $$,
  'P0001', 'NOT_FOUND', '(k) o comprador do pedido: accept_order dá NOT_FOUND');
select throws_ok($$ select public.mark_ready(pg_temp.o('pastc')) $$,
  'P0001', 'NOT_FOUND', '(k) o comprador do pedido: mark_ready dá NOT_FOUND');
select throws_ok($$ select public.confirm_location(pg_temp.o('pastc'), pg_temp.lp('pastc')) $$,
  'P0001', 'NOT_FOUND', '(k) o comprador do pedido: confirm_location dá NOT_FOUND');
select throws_ok($$ select public.cancel_order_as_seller(pg_temp.o('pastc'), 'buyer_gave_up') $$,
  'P0001', 'NOT_FOUND', '(k) o comprador do pedido: cancel_order_as_seller dá NOT_FOUND');
select set_config('request.jwt.claims', '{"role": "authenticated"}', true);
select throws_ok($$ select public.mark_ready(pg_temp.o('pastc')) $$,
  'P0001', 'NOT_AUTHENTICATED', '(k) sem sessão dá NOT_AUTHENTICATED');
reset role;

-- Loja suspensa: só recusa negócio novo (accept_order dá STORE_NOT_APPROVED);
-- os pedidos em curso terminam. srej fica pending_seller; sacc é aceite
-- antes da suspensão.
select pg_temp.mk_order('srej', '30000000-0000-0000-0000-00000000000a', 1, pg_temp.prop('arrange'));
select pg_temp.mk_order('sacc', '30000000-0000-0000-0000-00000000000a', 1, pg_temp.prop('classroom', 'Bloco A', '1'));
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select public.accept_order(pg_temp.o('sacc'), true, null, pg_temp.lp('sacc'));
reset role;
update public.stores set status = 'suspended' where id = '3b000000-0000-0000-0000-000000000002';
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.accept_order(pg_temp.o('arr'), false, pg_temp.prop('classroom', 'B', '1')) $$,
  'P0001', 'STORE_NOT_APPROVED', '(k) loja suspensa: accept_order dá STORE_NOT_APPROVED');
select lives_ok($$ select public.reject_order(pg_temp.o('srej')) $$,
  '(k) loja suspensa: o vendedor ainda rejeita um pedido pendente');
select lives_ok($$ select public.propose_location(pg_temp.o('sacc'), pg_temp.prop('classroom', 'Bloco B', '2')) $$,
  '(k) loja suspensa: o vendedor ainda propõe outro local');
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select public.propose_location(pg_temp.o('sacc'), pg_temp.prop('classroom', 'Bloco C', '3'));
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.confirm_location(pg_temp.o('sacc'), pg_temp.lp('sacc')) $$,
  '(k) loja suspensa: o vendedor ainda confirma o local');
select lives_ok($$ select public.mark_ready(pg_temp.o('sacc')) $$,
  '(k) loja suspensa: mark_ready continua');
select lives_ok($$ select public.cancel_order_as_seller(pg_temp.o('sacc'), 'buyer_gave_up') $$,
  '(k) loja suspensa: o vendedor ainda cancela um pedido aceite');
select lives_ok($$ select public.mark_delivered(pg_temp.o('nego')) $$,
  '(k) loja suspensa: mark_delivered continua');
reset role;
select results_eq(
  $$ select o.status from public.orders o where o.id in (pg_temp.o('srej'), pg_temp.o('sacc'), pg_temp.o('arr'), pg_temp.o('nego'))
      order by o.status::text $$,
  $$ values ('cancelled'::public.order_status), ('delivered'), ('pending_seller'), ('rejected') $$,
  '(k) loja suspensa: os pedidos em curso terminam; o pendente arr não foi aceite');
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select lives_ok($$ select public.cancel_order_as_buyer(pg_temp.o('past')) $$,
  '(k) loja suspensa: o comprador cancela na mesma');
reset role;
update public.stores set status = 'approved' where id = '3b000000-0000-0000-0000-000000000002';

-- anon e authenticated não chegam às funções internas.
set local role anon;
select throws_ok($$ select public.accept_order(pg_temp.o('arr'), true, null, pg_temp.lp('arr')) $$, '42501', null, '(k) anon não executa accept_order');
select throws_ok($$ select * from public.get_order_contacts(pg_temp.o('arr')) $$, '42501', null,
  '(k) anon não executa get_order_contacts');
reset role;
set local role authenticated;
select throws_ok($$ select private.transition_order(pg_temp.o('arr'), 'rejected', 'seller', '{}') $$, '42501', null,
  '(k) authenticated não executa transition_order');
select throws_ok($$ select private.auto_complete_delivered_orders() $$, '42501', null,
  '(k) authenticated não executa auto_complete_delivered_orders');
reset role;

-- (k.7) Contactos
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-00000000000a');
select throws_ok($$ select * from public.get_order_contacts(pg_temp.o('arr')) $$,
  'P0001', 'NOT_ALLOWED', '(k) em pending_seller, o comprador não vê os contactos');
select results_eq($$ select first_name, phone from public.get_order_contacts(pg_temp.o('pastc')) $$,
  $$ values ('Bruno'::text, '934567890'::text) $$, '(k) em accepted, o comprador vê o primeiro nome e o telefone do vendedor');
select results_eq($$ select first_name, phone from public.get_order_contacts(pg_temp.o('nego')) $$,
  $$ values ('Bruno'::text, '934567890'::text) $$, '(k) em delivered (nego), também');
select throws_ok($$ select * from public.get_order_contacts(pg_temp.o('happy')) $$,
  'P0001', 'NOT_ALLOWED', '(k) em completed, os contactos já não aparecem');
select throws_ok($$ select * from public.get_order_contacts(pg_temp.o('rej')) $$,
  'P0001', 'NOT_ALLOWED', '(k) num rejeitado, os contactos não aparecem');
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select throws_ok($$ select * from public.get_order_contacts(pg_temp.o('arr')) $$,
  'P0001', 'NOT_ALLOWED', '(k) em pending_seller, o vendedor não vê os contactos');
select results_eq($$ select first_name, phone from public.get_order_contacts(pg_temp.o('pastc')) $$,
  $$ values ('Joana'::text, '923456789'::text) $$, '(k) em accepted, o vendedor vê o primeiro nome e o telefone do comprador');
reset role;

-- (k.8) Conclusão automática: só os entregues há mais de 2 dias.
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select public.accept_order(pg_temp.o('auto_old'), true, null, pg_temp.lp('auto_old'));
select public.mark_ready(pg_temp.o('auto_old'));
select public.mark_delivered(pg_temp.o('auto_old'));
select public.accept_order(pg_temp.o('auto_new'), true, null, pg_temp.lp('auto_new'));
select public.mark_ready(pg_temp.o('auto_new'));
select public.mark_delivered(pg_temp.o('auto_new'));
select pg_temp.as_user('30000000-0000-0000-0000-00000000000b');
select throws_ok($$ select public.cancel_order_as_buyer(pg_temp.o('auto_new')) $$,
  'P0001', 'INVALID_TRANSITION', '(k) cancelar como comprador em delivered dá INVALID_TRANSITION');
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.cancel_order_as_seller(pg_temp.o('auto_new'), 'buyer_gave_up') $$,
  'P0001', 'INVALID_TRANSITION', '(k) cancelar como vendedor em delivered dá INVALID_TRANSITION');
select results_eq($$ select first_name, phone from public.get_order_contacts(pg_temp.o('auto_new')) $$,
  $$ values ('Pessoa'::text, '912345678'::text) $$, '(k) em delivered, os contactos aparecem (o primeiro nome)');
reset role;
update public.orders
   set accepted_at = now() - interval '2 days 2 hours', ready_at = now() - interval '2 days 1 hour',
       delivered_at = now() - interval '2 days 1 minute'
 where id = pg_temp.o('auto_old');
update public.orders
   set accepted_at = now() - interval '2 days', ready_at = now() - interval '2 days',
       delivered_at = now() - interval '1 day 23 hours'
 where id = pg_temp.o('auto_new');

select is(private.auto_complete_delivered_orders(), 1, '(k) a conclusão automática conclui 1 pedido');
select results_eq(
  $$ select status, completed_by, completed_at from public.orders where id = pg_temp.o('auto_old') $$,
  $$ values ('completed'::public.order_status, 'auto'::public.completed_by, now()) $$,
  '(k) o entregue há mais de 2 dias fica completed, por auto');
select is((select status from public.orders where id = pg_temp.o('auto_new')), 'delivered'::public.order_status,
  '(k) o entregue há menos de 2 dias continua delivered');
select is(pg_temp.n('30000000-0000-0000-0000-00000000000b', 'auto_old', 'order_completed')
          + pg_temp.n('30000000-0000-0000-0000-000000000002', 'auto_old', 'order_completed'), 2,
  '(k) a conclusão automática notifica os dois');
select results_eq(
  $$ select actor_id, actor_role from public.order_events where order_id = pg_temp.o('auto_old') and type = 'completed' $$,
  $$ values (null::uuid, 'system'::public.order_actor) $$, '(k) o evento da conclusão automática é do sistema');
select is(private.auto_complete_delivered_orders(), 0, '(k) correr outra vez não conclui mais nada');

select results_eq(
  $$ select schedule, command, database from cron.job where jobname = 'paia-auto-complete' $$,
  $$ values ('17 * * * *'::text, 'select private.auto_complete_delivered_orders()'::text, 'postgres'::text) $$,
  '(k) o job paia-auto-complete corre de hora a hora (minuto 17)');

-- ===========================================================================
-- (l) Leituras dos pedidos e notificações (Task 5)
--   * Vendedora: Eva (3...10, «Eva Lopes», 945678901), loja «Sumos da Eva»
--     (03, approved), produto c1 «Sumo», 300 Kz, stock 50.
--   * Compradores: Lia (3...0d, «Lia Mendes», 956789012) e Tomás (3...0e).
--   * Candidaturas pendentes: «Loja Um» (04, dono 3...11) e «Loja Dois»
--     (05, dono 3...12). 3...09 é admin.
--   * Pedidos da Lia na loja 03: l_new (pendente, criado há 3 horas),
--     l_new2 (pendente), l_counter (aceite com contraproposta), l_agreed
--     (aceite com o local confirmado), l_deliv (entregue) e l_done
--     (rejeitado). Do Tomás: t1, t2 e t3 (pendentes).
-- ===========================================================================
select pg_temp.signup('30000000-0000-0000-0000-000000000010', 'f3.eva.lopes@exemplo.test', 'student');
select pg_temp.signup('30000000-0000-0000-0000-000000000011', 'f3.dono1@exemplo.test', 'student');
select pg_temp.signup('30000000-0000-0000-0000-000000000012', 'f3.dono2@exemplo.test', 'student');
select pg_temp.signup('30000000-0000-0000-0000-00000000000d', 'f3.lia@exemplo.test', 'student');
select pg_temp.signup('30000000-0000-0000-0000-00000000000e', 'f3.tomas@exemplo.test', 'student');
update public.profiles set full_name = 'Lia Mendes', phone = '956789012' where id = '30000000-0000-0000-0000-00000000000d';
update public.profiles set full_name = 'Eva Lopes', phone = '945678901' where id = '30000000-0000-0000-0000-000000000010';
insert into public.admin_users (user_id) values ('30000000-0000-0000-0000-000000000009') on conflict do nothing;

insert into public.stores (id, owner_id, name, slug, description, category_id, logo_path, status, submitted_at, decided_at, decided_by)
values
  ('3b000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000010', 'Sumos da Eva', 'sumos-da-eva',
   'Sumos', (select id from public.categories where slug = 'doces'), 'stores/z/logo.webp', 'approved', now(), now(),
   '30000000-0000-0000-0000-000000000009'),
  ('3b000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000011', 'Loja Um', 'loja-um',
   'Coisas', (select id from public.categories where slug = 'doces'), 'stores/u/logo.webp', 'pending_approval',
   now(), null, null),
  ('3b000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000012', 'Loja Dois', 'loja-dois',
   'Coisas', (select id from public.categories where slug = 'doces'), 'stores/v/logo.webp', 'pending_approval',
   now(), null, null);

insert into public.products (id, store_id, category_id, name, price_kz, stock, is_published)
values ('3a000000-0000-0000-0000-0000000000c1', '3b000000-0000-0000-0000-000000000003',
        (select id from public.categories where slug = 'doces'), 'Sumo', 300, 50, true);

-- Um pedido de p_qty «Sumo» na loja da Eva, como pg_temp.mk_order.
create function pg_temp.mk_eva(p_name text, p_buyer uuid, p_qty integer, p_delivery jsonb)
returns void
language plpgsql
as $$
declare
  v_group uuid;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_buyer, 'role', 'authenticated')::text, true);
  perform public.add_to_cart('3a000000-0000-0000-0000-0000000000c1', p_qty);
  v_group := public.create_checkout(gen_random_uuid(), jsonb_build_array(p_delivery || jsonb_build_object(
    'store_id', '3b000000-0000-0000-0000-000000000003', 'expected_total_kz', 300 * p_qty)));
  update public.checkout_groups set created_at = now() - interval '2 hours' where id = v_group;
  insert into t_ord select p_name, o.id from public.orders o where o.checkout_group_id = v_group;
  perform set_config('request.jwt.claims', '{}', true);
end;
$$;

-- O código de um pedido pelo nome.
create function pg_temp.code(p_name text)
returns text
language sql
stable
security definer
as $$
  select o.code::text from public.orders o where o.id = (select id from t_ord where name = p_name);
$$;
grant execute on function pg_temp.code(text) to authenticated;

-- Não há nenhuma das chaves proibidas em nenhum nível do jsonb.
create function pg_temp.has_key(p jsonb, p_keys text[])
returns boolean
language sql
immutable
as $$
  select exists (
    select 1 from jsonb_path_query(p, 'strict $.**') v
     where jsonb_typeof(v) = 'object' and v ?| p_keys);
$$;
grant execute on function pg_temp.has_key(jsonb, text[]) to authenticated;

-- As propostas de um pedido, por id.
create function pg_temp.props(p_name text)
returns setof public.delivery_proposals
language sql
stable
security definer
as $$
  select * from public.delivery_proposals p where p.order_id = (select id from t_ord where name = p_name) order by p.id;
$$;
grant execute on function pg_temp.props(text) to authenticated;

select pg_temp.mk_eva('l_new', '30000000-0000-0000-0000-00000000000d', 1, pg_temp.prop('classroom', 'Bloco A', '1'));
select pg_temp.mk_eva('l_new2', '30000000-0000-0000-0000-00000000000d', 1, pg_temp.prop('classroom', 'Bloco A', '1'));
select pg_temp.mk_eva('l_counter', '30000000-0000-0000-0000-00000000000d', 2,
  pg_temp.prop('classroom', 'Bloco A', '1'));
select pg_temp.mk_eva('l_agreed', '30000000-0000-0000-0000-00000000000d', 1, pg_temp.prop('classroom', 'Bloco A', '1'));
select pg_temp.mk_eva('l_deliv', '30000000-0000-0000-0000-00000000000d', 1, pg_temp.prop('classroom', 'Bloco A', '1'));
select pg_temp.mk_eva('l_done', '30000000-0000-0000-0000-00000000000d', 1, pg_temp.prop('arrange'));
select pg_temp.mk_eva('t1', '30000000-0000-0000-0000-00000000000e', 1, pg_temp.prop('arrange'));
select pg_temp.mk_eva('t2', '30000000-0000-0000-0000-00000000000e', 1, pg_temp.prop('arrange'));
select pg_temp.mk_eva('t3', '30000000-0000-0000-0000-00000000000e', 1, pg_temp.prop('arrange'));
update public.orders set created_at = now() - interval '3 hours' where id = pg_temp.o('l_new');

set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000010');
select public.accept_order(pg_temp.o('l_counter'), false,
  pg_temp.prop('meeting_point', p_meeting_point => 'Biblioteca', p_message => 'Estou lá às 10'));
select public.accept_order(pg_temp.o('l_agreed'), true, null, pg_temp.lp('l_agreed'));
select public.accept_order(pg_temp.o('l_deliv'), true, null, pg_temp.lp('l_deliv'));
select public.mark_ready(pg_temp.o('l_deliv'));
select public.mark_delivered(pg_temp.o('l_deliv'));
select public.reject_order(pg_temp.o('l_done'), 'Acabou');
reset role;

-- (l.1) Grants: as leituras novas só para authenticated.
select is(
  (select count(*)::int from unnest(array[
     'public.list_my_orders(text, timestamptz, uuid, integer)', 'public.get_my_order(text)',
     'public.get_store_order(text)', 'public.list_store_orders(text, timestamptz, uuid, integer)',
     'public.count_store_orders()', 'public.count_my_orders_needing_action()',
     'public.list_my_notifications(timestamptz, uuid, integer)', 'public.count_unread_notifications()',
     'public.mark_notifications_read(uuid[])']) f
    where has_function_privilege('anon', f, 'execute')), 0,
  '(l) anon não executa nenhuma das leituras novas');
select is(
  (select count(*)::int from unnest(array[
     'public.list_my_orders(text, timestamptz, uuid, integer)', 'public.get_my_order(text)',
     'public.get_store_order(text)', 'public.list_store_orders(text, timestamptz, uuid, integer)',
     'public.count_store_orders()', 'public.count_my_orders_needing_action()',
     'public.list_my_notifications(timestamptz, uuid, integer)', 'public.count_unread_notifications()',
     'public.mark_notifications_read(uuid[])']) f
    where has_function_privilege('authenticated', f, 'execute')), 9,
  '(l) authenticated executa as 9 leituras novas');
select ok(has_function_privilege('authenticated',
  'public.admin_decide_store(uuid, public.store_decision, text, jsonb, timestamptz)', 'execute')
  and not has_function_privilege('anon',
  'public.admin_decide_store(uuid, public.store_decision, text, jsonb, timestamptz)', 'execute'),
  '(l) admin_decide_store mantém os grants do F2');

-- (l.2) list_my_orders
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-00000000000d');
select set_eq($$ select id from public.list_my_orders('active') $$,
  $$ select id from t_ord where name in ('l_new', 'l_new2', 'l_counter', 'l_agreed', 'l_deliv') $$,
  '(l) list_my_orders(active) traz só os pedidos ativos da Lia (nenhum do Tomás)');
select set_eq($$ select id from public.list_my_orders('active') where needs_action $$,
  $$ select id from t_ord where name in ('l_counter', 'l_deliv') $$,
  '(l) needs_action é verdadeiro em seller_counter e em delivered, e só aí');
select set_eq($$ select id from public.list_my_orders('done') $$,
  $$ select id from t_ord where name = 'l_done' $$, '(l) list_my_orders(done) traz o rejeitado');
select results_eq(
  $$ select code, checkout_group_id is not null, status, agreement_status, store_name, store_slug, item_count,
            total_kz, mode, building, room, meeting_point, needs_action
       from public.list_my_orders('active') where id = pg_temp.o('l_counter') $$,
  $$ values (pg_temp.code('l_counter'), true, 'accepted'::public.order_status,
             'seller_counter'::public.agreement_status, 'Sumos da Eva'::text, 'sumos-da-eva'::text, 1, 600,
             'meeting_point'::public.delivery_mode, null::text, null::text, 'Biblioteca'::text, true) $$,
  '(l) a linha do pedido com contraproposta tem o código, a loja, o total e o local atual');
select is((select id from public.list_my_orders('active') offset 4 limit 1), pg_temp.o('l_new'),
  '(l) ordena por created_at desc: o mais antigo fica no fim');
select is((select count(*)::int from public.list_my_orders('active', null, null, 0)), 1,
  '(l) p_limit 0 fica em 1');
select throws_ok($$ select * from public.list_my_orders('todos') $$,
  'P0001', 'INVALID_FILTER', '(l) um filtro desconhecido dá INVALID_FILTER');
select throws_ok($$ select * from public.list_my_orders(null) $$,
  'P0001', 'INVALID_FILTER', '(l) o filtro nulo dá INVALID_FILTER');
select throws_ok($$ select * from public.list_my_orders('active', now(), null) $$,
  'P0001', 'INVALID_CURSOR', '(l) o cursor só com a data dá INVALID_CURSOR');
select is(public.count_my_orders_needing_action(), 2, '(l) a Lia tem 2 pedidos à espera dela');

select pg_temp.as_user('30000000-0000-0000-0000-00000000000e');
delete from t_ret;
insert into t_ret select 1 from public.list_my_orders('active', null, null, 2);
select is((select count(*)::int from t_ret), 2, '(l) a primeira página do Tomás tem 2 pedidos');
select set_eq(
  $$ select id from public.list_my_orders('active', null, null, 2)
     union all
     select n.id from public.list_my_orders('active',
       (select created_at from public.list_my_orders('active', null, null, 2) offset 1 limit 1),
       (select id from public.list_my_orders('active', null, null, 2) offset 1 limit 1), 2) n $$,
  $$ select id from t_ord where name in ('t1', 't2', 't3') $$,
  '(l) a segunda página traz o terceiro pedido, sem repetir (os 3 têm a mesma created_at)');
select is((select count(*)::int from public.list_my_orders('active',
       (select created_at from public.list_my_orders('active', null, null, 2) offset 1 limit 1),
       (select id from public.list_my_orders('active', null, null, 2) offset 1 limit 1), 2)), 1,
  '(l) a segunda página tem só 1 pedido');
select is(public.count_my_orders_needing_action(), 0, '(l) o Tomás não tem pedidos à espera dele');
select pg_temp.as_user(null);
select throws_ok($$ select * from public.list_my_orders('active') $$,
  'P0001', 'NOT_AUTHENTICATED', '(l) sem sessão, list_my_orders dá NOT_AUTHENTICATED');
reset role;

-- (l.3) get_my_order
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-00000000000d');
select results_eq(
  $$ select j ->> 'id', j ->> 'code', j ->> 'status', j ->> 'agreement_status', j -> 'store',
            j ->> 'buyer_display_name', (j ->> 'total_kz')::int, j ? 'checkout_group_id',
            (j ->> 'last_proposal_id')::bigint, j -> 'delivery' ->> 'mode', j -> 'delivery' ->> 'meeting_point'
       from public.get_my_order(pg_temp.code('l_counter')) j $$,
  $$ values (pg_temp.o('l_counter')::text, pg_temp.code('l_counter'), 'accepted'::text, 'seller_counter'::text,
             '{"name": "Sumos da Eva", "slug": "sumos-da-eva"}'::jsonb, 'Lia M.'::text, 600, true,
             pg_temp.lp('l_counter'), 'meeting_point'::text, 'Biblioteca'::text) $$,
  '(l) get_my_order traz o pedido, a loja, o grupo, a última proposta e o local atual');
select results_eq(
  $$ select (p ->> 'id')::bigint, p ->> 'by_role', p ->> 'mode', p ->> 'message'
       from public.get_my_order(pg_temp.code('l_counter')) j, jsonb_array_elements(j -> 'proposals') p $$,
  $$ select id, by_role::text, mode::text, message from pg_temp.props('l_counter') $$,
  '(l) as propostas vêm por id, com o id, o autor, a modalidade e a mensagem');
select is(
  (select jsonb_agg(e ->> 'type') from public.get_my_order(pg_temp.code('l_deliv')) j,
          jsonb_array_elements(j -> 'events') e),
  '["created", "accepted", "location_agreed", "ready", "delivered"]'::jsonb,
  '(l) os eventos vêm por ordem');
select is(
  (select jsonb_agg(i - 'product_id') from public.get_my_order(pg_temp.code('l_counter')) j,
          jsonb_array_elements(j -> 'items') i),
  '[{"product_name": "Sumo", "unit_price_kz": 300, "quantity": 2}]'::jsonb, '(l) os itens com o nome, o preço e a quantidade');
select ok((select j ->> 'accepted_at' is not null and j ->> 'delivered_at' is not null and j ? 'completed_by'
             from public.get_my_order(pg_temp.code('l_deliv')) j),
  '(l) as datas do ciclo vêm no pedido');
select is((select j ->> 'rejected_reason' from public.get_my_order(pg_temp.code('l_done')) j), 'Acabou',
  '(l) o motivo da rejeição vem no pedido');
select is((select j ->> 'code' from public.get_my_order(lower(pg_temp.code('l_counter'))) j), pg_temp.code('l_counter'),
  '(l) o código em minúsculas encontra o pedido');
select ok(not (select pg_temp.has_key(j, array['buyer_id', 'owner_id', 'phone', 'store_id', 'actor_id'])
                 from public.get_my_order(pg_temp.code('l_counter')) j),
  '(l) get_my_order não tem buyer_id, owner_id, phone, store_id nem actor_id');
select ok(position('945678901' in (select j::text from public.get_my_order(pg_temp.code('l_deliv')) j)) = 0
  and position('30000000-0000-0000-0000-000000000010' in (select j::text from public.get_my_order(pg_temp.code('l_deliv')) j)) = 0,
  '(l) get_my_order não tem o telefone nem o id da vendedora');
select throws_ok(format($$ select public.get_my_order(%L) $$, pg_temp.code('t1')),
  'P0001', 'NOT_FOUND', '(l) get_my_order de um pedido de outro comprador dá NOT_FOUND');
select throws_ok($$ select public.get_my_order('ZZZZZZ') $$, 'P0001', 'NOT_FOUND', '(l) um código que não existe dá NOT_FOUND');
select throws_ok(format($$ select public.get_my_order(%L) $$, pg_temp.code('l_counter') || 'X'),
  'P0001', 'NOT_FOUND', '(l) um código com 7 caracteres dá NOT_FOUND (não é cortado)');
select throws_ok($$ select public.get_my_order(null) $$, 'P0001', 'NOT_FOUND', '(l) o código nulo dá NOT_FOUND');
select throws_ok(format($$ select public.get_store_order(%L) $$, pg_temp.code('l_counter')),
  'P0001', 'NOT_FOUND', '(l) a compradora não lê o pedido pelo lado da loja');
select pg_temp.as_user('30000000-0000-0000-0000-000000000010');
select throws_ok(format($$ select public.get_my_order(%L) $$, pg_temp.code('l_counter')),
  'P0001', 'NOT_FOUND', '(l) a vendedora não lê o pedido pelo lado do comprador');

-- (l.4) get_store_order
select results_eq(
  $$ select j ->> 'id', j ->> 'buyer_display_name', j ? 'checkout_group_id', (j ->> 'last_proposal_id')::bigint,
            jsonb_array_length(j -> 'proposals'), j -> 'delivery' ->> 'meeting_point'
       from public.get_store_order(pg_temp.code('l_counter')) j $$,
  $$ values (pg_temp.o('l_counter')::text, 'Lia M.'::text, false, pg_temp.lp('l_counter'), 2, 'Biblioteca'::text) $$,
  '(l) get_store_order traz o pedido com buyer_display_name e a última proposta, sem o grupo');
select ok(not (select pg_temp.has_key(j, array['buyer_id', 'owner_id', 'phone', 'checkout_group_id', 'actor_id',
                                               'full_name', 'email'])
                 from public.get_store_order(pg_temp.code('l_deliv')) j),
  '(l) get_store_order não tem phone, buyer_id nem outro dado do comprador em nenhum nível');
select ok(position('956789012' in (select j::text from public.get_store_order(pg_temp.code('l_deliv')) j)) = 0
  and position('30000000-0000-0000-0000-00000000000d' in (select j::text from public.get_store_order(pg_temp.code('l_deliv')) j)) = 0
  and position('Mendes' in (select j::text from public.get_store_order(pg_temp.code('l_deliv')) j)) = 0,
  '(l) get_store_order não tem o telefone, o id nem o apelido da compradora');
select pg_temp.as_user('30000000-0000-0000-0000-000000000002');
select throws_ok(format($$ select public.get_store_order(%L) $$, pg_temp.code('l_counter')),
  'P0001', 'NOT_FOUND', '(l) outro vendedor não lê o pedido: NOT_FOUND');

-- (l.5) list_store_orders e count_store_orders
select is((select count(*)::int from public.list_store_orders('new') where id in (select id from t_ord where name like 'l\_%' or name like 't_')),
  0, '(l) o Bruno não vê os pedidos da loja da Eva');
select pg_temp.as_user('30000000-0000-0000-0000-000000000010');
select set_eq($$ select id from public.list_store_orders('new') $$,
  $$ select id from t_ord where name in ('l_new', 'l_new2', 't1', 't2', 't3') $$,
  '(l) list_store_orders(new) traz os 5 pendentes da loja');
select is((select id from public.list_store_orders('new') limit 1), pg_temp.o('l_new'),
  '(l) new ordena por created_at asc: o mais antigo primeiro');
select set_eq($$ select id from public.list_store_orders('active') $$,
  $$ select id from t_ord where name in ('l_counter', 'l_agreed', 'l_deliv') $$,
  '(l) list_store_orders(active) traz os aceites, prontos e entregues');
select set_eq($$ select id from public.list_store_orders('done') $$,
  $$ select id from t_ord where name = 'l_done' $$, '(l) list_store_orders(done) traz o rejeitado');
select results_eq(
  $$ select code, status, agreement_status, buyer_display_name, first_item_name, first_item_quantity, item_count,
            total_kz, mode, preferred_at
       from public.list_store_orders('active') where id = pg_temp.o('l_counter') $$,
  $$ values (pg_temp.code('l_counter'), 'accepted'::public.order_status, 'seller_counter'::public.agreement_status,
             'Lia M.'::text, 'Sumo'::text, 2, 1, 600, 'meeting_point'::public.delivery_mode, null::timestamptz) $$,
  '(l) a linha da loja tem o comprador (só o nome curto), o primeiro item, o total e o local');
select set_eq(
  $$ select id from public.list_store_orders('new', null, null, 2)
     union all
     select n.id from public.list_store_orders('new',
       (select created_at from public.list_store_orders('new', null, null, 2) offset 1 limit 1),
       (select id from public.list_store_orders('new', null, null, 2) offset 1 limit 1), 2) n
     union all
     select n.id from public.list_store_orders('new',
       (select created_at from public.list_store_orders('new', null, null, 4) offset 3 limit 1),
       (select id from public.list_store_orders('new', null, null, 4) offset 3 limit 1), 2) n $$,
  $$ select id from t_ord where name in ('l_new', 'l_new2', 't1', 't2', 't3') $$,
  '(l) o cursor de new (asc) percorre os 5 em 3 páginas, sem repetir');
select throws_ok($$ select * from public.list_store_orders('pending') $$,
  'P0001', 'INVALID_FILTER', '(l) um filtro desconhecido da loja dá INVALID_FILTER');
select throws_ok($$ select * from public.list_store_orders('new', null, gen_random_uuid()) $$,
  'P0001', 'INVALID_CURSOR', '(l) o cursor só com o id dá INVALID_CURSOR');
select results_eq($$ select new_count, active_count, stale_new_count from public.count_store_orders() $$,
  $$ values (5, 3, 1) $$, '(l) count_store_orders: 5 novos, 3 ativos e 1 novo há mais de 2 horas');
select pg_temp.as_user('30000000-0000-0000-0000-00000000000d');
select is((select count(*)::int from public.list_store_orders('new')), 0, '(l) sem loja, list_store_orders vem vazia');
select results_eq($$ select new_count, active_count, stale_new_count from public.count_store_orders() $$,
  $$ values (0, 0, 0) $$, '(l) sem loja, count_store_orders dá zeros');
reset role;
select ok(pg_get_function_result('public.list_store_orders(text, timestamptz, uuid, integer)'::regprocedure)
          !~ '(buyer_id|phone|owner_id)', '(l) list_store_orders não tem colunas buyer_id, phone nem owner_id');
select ok(pg_get_function_result('public.list_my_notifications(timestamptz, uuid, integer)'::regprocedure)
          !~ '(buyer_id|phone|owner_id|user_id)', '(l) list_my_notifications não tem colunas de ids de pessoas');

-- (l.6) admin_decide_store cria as notificações da loja
create temp table t_sub as
  select id, submitted_at from public.stores where id in ('3b000000-0000-0000-0000-000000000004', '3b000000-0000-0000-0000-000000000005');
grant select on t_sub to authenticated;
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000009');
select is(public.admin_decide_store('3b000000-0000-0000-0000-000000000004', 'approved', null, '{}',
  (select submitted_at from t_sub where id = '3b000000-0000-0000-0000-000000000004')),
  'approved'::public.store_status, '(l) o admin aprova a «Loja Um»');
select is(public.admin_decide_store('3b000000-0000-0000-0000-000000000005', 'rejected', 'Faltam fotos', '{}',
  (select submitted_at from t_sub where id = '3b000000-0000-0000-0000-000000000005')),
  'rejected'::public.store_status, '(l) o admin recusa a «Loja Dois»');
select throws_ok($$ select public.admin_decide_store('3b000000-0000-0000-0000-000000000004', 'rejected', 'Não', '{}',
  (select submitted_at from t_sub where id = '3b000000-0000-0000-0000-000000000004')) $$,
  'P0001', 'ALREADY_DECIDED', '(l) decidir outra vez continua a dar ALREADY_DECIDED');
reset role;
select results_eq(
  $$ select user_id, type, store_id, order_id from public.notifications
      where store_id in ('3b000000-0000-0000-0000-000000000004', '3b000000-0000-0000-0000-000000000005')
      order by type $$,
  $$ values ('30000000-0000-0000-0000-000000000011'::uuid, 'store_approved'::public.notification_type,
             '3b000000-0000-0000-0000-000000000004'::uuid, null::uuid),
            ('30000000-0000-0000-0000-000000000012'::uuid, 'store_rejected'::public.notification_type,
             '3b000000-0000-0000-0000-000000000005'::uuid, null::uuid) $$,
  '(l) aprovar e recusar criam store_approved e store_rejected para o dono (o ALREADY_DECIDED não cria nada)');

-- (l.7) list_my_notifications
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000011');
select results_eq(
  $$ select type, order_id, order_code, store_id, store_name, store_slug, for_seller, buyer_display_name, read_at
       from public.list_my_notifications() $$,
  $$ values ('store_approved'::public.notification_type, null::uuid, null::text,
             '3b000000-0000-0000-0000-000000000004'::uuid, 'Loja Um'::text, 'loja-um'::text, false, null::text,
             null::timestamptz) $$,
  '(l) a notificação da loja traz a loja, sem pedido nem comprador');
select pg_temp.as_user('30000000-0000-0000-0000-00000000000d');
select results_eq(
  $$ select order_code, store_id, store_name, store_slug, for_seller, buyer_display_name
       from public.list_my_notifications() where order_id = pg_temp.o('l_deliv') and type = 'order_delivered' $$,
  $$ values (pg_temp.code('l_deliv'), null::uuid, 'Sumos da Eva'::text, 'sumos-da-eva'::text, false, 'Lia M.'::text) $$,
  '(l) a notificação de pedido da compradora traz o código e a loja, com for_seller falso');
select pg_temp.as_user('30000000-0000-0000-0000-000000000010');
select results_eq(
  $$ select order_code, store_name, for_seller, buyer_display_name
       from public.list_my_notifications() where order_id = pg_temp.o('l_new') and type = 'order_new' $$,
  $$ values (pg_temp.code('l_new'), 'Sumos da Eva'::text, true, 'Lia M.'::text) $$,
  '(l) a notificação de um pedido novo da vendedora tem for_seller e o nome curto da compradora');
select is((select count(*)::int from public.list_my_notifications(null, null, 50)), 9,
  '(l) a vendedora vê as 9 notificações dela (order_new) e nenhuma da compradora');
select set_eq(
  $$ select id from public.list_my_notifications(null, null, 4)
     union all
     select n.id from public.list_my_notifications(
       (select created_at from public.list_my_notifications(null, null, 4) offset 3 limit 1),
       (select id from public.list_my_notifications(null, null, 4) offset 3 limit 1), 4) n
     union all
     select n.id from public.list_my_notifications(
       (select created_at from public.list_my_notifications(null, null, 8) offset 7 limit 1),
       (select id from public.list_my_notifications(null, null, 8) offset 7 limit 1), 4) n $$,
  $$ select id from public.list_my_notifications(null, null, 50) $$,
  '(l) o cursor das notificações percorre as 9 em 3 páginas, sem repetir');
select throws_ok($$ select * from public.list_my_notifications(now(), null) $$,
  'P0001', 'INVALID_CURSOR', '(l) o cursor das notificações só com a data dá INVALID_CURSOR');
reset role;

-- (l.8) count_unread_notifications e mark_notifications_read
create temp table t_n as
  select user_id, count(*)::int as n from public.notifications where read_at is null group by user_id;
grant select on t_n to authenticated;
create temp table t_nid as
  select (select id from public.notifications where user_id = '30000000-0000-0000-0000-00000000000d' order by id limit 1) as lia,
         (select id from public.notifications where user_id = '30000000-0000-0000-0000-000000000010' order by id limit 1) as eva;
grant select on t_nid to authenticated;
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-00000000000d');
select ok((select n from t_n where user_id = '30000000-0000-0000-0000-00000000000d') >= 3,
  '(l) a compradora tem várias notificações por ler');
select is(public.count_unread_notifications(), (select n from t_n where user_id = '30000000-0000-0000-0000-00000000000d'),
  '(l) count_unread_notifications conta as não lidas da própria');
select is(public.mark_notifications_read(array[(select eva from t_nid)]), 0,
  '(l) marcar uma notificação de outra pessoa não toca em nada');
select is(public.mark_notifications_read(array[(select lia from t_nid)]), 1, '(l) marcar uma pelo id marca 1');
select is(public.mark_notifications_read(array[(select lia from t_nid)]), 0, '(l) marcar outra vez a mesma não conta');
select is(public.count_unread_notifications(), (select n - 1 from t_n where user_id = '30000000-0000-0000-0000-00000000000d'),
  '(l) fica menos uma por ler');
select ok((select read_at is not null from public.list_my_notifications(null, null, 50) where id = (select lia from t_nid)),
  '(l) a notificação marcada tem read_at');
select is(public.mark_notifications_read('{}'), 0, '(l) uma lista vazia não marca nada');
select is(public.mark_notifications_read(null), (select n - 1 from t_n where user_id = '30000000-0000-0000-0000-00000000000d'),
  '(l) mark_notifications_read(null) marca as restantes e devolve quantas');
select is(public.count_unread_notifications(), 0, '(l) depois, count_unread_notifications dá 0');
select pg_temp.as_user('30000000-0000-0000-0000-000000000010');
select is(public.count_unread_notifications(), 9, '(l) as da vendedora continuam por ler');
select pg_temp.as_user(null);
select throws_ok($$ select public.mark_notifications_read(null) $$,
  'P0001', 'NOT_AUTHENTICATED', '(l) sem sessão, mark_notifications_read dá NOT_AUTHENTICATED');
reset role;
select is((select count(*)::int from public.notifications where user_id = '30000000-0000-0000-0000-000000000010'
             and read_at is null), 9, '(l) nenhuma notificação da vendedora foi marcada');

-- (l.9) Correções da revisão: cursor desc da loja, pedido sem itens e o
-- limite de ids em mark_notifications_read.
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000010');
select set_eq(
  $$ select id from public.list_store_orders('active', null, null, 2)
     union all
     select n.id from public.list_store_orders('active',
       (select created_at from public.list_store_orders('active', null, null, 2) offset 1 limit 1),
       (select id from public.list_store_orders('active', null, null, 2) offset 1 limit 1), 2) n $$,
  $$ select id from t_ord where name in ('l_counter', 'l_agreed', 'l_deliv') $$,
  '(l) o cursor de active (desc) percorre os 3 em 2 páginas, sem repetir');
select is((select count(*)::int from public.list_store_orders('active',
       (select created_at from public.list_store_orders('active', null, null, 2) offset 1 limit 1),
       (select id from public.list_store_orders('active', null, null, 2) offset 1 limit 1), 2)), 1,
  '(l) a segunda página de active tem só 1 pedido');
select throws_ok(
  $$ select public.mark_notifications_read(array(select gen_random_uuid() from generate_series(1, 201))) $$,
  'P0001', 'INVALID_INPUT', '(l) mais de 200 ids dá INVALID_INPUT');
select is(public.mark_notifications_read(array(select gen_random_uuid() from generate_series(1, 200))), 0,
  '(l) 200 ids são aceites');
reset role;
delete from public.order_items where order_id = pg_temp.o('l_agreed');
set local role authenticated;
select pg_temp.as_user('30000000-0000-0000-0000-000000000010');
select results_eq(
  $$ select first_item_name, first_item_quantity, item_count from public.list_store_orders('active')
      where id = pg_temp.o('l_agreed') $$,
  $$ values (null::text, null::integer, 0) $$,
  '(l) um pedido sem itens não desaparece da lista da loja');
reset role;

select * from finish();
rollback;
