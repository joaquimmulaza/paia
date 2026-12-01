-- Testes pgTAP de F4a · Avaliações e denúncias. Task 2: o esquema (tipos,
-- reviews, reports, CHECKs, índices únicos, RLS e grants, produto
-- denunciado). Task 3: as avaliações por RPC (secção b). Task 4: as
-- denúncias por RPC (secção c).
-- Corre com `npm run db:test` (supabase test db), só contra a base local.
-- Tudo corre numa transação que termina em rollback: nada fica gravado.
begin;

create extension if not exists pgtap with schema extensions;

select plan(122);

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

-- ===========================================================================
-- (a) Esquema
-- ===========================================================================
select has_type('public', 'report_reason', '(a) tipo report_reason');
select enum_has_labels('public', 'report_reason', array[
  'expired', 'forbidden_product', 'misleading', 'personal_contacts', 'forbidden_products', 'offensive', 'scam',
  'not_received', 'different_item', 'quality', 'seller_behaviour', 'no_show', 'personal_data', 'off_topic', 'other'],
  '(a) motivos das denúncias');
select enum_has_labels('public', 'report_status', array['open', 'resolved'], '(a) estados das denúncias');
select ok('review_received' = any (enum_range(null::public.notification_type)::text[]),
  '(a) notification_type tem review_received');
select has_table('public', 'reviews', '(a) tabela reviews');
select has_table('public', 'reports', '(a) tabela reports');
select ok((select relrowsecurity from pg_class where oid = 'public.reviews'::regclass), '(a) reviews tem RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.reports'::regclass), '(a) reports tem RLS');

-- reviews: invariantes.
select lives_ok($$
  insert into public.reviews (id, order_id, store_id, buyer_id, rating, comment)
  values ('4d000000-0000-0000-0000-000000000001', '4c000000-0000-0000-0000-000000000001',
          '4b000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003', 4, 'Bom bolo')
$$, '(a) avaliação válida grava');
select throws_ok($$
  insert into public.reviews (order_id, store_id, buyer_id, rating)
  values ('4c000000-0000-0000-0000-000000000001', '4b000000-0000-0000-0000-000000000001',
          '40000000-0000-0000-0000-000000000003', 5)
$$, '23505', null, '(a) uma avaliação por pedido');
select throws_ok($$
  insert into public.reviews (order_id, store_id, buyer_id, rating)
  values ('4c000000-0000-0000-0000-000000000002', '4b000000-0000-0000-0000-000000000001',
          '40000000-0000-0000-0000-000000000004', 0)
$$, '23514', null, '(a) nota 0 recusada');
select throws_ok($$
  insert into public.reviews (order_id, store_id, buyer_id, rating)
  values ('4c000000-0000-0000-0000-000000000002', '4b000000-0000-0000-0000-000000000001',
          '40000000-0000-0000-0000-000000000004', 6)
$$, '23514', null, '(a) nota 6 recusada');
select throws_ok($$
  insert into public.reviews (order_id, store_id, buyer_id, rating, comment)
  values ('4c000000-0000-0000-0000-000000000002', '4b000000-0000-0000-0000-000000000001',
          '40000000-0000-0000-0000-000000000004', 3, repeat('a', 501))
$$, '23514', null, '(a) comentário com 501 caracteres recusado');
select throws_ok($$
  insert into public.reviews (order_id, store_id, buyer_id, rating)
  values ('4c000000-0000-0000-0000-000000000002', '4b000000-0000-0000-0000-000000000002',
          '40000000-0000-0000-0000-000000000004', 3)
$$, '23503', null, '(a) a loja da avaliação é a do pedido');
select throws_ok($$
  insert into public.reviews (order_id, store_id, buyer_id, rating)
  values ('4c000000-0000-0000-0000-000000000002', '4b000000-0000-0000-0000-000000000001',
          '40000000-0000-0000-0000-000000000003', 3)
$$, '23503', null, '(a) quem avalia é o comprador do pedido');
select throws_ok($$
  update public.reviews set moderation_status = 'hidden' where id = '4d000000-0000-0000-0000-000000000001'
$$, '23514', null, '(a) avaliação oculta precisa de motivo');
select is((select comment from public.reviews where id = '4d000000-0000-0000-0000-000000000001'), 'Bom bolo',
  '(a) comentário gravado');
select lives_ok($$
  insert into public.reviews (order_id, store_id, buyer_id, rating, comment)
  values ('4c000000-0000-0000-0000-000000000002', '4b000000-0000-0000-0000-000000000001',
          '40000000-0000-0000-0000-000000000004', 5, E'  \n ')
$$, '(a) comentário só com espaços grava');
select is((select comment from public.reviews where order_id = '4c000000-0000-0000-0000-000000000002'), null,
  '(a) comentário só com espaços fica nulo');

-- reports: invariantes.
select throws_ok($$
  insert into public.reports (reporter_id, reason)
  values ('40000000-0000-0000-0000-000000000003', 'offensive')
$$, '23514', null, '(a) denúncia sem alvo recusada');
select throws_ok($$
  insert into public.reports (reporter_id, product_id, store_id, reason)
  values ('40000000-0000-0000-0000-000000000003', '4a000000-0000-0000-0000-000000000001',
          '4b000000-0000-0000-0000-000000000001', 'other')
$$, '23514', null, '(a) denúncia com dois alvos recusada');
select throws_ok($$
  insert into public.reports (reporter_id, product_id, order_id, reason)
  values ('40000000-0000-0000-0000-000000000003', '4a000000-0000-0000-0000-000000000001',
          '4c000000-0000-0000-0000-000000000001', 'expired')
$$, '23514', null, '(a) produto não leva pedido');
select throws_ok($$
  insert into public.reports (reporter_id, reported_user_id, reason)
  values ('40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003', 'no_show')
$$, '23514', null, '(a) utilizador só com pedido');
select throws_ok($$
  insert into public.reports (reporter_id, product_id, reason)
  values ('40000000-0000-0000-0000-000000000003', '4a000000-0000-0000-0000-000000000001', 'no_show')
$$, '23514', null, '(a) motivo de outro alvo recusado');
select throws_ok($$
  insert into public.reports (reporter_id, store_id, reason)
  values ('40000000-0000-0000-0000-000000000003', '4b000000-0000-0000-0000-000000000001', 'not_received')
$$, '23514', null, '(a) motivo de pedido numa loja sem pedido recusado');
select throws_ok($$
  insert into public.reports (reporter_id, product_id, reason)
  values ('40000000-0000-0000-0000-000000000003', '4a000000-0000-0000-0000-000000000001', 'other')
$$, '23514', null, '(a) «Outro» sem descrição recusado');
select throws_ok($$
  insert into public.reports (reporter_id, product_id, reason, description)
  values ('40000000-0000-0000-0000-000000000003', '4a000000-0000-0000-0000-000000000001', 'other', repeat('a', 501))
$$, '23514', null, '(a) descrição com 501 caracteres recusada');
select lives_ok($$
  insert into public.reports (id, reporter_id, product_id, reason)
  values ('4e000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003',
          '4a000000-0000-0000-0000-000000000001', 'expired')
$$, '(a) denúncia de produto grava');
select throws_ok($$
  insert into public.reports (reporter_id, product_id, reason)
  values ('40000000-0000-0000-0000-000000000003', '4a000000-0000-0000-0000-000000000001', 'misleading')
$$, '23505', null, '(a) segunda denúncia aberta sobre o mesmo produto recusada');
select lives_ok($$
  insert into public.reports (reporter_id, store_id, reason)
  values ('40000000-0000-0000-0000-000000000003', '4b000000-0000-0000-0000-000000000001', 'scam');
  insert into public.reports (reporter_id, store_id, order_id, reason)
  values ('40000000-0000-0000-0000-000000000003', '4b000000-0000-0000-0000-000000000001',
          '4c000000-0000-0000-0000-000000000001', 'quality')
$$, '(a) a mesma loja com e sem pedido coexistem');
select throws_ok($$
  insert into public.reports (reporter_id, store_id, reason)
  values ('40000000-0000-0000-0000-000000000003', '4b000000-0000-0000-0000-000000000001', 'offensive')
$$, '23505', null, '(a) segunda denúncia aberta da loja sem pedido recusada');
select throws_ok($$
  insert into public.reports (reporter_id, store_id, order_id, reason, description)
  values ('40000000-0000-0000-0000-000000000003', '4b000000-0000-0000-0000-000000000001',
          '4c000000-0000-0000-0000-000000000001', 'other', 'De novo')
$$, '23505', null, '(a) segunda denúncia aberta do mesmo pedido recusada');
select lives_ok($$
  insert into public.reports (reporter_id, reported_user_id, order_id, reason)
  values ('40000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000003',
          '4c000000-0000-0000-0000-000000000001', 'no_show');
  insert into public.reports (reporter_id, review_id, reason)
  values ('40000000-0000-0000-0000-000000000001', '4d000000-0000-0000-0000-000000000001', 'off_topic')
$$, '(a) denúncias de utilizador com pedido e de avaliação gravam');
select throws_ok($$
  update public.reports set status = 'resolved' where id = '4e000000-0000-0000-0000-000000000001'
$$, '23514', null, '(a) resolvida precisa de quem e quando');
select lives_ok($$
  update public.reports set status = 'resolved', resolved_by = '40000000-0000-0000-0000-000000000009',
         resolved_at = now(), resolution = 'Sem ação', resolution_code = 'no_action'
   where id = '4e000000-0000-0000-0000-000000000001';
  insert into public.reports (reporter_id, product_id, reason)
  values ('40000000-0000-0000-0000-000000000003', '4a000000-0000-0000-0000-000000000001', 'misleading')
$$, '(a) depois de resolvida, nova denúncia do mesmo produto grava');

-- Um produto com denúncias não se apaga (o mesmo aviso de um produto com
-- pedidos, para não revelar a denúncia ao vendedor).
select throws_ok($$
  delete from public.products where id = '4a000000-0000-0000-0000-000000000001'
$$, 'P0001', 'PRODUCT_HAS_ORDERS', '(a) produto denunciado não se apaga');

-- Acesso direto: nada para anon nem authenticated.
select pg_temp.as_user('40000000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select * from public.reviews $$, '42501', null, '(a) authenticated não lê reviews');
select throws_ok($$ select * from public.reports $$, '42501', null, '(a) authenticated não lê reports');
select throws_ok($$
  insert into public.reports (reporter_id, product_id, reason)
  values ('40000000-0000-0000-0000-000000000003', '4a000000-0000-0000-0000-000000000003', 'expired')
$$, '42501', null, '(a) authenticated não escreve reports');
select throws_ok($$
  insert into public.reviews (order_id, store_id, buyer_id, rating)
  values ('4c000000-0000-0000-0000-000000000003', '4b000000-0000-0000-0000-000000000001',
          '40000000-0000-0000-0000-000000000003', 5)
$$, '42501', null, '(a) authenticated não escreve reviews');
select throws_ok($$ update public.reviews set rating = 1 $$, '42501', null, '(a) authenticated não muda reviews');
select throws_ok($$ delete from public.reports $$, '42501', null, '(a) authenticated não apaga reports');
reset role;
set local role anon;
select throws_ok($$ select * from public.reviews $$, '42501', null, '(a) anon não lê reviews');
select throws_ok($$ select * from public.reports $$, '42501', null, '(a) anon não lê reports');
reset role;

-- ===========================================================================
-- (b) Avaliações por RPC (Task 3). Loja 02 («Bolos do Bruno»).
--   c4 concluído (Carla), c5 concluído (Dina), c6 concluído há 30 dias e 1
--   minuto (Carla), c7 concluído há 29 dias e 23 horas (Carla), c8 entregue
--   (Carla), c9 concluído na loja suspensa 05 (Carla), c10 aceite (Carla),
--   c11 cancelado há 1 hora (Carla).
-- ===========================================================================
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000002', 'completed');
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000005', '40000000-0000-0000-0000-000000000004',
                        '4b000000-0000-0000-0000-000000000002', 'completed');
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000006', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000002', 'completed', interval '30 days 1 minute');
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000007', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000002', 'completed', interval '29 days 23 hours');
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000008', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000002', 'delivered');
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000009', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000005', 'completed');
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000010', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000002', 'accepted');
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000011', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000002', 'cancelled');

set local role anon;
select throws_ok($$ select * from public.create_review('4c000000-0000-0000-0000-000000000004', 4, null) $$,
  '42501', null, '(b) anon não executa create_review');
reset role;

select pg_temp.as_user('40000000-0000-0000-0000-000000000003');
set local role authenticated;
select is((select rating::integer from public.create_review('4c000000-0000-0000-0000-000000000004', 4, E'  Bom\n bolo ')),
  4, '(b) o comprador avalia o pedido concluído');
reset role;
select is((select comment from public.reviews where order_id = '4c000000-0000-0000-0000-000000000004'), E'Bom\nbolo',
  '(b) comentário normalizado');
select is((select (rating_avg, rating_count)::text from public.stores where id = '4b000000-0000-0000-0000-000000000002'),
  '(4.0,1)', '(b) média recalculada (1 avaliação)');
select is((select count(*)::integer from public.notifications
            where user_id = '40000000-0000-0000-0000-000000000002' and type = 'review_received'
              and order_id = '4c000000-0000-0000-0000-000000000004'),
  1, '(b) o dono da loja recebe review_received com o pedido');

select pg_temp.as_user('40000000-0000-0000-0000-000000000004');
set local role authenticated;
select lives_ok($$ select * from public.create_review('4c000000-0000-0000-0000-000000000005', 5, '   ') $$,
  '(b) avaliação sem comentário (só espaços)');
reset role;
select is((select comment from public.reviews where order_id = '4c000000-0000-0000-0000-000000000005'), null,
  '(b) comentário só com espaços fica nulo');
select is((select (rating_avg, rating_count)::text from public.stores where id = '4b000000-0000-0000-0000-000000000002'),
  '(4.5,2)', '(b) média com a avaliação sem comentário');

select pg_temp.as_user('40000000-0000-0000-0000-000000000003');
set local role authenticated;
select throws_ok($$ select * from public.create_review('4c000000-0000-0000-0000-000000000004', 5, null) $$,
  'P0001', 'ALREADY_REVIEWED', '(b) segunda avaliação do mesmo pedido');
select throws_ok($$ select * from public.create_review('4c000000-0000-0000-0000-000000000005', 5, null) $$,
  'P0001', 'NOT_FOUND', '(b) pedido de outra pessoa');
select throws_ok($$ select * from public.create_review('4c000000-0000-0000-0000-0000000000ff', 5, null) $$,
  'P0001', 'NOT_FOUND', '(b) pedido inexistente');
select throws_ok($$ select * from public.create_review('4c000000-0000-0000-0000-000000000008', 5, null) $$,
  'P0001', 'NOT_ALLOWED', '(b) pedido entregue mas não concluído');
select throws_ok($$ select * from public.create_review('4c000000-0000-0000-0000-000000000006', 5, null) $$,
  'P0001', 'REVIEW_WINDOW_CLOSED', '(b) concluído há mais de 30 dias');
select throws_ok($$ select * from public.create_review('4c000000-0000-0000-0000-000000000007', 0, null) $$,
  'P0001', 'INVALID_RATING', '(b) nota 0');
select throws_ok($$ select * from public.create_review('4c000000-0000-0000-0000-000000000007', 6, null) $$,
  'P0001', 'INVALID_RATING', '(b) nota 6');
select throws_ok($$ select * from public.create_review('4c000000-0000-0000-0000-000000000007', null, null) $$,
  'P0001', 'INVALID_RATING', '(b) nota nula');
select throws_ok($$ select * from public.create_review('4c000000-0000-0000-0000-000000000007', 3, repeat('a', 501)) $$,
  'P0001', 'INVALID_TEXT', '(b) comentário com 501 caracteres');
select lives_ok($$ select * from public.create_review('4c000000-0000-0000-0000-000000000007', 2, 'Demorou') $$,
  '(b) concluído há 29 dias e 23 horas ainda avalia');
select lives_ok($$ select * from public.create_review('4c000000-0000-0000-0000-000000000009', 3, 'Loja parada') $$,
  '(b) avalia um pedido de uma loja suspensa');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '', true);
select throws_ok($$ select * from public.create_review('4c000000-0000-0000-0000-000000000007', 3, null) $$,
  'P0001', 'NOT_AUTHENTICATED', '(b) sem sessão');
reset role;

-- Lista pública: só visíveis com comentário, da mais recente; sem dados de
-- quem avaliou; is_mine só para o autor.
update public.reviews set created_at = now() - interval '1 day' where order_id = '4c000000-0000-0000-0000-000000000004';
set local role anon;
select is((select array_agg(comment order by created_at desc) from public.list_store_reviews('bolos-do-bruno')),
  array['Demorou', E'Bom\nbolo'], '(b) anon lê as avaliações com comentário, da mais recente');
select is((select bool_or(is_mine) from public.list_store_reviews('bolos-do-bruno')), false,
  '(b) anon nunca vê is_mine');
select throws_ok($$ select * from public.list_store_reviews('loja-parada') $$,
  'P0001', 'NOT_FOUND', '(b) loja suspensa não lista avaliações');
select throws_ok($$ select * from public.list_store_reviews('nao-existe') $$,
  'P0001', 'NOT_FOUND', '(b) loja inexistente');
select throws_ok($$ select * from public.list_store_reviews('bolos-do-bruno', now(), null) $$,
  'P0001', 'INVALID_CURSOR', '(b) cursor incompleto');
select is((select count(*)::integer from public.list_store_reviews('bolos-do-bruno', null, null, 1)), 1,
  '(b) limite 1');
select is((select count(*)::integer from public.list_store_reviews('bolos-do-bruno', null, null, 0)), 1,
  '(b) limite 0 vira 1');
reset role;
select is((select count(*)::integer from public.list_store_reviews(
             'bolos-do-bruno',
             (select created_at from public.reviews where order_id = '4c000000-0000-0000-0000-000000000007'),
             (select id from public.reviews where order_id = '4c000000-0000-0000-0000-000000000007'))),
  1, '(b) a página seguinte começa depois do cursor (como postgres)');
select columns_are('public', 'reviews', array[
  'id', 'order_id', 'store_id', 'buyer_id', 'rating', 'comment', 'moderation_status', 'moderation_reason', 'created_at'],
  '(b) colunas de reviews');
select is((select array_agg(p.parameter_name::text order by p.ordinal_position)
             from information_schema.parameters p
             join information_schema.routines r on r.specific_name = p.specific_name
            where r.routine_schema = 'public' and r.routine_name = 'list_store_reviews' and p.parameter_mode = 'OUT'),
  array['id', 'rating', 'comment', 'created_at', 'is_mine'], '(b) a lista não devolve quem avaliou');
select pg_temp.as_user('40000000-0000-0000-0000-000000000003');
set local role authenticated;
select is((select array_agg(is_mine order by created_at desc) from public.list_store_reviews('bolos-do-bruno')),
  array[true, true], '(b) is_mine para o autor');
reset role;
select pg_temp.as_user('40000000-0000-0000-0000-000000000004');
set local role authenticated;
select is((select bool_or(is_mine) from public.list_store_reviews('bolos-do-bruno')), false,
  '(b) is_mine falso para outra pessoa');
reset role;

-- O pedido leva a avaliação e os prazos (os códigos lidos como postgres).
create temp table t_codes as
  select id, code::text as code, completed_at + interval '30 days' as review_dl,
         coalesce(completed_at, cancelled_at) + interval '30 days' as report_dl
    from public.orders;
grant select on t_codes to authenticated;
select pg_temp.as_user('40000000-0000-0000-0000-000000000003');
set local role authenticated;
select is((public.get_my_order((select code from t_codes where id = '4c000000-0000-0000-0000-000000000004'))
            -> 'review' ->> 'rating'), '4', '(b) o comprador vê a avaliação no pedido');
select ok((public.get_my_order((select code from t_codes where id = '4c000000-0000-0000-0000-000000000004'))
            ->> 'review_deadline')::timestamptz
          = (select review_dl from t_codes where id = '4c000000-0000-0000-0000-000000000004'),
  '(b) review_deadline = completed_at + 30 dias');
select is((public.get_my_order((select code from t_codes where id = '4c000000-0000-0000-0000-000000000008'))
            -> 'review'), 'null'::jsonb, '(b) sem avaliação: review nulo');
select is((public.get_my_order((select code from t_codes where id = '4c000000-0000-0000-0000-000000000010'))
            ->> 'report_deadline'), null, '(b) pedido em curso: report_deadline nulo');
select ok((public.get_my_order((select code from t_codes where id = '4c000000-0000-0000-0000-000000000011'))
            ->> 'report_deadline')::timestamptz
          = (select report_dl from t_codes where id = '4c000000-0000-0000-0000-000000000011'),
  '(b) cancelado: report_deadline = cancelled_at + 30 dias');
reset role;
select pg_temp.as_user('40000000-0000-0000-0000-000000000002');
set local role authenticated;
select is((public.get_store_order((select code from t_codes where id = '4c000000-0000-0000-0000-000000000004'))
            -> 'review' ->> 'comment'), E'Bom\nbolo', '(b) o vendedor vê a avaliação no pedido');
reset role;

-- ===========================================================================
-- (c) Denúncias por RPC (Task 4).
--   c12 rejeitado (Carla, loja 02, nunca aceite), c13 cancelado há 31 dias
--   (Carla, loja 02), c14 à espera do vendedor (Carla, loja 02). A
--   avaliação de c7 é ocultada pela administração.
-- ===========================================================================
select pg_temp.signup('40000000-0000-0000-0000-000000000006', 'f4.fabio@exemplo.test', 'student');
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000012', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000002', 'rejected');
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000013', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000002', 'cancelled', interval '31 days');
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000014', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000002', 'pending_seller');
update public.reviews set moderation_status = 'hidden', moderation_reason = 'Teste'
 where order_id = '4c000000-0000-0000-0000-000000000007';
create temp table t_ids as
  select (select id from public.reviews where order_id = '4c000000-0000-0000-0000-000000000004') as r4,
         (select id from public.reviews where order_id = '4c000000-0000-0000-0000-000000000007') as r7,
         (select count(*) from public.notifications) as n0;
grant select on t_ids to authenticated, anon;

set local role anon;
select throws_ok($$ select public.create_report('product', '4a000000-0000-0000-0000-000000000003', 'expired') $$,
  '42501', null, '(c) anon não executa create_report');
reset role;

-- Carla (compradora).
select pg_temp.as_user('40000000-0000-0000-0000-000000000003');
set local role authenticated;
select isnt(public.create_report('product', '4a000000-0000-0000-0000-000000000003', 'expired'), null,
  '(c) denuncia um produto visível');
select throws_ok($$ select public.create_report('product', '4a000000-0000-0000-0000-000000000003', 'misleading') $$,
  'P0001', 'ALREADY_REPORTED', '(c) repetida aberta sobre o mesmo produto');
select lives_ok($$ select public.create_report('store', '4b000000-0000-0000-0000-000000000002', 'offensive') $$,
  '(c) denuncia uma loja aprovada');
select lives_ok($$ select public.create_report('order', '4c000000-0000-0000-0000-000000000003', 'not_received') $$,
  '(c) «Tive um problema» num pedido entregue');
select lives_ok($$ select public.create_report('order', '4c000000-0000-0000-0000-000000000009', 'quality') $$,
  '(c) «Tive um problema» num pedido de uma loja suspensa');
select lives_ok($$ select public.create_report('order', '4c000000-0000-0000-0000-000000000011', 'other', 'Cancelou sem razão') $$,
  '(c) «Tive um problema» num pedido cancelado há 1 hora');
select throws_ok($$ select public.create_report('product', '4a000000-0000-0000-0000-000000000002', 'expired') $$,
  'P0001', 'NOT_FOUND', '(c) produto oculto pela administração');
select throws_ok($$ select public.create_report('product', '4a000000-0000-0000-0000-0000000000ff', 'expired') $$,
  'P0001', 'NOT_FOUND', '(c) produto inexistente');
select throws_ok($$ select public.create_report('store', '4b000000-0000-0000-0000-000000000005', 'scam') $$,
  'P0001', 'NOT_FOUND', '(c) loja suspensa (denúncia direta)');
select throws_ok($$ select public.create_report('review', (select r7 from t_ids), 'offensive') $$,
  'P0001', 'NOT_FOUND', '(c) avaliação oculta');
select throws_ok($$ select public.create_report('review', (select r4 from t_ids), 'offensive') $$,
  'P0001', 'NOT_ALLOWED', '(c) a sua própria avaliação');
select throws_ok($$ select public.create_report('order', '4c000000-0000-0000-0000-000000000010', 'not_received') $$,
  'P0001', 'NOT_ALLOWED', '(c) comprador num pedido aceite');
select throws_ok($$ select public.create_report('order', '4c000000-0000-0000-0000-000000000014', 'not_received') $$,
  'P0001', 'NOT_ALLOWED', '(c) comprador num pedido à espera');
select throws_ok($$ select public.create_report('order', '4c000000-0000-0000-0000-000000000006', 'quality') $$,
  'P0001', 'NOT_ALLOWED', '(c) comprador num pedido concluído há mais de 30 dias');
select throws_ok($$ select public.create_report('product', '4a000000-0000-0000-0000-000000000001', 'no_show') $$,
  'P0001', 'INVALID_REASON', '(c) motivo de outro alvo');
select throws_ok($$ select public.create_report('order', '4c000000-0000-0000-0000-000000000008', 'no_show') $$,
  'P0001', 'INVALID_REASON', '(c) motivo do vendedor usado pelo comprador');
select throws_ok($$ select public.create_report('order', '4c000000-0000-0000-0000-000000000008', 'other') $$,
  'P0001', 'DESCRIPTION_REQUIRED', '(c) «Outro» sem descrição');
select throws_ok($$ select public.create_report('order', '4c000000-0000-0000-0000-000000000008', 'other', E' \n ') $$,
  'P0001', 'DESCRIPTION_REQUIRED', '(c) «Outro» só com espaços');
select throws_ok($$ select public.create_report('order', '4c000000-0000-0000-0000-000000000008', 'quality', repeat('a', 501)) $$,
  'P0001', 'INVALID_TEXT', '(c) descrição com 501 caracteres');
select throws_ok($$ select public.create_report('user', '40000000-0000-0000-0000-000000000001', 'offensive') $$,
  'P0001', 'INVALID_INPUT', '(c) tipo de alvo desconhecido');
select throws_ok($$ select public.create_report(null, '4a000000-0000-0000-0000-000000000001', 'expired') $$,
  'P0001', 'INVALID_INPUT', '(c) tipo de alvo nulo');
reset role;
select is((select (store_id, order_id, reported_user_id)::text from public.reports
            where reporter_id = '40000000-0000-0000-0000-000000000003'
              and order_id = '4c000000-0000-0000-0000-000000000003'),
  '(4b000000-0000-0000-0000-000000000001,4c000000-0000-0000-0000-000000000003,)',
  '(c) «Tive um problema» fica sobre a loja, com o pedido');

-- Dina: pedido de outra pessoa.
select pg_temp.as_user('40000000-0000-0000-0000-000000000004');
set local role authenticated;
select throws_ok($$ select public.create_report('order', '4c000000-0000-0000-0000-000000000003', 'quality') $$,
  'P0001', 'NOT_FOUND', '(c) pedido de outra pessoa');
reset role;

-- Ana (dona da loja 01): o que é seu.
select pg_temp.as_user('40000000-0000-0000-0000-000000000001');
set local role authenticated;
select throws_ok($$ select public.create_report('product', '4a000000-0000-0000-0000-000000000001', 'expired') $$,
  'P0001', 'NOT_ALLOWED', '(c) o seu produto');
select throws_ok($$ select public.create_report('store', '4b000000-0000-0000-0000-000000000001', 'scam') $$,
  'P0001', 'NOT_ALLOWED', '(c) a sua loja');
reset role;

-- Bruno (dono da loja 02): denuncia o comprador e uma avaliação da sua loja.
select pg_temp.as_user('40000000-0000-0000-0000-000000000002');
set local role authenticated;
select lives_ok($$ select public.create_report('order', '4c000000-0000-0000-0000-000000000010', 'no_show') $$,
  '(c) o vendedor denuncia o comprador num pedido aceite');
select lives_ok($$ select public.create_report('order', '4c000000-0000-0000-0000-000000000011', 'offensive') $$,
  '(c) o vendedor denuncia o comprador num pedido cancelado depois de aceite');
select lives_ok($$ select public.create_report('review', (select r4 from t_ids), 'personal_data') $$,
  '(c) o dono da loja denuncia uma avaliação da sua loja');
select throws_ok($$ select public.create_report('order', '4c000000-0000-0000-0000-000000000012', 'no_show') $$,
  'P0001', 'NOT_ALLOWED', '(c) o vendedor num pedido nunca aceite');
select throws_ok($$ select public.create_report('order', '4c000000-0000-0000-0000-000000000013', 'no_show') $$,
  'P0001', 'NOT_ALLOWED', '(c) o vendedor num pedido cancelado há mais de 30 dias');
select throws_ok($$ select public.create_report('order', '4c000000-0000-0000-0000-000000000008', 'not_received') $$,
  'P0001', 'INVALID_REASON', '(c) motivo do comprador usado pelo vendedor');
reset role;
select is((select (store_id, order_id, reported_user_id)::text from public.reports
            where reporter_id = '40000000-0000-0000-0000-000000000002'
              and order_id = '4c000000-0000-0000-0000-000000000010'),
  '(,4c000000-0000-0000-0000-000000000010,40000000-0000-0000-0000-000000000003)',
  '(c) a denúncia do vendedor fica sobre o comprador, com o pedido');
select is((select count(*) from public.notifications), (select n0 from t_ids),
  '(c) nenhuma denúncia cria notificações');

-- Limite: 20 em 24 horas (Fábio). As 20 anteriores ficam resolvidas para
-- não esbarrarem no índice único.
insert into public.reports (reporter_id, product_id, reason, status, resolved_by, resolved_at, created_at, resolution_code)
select '40000000-0000-0000-0000-000000000006', '4a000000-0000-0000-0000-000000000003', 'expired', 'resolved',
       '40000000-0000-0000-0000-000000000009', now(), now() - interval '1 hour', 'no_action'
  from generate_series(1, 20);
select pg_temp.as_user('40000000-0000-0000-0000-000000000006');
set local role authenticated;
select throws_ok($$ select public.create_report('store', '4b000000-0000-0000-0000-000000000002', 'scam') $$,
  'P0001', 'RATE_LIMITED', '(c) a 21.ª denúncia em 24 horas');
reset role;
update public.reports set created_at = now() - interval '25 hours'
 where id = (select id from public.reports where reporter_id = '40000000-0000-0000-0000-000000000006' limit 1);
select pg_temp.as_user('40000000-0000-0000-0000-000000000006');
set local role authenticated;
select lives_ok($$ select public.create_report('store', '4b000000-0000-0000-0000-000000000002', 'scam') $$,
  '(c) uma denúncia de há 25 horas já não conta');
reset role;

-- ===========================================================================
-- (d) list_my_orders diz se o comprador ainda pode avaliar (C10).
--   Carla: c4 concluído e avaliado; c6 concluído há mais de 30 dias; c11
--   cancelado; c15 concluído há 1 hora, sem avaliação.
-- ===========================================================================
select pg_temp.mk_order('4c000000-0000-0000-0000-000000000015', '40000000-0000-0000-0000-000000000003',
                        '4b000000-0000-0000-0000-000000000002', 'completed');
select pg_temp.as_user('40000000-0000-0000-0000-000000000003');
set local role authenticated;
select is((select can_review from public.list_my_orders('done') where id = '4c000000-0000-0000-0000-000000000015'),
  true, '(d) concluído há 1 hora, sem avaliação: pode avaliar');
select is((select can_review from public.list_my_orders('done') where id = '4c000000-0000-0000-0000-000000000004'),
  false, '(d) já avaliado: não pode');
select is((select can_review from public.list_my_orders('done') where id = '4c000000-0000-0000-0000-000000000006'),
  false, '(d) concluído há mais de 30 dias: não pode');
select is((select can_review from public.list_my_orders('done') where id = '4c000000-0000-0000-0000-000000000011'),
  false, '(d) cancelado: não pode');
reset role;

select * from finish();
rollback;
