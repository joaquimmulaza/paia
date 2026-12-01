-- F4a · Avaliações e denúncias (desenho: docs/superpowers/specs/2026-12-01-f4a-avaliacoes-denuncias-design.md).
--
-- 1. Esquema (Task 2): tipos, reviews e reports, com as invariantes em
--    CHECK, FKs e índices únicos parciais. As duas tabelas ficam fechadas:
--    RLS ligada, sem políticas nem grants para anon e authenticated; lê-se e
--    escreve-se só pelas funções SECURITY DEFINER das secções seguintes.
--    Tabelas novas e pequenas: os índices criam-se dentro da migração.

-- ---------------------------------------------------------------------------
-- 1. Tipos
-- ---------------------------------------------------------------------------
create type public.report_reason as enum (
  -- Produto
  'expired', 'forbidden_product', 'misleading', 'personal_contacts',
  -- Loja
  'forbidden_products', 'offensive', 'scam',
  -- Loja, a partir de um pedido («Tive um problema»)
  'not_received', 'different_item', 'quality', 'seller_behaviour',
  -- Comprador, a partir de um pedido (o vendedor denuncia)
  'no_show',
  -- Avaliação
  'personal_data', 'off_topic',
  -- Todos
  'other');
create type public.report_status as enum ('open', 'resolved');

-- O vendedor é avisado de uma avaliação nova (com order_id; o CHECK
-- notifications_target_by_type do F3 já aceita: não é um tipo de loja).
-- O valor novo não é usado nesta migração fora de corpos de funções.
alter type public.notification_type add value 'review_received';

-- Alvo da FK composta de reviews: a loja e o comprador da avaliação são os
-- do pedido. Tabela pequena; o índice é criado dentro da migração.
alter table public.orders add constraint orders_id_store_id_buyer_id_key unique (id, store_id, buyer_id);

-- ---------------------------------------------------------------------------
-- 2. Avaliações. Uma por pedido; o comprador e a loja são os do pedido.
--    O F4b escreve moderation_status/moderation_reason.
-- ---------------------------------------------------------------------------
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique,
  store_id uuid not null references public.stores (id) on delete restrict,
  buyer_id uuid not null references public.profiles (id) on delete restrict,
  rating smallint not null check (rating between 1 and 5),
  -- Nulo = sem comentário. Normalizado pelo trigger (como as descrições).
  comment text null
    check (
      comment = btrim(comment, E' \n') and comment ~ '[^[:space:]]'
      and translate(comment, E'\n', '') !~ '[[:cntrl:]]' and char_length(comment) <= 500
    ),
  moderation_status public.moderation_status not null default 'visible',
  moderation_reason text null
    check (
      moderation_reason = btrim(moderation_reason) and moderation_reason ~ '[^[:space:]]'
      and moderation_reason !~ '[[:cntrl:]]' and char_length(moderation_reason) <= 280
    ),
  created_at timestamptz not null default now(),
  constraint reviews_order_fkey foreign key (order_id, store_id, buyer_id)
    references public.orders (id, store_id, buyer_id) on delete restrict,
  constraint reviews_moderation_reason_consistent
    check ((moderation_status = 'hidden') = (moderation_reason is not null))
);
-- Lista pública da loja (só as visíveis com comentário), por cursor.
create index reviews_store_id_listed_idx on public.reviews (store_id, created_at desc, id desc)
  where moderation_status = 'visible' and comment is not null;
-- Recalcular a média da loja.
create index reviews_store_id_idx on public.reviews (store_id);
create index reviews_buyer_id_idx on public.reviews (buyer_id);

-- ---------------------------------------------------------------------------
-- 3. Denúncias. Um só alvo por linha (FKs separadas, desenho técnico §6);
--    o pedido é contexto, só para a loja e para o utilizador (obrigatório
--    no utilizador: não há perfis públicos). Os motivos dependem do alvo.
--    Uma denúncia nunca muda nada sozinha.
-- ---------------------------------------------------------------------------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete restrict,
  product_id uuid null references public.products (id) on delete restrict,
  store_id uuid null references public.stores (id) on delete restrict,
  reported_user_id uuid null references public.profiles (id) on delete restrict,
  review_id uuid null references public.reviews (id) on delete restrict,
  order_id uuid null references public.orders (id) on delete restrict,
  reason public.report_reason not null,
  description text null
    check (
      description = btrim(description, E' \n') and description ~ '[^[:space:]]'
      and translate(description, E'\n', '') !~ '[[:cntrl:]]' and char_length(description) <= 500
    ),
  status public.report_status not null default 'open',
  resolution text null
    check (
      resolution = btrim(resolution, E' \n') and resolution ~ '[^[:space:]]'
      and translate(resolution, E'\n', '') !~ '[[:cntrl:]]' and char_length(resolution) <= 500
    ),
  resolved_by uuid null references public.profiles (id) on delete restrict,
  resolved_at timestamptz null,
  created_at timestamptz not null default now(),
  constraint reports_one_target
    check (num_nonnulls(product_id, store_id, reported_user_id, review_id) = 1),
  constraint reports_order_context check (
    (reported_user_id is null or order_id is not null)
    and (order_id is null or store_id is not null or reported_user_id is not null)),
  constraint reports_reason_by_target check (
    case
      when product_id is not null then
        reason in ('expired', 'forbidden_product', 'misleading', 'personal_contacts', 'other')
      when store_id is not null and order_id is null then
        reason in ('forbidden_products', 'offensive', 'scam', 'other')
      when store_id is not null then
        reason in ('not_received', 'different_item', 'quality', 'seller_behaviour', 'other')
      when reported_user_id is not null then
        reason in ('no_show', 'offensive', 'other')
      else
        reason in ('offensive', 'personal_data', 'off_topic', 'other')
    end),
  constraint reports_other_needs_description check (reason <> 'other' or description is not null),
  constraint reports_resolution_recorded check (
    (status = 'resolved') = (resolved_at is not null)
    and (status = 'resolved') = (resolved_by is not null)
    and (status = 'resolved' or resolution is null))
);
-- A mesma pessoa não tem duas denúncias abertas sobre o mesmo alvo (e o
-- mesmo pedido: a loja geral e um «Tive um problema» são diferentes).
create unique index reports_open_product_key on public.reports (reporter_id, product_id)
  where status = 'open' and product_id is not null;
create unique index reports_open_store_key on public.reports (reporter_id, store_id, order_id) nulls not distinct
  where status = 'open' and store_id is not null;
create unique index reports_open_user_key on public.reports (reporter_id, reported_user_id, order_id)
  where status = 'open' and reported_user_id is not null;
create unique index reports_open_review_key on public.reports (reporter_id, review_id)
  where status = 'open' and review_id is not null;
-- Limite diário por denunciante; a fila da administração (F4b); as FKs.
create index reports_reporter_id_created_at_idx on public.reports (reporter_id, created_at);
create index reports_status_created_at_idx on public.reports (status, created_at desc, id desc);
create index reports_product_id_idx on public.reports (product_id);
create index reports_store_id_idx on public.reports (store_id);
create index reports_reported_user_id_idx on public.reports (reported_user_id);
create index reports_review_id_idx on public.reports (review_id);
create index reports_order_id_idx on public.reports (order_id);
create index reports_resolved_by_idx on public.reports (resolved_by);

-- Texto normalizado como as descrições (vazio → nulo); um carácter de
-- controlo dá INVALID_TEXT.
create function private.normalize_trust_text()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'reviews' then
    new.comment := nullif(private.normalize_multiline(new.comment), '');
    new.moderation_reason := private.normalize_text(new.moderation_reason);
    if translate(new.comment, E'\n', '') ~ '[[:cntrl:]]' or new.moderation_reason ~ '[[:cntrl:]]' then
      raise exception using errcode = '23514', message = 'INVALID_TEXT';
    end if;
  else
    new.description := nullif(private.normalize_multiline(new.description), '');
    new.resolution := nullif(private.normalize_multiline(new.resolution), '');
    if translate(new.description, E'\n', '') ~ '[[:cntrl:]]'
       or translate(new.resolution, E'\n', '') ~ '[[:cntrl:]]' then
      raise exception using errcode = '23514', message = 'INVALID_TEXT';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function private.normalize_trust_text() from public, anon, authenticated;

create trigger normalize_trust_text
  before insert or update on public.reviews
  for each row execute function private.normalize_trust_text();
create trigger normalize_trust_text
  before insert or update on public.reports
  for each row execute function private.normalize_trust_text();

-- Fechadas: RLS sem políticas e nenhum grant para anon e authenticated. O
-- service_role fica com o mínimo, como no F3 (não apaga nada).
alter table public.reviews enable row level security;
alter table public.reports enable row level security;
revoke all on public.reviews, public.reports from public, anon, authenticated, service_role;
grant select, insert on public.reviews, public.reports to service_role;

-- Um produto denunciado não se apaga (o vendedor oculta-o). O código e o
-- texto são os de um produto com pedidos, para não revelar a denúncia.
create or replace function private.prevent_delete_ordered_product()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.order_items i where i.product_id = old.id)
     or exists (select 1 from public.reports r where r.product_id = old.id) then
    raise exception using errcode = 'P0001', message = 'PRODUCT_HAS_ORDERS', detail = old.id::text;
  end if;
  return old;
end;
$$;
revoke execute on function private.prevent_delete_ordered_product() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Avaliações por RPC (Task 3).
--    * create_review: só o comprador do pedido (NOT_FOUND uniforme para os
--      outros), só concluído (NOT_ALLOWED), até 30 dias depois da conclusão
--      (REVIEW_WINDOW_CLOSED), uma vez (ALREADY_REVIEWED, também na corrida,
--      pelo unique de order_id). A loja pode estar suspensa. Bloqueia o
--      pedido e depois a loja (sempre por esta ordem) e recalcula a média e
--      o número com count/avg das visíveis, nunca por incremento. Avisa o
--      dono com review_received.
--    * list_store_reviews: pública; só lojas aprovadas (NOT_FOUND); só as
--      visíveis com comentário; nunca devolve quem avaliou; is_mine só é
--      verdadeiro para o autor (esconde o «Denunciar» na sua).
--    * order_json passa a levar review, review_deadline e report_deadline
--      (corpo do F3 mais os três campos).
-- ---------------------------------------------------------------------------
create function private.recalc_store_rating(p_store_id uuid)
returns void
language sql
volatile
set search_path = ''
as $$
  update public.stores s
     set rating_count = r.n, rating_avg = r.avg
    from (select count(*)::integer as n, round(avg(rating), 1) as avg
            from public.reviews
           where store_id = p_store_id and moderation_status = 'visible') r
   where s.id = p_store_id;
$$;
revoke execute on function private.recalc_store_rating(uuid) from public, anon, authenticated;

create function public.create_review(p_order_id uuid, p_rating integer, p_comment text default null)
returns table (id uuid, rating smallint, comment text, created_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := private.require_user();
  v_order public.orders;
  v_owner uuid;
  v_review public.reviews;
begin
  select * into v_order from public.orders o where o.id = p_order_id and o.buyer_id = v_uid for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if v_order.status <> 'completed' then
    raise exception using errcode = 'P0001', message = 'NOT_ALLOWED';
  end if;
  if v_order.completed_at <= now() - interval '30 days' then
    raise exception using errcode = 'P0001', message = 'REVIEW_WINDOW_CLOSED';
  end if;
  if exists (select 1 from public.reviews r where r.order_id = p_order_id) then
    raise exception using errcode = 'P0001', message = 'ALREADY_REVIEWED';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception using errcode = 'P0001', message = 'INVALID_RATING';
  end if;
  if char_length(private.normalize_multiline(p_comment)) > 500 then
    raise exception using errcode = 'P0001', message = 'INVALID_TEXT';
  end if;

  select s.owner_id into v_owner from public.stores s where s.id = v_order.store_id for update;
  begin
    insert into public.reviews (order_id, store_id, buyer_id, rating, comment)
    values (p_order_id, v_order.store_id, v_uid, p_rating, p_comment)
    returning * into v_review;
  exception
    when unique_violation then
      raise exception using errcode = 'P0001', message = 'ALREADY_REVIEWED';
    when check_violation then
      raise exception using errcode = 'P0001', message = 'INVALID_TEXT';
  end;
  perform private.recalc_store_rating(v_order.store_id);
  perform private.notify(v_owner, 'review_received', p_order_id, null);
  return query select v_review.id, v_review.rating, v_review.comment, v_review.created_at;
end;
$$;
revoke execute on function public.create_review(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.create_review(uuid, integer, text) to authenticated;

create function public.list_store_reviews(
  p_slug text, p_cursor_at timestamptz default null, p_cursor_id uuid default null, p_limit integer default 20)
returns table (id uuid, rating smallint, comment text, created_at timestamptz, is_mine boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_store uuid;
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
begin
  if (p_cursor_at is null) <> (p_cursor_id is null) then
    raise exception using errcode = 'P0001', message = 'INVALID_CURSOR';
  end if;
  select s.id into v_store from public.stores s where s.slug = p_slug and s.status = 'approved';
  if v_store is null then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  return query
    select r.id, r.rating, r.comment, r.created_at, coalesce(r.buyer_id = v_uid, false)
      from public.reviews r
     where r.store_id = v_store and r.moderation_status = 'visible' and r.comment is not null
       and (p_cursor_at is null or (r.created_at, r.id) < (p_cursor_at, p_cursor_id))
     order by r.created_at desc, r.id desc
     limit v_limit;
end;
$$;
revoke execute on function public.list_store_reviews(text, timestamptz, uuid, integer) from public, anon, authenticated;
grant execute on function public.list_store_reviews(text, timestamptz, uuid, integer) to anon, authenticated;

-- O pedido (comprador e vendedor) passa a levar a avaliação e os prazos:
-- review_deadline (30 dias depois da conclusão) e report_deadline (30 dias
-- depois da conclusão ou do cancelamento; nulo em curso).
create or replace function private.order_json(p_order_id uuid, p_for_buyer boolean)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', o.id,
    'code', o.code::text,
    'status', o.status,
    'agreement_status', d.agreement_status,
    'store', jsonb_build_object('name', s.name, 'slug', s.slug),
    'buyer_display_name', o.buyer_display_name,
    'total_kz', o.total_kz,
    'created_at', o.created_at,
    'accepted_at', o.accepted_at,
    'ready_at', o.ready_at,
    'delivered_at', o.delivered_at,
    'completed_at', o.completed_at,
    'cancelled_at', o.cancelled_at,
    'completed_by', o.completed_by,
    'cancelled_by', o.cancelled_by,
    'cancel_reason_code', o.cancel_reason_code,
    'cancel_reason_text', o.cancel_reason_text,
    'rejected_reason', o.rejected_reason,
    'last_proposal_id', (select max(p.id) from public.delivery_proposals p where p.order_id = o.id),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'product_id', i.product_id, 'product_name', i.product_name,
               'unit_price_kz', i.unit_price_kz, 'quantity', i.quantity) order by i.product_name, i.id)
        from public.order_items i where i.order_id = o.id), '[]'::jsonb),
    'delivery', jsonb_build_object(
      'mode', d.mode, 'building', d.building, 'room', d.room, 'meeting_point', d.meeting_point,
      'preferred_at', d.preferred_at, 'notes', d.notes, 'agreed_at', d.agreed_at),
    'proposals', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'by_role', p.by_role, 'mode', p.mode, 'building', p.building, 'room', p.room,
               'meeting_point', p.meeting_point, 'time_at', p.time_at, 'message', p.message,
               'created_at', p.created_at) order by p.id)
        from public.delivery_proposals p where p.order_id = o.id), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('type', e.type, 'actor_role', e.actor_role, 'created_at', e.created_at)
                       order by e.created_at, e.id)
        from public.order_events e where e.order_id = o.id), '[]'::jsonb),
    'review', (
      select jsonb_build_object('rating', r.rating, 'comment', r.comment, 'created_at', r.created_at)
        from public.reviews r where r.order_id = o.id),
    'review_deadline', o.completed_at + interval '30 days',
    'report_deadline', coalesce(o.completed_at, o.cancelled_at) + interval '30 days'
  ) || case when p_for_buyer then jsonb_build_object('checkout_group_id', o.checkout_group_id) else '{}'::jsonb end
    from public.orders o
    join public.stores s on s.id = o.store_id
    join public.order_delivery_details d on d.order_id = o.id
   where o.id = p_order_id;
$$;
revoke execute on function private.order_json(uuid, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Denúncias por RPC (Task 4). create_report(kind, id, motivo, descrição):
--    * kind 'product', 'store' e 'review' denunciam diretamente: o alvo tem
--      de estar visível no catálogo (NOT_FOUND) e não ser de quem denuncia
--      (NOT_ALLOWED).
--    * kind 'order': o servidor decide o alvo pelo papel de quem chama. O
--      comprador denuncia a loja (com o pedido) em entregue, ou concluído ou
--      cancelado há ≤ 30 dias; o dono da loja denuncia o comprador (com o
--      pedido) se o pedido chegou a ser aceite, em curso ou até 30 dias
--      depois de concluído ou cancelado. Não exige a loja visível.
--    * Limite: 20 por pessoa em 24 horas (RATE_LIMITED), contado com um
--      trinco consultivo por denunciante (dois envios ao mesmo tempo não
--      passam os 20). Repetida aberta: ALREADY_REPORTED (índices únicos).
--    * Não notifica ninguém e não devolve nada além do id.
-- ---------------------------------------------------------------------------
create function public.create_report(
  p_kind text, p_id uuid, p_reason public.report_reason, p_description text default null)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  v_product uuid;
  v_store uuid;
  v_user uuid;
  v_review uuid;
  v_order uuid;
  v_owner uuid;
  v_o public.orders;
  v_allowed public.report_reason[];
  v_desc text := nullif(private.normalize_multiline(p_description), '');
  v_new uuid;
begin
  if p_kind is null or p_kind not in ('product', 'store', 'review', 'order') then
    raise exception using errcode = 'P0001', message = 'INVALID_INPUT';
  end if;

  perform pg_advisory_xact_lock(hashtext('public.reports:' || v_uid::text));
  if (select count(*) from public.reports r
       where r.reporter_id = v_uid and r.created_at > now() - interval '24 hours') >= 20 then
    raise exception using errcode = 'P0001', message = 'RATE_LIMITED';
  end if;

  if p_kind = 'product' then
    select p.id, s.owner_id into v_product, v_owner
      from public.products p join public.stores s on s.id = p.store_id
     where p.id = p_id and public.is_listed_product(p.id);
    if v_product is null then
      raise exception using errcode = 'P0001', message = 'NOT_FOUND';
    end if;
    v_allowed := array['expired', 'forbidden_product', 'misleading', 'personal_contacts', 'other'];
  elsif p_kind = 'store' then
    select s.id, s.owner_id into v_store, v_owner
      from public.stores s where s.id = p_id and s.status = 'approved';
    if v_store is null then
      raise exception using errcode = 'P0001', message = 'NOT_FOUND';
    end if;
    v_allowed := array['forbidden_products', 'offensive', 'scam', 'other'];
  elsif p_kind = 'review' then
    select r.id, r.buyer_id into v_review, v_owner
      from public.reviews r join public.stores s on s.id = r.store_id
     where r.id = p_id and r.moderation_status = 'visible' and s.status = 'approved';
    if v_review is null then
      raise exception using errcode = 'P0001', message = 'NOT_FOUND';
    end if;
    v_allowed := array['offensive', 'personal_data', 'off_topic', 'other'];
  else
    select o.* into v_o from public.orders o where o.id = p_id;
    select s.owner_id into v_owner from public.stores s where s.id = v_o.store_id;
    if v_o.id is null or (v_o.buyer_id <> v_uid and v_owner <> v_uid) then
      raise exception using errcode = 'P0001', message = 'NOT_FOUND';
    end if;
    v_order := v_o.id;
    if coalesce(v_o.completed_at, v_o.cancelled_at) <= now() - interval '30 days' then
      raise exception using errcode = 'P0001', message = 'NOT_ALLOWED';
    end if;
    if v_o.buyer_id = v_uid then
      if v_o.status not in ('delivered', 'completed', 'cancelled') then
        raise exception using errcode = 'P0001', message = 'NOT_ALLOWED';
      end if;
      v_store := v_o.store_id;
      v_allowed := array['not_received', 'different_item', 'quality', 'seller_behaviour', 'other'];
    else
      if v_o.accepted_at is null then
        raise exception using errcode = 'P0001', message = 'NOT_ALLOWED';
      end if;
      v_user := v_o.buyer_id;
      v_allowed := array['no_show', 'offensive', 'other'];
    end if;
    v_owner := null;
  end if;

  if v_owner = v_uid then
    raise exception using errcode = 'P0001', message = 'NOT_ALLOWED';
  end if;
  if p_reason is null or not (p_reason = any (v_allowed)) then
    raise exception using errcode = 'P0001', message = 'INVALID_REASON';
  end if;
  if p_reason = 'other' and v_desc is null then
    raise exception using errcode = 'P0001', message = 'DESCRIPTION_REQUIRED';
  end if;
  if char_length(v_desc) > 500 then
    raise exception using errcode = 'P0001', message = 'INVALID_TEXT';
  end if;

  begin
    insert into public.reports (reporter_id, product_id, store_id, reported_user_id, review_id, order_id, reason, description)
    values (v_uid, v_product, v_store, v_user, v_review, v_order, p_reason, v_desc)
    returning id into v_new;
  exception
    when unique_violation then
      raise exception using errcode = 'P0001', message = 'ALREADY_REPORTED';
    when check_violation then
      raise exception using errcode = 'P0001', message = 'INVALID_TEXT';
  end;
  return v_new;
end;
$$;
revoke execute on function public.create_report(text, uuid, public.report_reason, text) from public, anon, authenticated;
grant execute on function public.create_report(text, uuid, public.report_reason, text) to authenticated;

-- A lista do comprador (C10) diz se o pedido ainda se pode avaliar (concluído há
-- menos de 30 dias e sem avaliação). As colunas de saída mudam: drop e create.
drop function public.list_my_orders(text, timestamptz, uuid, integer);
create function public.list_my_orders(
  p_filter text, p_cursor_at timestamptz default null, p_cursor_id uuid default null, p_limit integer default 20)
returns table (
  id uuid,
  code text,
  checkout_group_id uuid,
  status public.order_status,
  agreement_status public.agreement_status,
  store_name text,
  store_slug text,
  item_count integer,
  total_kz integer,
  mode public.delivery_mode,
  building text,
  room text,
  meeting_point text,
  created_at timestamptz,
  needs_action boolean,
  can_review boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := private.require_user();
  v_statuses public.order_status[] := private.check_list_args(p_filter, false, p_cursor_at, p_cursor_id);
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
begin
  return query
    select o.id, o.code::text, o.checkout_group_id, o.status, d.agreement_status, s.name, s.slug,
           (select count(*)::integer from public.order_items i where i.order_id = o.id),
           o.total_kz, d.mode, d.building, d.room, d.meeting_point, o.created_at,
           (o.status = 'delivered' or (o.status = 'accepted' and d.agreement_status = 'seller_counter')),
           (o.status = 'completed' and o.completed_at > now() - interval '30 days'
            and not exists (select 1 from public.reviews r where r.order_id = o.id))
      from public.orders o
      join public.stores s on s.id = o.store_id
      join public.order_delivery_details d on d.order_id = o.id
     where o.buyer_id = v_uid
       and o.status = any (v_statuses)
       and (p_cursor_at is null or (o.created_at, o.id) < (p_cursor_at, p_cursor_id))
     order by o.created_at desc, o.id desc
     limit v_limit;
end;
$$;
revoke execute on function public.list_my_orders(text, timestamptz, uuid, integer) from public, anon, authenticated;
grant execute on function public.list_my_orders(text, timestamptz, uuid, integer) to authenticated;
