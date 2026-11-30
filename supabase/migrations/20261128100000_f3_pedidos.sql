-- F3 · Pedidos: carrinho no servidor, checkout com um pedido por loja, ciclo
-- do pedido, acordo de local e notificações na aplicação.
-- Tudo o que muda pedidos passa por RPCs SECURITY DEFINER (secções seguintes);
-- o cliente não tem grants de escrita em nenhuma tabela nova e só lê
-- diretamente cart_items e notifications (as próprias linhas). Esta migração
-- só acrescenta; as do F0 ao F2 ficam como estão.
--
-- Secções:
--   1. Tipos e tabelas (Task 2)
--   2. Carrinho, RLS, grants e Realtime (Task 2)
--   (as tarefas 3 a 5 acrescentam as secções 3 e seguintes no fim do ficheiro)

-- ---------------------------------------------------------------------------
-- 1. Tipos e tabelas.
--    * Colunas do desenho técnico §6, com preferred_at / time_at
--      (timestamptz nulo = «O mais cedo possível») em vez de texto.
--    * Os CHECK guardam as invariantes do §6 e a coerência entre o estado e
--      as colunas de cada estado; são a última barreira (as RPCs validam a
--      entrada antes e dão erros P0001 próprios).
--    * Os textos gravados já vêm normalizados pelas RPCs: sem espaços nas
--      pontas, com pelo menos um carácter visível e sem caracteres de
--      controlo (as observações e mensagens aceitam \n).
--    * FKs: cascade só em cart_items (produto e perfil), order_items e
--      order_delivery_details (partes do pedido) e notifications; restrict
--      no resto. O histórico (delivery_proposals, order_events) nunca é
--      apagado em cascata. Cada FK tem um índice cuja primeira coluna é a
--      da FK.
--    * delivery_proposals e order_events são só de acrescentar e usam
--      bigint identity (internos). notifications usa uuid porque o id vai ao
--      cliente (cursor e mark_notifications_read).
-- ---------------------------------------------------------------------------
create type public.order_status as enum (
  'pending_seller', 'accepted', 'ready_for_handover', 'delivered', 'completed', 'rejected', 'cancelled');
create type public.delivery_mode as enum ('classroom', 'meeting_point', 'arrange');
create type public.agreement_status as enum ('buyer_proposed', 'seller_counter', 'agreed');
create type public.order_party as enum ('buyer', 'seller');
create type public.order_actor as enum ('buyer', 'seller', 'admin', 'system');
create type public.seller_cancel_reason as enum ('buyer_no_show', 'buyer_gave_up');
create type public.completed_by as enum ('buyer', 'auto');
create type public.notification_type as enum (
  'order_new', 'order_accepted', 'order_rejected', 'order_cancelled', 'location_proposed', 'location_agreed',
  'order_ready', 'order_delivered', 'order_completed', 'store_approved', 'store_rejected');

-- Carrinho no servidor (vários aparelhos). Uma linha por produto. A
-- quantidade fica entre 1 e 99; o stock volta a ser validado no checkout.
create table public.cart_items (
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  quantity integer not null check (quantity between 1 and 99),
  added_at timestamptz not null default now(),
  primary key (user_id, product_id)
);
create index cart_items_product_id_idx on public.cart_items (product_id);

-- Um checkout: junta os pedidos (um por loja) criados de uma vez. O
-- request_id, gerado pelo cliente, torna o checkout idempotente.
create table public.checkout_groups (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles (id) on delete restrict,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  constraint checkout_groups_buyer_id_request_id_key unique (buyer_id, request_id),
  -- Alvo da FK composta de orders: o comprador do pedido é o do grupo.
  constraint checkout_groups_id_buyer_id_key unique (id, buyer_id)
);
-- Serve o limite de checkouts por hora.
create index checkout_groups_buyer_id_created_at_idx on public.checkout_groups (buyer_id, created_at);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  -- 6 caracteres sem 0, O, 1, I nem L.
  code char(6) not null unique check (code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$'),
  checkout_group_id uuid not null,
  buyer_id uuid not null references public.profiles (id) on delete restrict,
  store_id uuid not null references public.stores (id) on delete restrict,
  -- Primeiro nome e inicial («Marta S.»), copiado na criação: o único dado
  -- do comprador que o vendedor vê antes de aceitar.
  buyer_display_name text not null
    check (
      buyer_display_name = btrim(buyer_display_name) and buyer_display_name ~ '[^[:space:]]'
      and buyer_display_name !~ '[[:cntrl:]]' and char_length(buyer_display_name) <= 124
    ),
  status public.order_status not null default 'pending_seller',
  total_kz integer not null check (total_kz > 0),
  accepted_at timestamptz null,
  ready_at timestamptz null,
  delivered_at timestamptz null,
  completed_at timestamptz null,
  completed_by public.completed_by null,
  cancelled_at timestamptz null,
  cancelled_by public.order_party null,
  cancel_reason_code public.seller_cancel_reason null,
  -- Texto livre do motivo do cancelamento (comprador ou vendedor).
  cancel_reason_text text null
    check (
      cancel_reason_text = btrim(cancel_reason_text, E' \n') and cancel_reason_text ~ '[^[:space:]]'
      and translate(cancel_reason_text, E'\n', '') !~ '[[:cntrl:]]' and char_length(cancel_reason_text) <= 280
    ),
  rejected_reason text null
    check (
      rejected_reason = btrim(rejected_reason, E' \n') and rejected_reason ~ '[^[:space:]]'
      and translate(rejected_reason, E'\n', '') !~ '[[:cntrl:]]' and char_length(rejected_reason) <= 280
    ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- O comprador do pedido é o do grupo de checkout.
  constraint orders_checkout_group_buyer_fkey foreign key (checkout_group_id, buyer_id)
    references public.checkout_groups (id, buyer_id) on delete restrict,
  -- Um pedido por loja em cada checkout (serve também a FK composta).
  constraint orders_checkout_group_id_store_id_key unique (checkout_group_id, store_id),
  -- Aceite ou posterior tem accepted_at; pending_seller e rejected nunca
  -- foram aceites. Um cancelado pode ter sido aceite ou não.
  constraint orders_accepted_recorded check (
    (status in ('accepted', 'ready_for_handover', 'delivered', 'completed') and accepted_at is not null)
    or (status in ('pending_seller', 'rejected') and accepted_at is null)
    or status = 'cancelled'),
  -- Pronto de ready_for_handover em diante; um cancelado pode ter passado
  -- por pronto. Nos outros estados, nulo.
  constraint orders_ready_recorded check (
    (status in ('ready_for_handover', 'delivered', 'completed') and ready_at is not null)
    or (status in ('pending_seller', 'accepted', 'rejected') and ready_at is null)
    or status = 'cancelled'),
  -- Entregue em delivered e completed; nulo em todos os outros (não se
  -- cancela depois de entregue).
  constraint orders_delivered_recorded check ((status in ('delivered', 'completed')) = (delivered_at is not null)),
  -- As datas do ciclo seguem a ordem do ciclo (as nulas não contam).
  constraint orders_lifecycle_dates_ordered check (
    (accepted_at is null or ready_at is null or accepted_at <= ready_at)
    and (ready_at is null or delivered_at is null or ready_at <= delivered_at)
    and (delivered_at is null or completed_at is null or delivered_at <= completed_at)),
  -- Concluído se e só se tem data e autor da conclusão.
  constraint orders_completed_recorded check (
    (status = 'completed') = (completed_at is not null)
    and (status = 'completed') = (completed_by is not null)),
  -- Cancelado se e só se tem data e autor do cancelamento.
  constraint orders_cancelled_recorded check (
    (status = 'cancelled') = (cancelled_at is not null)
    and (status = 'cancelled') = (cancelled_by is not null)),
  -- O código do motivo existe se e só se foi o vendedor a cancelar.
  constraint orders_cancel_reason_code_consistent check (
    (cancelled_by is not distinct from 'seller') = (cancel_reason_code is not null)),
  constraint orders_cancel_reason_text_consistent check (status = 'cancelled' or cancel_reason_text is null),
  constraint orders_rejected_reason_consistent check (status = 'rejected' or rejected_reason is null),
  -- Alvo da FK composta de order_items: o item é da loja do pedido.
  constraint orders_id_store_id_key unique (id, store_id)
);
create index orders_buyer_id_created_at_idx on public.orders (buyer_id, created_at desc, id desc);
create index orders_store_id_status_created_at_idx on public.orders (store_id, status, created_at desc, id desc);
-- A conclusão automática procura os entregues há mais de 2 dias.
create index orders_delivered_at_idx on public.orders (delivered_at) where status = 'delivered';

-- Alvo da FK composta de order_items: o produto do item é da loja do item.
-- Tabela pequena; o índice é criado dentro da migração.
alter table public.products add constraint products_id_store_id_key unique (id, store_id);

-- Linhas do pedido: o nome e o preço são uma cópia do momento da compra.
-- store_id liga o item ao pedido e ao produto pela mesma loja (FKs
-- compostas): um pedido nunca tem produtos de outra loja.
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null,
  store_id uuid not null,
  -- restrict (FK composta abaixo): um produto já pedido não se apaga
  -- (trigger prevent_delete_ordered_product, com PRODUCT_HAS_ORDERS).
  product_id uuid not null,
  product_name text not null
    check (
      product_name = btrim(product_name) and product_name ~ '[^[:space:]]' and product_name !~ '[[:cntrl:]]'
      and char_length(product_name) between 1 and 80
    ),
  unit_price_kz integer not null check (unit_price_kz > 0),
  quantity integer not null check (quantity between 1 and 99),
  constraint order_items_order_id_product_id_key unique (order_id, product_id),
  constraint order_items_order_fkey foreign key (order_id, store_id)
    references public.orders (id, store_id) on delete cascade,
  constraint order_items_product_fkey foreign key (product_id, store_id)
    references public.products (id, store_id) on delete restrict
);
-- A unique (order_id, product_id) serve a FK do pedido (order_id à frente);
-- este serve a do produto e o trigger PRODUCT_HAS_ORDERS.
create index order_items_product_id_store_id_idx on public.order_items (product_id, store_id);

-- Local por modalidade, partilhado pelo estado atual e pelas propostas:
--   classroom: bloco e sala (até 40), sem ponto de encontro;
--   meeting_point: ponto de encontro (até 120), sem bloco nem sala;
--   arrange: sem local.
-- O estado atual do acordo de local de cada pedido.
create table public.order_delivery_details (
  order_id uuid primary key references public.orders (id) on delete cascade,
  mode public.delivery_mode not null,
  building text null
    check (building = btrim(building) and building ~ '[^[:space:]]' and building !~ '[[:cntrl:]]'
           and char_length(building) <= 40),
  room text null
    check (room = btrim(room) and room ~ '[^[:space:]]' and room !~ '[[:cntrl:]]' and char_length(room) <= 40),
  meeting_point text null
    check (meeting_point = btrim(meeting_point) and meeting_point ~ '[^[:space:]]'
           and meeting_point !~ '[[:cntrl:]]' and char_length(meeting_point) <= 120),
  -- Nulo = «O mais cedo possível».
  preferred_at timestamptz null,
  notes text null
    check (
      notes = btrim(notes, E' \n') and notes ~ '[^[:space:]]'
      and translate(notes, E'\n', '') !~ '[[:cntrl:]]' and char_length(notes) <= 280
    ),
  agreement_status public.agreement_status not null default 'buyer_proposed',
  agreed_at timestamptz null,
  updated_at timestamptz not null default now(),
  constraint order_delivery_details_location_by_mode check (
    case mode
      when 'classroom' then building is not null and room is not null and meeting_point is null
      when 'meeting_point' then meeting_point is not null and building is null and room is null
      else building is null and room is null and meeting_point is null
    end),
  constraint order_delivery_details_agreed_recorded check (agreement_status <> 'agreed' or agreed_at is not null)
);

-- Histórico das propostas e contrapropostas de local. Só acrescenta.
create table public.delivery_proposals (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete restrict,
  by_role public.order_party not null,
  mode public.delivery_mode not null,
  building text null
    check (building = btrim(building) and building ~ '[^[:space:]]' and building !~ '[[:cntrl:]]'
           and char_length(building) <= 40),
  room text null
    check (room = btrim(room) and room ~ '[^[:space:]]' and room !~ '[[:cntrl:]]' and char_length(room) <= 40),
  meeting_point text null
    check (meeting_point = btrim(meeting_point) and meeting_point ~ '[^[:space:]]'
           and meeting_point !~ '[[:cntrl:]]' and char_length(meeting_point) <= 120),
  -- Nulo = «O mais cedo possível».
  time_at timestamptz null,
  message text null
    check (
      message = btrim(message, E' \n') and message ~ '[^[:space:]]'
      and translate(message, E'\n', '') !~ '[[:cntrl:]]' and char_length(message) <= 280
    ),
  created_at timestamptz not null default now(),
  constraint delivery_proposals_location_by_mode check (
    case mode
      when 'classroom' then building is not null and room is not null and meeting_point is null
      when 'meeting_point' then meeting_point is not null and building is null and room is null
      else building is null and room is null and meeting_point is null
    end)
);
-- Serve «a última proposta» e a lista por ordem.
create index delivery_proposals_order_id_created_at_idx on public.delivery_proposals (order_id, created_at, id);

-- Registo de todas as alterações de um pedido. Só acrescenta.
create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete restrict,
  -- Nulo só quando é o sistema (conclusão automática).
  actor_id uuid null references public.profiles (id) on delete restrict,
  actor_role public.order_actor not null,
  type text not null check (type ~ '^[a-z][a-z_]{0,39}$'),
  from_status public.order_status null,
  to_status public.order_status null,
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object'),
  created_at timestamptz not null default now(),
  constraint order_events_actor_consistent check ((actor_role = 'system') = (actor_id is null))
);
create index order_events_order_id_created_at_idx on public.order_events (order_id, created_at, id);
create index order_events_actor_id_idx on public.order_events (actor_id);

-- Notificações na aplicação. Sem título nem corpo: o cliente faz o texto a
-- partir do tipo (e do pedido ou da loja). As de pedido apontam só para o
-- pedido (a loja lê-se pelo pedido); as de loja, só para a loja.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type public.notification_type not null,
  order_id uuid null references public.orders (id) on delete cascade,
  store_id uuid null references public.stores (id) on delete cascade,
  read_at timestamptz null,
  created_at timestamptz not null default now(),
  constraint notifications_target_by_type check (
    case
      when type in ('store_approved', 'store_rejected') then store_id is not null and order_id is null
      else order_id is not null and store_id is null
    end)
);
-- Lista por cursor (created_at, id) e contagem das não lidas.
create index notifications_user_id_created_at_idx on public.notifications (user_id, created_at desc, id desc);
create index notifications_user_id_unread_idx on public.notifications (user_id) where read_at is null;
create index notifications_order_id_idx on public.notifications (order_id);
create index notifications_store_id_idx on public.notifications (store_id);

create trigger set_updated_at
  before update on public.orders
  for each row execute function private.set_updated_at();

create trigger set_updated_at
  before update on public.order_delivery_details
  for each row execute function private.set_updated_at();

-- Um produto que já foi pedido não se apaga (deixa de estar publicado):
-- PRODUCT_HAS_ORDERS, com o id do produto em detail, em vez do 23503 da FK
-- restrict de order_items. SECURITY DEFINER porque o vendedor não lê
-- order_items; só procura o id e não revela mais nada.
create function private.prevent_delete_ordered_product()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.order_items i where i.product_id = old.id) then
    raise exception using errcode = 'P0001', message = 'PRODUCT_HAS_ORDERS', detail = old.id::text;
  end if;
  return old;
end;
$$;
revoke execute on function private.prevent_delete_ordered_product() from public, anon, authenticated;

create trigger prevent_delete_ordered_product
  before delete on public.products
  for each row execute function private.prevent_delete_ordered_product();

-- ---------------------------------------------------------------------------
-- 2. Carrinho, RLS, grants e Realtime.
--    * RLS ligada em todas as tabelas novas. Só cart_items e notifications
--      têm política: SELECT das próprias linhas, para authenticated. O resto
--      lê-se e escreve-se só pelas RPCs (SECURITY DEFINER).
--    * anon sem nenhum grant. authenticated só com SELECT, por coluna, em
--      cart_items e notifications (read_at muda por RPC, na secção das
--      notificações). O service_role recebe ALL pelos privilégios por
--      omissão do Supabase: tira-se tudo e dá-se só o que cada tabela
--      precisa; o histórico (delivery_proposals, order_events) só lê e
--      acrescenta.
--    * notifications entra na publicação supabase_realtime: o cliente
--      subscreve com o filtro user_id = eq.<uid> e as RLS aplicam-se.
--    * RPCs do carrinho: SECURITY DEFINER, search_path vazio, executáveis só
--      por authenticated; a conta vem sempre de auth.uid(). Qualquer vínculo
--      compra (não só estudantes).
--    * Erros (P0001; o produto em detail): NOT_AUTHENTICATED,
--      INVALID_QUANTITY (fora de 1..99, também na soma), PRODUCT_UNAVAILABLE
--      (não listado no catálogo, ou não existe), OWN_STORE (produto da loja
--      da própria conta), OUT_OF_STOCK (quantidade nova acima do stock) e
--      CART_FULL (uma linha nova além das 50 por conta).
--      A entrada é validada antes da escrita, para nenhum 23514 cru chegar
--      ao cliente.
-- ---------------------------------------------------------------------------
alter table public.cart_items enable row level security;
alter table public.checkout_groups enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_delivery_details enable row level security;
alter table public.delivery_proposals enable row level security;
alter table public.order_events enable row level security;
alter table public.notifications enable row level security;

revoke all on public.cart_items, public.checkout_groups, public.orders, public.order_items,
  public.order_delivery_details, public.delivery_proposals, public.order_events, public.notifications
  from public, anon, authenticated, service_role;

create policy cart_items_select_own on public.cart_items
  for select to authenticated
  using (user_id = (select auth.uid()));
grant select (user_id, product_id, quantity, added_at) on public.cart_items to authenticated;

create policy notifications_select_own on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));
grant select (id, user_id, type, order_id, store_id, read_at, created_at) on public.notifications to authenticated;

grant select, insert, update, delete on public.cart_items to service_role;
grant select, insert on public.checkout_groups to service_role;
grant select, insert, update on public.orders to service_role;
grant select, insert on public.order_items to service_role;
grant select, insert, update on public.order_delivery_details to service_role;
grant select, insert on public.delivery_proposals to service_role;
grant select, insert on public.order_events to service_role;
grant select, insert, update, delete on public.notifications to service_role;

alter publication supabase_realtime add table public.notifications;

-- Conta autenticada (qualquer vínculo). Devolve auth.uid().
create function private.require_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'NOT_AUTHENTICATED';
  end if;
  return v_uid;
end;
$$;
revoke execute on function private.require_user() from public, anon, authenticated;

-- O produto pode entrar no carrinho de p_uid com a quantidade p_quantity:
-- listado no catálogo (PRODUCT_UNAVAILABLE), de outra loja (OWN_STORE) e com
-- stock para p_quantity (OUT_OF_STOCK). Não bloqueia o produto: o carrinho
-- é indicativo e o checkout volta a validar tudo com o produto bloqueado.
create function private.check_cart_product(p_uid uuid, p_product_id uuid, p_quantity integer)
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_stock integer;
  v_owner uuid;
begin
  if not public.is_listed_product(p_product_id) then
    raise exception using errcode = 'P0001', message = 'PRODUCT_UNAVAILABLE', detail = p_product_id::text;
  end if;

  select p.stock, s.owner_id into v_stock, v_owner
    from public.products p
    join public.stores s on s.id = p.store_id
   where p.id = p_product_id;

  if v_owner = p_uid then
    raise exception using errcode = 'P0001', message = 'OWN_STORE', detail = p_product_id::text;
  end if;
  if p_quantity > v_stock then
    raise exception using errcode = 'P0001', message = 'OUT_OF_STOCK', detail = p_product_id::text;
  end if;
end;
$$;
revoke execute on function private.check_cart_product(uuid, uuid, integer) from public, anon, authenticated;

-- Antes de criar uma linha nova: no máximo 50 linhas por conta (CART_FULL).
-- O trinco de transação por conta põe em série as linhas novas da mesma
-- conta, para duas chamadas ao mesmo tempo não passarem das 50.
create function private.check_cart_room(p_uid uuid)
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('public.cart_items:' || p_uid::text));
  if (select count(*) from public.cart_items c where c.user_id = p_uid) >= 50 then
    raise exception using errcode = 'P0001', message = 'CART_FULL';
  end if;
end;
$$;
revoke execute on function private.check_cart_room(uuid) from public, anon, authenticated;

-- Junta p_quantity à linha do produto (ou cria-a). Devolve a quantidade nova.
-- * p_quantity e a soma ficam entre 1 e 99 (INVALID_QUANTITY).
-- * Concorrência: a linha existente fica FOR UPDATE antes de somar; duas
--   chamadas ao mesmo tempo para uma linha nova não dão 23505 (a segunda
--   espera pelo INSERT da primeira e soma).
create function public.add_to_cart(p_product_id uuid, p_quantity integer default 1)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  v_old integer;
  v_new integer;
begin
  if p_quantity is null or p_quantity not between 1 and 99 then
    raise exception using errcode = 'P0001', message = 'INVALID_QUANTITY';
  end if;

  loop
    select c.quantity into v_old
      from public.cart_items c
     where c.user_id = v_uid and c.product_id = p_product_id
       for update;

    if found then
      v_new := v_old + p_quantity;
      if v_new > 99 then
        raise exception using errcode = 'P0001', message = 'INVALID_QUANTITY';
      end if;
      perform private.check_cart_product(v_uid, p_product_id, v_new);
      update public.cart_items c
         set quantity = v_new
       where c.user_id = v_uid and c.product_id = p_product_id;
      return v_new;
    end if;

    perform private.check_cart_product(v_uid, p_product_id, p_quantity);
    perform private.check_cart_room(v_uid);
    insert into public.cart_items (user_id, product_id, quantity)
    values (v_uid, p_product_id, p_quantity)
    on conflict (user_id, product_id) do nothing;
    if found then
      return p_quantity;
    end if;
    -- Outra chamada criou a linha entretanto: volta a ler e soma.
  end loop;
end;
$$;
revoke execute on function public.add_to_cart(uuid, integer) from public, anon, authenticated;
grant execute on function public.add_to_cart(uuid, integer) to authenticated;

-- Fixa a quantidade da linha (cria-a se não existir). 0 apaga a linha, sem
-- validar o produto (serve para tirar um produto que deixou de estar à
-- venda). Fora de 0..99 dá INVALID_QUANTITY.
create function public.set_cart_quantity(p_product_id uuid, p_quantity integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
begin
  if p_quantity is null or p_quantity not between 0 and 99 then
    raise exception using errcode = 'P0001', message = 'INVALID_QUANTITY';
  end if;

  if p_quantity = 0 then
    delete from public.cart_items c where c.user_id = v_uid and c.product_id = p_product_id;
    return;
  end if;

  perform private.check_cart_product(v_uid, p_product_id, p_quantity);
  update public.cart_items c
     set quantity = p_quantity
   where c.user_id = v_uid and c.product_id = p_product_id;
  if found then
    return;
  end if;
  perform private.check_cart_room(v_uid);
  insert into public.cart_items (user_id, product_id, quantity)
  values (v_uid, p_product_id, p_quantity)
  on conflict (user_id, product_id) do update set quantity = excluded.quantity;
end;
$$;
revoke execute on function public.set_cart_quantity(uuid, integer) from public, anon, authenticated;
grant execute on function public.set_cart_quantity(uuid, integer) to authenticated;

-- Tira o produto do carrinho. Idempotente.
create function public.remove_from_cart(p_product_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
begin
  delete from public.cart_items c where c.user_id = v_uid and c.product_id = p_product_id;
end;
$$;
revoke execute on function public.remove_from_cart(uuid) from public, anon, authenticated;
grant execute on function public.remove_from_cart(uuid) to authenticated;

-- O carrinho da conta, com o estado atual de cada produto, por loja
-- (store_name, depois store_id) e por ordem de entrada.
-- * available: o produto está à venda no catálogo (is_listed_product). Um
--   produto que deixou de estar à venda continua na lista, só com o nome e
--   a loja, para o C07 o marcar; o preço, o stock e a foto ficam nulos
--   (não se mostra o que o catálogo já não mostra).
-- * unit_price_kz e stock são os atuais; o checkout compara o total.
-- * Nunca devolve owner_id nem nada da loja além do nome e do endereço.
create function public.get_my_cart()
returns table (
  product_id uuid,
  product_name text,
  unit_price_kz integer,
  stock integer,
  quantity integer,
  main_image_path text,
  store_id uuid,
  store_name text,
  store_slug text,
  available boolean,
  added_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.name,
         case when l.available then p.price_kz end,
         case when l.available then p.stock end,
         c.quantity,
         case when l.available then
           (select i.path from public.product_images i where i.product_id = p.id and i.position = 0)
         end,
         s.id, s.name, s.slug,
         l.available,
         c.added_at
    from public.cart_items c
    join public.products p on p.id = c.product_id
    join public.stores s on s.id = p.store_id
    cross join lateral (select public.is_listed_product(p.id) as available) l
   where c.user_id = (select auth.uid())
   order by s.name, s.id, c.added_at, p.id;
$$;
revoke execute on function public.get_my_cart() from public, anon, authenticated;
grant execute on function public.get_my_cart() to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Checkout (Task 3): um pedido por loja, numa transação.
--    * create_checkout(p_request_id, p_deliveries) devolve o id do grupo.
--      p_deliveries tem um objeto por loja do carrinho: {store_id,
--      expected_total_kz, mode, building, room, meeting_point, preferred_at,
--      notes}.
--    * Idempotente: o mesmo (comprador, request_id) devolve o grupo já
--      criado, sem mais nada (antes do limite). Um trinco de transação por
--      comprador põe em série os checkouts da mesma conta: duas chamadas com
--      o mesmo request_id não dão 23505 (a segunda espera e devolve o grupo)
--      e o limite de 10 por hora não é ultrapassado por chamadas ao mesmo
--      tempo.
--    * Stock: os produtos são bloqueados por ordem de id, antes das linhas
--      do carrinho (sem bloqueio mútuo entre dois checkouts, nem com quem
--      apaga um produto) e o desconto é guardado (stock >= q), por isso
--      dois compradores pelo último item dão um pedido e um OUT_OF_STOCK.
--    * Erros (P0001; o produto em detail): NOT_AUTHENTICATED, RATE_LIMITED,
--      CART_EMPTY, INVALID_DELIVERY (lista mal formada, falta ou sobra uma
--      loja, campos inválidos, sem request_id), INVALID_TIME,
--      PRODUCT_UNAVAILABLE, OWN_STORE, PRICE_CHANGED, OUT_OF_STOCK. Qualquer
--      erro reverte tudo.
--    * Nenhum efeito externo: as notificações são linhas na mesma transação.
-- ---------------------------------------------------------------------------

-- Código do pedido: 6 caracteres aleatórios do alfabeto sem 0, O, 1, I nem L
-- (31 símbolos). Os bytes >= 248 são descartados para não haver viés. Tenta
-- outra vez se o código já existir (a unique de orders.code é a garantia).
create function private.new_order_code()
returns char(6)
language plpgsql
volatile
set search_path = ''
as $$
declare
  c_alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text;
  v_bytes bytea;
  v_byte integer;
  i integer;
begin
  loop
    v_code := '';
    while char_length(v_code) < 6 loop
      v_bytes := extensions.gen_random_bytes(8);
      for i in 0 .. 7 loop
        v_byte := get_byte(v_bytes, i);
        if v_byte < 248 and char_length(v_code) < 6 then
          v_code := v_code || substr(c_alphabet, v_byte % 31 + 1, 1);
        end if;
      end loop;
    end loop;
    exit when not exists (select 1 from public.orders o where o.code = v_code);
  end loop;
  return v_code;
end;
$$;
revoke execute on function private.new_order_code() from public, anon, authenticated;

-- O fim do dia de hoje em Africa/Luanda: o início de amanhã (sem horário de
-- verão em Luanda). Usa now(), a hora da transação.
create function private.luanda_end_of_today()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (date_trunc('day', now() at time zone 'Africa/Luanda') + interval '1 day') at time zone 'Africa/Luanda';
$$;
revoke execute on function private.luanda_end_of_today() from public, anon, authenticated;

-- Normaliza e valida uma entrega ou proposta {mode, building, room,
-- meeting_point, preferred_at, notes, message}; as outras chaves são
-- ignoradas. Devolve sempre as 7 chaves:
--   * os textos vêm normalizados (normalize_text; notes e message com
--     normalize_multiline); texto vazio fica nulo; um valor que não é texto,
--     um carácter de controlo ou um texto acima do limite dá
--     INVALID_DELIVERY;
--   * os campos de local de outra modalidade ficam nulos (o CHECK por
--     modalidade exige-o); os da modalidade são obrigatórios
--     (INVALID_DELIVERY);
--   * preferred_at: nulo = «O mais cedo possível»; senão uma hora ISO 8601
--     com fuso explícito, entre now() e o fim do dia em Luanda; fora disso,
--     ou ilegível, INVALID_TIME.
create function private.validate_delivery(p jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_mode public.delivery_mode;
  v_building text;
  v_room text;
  v_meeting_point text;
  v_notes text;
  v_message text;
  v_at_text text;
  v_at timestamptz;
  v_key text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception using errcode = 'P0001', message = 'INVALID_DELIVERY';
  end if;

  -- Os campos de texto, se vierem, são texto ou null.
  foreach v_key in array array['mode', 'building', 'room', 'meeting_point', 'notes', 'message', 'preferred_at'] loop
    if jsonb_typeof(p -> v_key) not in ('string', 'null') then
      raise exception using errcode = 'P0001', message = 'INVALID_DELIVERY';
    end if;
  end loop;

  if p ->> 'mode' is null or p ->> 'mode' not in ('classroom', 'meeting_point', 'arrange') then
    raise exception using errcode = 'P0001', message = 'INVALID_DELIVERY';
  end if;
  v_mode := (p ->> 'mode')::public.delivery_mode;

  v_building := nullif(private.normalize_text(p ->> 'building'), '');
  v_room := nullif(private.normalize_text(p ->> 'room'), '');
  v_meeting_point := nullif(private.normalize_text(p ->> 'meeting_point'), '');
  v_notes := nullif(private.normalize_multiline(p ->> 'notes'), '');
  v_message := nullif(private.normalize_multiline(p ->> 'message'), '');

  case v_mode
    when 'classroom' then
      v_meeting_point := null;
      if v_building is null or v_room is null then
        raise exception using errcode = 'P0001', message = 'INVALID_DELIVERY';
      end if;
    when 'meeting_point' then
      v_building := null;
      v_room := null;
      if v_meeting_point is null then
        raise exception using errcode = 'P0001', message = 'INVALID_DELIVERY';
      end if;
    else
      v_building := null;
      v_room := null;
      v_meeting_point := null;
  end case;

  if char_length(v_building) > 40 or char_length(v_room) > 40 or char_length(v_meeting_point) > 120
     or char_length(v_notes) > 280 or char_length(v_message) > 280
     or concat(v_building, v_room, v_meeting_point) ~ '[[:cntrl:]]'
     or translate(concat(v_notes, v_message), E'\n', '') ~ '[[:cntrl:]]' then
    raise exception using errcode = 'P0001', message = 'INVALID_DELIVERY';
  end if;

  v_at_text := p ->> 'preferred_at';
  if v_at_text is not null then
    if v_at_text !~ '^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}(:?\d{2})?)$' then
      raise exception using errcode = 'P0001', message = 'INVALID_TIME';
    end if;
    begin
      v_at := v_at_text::timestamptz;
    exception when datetime_field_overflow or invalid_datetime_format or invalid_time_zone_displacement_value then
      raise exception using errcode = 'P0001', message = 'INVALID_TIME';
    end;
    if v_at < now() or v_at >= private.luanda_end_of_today() then
      raise exception using errcode = 'P0001', message = 'INVALID_TIME';
    end if;
  end if;

  return jsonb_build_object(
    'mode', v_mode, 'building', v_building, 'room', v_room, 'meeting_point', v_meeting_point,
    'preferred_at', v_at, 'notes', v_notes, 'message', v_message);
end;
$$;
revoke execute on function private.validate_delivery(jsonb) from public, anon, authenticated;

-- Uma notificação na aplicação. As de pedido levam só p_order_id; as de loja,
-- só p_store_id (CHECK notifications_target_by_type).
create function private.notify(
  p_user_id uuid, p_type public.notification_type, p_order_id uuid, p_store_id uuid)
returns void
language sql
volatile
set search_path = ''
as $$
  insert into public.notifications (user_id, type, order_id, store_id)
  values (p_user_id, p_type, p_order_id, p_store_id);
$$;
revoke execute on function private.notify(uuid, public.notification_type, uuid, uuid)
  from public, anon, authenticated;

create function public.create_checkout(p_request_id uuid, p_deliveries jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_user();
  v_group uuid;
  v_name text[];
  v_display_name text;
  v_cart_stores uuid[];
  v_delivery_stores uuid[];
  v_deliveries jsonb := '{}';
  v_item jsonb;
  v_delivery jsonb;
  v_expected jsonb;
  v_product record;
  v_store record;
  v_order uuid;
  v_cart jsonb;
  v_total numeric;
  v_locked uuid[];
begin
  if p_request_id is null then
    raise exception using errcode = 'P0001', message = 'INVALID_DELIVERY';
  end if;

  -- 1. Idempotência, em série por comprador.
  perform pg_advisory_xact_lock(hashtext('public.checkout_groups:' || v_uid::text));
  select g.id into v_group
    from public.checkout_groups g
   where g.buyer_id = v_uid and g.request_id = p_request_id;
  if found then
    return v_group;
  end if;

  -- 2. Limite: 10 checkouts por hora.
  if (select count(*) from public.checkout_groups g
       where g.buyer_id = v_uid and g.created_at > now() - interval '1 hour') >= 10 then
    raise exception using errcode = 'P0001', message = 'RATE_LIMITED';
  end if;

  -- 3. Bloqueia primeiro os produtos do carrinho, por ordem de id, e só
  --    depois as linhas do carrinho. É a mesma ordem de quem apaga um
  --    produto (o produto, depois as linhas de cart_items em cascata): na
  --    ordem inversa, um checkout e um vendedor a apagar um produto podiam
  --    bloquear-se um ao outro. A cópia do carrinho (v_cart) fica só com as
  --    linhas cujo produto está bloqueado: uma linha nova que entre entretanto
  --    não é comprada nem apagada. As linhas lidas ficam bloqueadas até ao
  --    fim.
  select coalesce(array_agg(x.id order by x.id), '{}') into v_locked
    from (select p.id
            from public.products p
           where p.id in (select c.product_id from public.cart_items c where c.user_id = v_uid)
           order by p.id
             for update of p) x;

  select jsonb_agg(jsonb_build_object('product_id', x.product_id, 'store_id', x.store_id, 'quantity', x.quantity))
    into v_cart
    from (select c.product_id, p.store_id, c.quantity
            from public.cart_items c
            join public.products p on p.id = c.product_id
           where c.user_id = v_uid and c.product_id = any (v_locked)
             for update of c) x;
  if v_cart is null then
    raise exception using errcode = 'P0001', message = 'CART_EMPTY';
  end if;

  if p_deliveries is null or jsonb_typeof(p_deliveries) <> 'array' then
    raise exception using errcode = 'P0001', message = 'INVALID_DELIVERY';
  end if;
  -- Nunca mais elementos do que lojas no carrinho: recusa logo uma lista
  -- longa, antes de validar cada elemento.
  if jsonb_array_length(p_deliveries) >
     (select count(distinct cc.store_id)
        from jsonb_to_recordset(v_cart) as cc(product_id uuid, store_id uuid, quantity integer)) then
    raise exception using errcode = 'P0001', message = 'INVALID_DELIVERY';
  end if;
  for v_item in select e from jsonb_array_elements(p_deliveries) as e loop
    -- Verificações em sequência: o OR do SQL não garante a ordem, e os casts
    -- só correm depois de o tipo estar confirmado.
    if jsonb_typeof(v_item) <> 'object'
       or jsonb_typeof(v_item -> 'store_id') is distinct from 'string'
       or jsonb_typeof(v_item -> 'expected_total_kz') is distinct from 'number' then
      raise exception using errcode = 'P0001', message = 'INVALID_DELIVERY';
    end if;
    v_total := (v_item ->> 'expected_total_kz')::numeric;
    if v_item ->> 'store_id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or v_total <> trunc(v_total) or v_total <= 0
       or v_deliveries ? lower(v_item ->> 'store_id') then
      raise exception using errcode = 'P0001', message = 'INVALID_DELIVERY';
    end if;
    v_deliveries := v_deliveries || jsonb_build_object(
      lower(v_item ->> 'store_id'),
      private.validate_delivery(v_item) || jsonb_build_object('expected_total_kz', v_item -> 'expected_total_kz'));
  end loop;

  select array_agg(distinct cc.store_id order by cc.store_id) into v_cart_stores from jsonb_to_recordset(v_cart) as cc(product_id uuid, store_id uuid, quantity integer);
  select array_agg(k::uuid order by k::uuid) into v_delivery_stores from jsonb_object_keys(v_deliveries) as k;
  if v_delivery_stores is distinct from v_cart_stores then
    raise exception using errcode = 'P0001', message = 'INVALID_DELIVERY';
  end if;

  -- 4. Os produtos (já bloqueados no passo 3) estão listados e são de
  --    outra loja.
  for v_product in
    select p.id, s.owner_id
      from public.products p
      join public.stores s on s.id = p.store_id
     where p.id in (select cc.product_id from jsonb_to_recordset(v_cart) as cc(product_id uuid, store_id uuid, quantity integer))
     order by p.id
  loop
    if not public.is_listed_product(v_product.id) then
      raise exception using errcode = 'P0001', message = 'PRODUCT_UNAVAILABLE', detail = v_product.id::text;
    end if;
    if v_product.owner_id = v_uid then
      raise exception using errcode = 'P0001', message = 'OWN_STORE', detail = v_product.id::text;
    end if;
  end loop;

  -- 5. O total de cada loja ao preço atual é o que o C08 mostrou. O servidor
  --    não sabe o preço que o cliente viu por produto: detail leva o produto
  --    da loja editado mais recentemente (o cliente volta a ler o carrinho).
  for v_store in
    select cc.store_id, sum(p.price_kz::bigint * cc.quantity) as total
      from jsonb_to_recordset(v_cart) as cc(product_id uuid, store_id uuid, quantity integer)
      join public.products p on p.id = cc.product_id
     group by cc.store_id
     order by cc.store_id
  loop
    v_expected := v_deliveries -> v_store.store_id::text -> 'expected_total_kz';
    if v_expected::numeric <> v_store.total then
      raise exception using errcode = 'P0001', message = 'PRICE_CHANGED', detail = (
        select p.id::text
          from jsonb_to_recordset(v_cart) as cc(product_id uuid, store_id uuid, quantity integer)
          join public.products p on p.id = cc.product_id
         where cc.store_id = v_store.store_id
         order by p.updated_at desc, p.id
         limit 1);
    end if;
  end loop;

  -- 6. Desconta o stock, guardado: 0 linhas = sem stock.
  for v_product in select cc.product_id, cc.quantity from jsonb_to_recordset(v_cart) as cc(product_id uuid, store_id uuid, quantity integer) order by cc.product_id loop
    update public.products p
       set stock = p.stock - v_product.quantity
     where p.id = v_product.product_id and p.stock >= v_product.quantity;
    if not found then
      raise exception using errcode = 'P0001', message = 'OUT_OF_STOCK', detail = v_product.product_id::text;
    end if;
  end loop;

  -- 7. O grupo e um pedido por loja.
  select regexp_split_to_array(btrim(pr.full_name), '\s+') into v_name from public.profiles pr where pr.id = v_uid;
  v_display_name := v_name[1] || case when cardinality(v_name) > 1 then ' ' || upper(left(v_name[2], 1)) || '.' else '' end;

  insert into public.checkout_groups (buyer_id, request_id)
  values (v_uid, p_request_id)
  returning id into v_group;

  for v_store in
    select cc.store_id, s.owner_id, sum(p.price_kz::bigint * cc.quantity) as total
      from jsonb_to_recordset(v_cart) as cc(product_id uuid, store_id uuid, quantity integer)
      join public.products p on p.id = cc.product_id
      join public.stores s on s.id = cc.store_id
     group by cc.store_id, s.owner_id
     order by cc.store_id
  loop
    v_delivery := v_deliveries -> v_store.store_id::text;

    insert into public.orders (code, checkout_group_id, buyer_id, store_id, buyer_display_name, total_kz)
    values (private.new_order_code(), v_group, v_uid, v_store.store_id, v_display_name, v_store.total)
    returning id into v_order;

    insert into public.order_items (order_id, store_id, product_id, product_name, unit_price_kz, quantity)
    select v_order, cc.store_id, p.id, p.name, p.price_kz, cc.quantity
      from jsonb_to_recordset(v_cart) as cc(product_id uuid, store_id uuid, quantity integer)
      join public.products p on p.id = cc.product_id
     where cc.store_id = v_store.store_id;

    insert into public.order_delivery_details (order_id, mode, building, room, meeting_point, preferred_at, notes)
    values (v_order, (v_delivery ->> 'mode')::public.delivery_mode, v_delivery ->> 'building', v_delivery ->> 'room',
            v_delivery ->> 'meeting_point', (v_delivery ->> 'preferred_at')::timestamptz, v_delivery ->> 'notes');

    insert into public.delivery_proposals (order_id, by_role, mode, building, room, meeting_point, time_at)
    values (v_order, 'buyer', (v_delivery ->> 'mode')::public.delivery_mode, v_delivery ->> 'building',
            v_delivery ->> 'room', v_delivery ->> 'meeting_point', (v_delivery ->> 'preferred_at')::timestamptz);

    insert into public.order_events (order_id, actor_id, actor_role, type, to_status)
    values (v_order, v_uid, 'buyer', 'created', 'pending_seller');

    perform private.notify(v_store.owner_id, 'order_new', v_order, null);
  end loop;

  delete from public.cart_items c
   using jsonb_to_recordset(v_cart) as cc(product_id uuid, store_id uuid, quantity integer)
   where c.user_id = v_uid and c.product_id = cc.product_id;

  return v_group;
end;
$$;
revoke execute on function public.create_checkout(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.create_checkout(uuid, jsonb) to authenticated;
