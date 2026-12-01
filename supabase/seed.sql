-- Dados ilustrativos; nunca aplicar ao projeto remoto.
--
-- Corre só no Supabase local, no fim de `npm run db:reset`. Pessoas, lojas e
-- produtos são inventados (emails @exemplo.test); não há dados da UGS. As
-- categorias vêm da migração de F1, não daqui.
--
-- As contas não servem para entrar: a palavra-passe é um hash bcrypt de um
-- UUID aleatório que ninguém conhece, e o email não está confirmado. Os
-- perfis são criados pelo trigger de registo de F0, a partir dos metadados.
-- Não há linhas em product_images: ainda não há ficheiros nos buckets.

-- ---------------------------------------------------------------------------
-- Contas: 6 donos estudantes, 1 estudante sem loja e 1 conta da equipa (administradora).
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  created_at, updated_at
)
select
  '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
  extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')),
  '{"provider": "email", "providers": ["email"]}'::jsonb,
  jsonb_build_object(
    'full_name', u.full_name,
    'phone', u.phone,
    'affiliation', u.affiliation,
    'terms_accepted', true,
    'academic', case when u.affiliation = 'student' then jsonb_build_object(
      'course', 'Curso de exemplo', 'curricular_year', '2.º ano', 'shift', 'Manhã', 'class_group', 'A'
    ) end
  ),
  '', '', '', '',
  now() - interval '60 days', now() - interval '60 days'
from (values
  ('a0000000-0000-4000-8000-000000000001'::uuid, 'ana@exemplo.test', 'Ana Exemplo', '900000001', 'student'),
  ('a0000000-0000-4000-8000-000000000002'::uuid, 'bloco@exemplo.test', 'Bruno Exemplo', '900000002', 'student'),
  ('a0000000-0000-4000-8000-000000000003'::uuid, 'kiko@exemplo.test', 'Kiko Exemplo', '900000003', 'student'),
  ('a0000000-0000-4000-8000-000000000004'::uuid, 'teresa@exemplo.test', 'Teresa Exemplo', '900000004', 'student'),
  ('a0000000-0000-4000-8000-000000000005'::uuid, 'gelados@exemplo.test', 'Gil Exemplo', '900000005', 'student'),
  ('a0000000-0000-4000-8000-000000000006'::uuid, 'rita@exemplo.test', 'Rita Exemplo', '900000006', 'student'),
  ('a0000000-0000-4000-8000-000000000007'::uuid, 'equipa@exemplo.test', 'Equipa PAIÁ', '900000007', 'staff'),
  -- Estudante sem loja: mostra o ecrã «Vender» (V01) de quem ainda não pediu loja.
  ('a0000000-0000-4000-8000-000000000008'::uuid, 'sara@exemplo.test', 'Sara Exemplo', '900000008', 'student')
) as u (id, email, full_name, phone, affiliation);

insert into public.admin_users (user_id) values ('a0000000-0000-4000-8000-000000000007');

-- ---------------------------------------------------------------------------
-- Lojas: as 5 aprovadas do canvas e 1 à espera de aprovação.
-- ---------------------------------------------------------------------------
insert into public.stores (
  id, owner_id, name, slug, description, category_id, status, logo_path,
  submitted_at, decided_at, decided_by, rating_avg, rating_count, created_at
)
select
  s.id, s.owner_id, s.name, s.slug, s.description,
  (select c.id from public.categories c where c.slug = s.category_slug),
  s.status::public.store_status,
  -- Só a loja pendente tem logótipo; o ficheiro não existe no Storage local (a interface tolera-o).
  case when s.status = 'pending_approval'
    then 'stores/' || s.id::text || '/logo-c0000000-0000-4000-8000-000000000006.webp' end,
  now() - interval '50 days',
  case when s.status = 'approved' then now() - interval '45 days' end,
  case when s.status = 'approved' then 'a0000000-0000-4000-8000-000000000007'::uuid end,
  s.rating_avg, s.rating_count,
  now() - interval '55 days'
from (values
  ('b0000000-0000-4000-8000-000000000001'::uuid, 'a0000000-0000-4000-8000-000000000001'::uuid,
   'Doces da Ana', 'doces-da-ana', 'Bolos por fatia e encomendas para aniversários. Tudo feito no próprio dia.',
   'doces', 'approved', 4.8, 23),
  ('b0000000-0000-4000-8000-000000000002'::uuid, 'a0000000-0000-4000-8000-000000000002'::uuid,
   'Salgados do Bloco', 'salgados-do-bloco', 'Salgados fritos e assados para o intervalo.',
   'salgados', 'approved', 4.6, 11),
  ('b0000000-0000-4000-8000-000000000003'::uuid, 'a0000000-0000-4000-8000-000000000003'::uuid,
   'Acessórios do Kiko', 'acessorios-do-kiko', 'Capas, pulseiras e pequenos acessórios.',
   'acessorios', 'approved', null, 0),
  ('b0000000-0000-4000-8000-000000000004'::uuid, 'a0000000-0000-4000-8000-000000000004'::uuid,
   'Mimos da Teresa', 'mimos-da-teresa', 'Bolachas e cupcakes caseiros.',
   'doces', 'approved', 4.9, 8),
  ('b0000000-0000-4000-8000-000000000005'::uuid, 'a0000000-0000-4000-8000-000000000005'::uuid,
   'Gelados Fresquinhos', 'gelados-fresquinhos', 'Gelados e picolés de fruta.',
   'gelados', 'approved', 4.5, 6),
  ('b0000000-0000-4000-8000-000000000006'::uuid, 'a0000000-0000-4000-8000-000000000006'::uuid,
   'Lanches da Rita', 'lanches-da-rita', 'Pipocas e snacks para as aulas da tarde.',
   'snacks', 'pending_approval', null, 0)
) as s (id, owner_id, name, slug, description, category_slug, status, rating_avg, rating_count);

-- ---------------------------------------------------------------------------
-- Produtos. created_at é relativo ao momento do seed: os de menos de 7 dias
-- mostram «Novo». Casos especiais: esgotado (stock 0), «Últimas 2»
-- (stock 2), um por publicar, um ocultado pela moderação, um nome com 80
-- caracteres, «Pastéis de carne (3)» e um preço de 1 234 567 Kz. Os
-- produtos da loja pendente não aparecem enquanto ela não for aprovada.
-- ---------------------------------------------------------------------------
insert into public.products (
  store_id, category_id, name, description, price_kz, stock,
  is_published, moderation_status, moderation_reason, created_at
)
select
  p.store_id,
  (select c.id from public.categories c where c.slug = p.category_slug),
  p.name, p.description, p.price_kz, p.stock,
  p.is_published, p.moderation_status::public.moderation_status, p.moderation_reason,
  now() - p.age
from (values
  -- Doces da Ana
  ('b0000000-0000-4000-8000-000000000001'::uuid, 'doces', 'Fatia de bolo de chocolate',
   E'Fatia generosa de bolo de chocolate.\nFeito no próprio dia.', 1500, 8, true, 'visible', null::text, interval '2 days'),
  ('b0000000-0000-4000-8000-000000000001'::uuid, 'doces', 'Bolo de cenoura inteiro',
   'Bolo de cenoura com cobertura de chocolate, para 10 pessoas.', 8000, 2, true, 'visible', null, interval '20 days'),
  ('b0000000-0000-4000-8000-000000000001'::uuid, 'doces', 'Brigadeiros (6)',
   'Caixa com 6 brigadeiros.', 1200, 0, true, 'visible', null, interval '15 days'),
  ('b0000000-0000-4000-8000-000000000001'::uuid, 'yogurt-e-bebidas', 'Sumo natural',
   'Sumo de fruta da época, 500 ml.', 700, 10, true, 'visible', null, interval '30 days'),
  ('b0000000-0000-4000-8000-000000000001'::uuid, 'doces', 'Bolo de casamento (5 andares)',
   'Por encomenda, com um mês de antecedência.', 1234567, 1, true, 'visible', null, interval '40 days'),
  -- Salgados do Bloco
  ('b0000000-0000-4000-8000-000000000002'::uuid, 'salgados', 'Pastéis de carne (3)',
   'Três pastéis de carne, fritos na hora.', 500, 20, true, 'visible', null, interval '1 day'),
  ('b0000000-0000-4000-8000-000000000002'::uuid, 'salgados', 'Rissóis de camarão (2)',
   '', 600, 3, true, 'visible', null, interval '10 days'),
  ('b0000000-0000-4000-8000-000000000002'::uuid, 'salgados', 'Coxinhas de frango (4)',
   'Ainda em preparação.', 800, 12, false, 'visible', null, interval '5 days'),
  -- Acessórios do Kiko
  ('b0000000-0000-4000-8000-000000000003'::uuid, 'acessorios', 'Capa de telemóvel',
   'Capa de silicone, várias cores.', 2000, 5, true, 'visible', null, interval '3 days'),
  ('b0000000-0000-4000-8000-000000000003'::uuid, 'acessorios',
   'Pulseira artesanal de missangas coloridas feita à mão com fecho ajustável e saco',
   'Cada pulseira é única.', 1500, 4, true, 'visible', null, interval '8 days'),
  ('b0000000-0000-4000-8000-000000000003'::uuid, 'acessorios', 'Porta-chaves de madeira',
   '', 500, 12, true, 'visible', null, interval '25 days'),
  ('b0000000-0000-4000-8000-000000000003'::uuid, 'acessorios', 'Brincos de prata',
   '', 3500, 2, true, 'hidden', 'A fotografia não corresponde ao produto.', interval '6 days'),
  -- Mimos da Teresa
  ('b0000000-0000-4000-8000-000000000004'::uuid, 'doces', 'Bolachas de manteiga (10)',
   'Saco com 10 bolachas.', 1000, 6, true, 'visible', null, interval '4 days'),
  ('b0000000-0000-4000-8000-000000000004'::uuid, 'doces', 'Cupcakes de baunilha (2)',
   '', 900, 1, true, 'visible', null, interval '12 days'),
  -- Gelados Fresquinhos
  ('b0000000-0000-4000-8000-000000000005'::uuid, 'gelados', 'Gelado de múcua',
   'Copo de 250 ml.', 600, 15, true, 'visible', null, interval '6 days'),
  ('b0000000-0000-4000-8000-000000000005'::uuid, 'gelados', 'Picolé de manga',
   '', 300, 30, true, 'visible', null, interval '9 days'),
  -- Lanches da Rita (loja pendente)
  ('b0000000-0000-4000-8000-000000000006'::uuid, 'snacks', 'Pipocas doces',
   '', 300, 10, true, 'visible', null, interval '2 days')
) as p (store_id, category_slug, name, description, price_kz, stock, is_published, moderation_status, moderation_reason, age);

-- ---------------------------------------------------------------------------
-- Destaques da página inicial (C01), escolhidos pela administração: Doces da
-- Ana e Gelados Fresquinhos, ativos e sem período. O de Mimos da Teresa já
-- terminou (ends_at no passado): fica na lista da administração, mas não
-- aparece em C01.
-- ---------------------------------------------------------------------------
insert into public.store_features (store_id, source, position, starts_at, ends_at, is_active, note, created_by, updated_by)
values
  ('b0000000-0000-4000-8000-000000000001', 'admin', 0, null, null, true, null,
   'a0000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000007'),
  ('b0000000-0000-4000-8000-000000000005', 'admin', 1, null, null, true, null,
   'a0000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000007'),
  ('b0000000-0000-4000-8000-000000000004', 'admin', 2, now() - interval '30 days', now() - interval '1 day', true,
   'Campanha de exemplo já terminada.',
   'a0000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000007');

-- ---------------------------------------------------------------------------
-- Pedidos (F3): a Sara faz um checkout com duas lojas. O da Doces da Ana fica
-- «A aguardar» (pending_seller); o dos Salgados do Bloco é aceite com o local
-- confirmado, marcado pronto e entregue (delivered). Tudo passa pelas funções
-- do servidor, como se cada pessoa estivesse com sessão, para respeitar as
-- mesmas regras (stock, eventos e notificações).
-- ---------------------------------------------------------------------------
do $$
declare
  v_buyer constant uuid := 'a0000000-0000-4000-8000-000000000008';
  v_seller constant uuid := 'a0000000-0000-4000-8000-000000000002';
  v_ana constant uuid := 'b0000000-0000-4000-8000-000000000001';
  v_bloco constant uuid := 'b0000000-0000-4000-8000-000000000002';
  v_group uuid;
  v_order uuid;
  v_proposal bigint;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_buyer, 'role', 'authenticated')::text, true);
  perform public.add_to_cart(
    (select id from public.products where store_id = v_ana and name = 'Sumo natural'), 2);
  perform public.add_to_cart(
    (select id from public.products where store_id = v_bloco and name = 'Pastéis de carne (3)'), 1);
  v_group := public.create_checkout(gen_random_uuid(), jsonb_build_array(
    jsonb_build_object('store_id', v_ana, 'expected_total_kz', 1400,
      'mode', 'classroom', 'building', 'B', 'room', '12', 'notes', 'Estou na fila do meio.'),
    jsonb_build_object('store_id', v_bloco, 'expected_total_kz', 500,
      'mode', 'meeting_point', 'meeting_point', 'Cantina')));

  select o.id into v_order
    from public.orders o where o.checkout_group_id = v_group and o.store_id = v_bloco;
  select max(p.id) into v_proposal from public.delivery_proposals p where p.order_id = v_order;

  perform set_config('request.jwt.claims',
    json_build_object('sub', v_seller, 'role', 'authenticated')::text, true);
  perform public.accept_order(v_order, true, null, v_proposal);
  perform public.mark_ready(v_order);
  perform public.mark_delivered(v_order);

  perform set_config('request.jwt.claims', '', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Avaliações (F4a): o Kiko e a Rita compram «Bolachas de manteiga (10)» à
-- Mimos da Teresa, a Teresa entrega, cada um confirma e avalia (5 com
-- comentário; 4 sem comentário). A média da loja passa a ser a das
-- avaliações (4,5 · 2). Tudo pelas funções do servidor, como nos pedidos.
-- ---------------------------------------------------------------------------
do $$
declare
  v_teresa constant uuid := 'a0000000-0000-4000-8000-000000000004';
  v_mimos constant uuid := 'b0000000-0000-4000-8000-000000000004';
  v_buyer uuid;
  v_group uuid;
  v_order uuid;
  v_proposal bigint;
  v_review record;
begin
  for v_review in
    select * from (values
      ('a0000000-0000-4000-8000-000000000003'::uuid, 5, 'Bolachas fresquinhas e entrega certinha na sala.'),
      ('a0000000-0000-4000-8000-000000000006'::uuid, 4, null)
    ) as r (buyer, rating, comment)
  loop
    v_buyer := v_review.buyer;
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_buyer, 'role', 'authenticated')::text, true);
    perform public.add_to_cart(
      (select id from public.products where store_id = v_mimos and name = 'Bolachas de manteiga (10)'), 1);
    v_group := public.create_checkout(gen_random_uuid(), jsonb_build_array(
      jsonb_build_object('store_id', v_mimos, 'expected_total_kz', 1000,
        'mode', 'meeting_point', 'meeting_point', 'Biblioteca')));
    select o.id into v_order from public.orders o where o.checkout_group_id = v_group;
    select max(p.id) into v_proposal from public.delivery_proposals p where p.order_id = v_order;

    perform set_config('request.jwt.claims',
      json_build_object('sub', v_teresa, 'role', 'authenticated')::text, true);
    perform public.accept_order(v_order, true, null, v_proposal);
    perform public.mark_ready(v_order);
    perform public.mark_delivered(v_order);

    perform set_config('request.jwt.claims',
      json_build_object('sub', v_buyer, 'role', 'authenticated')::text, true);
    perform public.confirm_received(v_order);
    perform public.create_review(v_order, v_review.rating, v_review.comment);
  end loop;

  perform set_config('request.jwt.claims', '', true);
end;
$$;

-- As médias das lojas passam a ser as das avaliações (as ilustrativas sem
-- avaliações ficam a zero).
select private.recalc_store_rating(id) from public.stores;
