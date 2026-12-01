-- Testes pgTAP de F4a · Avaliações e denúncias. Task 2: o esquema (tipos,
-- reviews, reports, CHECKs, índices únicos, RLS e grants, produto
-- denunciado). Task 3: as avaliações por RPC (secção b). Task 4: as
-- denúncias por RPC (secção c).
-- Corre com `npm run db:test` (supabase test db), só contra a base local.
-- Tudo corre numa transação que termina em rollback: nada fica gravado.
begin;

create extension if not exists pgtap with schema extensions;

select no_plan();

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
         resolved_at = now(), resolution = 'Sem ação'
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

select * from finish();
rollback;
