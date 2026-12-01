-- F4b1 · Moderação (desenho: docs/superpowers/specs/2026-12-01-f4b1-moderacao-design.md).
--
-- 1. Esquema (Task 2): o registo das ações de moderação, o motivo da
--    suspensão, a decisão das denúncias e as notificações de produto e de
--    denúncia. Tabelas pequenas: os índices criam-se dentro da migração.

-- ---------------------------------------------------------------------------
-- 1. Tipos
-- ---------------------------------------------------------------------------
create type public.moderation_action as enum ('hide', 'show');
create type public.suspension_reason as enum ('confirmed_reports', 'forbidden_products', 'owner_request', 'other');
create type public.report_resolution as enum ('hidden', 'suspended', 'warning', 'no_action');

-- Os valores novos só são usados em corpos de funções nesta migração.
alter type public.notification_type add value 'product_hidden';
alter type public.notification_type add value 'product_shown';
alter type public.notification_type add value 'store_suspended';
alter type public.notification_type add value 'store_reactivated';
alter type public.notification_type add value 'report_resolved';

-- ---------------------------------------------------------------------------
-- 2. Registo das ações de moderação (só acrescenta). Um alvo por linha:
--    produto ou avaliação; as suspensões ficam em store_decisions.
-- ---------------------------------------------------------------------------
create table public.moderation_actions (
  id bigint generated always as identity primary key,
  admin_id uuid not null references auth.users (id) on delete restrict,
  product_id uuid null references public.products (id) on delete restrict,
  review_id uuid null references public.reviews (id) on delete restrict,
  action public.moderation_action not null,
  -- O motivo que o dono vê (obrigatório ao ocultar).
  reason text null
    check (
      reason = btrim(reason) and reason ~ '[^[:space:]]' and reason !~ '[[:cntrl:]]' and char_length(reason) <= 280
    ),
  -- Nota interna, nunca sai da administração.
  note text null
    check (
      note = btrim(note, E' \n') and note ~ '[^[:space:]]'
      and translate(note, E'\n', '') !~ '[[:cntrl:]]' and char_length(note) <= 500
    ),
  report_id uuid null references public.reports (id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint moderation_actions_one_target check (num_nonnulls(product_id, review_id) = 1),
  constraint moderation_actions_hide_has_reason check (action <> 'hide' or reason is not null)
);
create index moderation_actions_product_id_created_at_idx on public.moderation_actions (product_id, created_at);
create index moderation_actions_review_id_created_at_idx on public.moderation_actions (review_id, created_at);
create index moderation_actions_admin_id_idx on public.moderation_actions (admin_id);
create index moderation_actions_report_id_idx on public.moderation_actions (report_id);

alter table public.moderation_actions enable row level security;
revoke all on public.moderation_actions from public, anon, authenticated, service_role;
grant select, insert on public.moderation_actions to service_role;

create function private.normalize_moderation_text()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.reason := private.normalize_text(new.reason);
  new.note := nullif(private.normalize_multiline(new.note), '');
  if new.reason ~ '[[:cntrl:]]' or translate(new.note, E'\n', '') ~ '[[:cntrl:]]' then
    raise exception using errcode = '23514', message = 'INVALID_TEXT';
  end if;
  return new;
end;
$$;
revoke execute on function private.normalize_moderation_text() from public, anon, authenticated;
create trigger normalize_moderation_text
  before insert on public.moderation_actions
  for each row execute function private.normalize_moderation_text();

-- ---------------------------------------------------------------------------
-- 3. Motivo da suspensão (a message é a nota para o dono) e decisão da
--    denúncia (o resolution existente é a nota interna).
-- ---------------------------------------------------------------------------
alter table public.store_decisions add column suspension_reason public.suspension_reason null;
alter table public.store_decisions add constraint store_decisions_suspension_reason_consistent
  check ((decision = 'suspended') = (suspension_reason is not null));

alter table public.reports add column resolution_code public.report_resolution null;
alter table public.reports drop constraint reports_resolution_recorded;
alter table public.reports add constraint reports_resolution_recorded check (
  (status = 'resolved') = (resolved_at is not null)
  and (status = 'resolved') = (resolved_by is not null)
  and (status = 'resolved') = (resolution_code is not null)
  and (status = 'resolved' or resolution is null));

-- ---------------------------------------------------------------------------
-- 4. Notificações de produto (com o produto e a loja) e de denúncia (sem
--    alvo: quem denunciou não sabe a decisão).
-- ---------------------------------------------------------------------------
alter table public.notifications
  add column product_id uuid null references public.products (id) on delete cascade;
create index notifications_product_id_idx on public.notifications (product_id);
alter table public.notifications drop constraint notifications_target_by_type;
alter table public.notifications add constraint notifications_target_by_type check (
  case
    when type::text in ('store_approved', 'store_rejected', 'store_suspended', 'store_reactivated') then
      store_id is not null and order_id is null and product_id is null
    when type::text in ('product_hidden', 'product_shown') then
      product_id is not null and store_id is not null and order_id is null
    when type::text = 'report_resolved' then
      store_id is null and order_id is null and product_id is null
    else
      order_id is not null and store_id is null and product_id is null
  end);

-- Correção do F4a (revisão final): create_review bloqueia a loja com
-- FOR NO KEY UPDATE (não bloqueia as FKs dos checkouts e produtos dela).
create or replace function public.create_review(p_order_id uuid, p_rating integer, p_comment text default null)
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

  select s.owner_id into v_owner from public.stores s where s.id = v_order.store_id for no key update;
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

-- As notificações de produto trazem o produto (id e nome). As colunas de
-- saída mudam: drop e create.
drop function public.list_my_notifications(timestamptz, uuid, integer);
create function public.list_my_notifications(
  p_cursor_at timestamptz default null, p_cursor_id uuid default null, p_limit integer default 20)
returns table (
  id uuid,
  type public.notification_type,
  order_id uuid,
  order_code text,
  store_id uuid,
  store_name text,
  store_slug text,
  for_seller boolean,
  buyer_display_name text,
  product_id uuid,
  product_name text,
  read_at timestamptz,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := private.require_user();
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
begin
  if (p_cursor_at is null) <> (p_cursor_id is null) then
    raise exception using errcode = 'P0001', message = 'INVALID_CURSOR';
  end if;
  return query
    select n.id, n.type, n.order_id, o.code::text, n.store_id, s.name, s.slug,
           coalesce(o.id is not null and s.owner_id = v_uid, false), o.buyer_display_name,
           n.product_id, p.name, n.read_at, n.created_at
      from public.notifications n
      left join public.orders o on o.id = n.order_id
      left join public.stores s on s.id = coalesce(n.store_id, o.store_id)
      left join public.products p on p.id = n.product_id
     where n.user_id = v_uid
       and (p_cursor_at is null or (n.created_at, n.id) < (p_cursor_at, p_cursor_id))
     order by n.created_at desc, n.id desc
     limit v_limit;
end;
$$;
revoke execute on function public.list_my_notifications(timestamptz, uuid, integer) from public, anon, authenticated;
grant execute on function public.list_my_notifications(timestamptz, uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Ações de moderação (Task 3). Só administradores (NOT_ALLOWED), e nunca
--    sobre a própria loja ou os próprios produtos (como admin_decide_store).
--    Repetir o estado atual não faz nada. Cada ação regista quem, quando e
--    porquê, avisa o dono (menos nas avaliações) e fecha as denúncias
--    abertas do alvo, avisando cada denunciante uma vez.
-- ---------------------------------------------------------------------------

-- Fecha as denúncias abertas do alvo (regra do «mesmo alvo» do F4a; com
-- p_include_store_orders, também as da loja ligadas a pedidos) e avisa cada
-- denunciante com report_resolved. Devolve quantas fechou.
create function private.close_open_reports(
  p_admin uuid, p_product uuid, p_store uuid, p_review uuid, p_user uuid, p_order uuid,
  p_include_store_orders boolean, p_resolution public.report_resolution, p_note text)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_count integer;
begin
  with closed as (
    update public.reports r
       set status = 'resolved', resolution_code = p_resolution, resolution = p_note,
           resolved_by = p_admin, resolved_at = now()
     where r.status = 'open'
       and ((p_product is not null and r.product_id = p_product)
         or (p_review is not null and r.review_id = p_review)
         or (p_store is not null and r.store_id = p_store
             and (p_include_store_orders or r.order_id is not distinct from p_order))
         or (p_user is not null and r.reported_user_id = p_user and r.order_id = p_order))
    returning r.reporter_id
  ), notified as (
    insert into public.notifications (user_id, type)
    select distinct c.reporter_id, 'report_resolved'::public.notification_type from closed c
    returning 1
  )
  select count(*) into v_count from closed;
  return v_count;
end;
$$;
revoke execute on function private.close_open_reports(uuid, uuid, uuid, uuid, uuid, uuid, boolean, public.report_resolution, text)
  from public, anon, authenticated;

-- O motivo para o dono (até 280) e a nota interna (até 500), normalizados.
create function private.moderation_texts(p_reason text, p_note text, out reason text, out note text)
language plpgsql
immutable
set search_path = ''
as $$
begin
  reason := nullif(private.normalize_text(p_reason), '');
  note := nullif(private.normalize_multiline(p_note), '');
  if char_length(reason) > 280 or reason ~ '[[:cntrl:]]'
     or char_length(note) > 500 or translate(note, E'\n', '') ~ '[[:cntrl:]]' then
    raise exception using errcode = 'P0001', message = 'INVALID_TEXT';
  end if;
end;
$$;
revoke execute on function private.moderation_texts(text, text) from public, anon, authenticated;

create function public.admin_moderate_product(
  p_id uuid, p_status public.moderation_status, p_reason text default null, p_note text default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_t record := private.moderation_texts(p_reason, p_note);
  v_current public.moderation_status;
  v_store uuid;
  v_owner uuid;
begin
  if not (select private.is_admin()) then
    raise exception using errcode = 'P0001', message = 'NOT_ALLOWED';
  end if;
  if p_status is null then
    raise exception using errcode = 'P0001', message = 'INVALID_INPUT';
  end if;
  select p.moderation_status, p.store_id, s.owner_id into v_current, v_store, v_owner
    from public.products p join public.stores s on s.id = p.store_id
   where p.id = p_id
     for no key update of p;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if v_owner = v_uid then
    raise exception using errcode = 'P0001', message = 'NOT_ALLOWED';
  end if;
  if p_status = 'hidden' and v_t.reason is null then
    raise exception using errcode = 'P0001', message = 'REASON_REQUIRED';
  end if;
  if v_current = p_status then
    return;
  end if;

  update public.products
     set moderation_status = p_status,
         moderation_reason = case when p_status = 'hidden' then v_t.reason end
   where id = p_id;
  insert into public.moderation_actions (admin_id, product_id, action, reason, note)
  values (v_uid, p_id, case when p_status = 'hidden' then 'hide' else 'show' end::public.moderation_action,
          case when p_status = 'hidden' then v_t.reason end, v_t.note);
  insert into public.notifications (user_id, type, store_id, product_id)
  values (v_owner,
          (case when p_status = 'hidden' then 'product_hidden' else 'product_shown' end)::public.notification_type,
          v_store, p_id);
  if p_status = 'hidden' then
    perform private.close_open_reports(v_uid, p_id, null, null, null, null, false, 'hidden', v_t.note);
  end if;
end;
$$;
revoke execute on function public.admin_moderate_product(uuid, public.moderation_status, text, text) from public, anon, authenticated;
grant execute on function public.admin_moderate_product(uuid, public.moderation_status, text, text) to authenticated;

create function public.admin_moderate_review(
  p_id uuid, p_status public.moderation_status, p_reason text default null, p_note text default null)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_t record := private.moderation_texts(p_reason, p_note);
  v_current public.moderation_status;
  v_store uuid;
  v_owner uuid;
begin
  if not (select private.is_admin()) then
    raise exception using errcode = 'P0001', message = 'NOT_ALLOWED';
  end if;
  if p_status is null then
    raise exception using errcode = 'P0001', message = 'INVALID_INPUT';
  end if;
  select r.moderation_status, r.store_id into v_current, v_store
    from public.reviews r where r.id = p_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  select s.owner_id into v_owner from public.stores s where s.id = v_store for no key update;
  if v_owner = v_uid then
    raise exception using errcode = 'P0001', message = 'NOT_ALLOWED';
  end if;
  if p_status = 'hidden' and v_t.reason is null then
    raise exception using errcode = 'P0001', message = 'REASON_REQUIRED';
  end if;
  if v_current = p_status then
    return;
  end if;

  update public.reviews
     set moderation_status = p_status,
         moderation_reason = case when p_status = 'hidden' then v_t.reason end
   where id = p_id;
  insert into public.moderation_actions (admin_id, review_id, action, reason, note)
  values (v_uid, p_id, case when p_status = 'hidden' then 'hide' else 'show' end::public.moderation_action,
          case when p_status = 'hidden' then v_t.reason end, v_t.note);
  perform private.recalc_store_rating(v_store);
  if p_status = 'hidden' then
    perform private.close_open_reports(v_uid, null, null, p_id, null, null, false, 'hidden', v_t.note);
  end if;
end;
$$;
revoke execute on function public.admin_moderate_review(uuid, public.moderation_status, text, text) from public, anon, authenticated;
grant execute on function public.admin_moderate_review(uuid, public.moderation_status, text, text) to authenticated;

create function public.admin_set_store_suspension(
  p_store_id uuid, p_suspended boolean, p_reason public.suspension_reason default null,
  p_note text default null, p_expected_status public.store_status default null)
returns public.store_status
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_note text := nullif(private.normalize_multiline(p_note), '');
  v_status public.store_status;
  v_owner uuid;
  v_target public.store_status := case when p_suspended then 'suspended' else 'approved' end;
begin
  if not (select private.is_admin()) then
    raise exception using errcode = 'P0001', message = 'NOT_ALLOWED';
  end if;
  if p_suspended is null then
    raise exception using errcode = 'P0001', message = 'INVALID_INPUT';
  end if;
  if char_length(v_note) > 500 or translate(v_note, E'\n', '') ~ '[[:cntrl:]]' then
    raise exception using errcode = 'P0001', message = 'INVALID_TEXT';
  end if;
  select s.status, s.owner_id into v_status, v_owner from public.stores s where s.id = p_store_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if v_owner = v_uid then
    raise exception using errcode = 'P0001', message = 'NOT_ALLOWED';
  end if;
  if p_expected_status is not null and v_status <> p_expected_status then
    raise exception using errcode = 'P0001', message = 'ALREADY_DECIDED', detail = v_status::text;
  end if;
  if v_status = v_target then
    return v_status;
  end if;
  if v_status not in ('approved', 'suspended') then
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION';
  end if;
  if p_suspended and p_reason is null then
    raise exception using errcode = 'P0001', message = 'REASON_REQUIRED';
  end if;
  if p_suspended and p_reason = 'other' and v_note is null then
    raise exception using errcode = 'P0001', message = 'MESSAGE_REQUIRED';
  end if;

  update public.stores set status = v_target, decided_at = now(), decided_by = v_uid where id = p_store_id;
  insert into public.store_decisions (store_id, admin_id, decision, message, suspension_reason)
  values (p_store_id, v_uid, (case when p_suspended then 'suspended' else 'reactivated' end)::public.store_decision,
          v_note, case when p_suspended then p_reason end);
  perform private.notify(v_owner,
    (case when p_suspended then 'store_suspended' else 'store_reactivated' end)::public.notification_type,
    null, p_store_id);
  if p_suspended then
    perform private.close_open_reports(v_uid, null, p_store_id, null, null, null, true, 'suspended', null);
  end if;
  return v_target;
end;
$$;
revoke execute on function public.admin_set_store_suspension(uuid, boolean, public.suspension_reason, text, public.store_status)
  from public, anon, authenticated;
grant execute on function public.admin_set_store_suspension(uuid, boolean, public.suspension_reason, text, public.store_status)
  to authenticated;
