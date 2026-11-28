-- Testes pgTAP de F3 · Pedidos. Tarefa 2: o esquema dos pedidos (tipos,
-- tabelas, CHECKs das invariantes), o carrinho por RPC, as RLS e os grants
-- das tabelas novas, o Realtime das notificações e a proteção dos produtos
-- com pedidos. As tarefas seguintes acrescentam secções a este ficheiro.
-- Corre com `npm run db:test` (supabase test db), só contra a base local.
-- Tudo corre numa transação que termina em rollback: nada fica gravado.
-- O estado é preparado como postgres; cada bloco troca de papel com
-- `set local role` e volta com `reset role`.
begin;

create extension if not exists pgtap with schema extensions;

select plan(111);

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

select * from finish();
rollback;
