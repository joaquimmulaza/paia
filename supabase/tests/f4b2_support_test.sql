-- Testes pgTAP de F4b2 · Gestão e suporte. Task 2: o esquema e o
-- cancelamento pela equipa (secções a e b). Task 3: as categorias (secção c).
-- Task 4: as leituras do suporte e os contactos com motivo (secção d).
-- A preparação é a do f4b1_moderation_test.sql; 4...09 é administradora.
-- Corre com `npm run db:test`, só contra a base local; termina em rollback.
begin;

create extension if not exists pgtap with schema extensions;

select plan(92);

delete from public.admin_access_log;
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

-- Preparação (como postgres): a do f4b1.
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


-- Pedidos (ids 4c…): c1 por aceitar (Carla, loja 01) com 2 «Bolo»; c2 aceite
-- (Dina, loja 01); c3 pronto (Carla, loja 02); c4 entregue (Carla, loja 01);
-- c5 por aceitar (Carla, loja 05 da 4...05).
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000001', 'pending_seller');
insert into public.order_items (order_id, store_id, product_id, product_name, unit_price_kz, quantity)
values ('4c000000-0000-0000-0000-000000000001', '4b000000-0000-0000-0000-000000000001',
        '4a000000-0000-0000-0000-000000000001', 'Bolo', 1000, 2);
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000004',
                        '4b000000-0000-0000-0000-000000000001', 'accepted');
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000002', 'ready_for_handover');
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000001', 'delivered');
insert into public.admin_users (user_id) values ('40000000-0000-0000-0000-000000000009');
delete from public.notifications;

-- ===========================================================================
-- (a) Esquema
-- ===========================================================================
select has_table('public', 'admin_access_log', '(a) admin_access_log existe');
select is((select relrowsecurity from pg_class where oid = 'public.admin_access_log'::regclass), true, '(a) RLS ligada');
select is((select count(*)::integer from information_schema.role_table_grants
            where table_schema = 'public' and table_name = 'admin_access_log' and grantee in ('anon', 'authenticated')),
  0, '(a) nenhum grant a anon nem authenticated');
select throws_ok($$ update public.orders set status = 'cancelled', cancelled_at = now(), cancelled_by = 'admin'
                     where id = '4c000000-0000-0000-0000-000000000002' $$,
  '23514', null, '(a) cancelled_by admin exige o motivo');
select throws_ok($$ insert into public.delivery_proposals (order_id, by_role, mode) values ('4c000000-0000-0000-0000-000000000001', 'admin', 'arrange') $$,
  '23514', null, '(a) uma proposta nunca é da equipa');

-- ===========================================================================
-- (b) Cancelar pela equipa
-- ===========================================================================
select pg_temp.as_user('40000000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select public.admin_cancel_order('4c000000-0000-0000-0000-000000000001', 'Vendedor sem resposta', 'pending_seller') $$,
  'P0001', 'NOT_ALLOWED', '(b) só administradores');
reset role;
set local role anon;
select throws_ok($$ select public.admin_cancel_order('4c000000-0000-0000-0000-000000000001', 'Vendedor sem resposta', 'pending_seller') $$,
  '42501', null, '(b) anon não pode chamar');
reset role;

select pg_temp.as_user('40000000-0000-0000-0000-000000000009');
set local role authenticated;
select throws_ok($$ select public.admin_cancel_order('4c000000-0000-0000-0000-000000000001', null, 'pending_seller') $$,
  'P0001', 'REASON_REQUIRED', '(b) sem motivo');
select throws_ok($$ select public.admin_cancel_order('4c000000-0000-0000-0000-000000000001', '  abc ', 'pending_seller') $$,
  'P0001', 'REASON_REQUIRED', '(b) motivo com menos de 5 caracteres');
select throws_ok($$ select public.admin_cancel_order('4c000000-0000-0000-0000-000000000001', 'Vendedor sem resposta', 'accepted') $$,
  'P0001', 'ALREADY_DECIDED', '(b) o estado mudou entretanto');
select throws_ok($$ select public.admin_cancel_order('4c000000-0000-0000-0000-0000000000ff', 'Vendedor sem resposta', 'pending_seller') $$,
  'P0001', 'NOT_FOUND', '(b) pedido inexistente');
select throws_ok($$ select public.admin_cancel_order('4c000000-0000-0000-0000-000000000004', 'Vendedor sem resposta', 'delivered') $$,
  'P0001', 'INVALID_TRANSITION', '(b) um pedido entregue não se cancela');
select lives_ok($$ select public.admin_cancel_order('4c000000-0000-0000-0000-000000000001', '  Vendedor sem resposta  ', 'pending_seller') $$,
  '(b) cancela um pedido por aceitar');
select lives_ok($$ select public.admin_cancel_order('4c000000-0000-0000-0000-000000000002', 'O comprador pediu', 'accepted') $$,
  '(b) cancela um pedido aceite');
select lives_ok($$ select public.admin_cancel_order('4c000000-0000-0000-0000-000000000003', 'Loja fechou hoje', 'ready_for_handover') $$,
  '(b) cancela um pedido pronto');
select throws_ok($$ select public.admin_cancel_order('4c000000-0000-0000-0000-000000000001', 'Outra vez', 'cancelled') $$,
  'P0001', 'INVALID_TRANSITION', '(b) um pedido cancelado não se cancela outra vez');
reset role;

select is((select (status, cancelled_by, cancel_reason_text, cancel_reason_code)::text from public.orders
            where id = '4c000000-0000-0000-0000-000000000001'),
  '(cancelled,admin,"Vendedor sem resposta",)', '(b) cancelado pela equipa, com o motivo normalizado');
select is((select stock from public.products where id = '4a000000-0000-0000-0000-000000000001'), 7, '(b) o stock volta (5 + 2)');
select is((select (actor_role, actor_id, type)::text from public.order_events
            where order_id = '4c000000-0000-0000-0000-000000000001' and type = 'cancelled'),
  '(admin,40000000-0000-0000-0000-000000000009,cancelled)', '(b) o evento é da equipa');
select is((select array_agg(user_id::text order by user_id) from public.notifications
            where order_id = '4c000000-0000-0000-0000-000000000001' and type = 'order_cancelled'),
  array['40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003'],
  '(b) o comprador e o dono são avisados');
select is((select count(*)::integer from public.notifications where type = 'order_cancelled'), 6,
  '(b) dois avisos por pedido cancelado');

-- O administrador não decide sobre a sua loja nem sobre os seus pedidos.
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000005', 'pending_seller');
update public.stores set status = 'approved' where id = '4b000000-0000-0000-0000-000000000005';
insert into public.admin_users (user_id) values ('40000000-0000-0000-0000-000000000005'), ('40000000-0000-0000-0000-000000000003');
select pg_temp.as_user('40000000-0000-0000-0000-000000000005');
set local role authenticated;
select throws_ok($$ select public.admin_cancel_order('4c000000-0000-0000-0000-000000000006', 'A minha loja', 'pending_seller') $$,
  'P0001', 'NOT_ALLOWED', '(b) o dono da loja não cancela pela equipa');
reset role;
select pg_temp.as_user('40000000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select public.admin_cancel_order('4c000000-0000-0000-0000-000000000006', 'O meu pedido', 'pending_seller') $$,
  'P0001', 'NOT_ALLOWED', '(b) o comprador não cancela pela equipa');
reset role;
delete from public.admin_users
 where user_id in ('40000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000003');

-- O comprador e o vendedor continuam a não poder cancelar como equipa.
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000007', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000001', 'pending_seller');
select pg_temp.as_user('40000000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ select public.cancel_order_as_seller('4c000000-0000-0000-0000-000000000007', 'buyer_no_show') $$,
  'P0001', 'INVALID_TRANSITION', '(b) o vendedor continua sem cancelar um pedido por aceitar');
reset role;
select has_function('public', 'admin_cancel_order', array['uuid', 'text', 'order_status'], '(b) a função existe');
select is((select has_function_privilege('anon', 'public.admin_cancel_order(uuid, text, public.order_status)', 'execute')),
  false, '(b) anon sem EXECUTE');
select is((select prosecdef from pg_proc where oid = 'public.admin_cancel_order(uuid, text, public.order_status)'::regprocedure),
  true, '(b) SECURITY DEFINER');
select is((select proconfig from pg_proc where oid = 'public.admin_cancel_order(uuid, text, public.order_status)'::regprocedure),
  array['search_path=""'], '(b) search_path vazio');

-- ===========================================================================
-- (c) Categorias (Task 3). As 8 da migração do F1; os 3 produtos e as 3
-- lojas da preparação são de «Doces».
-- ===========================================================================
create temp table cat_ids (k text primary key, id uuid);
grant select, insert on cat_ids to authenticated;
insert into cat_ids select slug, id from public.categories;

select pg_temp.as_user('40000000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select * from public.admin_list_categories() $$, 'P0001', 'NOT_ALLOWED', '(c) lista: só administradores');
select throws_ok($$ select public.admin_save_category(null, 'Livros') $$, 'P0001', 'NOT_ALLOWED', '(c) guardar: só administradores');
select throws_ok($$ select public.admin_set_category_visible((select id from cat_ids where k = 'doces'), false) $$,
  'P0001', 'NOT_ALLOWED', '(c) esconder: só administradores');
select throws_ok($$ select public.admin_reorder_categories(array[]::uuid[]) $$, 'P0001', 'NOT_ALLOWED', '(c) ordenar: só administradores');
reset role;

select pg_temp.as_user('40000000-0000-0000-0000-000000000009');
set local role authenticated;
select is((select count(*)::integer from public.admin_list_categories()), 8, '(c) todas as categorias');
select is((select (products_count, stores_count, is_visible)::text from public.admin_list_categories() where slug = 'doces'),
  '(3,3,t)', '(c) produtos e lojas de cada categoria');
select throws_ok($$ select public.admin_save_category(null, 'doces') $$, 'P0001', 'NAME_TAKEN', '(c) nome repetido sem contar maiúsculas');
select throws_ok($$ select public.admin_save_category(null, '   ') $$, 'P0001', 'NAME_REQUIRED', '(c) nome vazio');
select throws_ok($$ select public.admin_save_category(null, repeat('a', 41)) $$, 'P0001', 'INVALID_TEXT', '(c) nome com mais de 40');
insert into cat_ids values ('livros', public.admin_save_category(null, '  Livros e   cadernos '));
insert into cat_ids values ('doces2', public.admin_save_category(null, 'Doces!'));
select throws_ok($$ select public.admin_save_category(gen_random_uuid(), 'Outra') $$, 'P0001', 'NOT_FOUND', '(c) categoria inexistente');
select throws_ok($$ select public.admin_save_category((select id from cat_ids where k = 'doces'), 'Salgados') $$,
  'P0001', 'NAME_TAKEN', '(c) mudar para um nome que já existe');
select lives_ok($$ select public.admin_save_category((select id from cat_ids where k = 'doces'), 'Doces e bolos') $$,
  '(c) mudar o nome');
select lives_ok($$ select public.admin_set_category_visible((select id from cat_ids where k = 'doces'), false) $$,
  '(c) esconder');
select throws_ok($$ select public.admin_set_category_visible(gen_random_uuid(), false) $$, 'P0001', 'NOT_FOUND', '(c) esconder: inexistente');
select throws_ok($$ select public.admin_reorder_categories((select array_agg(id) from cat_ids where k <> 'livros')) $$,
  'P0001', 'INVALID_INPUT', '(c) ordenar: falta uma');
select throws_ok($$ select public.admin_reorder_categories((select array_agg(id) from cat_ids) || (select id from cat_ids where k = 'doces')) $$,
  'P0001', 'INVALID_INPUT', '(c) ordenar: repetida');
select throws_ok($$ select public.admin_reorder_categories((select array_agg(id) from cat_ids) || gen_random_uuid()) $$,
  'P0001', 'INVALID_INPUT', '(c) ordenar: uma a mais');
select lives_ok($$ select public.admin_reorder_categories((select array_agg(id order by k desc) from cat_ids)) $$,
  '(c) ordenar: a lista completa');
reset role;

select is((select (name, slug, is_visible)::text from public.categories where id = (select id from cat_ids where k = 'livros')),
  '("Livros e cadernos",livros-e-cadernos,t)', '(c) nova: nome normalizado, slug do nome, visível');
select is((select slug from public.categories where id = (select id from cat_ids where k = 'doces2')), 'doces-2',
  '(c) slug ocupado: sufixo');
select is((select (name, slug)::text from public.categories where id = (select id from cat_ids where k = 'doces')),
  '("Doces e bolos",doces)', '(c) mudar o nome mantém o slug');
select is((select array_agg(position order by k desc) from cat_ids join public.categories c using (id)),
  array[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], '(c) a ordem gravada');
set local role anon;
select is((select count(*)::integer from public.categories where slug = 'doces'), 0, '(c) escondida: sai do catálogo');
select is(public.is_listed_product('4a000000-0000-0000-0000-000000000003'), true, '(c) os produtos dela continuam visíveis');
reset role;

-- ===========================================================================
-- (d) Leituras do suporte e contactos com motivo (Task 4).
-- ===========================================================================
update public.orders set code = 'AB2CD3' where id = '4c000000-0000-0000-0000-000000000001';
update public.profiles set full_name = 'Carla Teixeira' where id = '40000000-0000-0000-0000-000000000003';
update public.profiles set full_name = 'Ana Duarte' where id = '40000000-0000-0000-0000-000000000001';
create temp table c7 as select code::text as code from public.orders where id = '4c000000-0000-0000-0000-000000000007';
grant select on c7 to authenticated;

select pg_temp.as_user('40000000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select * from public.admin_search_orders('AB') $$, 'P0001', 'NOT_ALLOWED', '(d) pedidos: só administradores');
select throws_ok($$ select public.admin_get_order('AB2CD3') $$, 'P0001', 'NOT_ALLOWED', '(d) pedido: só administradores');
select throws_ok($$ select * from public.admin_list_user_orders('40000000-0000-0000-0000-000000000001') $$,
  'P0001', 'NOT_ALLOWED', '(d) pedidos de uma pessoa: só administradores');
select throws_ok($$ select * from public.admin_search_users('ana') $$, 'P0001', 'NOT_ALLOWED', '(d) pessoas: só administradores');
select throws_ok($$ select public.admin_get_user_contacts('40000000-0000-0000-0000-000000000001', 'Preciso de falar') $$,
  'P0001', 'NOT_ALLOWED', '(d) contactos: só administradores');
select throws_ok($$ select * from public.admin_list_user_access('40000000-0000-0000-0000-000000000001') $$,
  'P0001', 'NOT_ALLOWED', '(d) acessos: só administradores');
select throws_ok($$ select * from public.admin_access_log $$, '42501', null, '(d) o registo não se lê diretamente');
select is((select order_cancelled_by::text from public.list_my_notifications()
            where order_id = '4c000000-0000-0000-0000-000000000001' limit 1), 'admin',
  '(d) a notificação diz quem cancelou');
reset role;

select pg_temp.as_user('40000000-0000-0000-0000-000000000009');
set local role authenticated;
select is((select array_agg(code) from public.admin_search_orders('#ab')), array['AB2CD3'], '(d) pesquisa com # e minúsculas');
select is((select (code, buyer_name, store_name, status)::text from public.admin_search_orders(' AB ')),
  '(AB2CD3,"Carla T.","Doces da Ana",cancelled)', '(d) pesquisa com espaços; nome curto e loja');
select is((select count(*)::integer from public.admin_search_orders('a!')), 0, '(d) pesquisa inválida: nada');
select throws_ok($$ select public.admin_get_order('ZZZZZZ') $$, 'P0001', 'NOT_FOUND', '(d) pedido inexistente');
select is((public.admin_get_order((select code from c7)) ->> 'can_cancel')::boolean, true, '(d) por aceitar: pode cancelar');
select is((public.admin_get_order((select code from c7)) ->> 'buyer_id'), '40000000-0000-0000-0000-000000000003',
  '(d) o pedido liga ao comprador');
select is((public.admin_get_order((select code from c7)) ->> 'owner_id'), '40000000-0000-0000-0000-000000000001',
  '(d) e ao dono da loja');
select is((public.admin_get_order('AB2CD3') ->> 'can_cancel')::boolean, false, '(d) cancelado: não pode cancelar');
select is((select e ->> 'actor_role' from jsonb_array_elements(public.admin_get_order('AB2CD3') -> 'events') e
            where e ->> 'type' = 'cancelled'), 'admin', '(d) o histórico mostra a equipa');
select is((public.admin_get_order((select code from c7)) ?| array['phone', 'email']), false, '(d) o pedido não traz contactos');
select is((select array_agg(role order by code) from public.admin_list_user_orders('40000000-0000-0000-0000-000000000001')),
  array['sold', 'sold', 'sold', 'sold'], '(d) os pedidos da loja da pessoa');
select is((select count(*)::integer from public.admin_list_user_orders('40000000-0000-0000-0000-000000000003') where role = 'bought'),
  5, '(d) os pedidos que a pessoa fez');
select throws_ok($$ select * from public.admin_search_users('c') $$, 'P0001', 'INVALID_FILTER', '(d) pessoas: pelo menos 2 letras');
select is((select (short_name, affiliation)::text from public.admin_search_users('carl')), '("Carla T.",student)',
  '(d) pessoas pelo nome, sem acentos nem maiúsculas');
select is((select (store_name, store_status, orders_count)::text from public.admin_search_users('ana du')),
  '("Doces da Ana",approved,0)', '(d) a loja e o número de pedidos');
select throws_ok($$ select public.admin_get_user_contacts('40000000-0000-0000-0000-000000000003', '  ') $$,
  'P0001', 'REASON_REQUIRED', '(d) contactos sem motivo');
select throws_ok($$ select public.admin_get_user_contacts('40000000-0000-0000-0000-000000000009', 'Ver os meus') $$,
  'P0001', 'NOT_ALLOWED', '(d) os próprios contactos não');
select throws_ok($$ select public.admin_get_user_contacts(gen_random_uuid(), 'Pessoa que não existe') $$,
  'P0001', 'NOT_FOUND', '(d) pessoa inexistente');
select is((select (j ->> 'full_name', j ->> 'email', j ->> 'phone', j -> 'academic' ->> 'course')::text
             from (select public.admin_get_user_contacts('40000000-0000-0000-0000-000000000003', ' Pedido   preso ') j) x),
  '("Carla Teixeira",f4.carla@exemplo.test,912345678,"Curso de exemplo")', '(d) os contactos com motivo');
select is((public.admin_get_user_contacts('40000000-0000-0000-0000-000000000004', 'Contactar a docente') -> 'academic'),
  'null'::jsonb, '(d) sem dados académicos fora dos estudantes');
select is((select count(*)::integer from public.admin_list_user_access('40000000-0000-0000-0000-000000000003')), 1,
  '(d) um acesso registado');
select lives_ok($$ select public.admin_get_user_contacts('40000000-0000-0000-0000-000000000003', 'Segunda vez') $$,
  '(d) cada chamada regista');
select is((select (admin_name, reason)::text from public.admin_list_user_access('40000000-0000-0000-0000-000000000003') limit 1),
  '("Pessoa T.","Segunda vez")', '(d) quem, porquê, o mais recente primeiro');
reset role;
select is((select count(*)::integer from public.admin_access_log where user_id = '40000000-0000-0000-0000-000000000003'
             and admin_id = '40000000-0000-0000-0000-000000000009'), 2, '(d) duas linhas no registo');
select is((select reason from public.admin_access_log order by id limit 1), 'Pedido preso', '(d) o motivo normalizado');
select is((select count(*)::integer from information_schema.parameters p
             join information_schema.routines r on r.specific_name = p.specific_name
            where r.routine_schema = 'public'
              and r.routine_name in ('admin_search_orders', 'admin_list_user_orders', 'admin_search_users', 'admin_list_user_access')
              and p.parameter_mode = 'OUT' and p.parameter_name in ('phone', 'email', 'full_name')), 0,
  '(d) as listas não devolvem contactos');

-- Uma pessoa pelo id (para abrir a partir de um pedido), sem contactos.
select pg_temp.as_user('40000000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select * from public.admin_get_user('40000000-0000-0000-0000-000000000001') $$,
  'P0001', 'NOT_ALLOWED', '(d) uma pessoa: só administradores');
reset role;
select pg_temp.as_user('40000000-0000-0000-0000-000000000009');
set local role authenticated;
select is((select (short_name, affiliation, store_name, store_status, orders_count)::text
             from public.admin_get_user('40000000-0000-0000-0000-000000000001')),
  '("Ana D.",student,"Doces da Ana",approved,0)', '(d) uma pessoa pelo id');
select throws_ok($$ select * from public.admin_get_user(gen_random_uuid()) $$, 'P0001', 'NOT_FOUND', '(d) pessoa inexistente pelo id');
reset role;

-- Revisão final: o sufixo do slug nunca deixa um «-» duplo; «# código» com espaço encontra.
select pg_temp.as_user('40000000-0000-0000-0000-000000000009');
set local role authenticated;
select lives_ok($$ select public.admin_save_category(null, repeat('a', 37) || ' bb') $$, '(e) nome que enche o slug');
insert into cat_ids values ('longa2', public.admin_save_category(null, repeat('a', 37) || '-bb'));
select is((select slug from public.categories where id = (select id from cat_ids where k = 'longa2')),
  repeat('a', 37) || '-2', '(e) o sufixo não deixa um hífen no fim do corte');
select is((select array_agg(code) from public.admin_search_orders('# ab2cd3')), array['AB2CD3'],
  '(e) pesquisa com # e espaço');
reset role;

select * from finish();
rollback;
