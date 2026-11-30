-- Testes pgTAP de F3 · Pedidos. Tarefa 2: o esquema dos pedidos (tipos,
-- tabelas, CHECKs das invariantes), o carrinho por RPC, as RLS e os grants
-- das tabelas novas, o Realtime das notificações e a proteção dos produtos
-- com pedidos. Tarefa 3: o checkout (secção j). As tarefas seguintes
-- acrescentam secções a este ficheiro.
-- Corre com `npm run db:test` (supabase test db), só contra a base local.
-- Tudo corre numa transação que termina em rollback: nada fica gravado.
-- O estado é preparado como postgres; cada bloco troca de papel com
-- `set local role` e volta com `reset role`.
begin;

create extension if not exists pgtap with schema extensions;

select plan(185);

-- Os testes não dependem do seed: dentro desta transação apagam-se as
-- linhas que o seed criou (o rollback final repõe-nas). As FKs para
-- stores e products são restrict.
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

select * from finish();
rollback;
