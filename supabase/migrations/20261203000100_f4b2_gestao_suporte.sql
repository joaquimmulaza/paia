-- F4b2 · Gestão e suporte (desenho: docs/superpowers/specs/2026-12-01-f4b2-gestao-suporte-design.md).
--
-- 1. Esquema e cancelamento pela equipa (Task 2): o registo dos acessos aos
--    contactos, os CHECKs do cancelamento pela equipa e a transição
--    admin → cancelled (corpo do F3 mais o ator admin, que avisa os dois lados).

-- ---------------------------------------------------------------------------
-- 1. Registo dos acessos aos contactos (só acrescenta). user_id fica nulo se
--    a conta for apagada (F5): o registo do acesso mantém-se.
-- ---------------------------------------------------------------------------
create table public.admin_access_log (
  id bigint generated always as identity primary key,
  admin_id uuid not null references auth.users (id) on delete restrict,
  user_id uuid null references public.profiles (id) on delete set null,
  reason text not null
    check (reason = btrim(reason) and reason !~ '[[:cntrl:]]' and char_length(reason) between 5 and 280),
  created_at timestamptz not null default now()
);
create index admin_access_log_user_id_created_at_idx on public.admin_access_log (user_id, created_at desc);
create index admin_access_log_admin_id_idx on public.admin_access_log (admin_id);
alter table public.admin_access_log enable row level security;
revoke all on public.admin_access_log from public, anon, authenticated, service_role;
grant select, insert on public.admin_access_log to service_role;

-- ---------------------------------------------------------------------------
-- 2. Cancelado pela equipa: o motivo é obrigatório e uma proposta de local
--    nunca é da equipa (by_role também é order_party).
-- ---------------------------------------------------------------------------
alter table public.orders add constraint orders_admin_cancel_has_reason
  check (cancelled_by is distinct from 'admin' or cancel_reason_text is not null);
alter table public.delivery_proposals add constraint delivery_proposals_by_role_party
  check (by_role in ('buyer', 'seller'));

create or replace function private.transition_order(
  p_order_id uuid, p_to public.order_status, p_actor public.order_actor, p_data jsonb)
returns public.orders
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_order public.orders;
  v_from public.order_status;
  v_actor_id uuid;
  v_owner uuid;
  v_data jsonb := jsonb_strip_nulls(coalesce(p_data, '{}'));
  v_item record;
begin
  if p_actor <> 'system' then
    v_actor_id := private.require_user();
  end if;

  select o.* into v_order from public.orders o where o.id = p_order_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  v_from := v_order.status;
  if v_from = p_to then
    return v_order;
  end if;

  if not coalesce(
       (v_from = 'pending_seller' and p_to in ('accepted', 'rejected') and p_actor = 'seller')
    or (p_to = 'cancelled' and p_actor = 'buyer' and v_from in ('pending_seller', 'accepted', 'ready_for_handover'))
    or (p_to = 'cancelled' and p_actor = 'seller' and v_from in ('accepted', 'ready_for_handover'))
    or (p_to = 'cancelled' and p_actor = 'admin' and v_from in ('pending_seller', 'accepted', 'ready_for_handover'))
    or (v_from = 'accepted' and p_to = 'ready_for_handover' and p_actor = 'seller')
    or (v_from = 'ready_for_handover' and p_to = 'delivered' and p_actor = 'seller')
    or (v_from = 'delivered' and p_to = 'completed' and p_actor in ('buyer', 'system')), false) then
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION';
  end if;

  update public.orders o
     set status = p_to,
         accepted_at = case when p_to = 'accepted' then now() else o.accepted_at end,
         ready_at = case when p_to = 'ready_for_handover' then now() else o.ready_at end,
         delivered_at = case when p_to = 'delivered' then now() else o.delivered_at end,
         completed_at = case when p_to = 'completed' then now() else o.completed_at end,
         completed_by = case when p_to = 'completed'
                          then (case when p_actor = 'system' then 'auto' else 'buyer' end)::public.completed_by
                          else o.completed_by end,
         cancelled_at = case when p_to = 'cancelled' then now() else o.cancelled_at end,
         cancelled_by = case when p_to = 'cancelled' then p_actor::text::public.order_party else o.cancelled_by end,
         cancel_reason_code = case when p_to = 'cancelled'
                                then (v_data ->> 'reason_code')::public.seller_cancel_reason
                                else o.cancel_reason_code end,
         cancel_reason_text = case when p_to = 'cancelled' then v_data ->> 'reason_text' else o.cancel_reason_text end,
         rejected_reason = case when p_to = 'rejected' then v_data ->> 'reason' else o.rejected_reason end
   where o.id = p_order_id and o.status = v_from
  returning o.* into v_order;
  -- Defensivo: a linha está bloqueada, por isso o estado não pode ter mudado.
  if not found then
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION';
  end if;

  -- Repõe o stock, por ordem de produto. Nunca passa do máximo (9999): o
  -- vendedor pode ter subido o stock entretanto.
  if p_to in ('rejected', 'cancelled') then
    for v_item in
      select i.product_id, i.quantity from public.order_items i where i.order_id = p_order_id order by i.product_id
    loop
      update public.products p
         set stock = least(p.stock + v_item.quantity, 9999)
       where p.id = v_item.product_id;
    end loop;
  end if;

  insert into public.order_events (order_id, actor_id, actor_role, type, from_status, to_status, data)
  values (p_order_id, v_actor_id, p_actor,
          case p_to when 'ready_for_handover' then 'ready' else p_to::text end,
          v_from, p_to, v_data);

  select s.owner_id into v_owner from public.stores s where s.id = v_order.store_id;
  case p_to
    when 'accepted' then
      perform private.notify(v_order.buyer_id, 'order_accepted', p_order_id, null);
    when 'rejected' then
      perform private.notify(v_order.buyer_id, 'order_rejected', p_order_id, null);
    when 'cancelled' then
      if p_actor = 'admin' then
        perform private.notify(v_order.buyer_id, 'order_cancelled', p_order_id, null);
        perform private.notify(v_owner, 'order_cancelled', p_order_id, null);
      else
        perform private.notify(case when p_actor = 'buyer' then v_owner else v_order.buyer_id end,
                               'order_cancelled', p_order_id, null);
      end if;
    when 'ready_for_handover' then
      perform private.notify(v_order.buyer_id, 'order_ready', p_order_id, null);
    when 'delivered' then
      perform private.notify(v_order.buyer_id, 'order_delivered', p_order_id, null);
    when 'completed' then
      perform private.notify(v_owner, 'order_completed', p_order_id, null);
      if p_actor = 'system' then
        perform private.notify(v_order.buyer_id, 'order_completed', p_order_id, null);
      end if;
  end case;

  return v_order;
end;
$$;
revoke execute on function private.transition_order(uuid, public.order_status, public.order_actor, jsonb)
  from public, anon, authenticated;

-- O texto de um motivo da equipa: normalizado, 5 a 280 caracteres.
create function private.team_reason(p_reason text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := nullif(private.normalize_text(p_reason), '');
begin
  if v is null or char_length(v) < 5 then
    raise exception using errcode = 'P0001', message = 'REASON_REQUIRED';
  end if;
  if char_length(v) > 280 or v ~ '[[:cntrl:]]' then
    raise exception using errcode = 'P0001', message = 'INVALID_TEXT';
  end if;
  return v;
end;
$$;
revoke execute on function private.team_reason(text) from public, anon, authenticated;

-- A equipa cancela um pedido «Por aceitar», «Aceite» ou «Pronto para
-- entrega»; nunca da sua loja nem seu. expected_status diferente:
-- ALREADY_DECIDED (outra pessoa mudou o pedido entretanto).
create function public.admin_cancel_order(
  p_order_id uuid, p_reason text, p_expected_status public.order_status)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_admin();
  v_reason text := private.team_reason(p_reason);
  v_order public.orders;
begin
  select o.* into v_order from public.orders o where o.id = p_order_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if v_order.buyer_id = v_uid
     or exists (select 1 from public.stores s where s.id = v_order.store_id and s.owner_id = v_uid) then
    raise exception using errcode = 'P0001', message = 'NOT_ALLOWED';
  end if;
  if p_expected_status is not null and v_order.status <> p_expected_status then
    raise exception using errcode = 'P0001', message = 'ALREADY_DECIDED', detail = v_order.status::text;
  end if;
  if v_order.status = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'INVALID_TRANSITION';
  end if;
  perform private.transition_order(p_order_id, 'cancelled', 'admin', jsonb_build_object('reason_text', v_reason));
end;
$$;
revoke execute on function public.admin_cancel_order(uuid, text, public.order_status) from public, anon, authenticated;
grant execute on function public.admin_cancel_order(uuid, text, public.order_status) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Categorias (Task 3, A05). Só administradores. Nunca se apagam: uma
--    categoria escondida sai do Início e dos filtros, mas os produtos e as
--    lojas que a usam continuam visíveis. O slug nasce do nome e não muda
--    (os endereços ?categoria= mantêm-se).
-- ---------------------------------------------------------------------------
create function public.admin_list_categories()
returns table (
  id uuid, name text, slug text, "position" integer, is_visible boolean,
  products_count integer, stores_count integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.require_admin();
  return query
    select c.id, c.name, c.slug, c.position, c.is_visible,
           (select count(*)::integer from public.products p where p.category_id = c.id),
           (select count(*)::integer from public.stores s where s.category_id = c.id)
      from public.categories c
     order by c.position, c.name;
end;
$$;
revoke execute on function public.admin_list_categories() from public, anon, authenticated;
grant execute on function public.admin_list_categories() to authenticated;

-- Cria (p_id nulo, no fim da ordem) ou muda o nome. Devolve o id.
create function public.admin_save_category(p_id uuid, p_name text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_name text := nullif(private.normalize_text(p_name), '');
  v_base text;
  v_slug text;
  v_n integer := 2;
  v_id uuid;
begin
  perform private.require_admin();
  if v_name is null then
    raise exception using errcode = 'P0001', message = 'NAME_REQUIRED';
  end if;
  if char_length(v_name) > 40 or v_name ~ '[[:cntrl:]]' then
    raise exception using errcode = 'P0001', message = 'INVALID_TEXT';
  end if;
  -- Uma de cada vez: o nome único e a posição no fim não correm em paralelo.
  perform pg_advisory_xact_lock(hashtext('public.categories:admin'));
  if p_id is not null and not exists (select 1 from public.categories c where c.id = p_id) then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if exists (select 1 from public.categories c where lower(c.name) = lower(v_name) and c.id is distinct from p_id) then
    raise exception using errcode = 'P0001', message = 'NAME_TAKEN';
  end if;

  if p_id is not null then
    update public.categories set name = v_name where id = p_id;
    return p_id;
  end if;

  v_base := private.store_slug_base(v_name);
  if char_length(v_base) < 2 then
    v_base := 'categoria';
  end if;
  v_slug := v_base;
  while exists (select 1 from public.categories c where c.slug = v_slug) loop
    v_slug := rtrim(left(v_base, 40 - char_length('-' || v_n)), '-') || '-' || v_n;
    v_n := v_n + 1;
  end loop;
  insert into public.categories (name, slug, position)
  values (v_name, v_slug, coalesce((select max(c.position) + 1 from public.categories c), 0))
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.admin_save_category(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_save_category(uuid, text) to authenticated;

create function public.admin_set_category_visible(p_id uuid, p_visible boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if p_visible is null then
    raise exception using errcode = 'P0001', message = 'INVALID_INPUT';
  end if;
  update public.categories set is_visible = p_visible where id = p_id;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
end;
$$;
revoke execute on function public.admin_set_category_visible(uuid, boolean) from public, anon, authenticated;
grant execute on function public.admin_set_category_visible(uuid, boolean) to authenticated;

-- A ordem completa: todas as categorias, uma vez cada (como os destaques).
create function public.admin_reorder_categories(p_ids uuid[])
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ids uuid[] := coalesce(p_ids, '{}');
begin
  perform private.require_admin();
  perform pg_advisory_xact_lock(hashtext('public.categories:admin'));
  if cardinality(v_ids) <> (select count(distinct x) from unnest(v_ids) x)
     or exists (select x from unnest(v_ids) x except select c.id from public.categories c)
     or exists (select c.id from public.categories c except select x from unnest(v_ids) x) then
    raise exception using errcode = 'P0001', message = 'INVALID_INPUT';
  end if;
  update public.categories c
     set position = (o.ord - 1)::integer
    from unnest(v_ids) with ordinality as o(id, ord)
   where c.id = o.id and c.position is distinct from (o.ord - 1)::integer;
end;
$$;
revoke execute on function public.admin_reorder_categories(uuid[]) from public, anon, authenticated;
grant execute on function public.admin_reorder_categories(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Suporte (Task 4, A06). Só administradores. As listas nunca devolvem
--    contactos; os contactos só com motivo, e cada chamada fica registada em
--    admin_access_log na mesma transação.
-- ---------------------------------------------------------------------------

-- Pedidos pelo código: prefixo, sem # nem espaços, maiúsculas indiferentes.
create function public.admin_search_orders(p_q text)
returns table (
  id uuid, code text, buyer_name text, store_name text, total_kz integer,
  status public.order_status, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  -- Sem #, espaços nem maiúsculas: «# 6pl0», « 6PL 0 » e «6PL0» procuram o mesmo.
  v_q text := upper(regexp_replace(coalesce(p_q, ''), '[#[:space:]]', '', 'g'));
begin
  perform private.require_admin();
  if v_q !~ '^[A-Z0-9]{1,6}$' then
    return;
  end if;
  return query
    select o.id, o.code::text, o.buyer_display_name, s.name, o.total_kz, o.status, o.created_at
      from public.orders o
      join public.stores s on s.id = o.store_id
     where o.code::text like v_q || '%'
     order by o.created_at desc, o.id
     limit 50;
end;
$$;
revoke execute on function public.admin_search_orders(text) from public, anon, authenticated;
grant execute on function public.admin_search_orders(text) to authenticated;

-- Um pedido para o suporte: o order_json (sem telefones), o histórico, se a
-- equipa o pode cancelar e os ids do comprador e do dono (para o A06 ligar à
-- pessoa).
create function public.admin_get_order(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_admin();
  v_order public.orders;
  v_owner uuid;
begin
  select o.* into v_order from public.orders o
   where o.code = private.normalize_order_code(regexp_replace(btrim(coalesce(p_code, '')), '^#', ''));
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  select s.owner_id into v_owner from public.stores s where s.id = v_order.store_id;
  return private.order_json(v_order.id, false) || jsonb_build_object(
    'buyer_id', v_order.buyer_id,
    'owner_id', v_owner,
    'can_cancel', v_order.status in ('pending_seller', 'accepted', 'ready_for_handover')
                  and v_uid is distinct from v_order.buyer_id and v_uid is distinct from v_owner);
end;
$$;
revoke execute on function public.admin_get_order(text) from public, anon, authenticated;
grant execute on function public.admin_get_order(text) to authenticated;

-- Os pedidos de uma pessoa: os que fez (bought) e os da loja dela (sold).
create function public.admin_list_user_orders(p_user_id uuid)
returns table (code text, role text, status public.order_status, total_kz integer, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.require_admin();
  return query
    select o.code::text, case when o.buyer_id = p_user_id then 'bought' else 'sold' end,
           o.status, o.total_kz, o.created_at
      from public.orders o
     where o.buyer_id = p_user_id
        or o.store_id in (select s.id from public.stores s where s.owner_id = p_user_id)
     order by o.created_at desc, o.id
     limit 50;
end;
$$;
revoke execute on function public.admin_list_user_orders(uuid) from public, anon, authenticated;
grant execute on function public.admin_list_user_orders(uuid) to authenticated;

-- Pessoas pelo nome (2 letras ou mais), sem contactos.
create function public.admin_search_users(p_q text)
returns table (
  id uuid, short_name text, affiliation public.affiliation, store_name text,
  store_status public.store_status, orders_count integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_q text := public.search_key(coalesce(p_q, ''));
begin
  perform private.require_admin();
  if char_length(v_q) < 2 then
    raise exception using errcode = 'P0001', message = 'INVALID_FILTER';
  end if;
  return query
    select pr.id, private.short_name(pr.full_name), pr.affiliation, s.name, s.status,
           (select count(*)::integer from public.orders o where o.buyer_id = pr.id)
      from public.profiles pr
      left join public.stores s on s.owner_id = pr.id
     where public.search_key(pr.full_name) like '%' || v_q || '%'
     order by pr.full_name, pr.id
     limit 50;
end;
$$;
revoke execute on function public.admin_search_users(text) from public, anon, authenticated;
grant execute on function public.admin_search_users(text) to authenticated;

-- Uma pessoa pelo id (o A06c aberto a partir de um pedido), sem contactos.
create function public.admin_get_user(p_user_id uuid)
returns table (
  id uuid, short_name text, affiliation public.affiliation, store_name text,
  store_status public.store_status, orders_count integer, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.require_admin();
  return query
    select pr.id, private.short_name(pr.full_name), pr.affiliation, s.name, s.status,
           (select count(*)::integer from public.orders o where o.buyer_id = pr.id), pr.created_at
      from public.profiles pr
      left join public.stores s on s.owner_id = pr.id
     where pr.id = p_user_id;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
end;
$$;
revoke execute on function public.admin_get_user(uuid) from public, anon, authenticated;
grant execute on function public.admin_get_user(uuid) to authenticated;

-- Os contactos de uma pessoa, só com motivo. Regista o acesso.
create function public.admin_get_user_contacts(p_user_id uuid, p_reason text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_admin();
  v_reason text := private.team_reason(p_reason);
  v_profile public.profiles;
  v_result jsonb;
begin
  if p_user_id = v_uid then
    raise exception using errcode = 'P0001', message = 'NOT_ALLOWED';
  end if;
  select * into v_profile from public.profiles where id = p_user_id;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  insert into public.admin_access_log (admin_id, user_id, reason) values (v_uid, p_user_id, v_reason);
  select jsonb_build_object(
    'full_name', v_profile.full_name,
    'email', (select u.email from auth.users u where u.id = p_user_id),
    'phone', v_profile.phone,
    'affiliation', v_profile.affiliation,
    'academic', (select jsonb_build_object('course', a.course, 'curricular_year', a.curricular_year,
                                           'shift', a.shift, 'class_group', a.class_group)
                   from public.academic_info a where a.user_id = p_user_id))
    into v_result;
  return v_result;
end;
$$;
revoke execute on function public.admin_get_user_contacts(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_get_user_contacts(uuid, text) to authenticated;

-- Os últimos 20 acessos aos contactos de uma pessoa.
create function public.admin_list_user_access(p_user_id uuid)
returns table (admin_name text, reason text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.require_admin();
  return query
    select private.short_name(pr.full_name), l.reason, l.created_at
      from public.admin_access_log l
      left join public.profiles pr on pr.id = l.admin_id
     where l.user_id = p_user_id
     order by l.created_at desc, l.id desc
     limit 20;
end;
$$;
revoke execute on function public.admin_list_user_access(uuid) from public, anon, authenticated;
grant execute on function public.admin_list_user_access(uuid) to authenticated;

-- As notificações de pedido dizem quem cancelou (a equipa tem o seu texto).
-- As colunas de saída mudam: drop e create (corpo do F4b1 mais a coluna).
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
  order_cancelled_by public.order_party,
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
           n.product_id, p.name, o.cancelled_by, n.read_at, n.created_at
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
