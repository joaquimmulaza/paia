# F4b2 · Gestão e suporte: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a equipa gere as categorias (A05) e resolve casos de suporte (A06): procurar pedidos e pessoas, cancelar um pedido preso com motivo e ver contactos só com motivo registado.

**Architecture:**
- Duas migrações novas: uma com o valor `admin` em `order_party` (um valor novo não se usa na mesma transação) e outra com `admin_access_log`, os CHECKs, a transição `admin → cancelled` e as funções `admin_*`, todas `SECURITY DEFINER` com `is_admin()`.
- No cliente, uma feature `src/features/admin/support-*` e `categories-*`, com o padrão de `moderation-*` (api, queries, types, labels, páginas).

**Tech Stack:** Supabase Postgres e pgTAP; React, TanStack Query, Testing Library e Vitest; Playwright e axe.

**Spec:** `docs/superpowers/specs/2026-12-01-f4b2-gestao-suporte-design.md`

## Global Constraints

- PT-AO com «tu». Dinheiro em `Kz` inteiros. Datas em `Africa/Luanda`.
- Funções `SECURITY DEFINER`, `set search_path = ''`, `private.is_admin()` antes de qualquer validação; erros P0001 com código; `revoke ... from public, anon, authenticated` e `grant ... to authenticated`.
- Tabela nova com RLS ligada e sem políticas; nenhum grant a `anon`/`authenticated`; `service_role` com `select, insert`.
- Um administrador nunca age sobre a sua loja, os seus pedidos ou ele próprio: `NOT_ALLOWED`.
- Cancelamento pela equipa só a partir de `pending_seller`, `accepted` e `ready_for_handover`. O motivo tem 5 a 280 caracteres e é visível ao comprador e ao vendedor.
- Motivo de acesso aos contactos: 5 a 280 caracteres; uma linha em `admin_access_log` por chamada, na mesma transação.
- Nome de categoria: 1 a 40 caracteres (CHECK do F1); repetido sem maiúsculas → `NAME_TAKEN`; o slug nasce do nome e não muda.
- Listas até 50 linhas; acessos até 20.
- A interface segue o Lote 9 aprovado; alvos ≥ 44 px; foco visível; sem scroll horizontal a 375 px; axe sem violações.
- Depois de mudar migrações: `npm run db:types` e commit de `src/types/database.ts`.
- As migrações vão para o remoto só depois do merge e com autorização do responsável.

## Review Focus

1. **Cancelar com a lista desatualizada:** outra pessoa (o vendedor, o comprador ou outro admin) mudou o estado entretanto. Deve dar `ALREADY_DECIDED`, o diálogo avisa e a lista relê. Teste: Task 2 (pgTAP) e Task 7 (Vitest).
2. **Contactos sem registo:** os contactos não se podem ler sem gravar o acesso. Isso inclui um refetch automático do TanStack Query (foco da janela, remontagem) a gravar acessos que ninguém pediu, e os contactos a ficarem visíveis depois de fechar o diálogo. Teste: Task 8. É uma mutação e não uma query: ao fechar e reabrir, o motivo é pedido outra vez.
3. **Categoria escondida em uso:** um produto ou uma loja com uma categoria escondida continua no catálogo, e o vendedor consegue guardar o produto sem mudar de categoria. Teste: Task 3 (pgTAP, com o produto listado em `search_products` sem filtro), e verificar `ProductFormPage` com a categoria atual escondida (Task 6).
4. **Pedido preso de um administrador:** o admin é o comprador ou o dono da loja. Dá `NOT_ALLOWED` e o botão não aparece. Teste: Task 2 e Task 7 (`can_cancel = false`).
5. **Código do pedido com `#`, minúsculas ou espaços:** a pesquisa normaliza com `private.normalize_order_code`. Teste: Task 4.

---

### Task 1: Desenhos do Lote 9 (bloqueia as Tasks 5–8)

**Files:** o canvas https://claude.ai/artifact/A7SP9jQzLiYYApzrY2Y6Sy, com uma página nova «Lote 9 · F4b2 · Gestão e suporte». Gerador no scratchpad, como `lote8/boards.py`.

Quadros:
- **A05r · Categorias:** revisto a partir do A05 do Lote 4, com o menu novo, produtos e lojas, «Subir» e «Descer» e o diálogo «Mudar nome». Sem o texto «Lista inicial ilustrativa».
- **A06 · Pedidos:** a pesquisa e o detalhe com o histórico e «Cancelar pedido».
- **A06b · Cancelar pedido:** o diálogo, o erro de motivo em falta e o aviso de que o pedido mudou.
- **A06c · Utilizadores:** a pesquisa, o detalhe com os pedidos (comprou e vendeu), «Ver contactos» com o motivo, os contactos e «Acessos aos contactos».
- **C11e/V08e/K04e · Cancelado pela equipa:** como o comprador, o vendedor e as notificações o veem.
- **X06 · Textos novos do F4b2:** os textos para rever.

- [ ] Publicar os quadros e pedir a aprovação do responsável. Sem a aprovação, as Tasks 5–8 não começam.
- [ ] Registar os textos aprovados no X06 e a versão do canvas em `docs/estado/historico.md`.

### Task 2: Esquema, cancelamento pela equipa e registo de acessos

**Files:**
- Create: `supabase/migrations/20261203000000_f4b2_tipos.sql`, só com `alter type public.order_party add value 'admin';`
- Create: `supabase/migrations/20261203000100_f4b2_gestao_suporte.sql`
- Test: `supabase/tests/f4b2_support_test.sql` (secções (a) e (b))

**Interfaces:**
- Produces:
  - `public.admin_access_log (id bigint identity, admin_id uuid → auth.users restrict, user_id uuid null → profiles on delete set null, reason text, created_at)`;
  - `public.admin_cancel_order(p_order_id uuid, p_reason text, p_expected_status public.order_status) returns void`;
  - `private.transition_order` aceita `('cancelled', 'admin')` a partir dos três estados.

- [ ] **Step 1: Escrever os testes pgTAP que falham**
  - (a) Esquema:
    - `has_table('admin_access_log')` e RLS ligada;
    - `anon` e `authenticated` sem `select`/`insert`/`update`/`delete`;
    - o CHECK `cancelled_by = 'admin'` implica `cancel_reason_text is not null`;
    - `delivery_proposals.by_role` não aceita `'admin'`.
  - (b) `admin_cancel_order`:
    - um não admin recebe `NOT_ALLOWED`;
    - sem motivo, ou com menos de 5 caracteres, dá `REASON_REQUIRED`;
    - cancela um pedido `pending_seller` e grava `cancelled_by = 'admin'`, `cancel_reason_text`, o evento com `actor_role = 'admin'`, `order_cancelled` ao comprador e ao dono, e o stock reposto;
    - cancela também `accepted` e `ready_for_handover`;
    - `delivered`, `completed`, `rejected` e `cancelled` dão `INVALID_TRANSITION`;
    - `expected_status` diferente dá `ALREADY_DECIDED`;
    - o admin comprador ou dono dá `NOT_ALLOWED`.
- [ ] **Step 2:** `npx supabase test db supabase/tests/f4b2_support_test.sql`. Esperado: falha (a tabela e a função não existem).
- [ ] **Step 3: Implementar as duas migrações**
  - `transition_order` faz-se com `create or replace`, com o corpo do F3 mais a linha `(p_to = 'cancelled' and p_actor = 'admin' and v_from in ('pending_seller', 'accepted', 'ready_for_handover'))`. Grava `cancelled_by = 'admin'` quando `p_actor = 'admin'` e avisa os dois lados.
  - `admin_cancel_order` tranca primeiro o pedido (`lock` do F3, sem exigir dono), verifica o dono e depois chama `transition_order(..., 'admin', {reason_text})`.
  - Se não houver CHECK em `delivery_proposals.by_role`, acrescenta `by_role in ('buyer', 'seller')`.
- [ ] **Step 4:** `npm run db:reset && npx supabase test db`. Esperado: PASS em todos os ficheiros.
- [ ] **Step 5:** `npm run db:types`; commit `feat(db): cancelamento pela equipa e registo de acessos (F4b2)`.

### Task 3: Categorias (base de dados)

**Files:** a mesma migração da Task 2; test: `f4b2_support_test.sql` (secção (c)).

**Interfaces — Produces:**
- `admin_list_categories() returns table (id uuid, name text, slug text, position integer, is_visible boolean, products_count integer, stores_count integer)` (todos os produtos e lojas; ordem `position, name`).
- `admin_save_category(p_id uuid, p_name text) returns uuid`: cria com `p_id` nulo, no fim da ordem; muda só o nome; slug com `private.store_slug_base` e sufixo `-2`, `-3`.
- `admin_set_category_visible(p_id uuid, p_visible boolean) returns void`.
- `admin_reorder_categories(p_ids uuid[]) returns void`.

- [ ] **Step 1: Testes que falham**
  - todas as funções recusam um não admin;
  - `NAME_TAKEN` para «doces» quando existe «Doces»;
  - mudar o nome mantém o slug;
  - esconder tira a categoria de `select ... from categories` como `anon`, mas o produto dela continua em `search_products(null, null)`;
  - `admin_reorder_categories` com um id em falta, a mais ou repetido dá `INVALID_INPUT`, e com a lista completa grava `position` 0..n-1;
  - `NOT_FOUND` para um id inexistente.
- [ ] **Step 2:** correr; falha.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** correr; PASS.
- [ ] **Step 5:** `db:types`; commit `feat(db): gestão de categorias (A05)`.

### Task 4: Leituras do suporte e contactos com motivo

**Files:** a mesma migração; test: secção (d).

**Interfaces — Produces:**
- `admin_search_orders(p_q text)`: devolve `id uuid, code text, buyer_name text, store_name text, total_kz integer, status order_status, created_at timestamptz`. Prefixo do código normalizado; até 50; a mais recente primeiro.
- `admin_get_order(p_code text) returns jsonb`: `order_json(id, false)` mais `events` (`type`, `actor_role`, `created_at`), `can_cancel boolean`, `buyer_id` e `owner_id`. `NOT_FOUND`.
- `admin_list_user_orders(p_user_id uuid)`: devolve `code text, role text ('bought'|'sold'), status order_status, total_kz integer, created_at timestamptz`. Até 50.
- `admin_search_users(p_q text)`: devolve `id uuid, short_name text, affiliation affiliation, store_name text, store_status store_status, orders_count integer`. `search_key` contém; até 50; mínimo 2 caracteres (`INVALID_FILTER`).
- `admin_get_user_contacts(p_user_id uuid, p_reason text) returns jsonb`: devolve `full_name`, `email`, `phone`, `affiliation` e `academic` (`course`, …, ou `null`). `volatile`; insere em `admin_access_log`; o próprio admin dá `NOT_ALLOWED`.
- `admin_list_user_access(p_user_id uuid)`: devolve `admin_name text, reason text, created_at timestamptz`. Até 20, a mais recente primeiro.
- `list_my_notifications` passa a devolver também `order_cancelled_by order_party` (drop e create, com o corpo do F4b1 mais a coluna).

- [ ] **Step 1: Testes que falham**
  - todas as funções recusam um não admin;
  - nenhuma leitura, exceto `admin_get_user_contacts`, devolve `phone` ou `email` (procurar `information_schema.parameters` e as chaves do jsonb);
  - `admin_get_user_contacts`: sem motivo, `REASON_REQUIRED`; duas chamadas gravam duas linhas com o motivo normalizado; `admin_list_user_access` devolve-as; o admin a ver os próprios contactos dá `NOT_ALLOWED`;
  - `admin_search_orders('#ab')` e `(' AB ')` encontram o pedido cujo código começa por `AB`;
  - `admin_get_order` dá `can_cancel = true` em `pending_seller` e `false` em `delivered` ou quando o admin é o dono;
  - `list_my_notifications` dá `order_cancelled_by = 'admin'`.
- [ ] **Step 2:** correr; falha.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** correr; PASS.
- [ ] **Step 5:** `db:types`; commit `feat(db): leituras do suporte e contactos com motivo (A06)`.

### Task 5: Cancelado pela equipa no cliente (C11e, V08e, K04e)

**Files:**
- Modify:
  - `src/features/orders/order-text.ts`
  - `src/features/seller/orders/seller-order-text.ts`
  - `src/features/orders/components/OrderHistory.tsx`
  - `src/features/notifications/{types,api,text}.ts`
  - `src/lib/errors.ts`
- Test: os ficheiros `tests/` correspondentes.

**Interfaces:**
- `OrderParty` passa a incluir `'admin'`.
- `NotificationItem.orderCancelledBy: OrderParty | null`.
- `errors.ts`:
  - contexto `'support'` com `NAME_TAKEN`;
  - `REASON_REQUIRED` → `MESSAGES.supportReasonRequired`;
  - `ALREADY_DECIDED` → `MESSAGES.orderChanged`;
  - `INVALID_TRANSITION`.
  - Textos exatos do X06.

- [ ] **Step 1: Testes que falham**
  - comprador: com `cancelledBy: 'admin'` e `cancelReasonText: 'Vendedor sem resposta'`, mostra o título e o motivo do X06;
  - vendedor: o mesmo;
  - histórico: «Equipa do PAIÁ cancelou»;
  - notificação: `order_cancelled` com `orderCancelledBy: 'admin'` dá o texto do X06;
  - `translateDbError` no contexto `support`.
- [ ] **Step 2:** `npx vitest run tests/features/orders tests/features/seller/orders tests/features/notifications tests/lib/errors.test.ts`. Esperado: falha.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** correr; PASS.
- [ ] **Step 5:** commit `feat(orders): pedido cancelado pela equipa`.

### Task 6: A05 · Categorias

**Files:**
- Create:
  - `src/features/admin/categories-{api,queries,types}.ts`
  - `src/features/admin/CategoriesPage.tsx`
  - `src/features/admin/RenameCategoryDialog.tsx`
- Modify:
  - `src/features/admin/AdminShell.tsx`: as secções `categorias` e `suporte`, pela ordem do Lote 9;
  - `src/app/router.tsx`: `/admin/categorias` e `/admin/suporte` com `RequireAuth` + `RequireAdmin`.
- Test:
  - `tests/features/admin/CategoriesPage.test.tsx`;
  - o teste do menu (`ApplicationsPage.test.tsx`), que passa a esperar 7 ligações.

**Interfaces — Produces:** `categoryKeys`, com raiz `['me','admin','categories', userId]`, e `invalidateCategories(queryClient)`, que invalida também as categorias públicas do catálogo.

- [ ] **Step 1: Testes que falham**
  - a lista mostra o nome, os produtos, as lojas e o interruptor `role="switch"` com o nome «[categoria] visível»;
  - «Adicionar» sem nome dá erro e põe o foco no campo; com nome chama `saveCategory({ id: null, name })` e relê;
  - `NAME_TAKEN` mostra o texto do X06 junto ao campo;
  - «Mudar nome» abre um diálogo com o nome atual;
  - «Descer» chama `reorderCategories` com a lista trocada e mantém o foco no botão da mesma categoria;
  - o primeiro não tem «Subir» e o último não tem «Descer».
  - Verificar também `ProductFormPage` com a categoria do produto escondida (Review Focus 3); se não mantiver o valor, acrescentar o teste e corrigir.
- [ ] **Step 2:** correr; falha.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** correr; PASS.
- [ ] **Step 5:** commit `feat(admin): categorias (A05)`.

### Task 7: A06 · Pedidos e cancelar

**Files:**
- Create:
  - `src/features/admin/support-{api,queries,types}.ts`
  - `src/features/admin/SupportPage.tsx` (separadores no endereço: `?ver=utilizadores`)
  - `src/features/admin/SupportOrderDetail.tsx`
  - `src/features/admin/CancelOrderDialog.tsx`
- Test: `tests/features/admin/SupportPage.test.tsx` (pedidos).

**Interfaces:**
- Consumes: as funções da Task 4 e `admin_cancel_order`.
- Produces: `supportKeys`; `cancelOrder({ orderId, reason, expectedStatus })`.

- [ ] **Step 1: Testes que falham**
  - a pesquisa pelo código chama `searchOrders('AB12')` com debounce e mostra a lista;
  - escolher um pedido mostra o histórico;
  - «Cancelar pedido» só aparece com `canCancel`;
  - o diálogo sem motivo dá erro e foco no campo, e o aviso «O comprador e o vendedor são avisados e veem este motivo. O stock volta.»;
  - confirmar chama `cancelOrder` com o `expectedStatus` do detalhe e relê;
  - `ALREADY_DECIDED` mostra o aviso no diálogo e relê;
  - as ligações «Comprador» e «Vendedor» levam a `?ver=utilizadores&pessoa=<id>`.
- [ ] **Step 2:** correr; falha.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** correr; PASS.
- [ ] **Step 5:** commit `feat(admin): suporte a pedidos e cancelamento pela equipa (A06)`.

### Task 8: A06 · Utilizadores e contactos com motivo

**Files:**
- Create:
  - `src/features/admin/SupportUserDetail.tsx`
  - `src/features/admin/ContactsDialog.tsx`
- Modify: `SupportPage.tsx`, `support-api.ts`.
- Test: `tests/features/admin/SupportPage.test.tsx` (utilizadores).

- [ ] **Step 1: Testes que falham**
  - a pesquisa com menos de 2 caracteres não chama a API;
  - a lista mostra o nome curto, o vínculo e a loja, mas nunca o email nem o telefone;
  - o detalhe mostra os pedidos com «Comprou»/«Vendeu»;
  - «Ver contactos» abre um diálogo; sem motivo dá erro e foco;
  - com motivo chama `getUserContacts(id, motivo)` uma vez e mostra os contactos;
  - fechar e reabrir pede o motivo outra vez, sem nova chamada;
  - a lista de acessos relê depois de ver;
  - a pessoa que é o próprio admin não tem «Ver contactos».
- [ ] **Step 2:** correr; falha.
- [ ] **Step 3:** implementar. `getUserContacts` é uma `useMutation`; o resultado fica só no estado do diálogo.
- [ ] **Step 4:** correr; PASS.
- [ ] **Step 5:** commit `feat(admin): utilizadores e contactos com motivo (A06)`.

### Task 9: Ponta a ponta, documentação e verificação

**Files:**
- Create: `e2e/support.spec.ts` (desktop, uma conta admin `suporte+…@exemplo.test` criada no teste, como `e2e/moderation.spec.ts`).
- Modify: `README.md` (secção «Gestão e suporte»), `docs/ESTADO.md`, `docs/estado/{historico,decisoes,pendentes}.md`.

- [ ] **Step 1: e2e**
  - criar a categoria «Teste F4b2» e escondê-la; o Início deixa de a mostrar;
  - criar por SQL um pedido `pending_seller` e cancelá-lo no A06 com motivo; como comprador, o pedido mostra o texto do X06;
  - ver os contactos de uma pessoa com motivo; a lista de acessos mostra o motivo;
  - axe sem violações em cada ecrã;
  - no fim, a limpeza devolve o estado do seed.
- [ ] **Step 2:** `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium npm run verify`. Esperado: «Verificação completa: 10 passos sem erros.»
- [ ] **Step 3:** atualizar o estado (a tarefa seguinte é a revisão final) e fazer commit `test(f4b2): ponta a ponta, axe e documentação`.

## Revisão final do branch

- `graphify_impact` com `include_risk=true` em `transition_order`, `notificationText`, `AdminShell`, `translateDbError`, `buyerStatusText`, `closedReason` e `historyLine`.
- Um revisor `opus` com `code-review` alto e `security-review` (auth, dados pessoais), contra o merge-base com `main`.
- Depois do merge, e **com autorização**, aplicar as duas migrações no remoto e comparar com o local.
