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
