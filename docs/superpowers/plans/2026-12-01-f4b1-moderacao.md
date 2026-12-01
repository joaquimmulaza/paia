# F4b1 · Moderação: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a equipa do PAIÁ vê e resolve as denúncias (A04), oculta e mostra produtos e avaliações (A03) e suspende e reativa lojas (A02), com motivo, registo e avisos ao dono e a quem denunciou.

**Architecture:** uma migração nova com o registo `moderation_actions`, colunas e tipos novos (motivo da suspensão, decisão da denúncia, notificações de produto e de denúncia) e funções `admin_*` SECURITY DEFINER que verificam `private.is_admin()`, aplicam a ação, fecham as denúncias do mesmo alvo e notificam, numa só transação. No cliente, três ecrãs novos na administração (padrão do A01), os textos das notificações novas e o motivo da suspensão no `/vender/estado`. Entram também as correções pequenas do F4a.

**Tech Stack:** Supabase (Postgres 15+, pgTAP), React 18.3, TypeScript, TanStack Query, shadcn/ui com o visual Cartaz, Vitest + Testing Library, Playwright + axe.

**Spec:** `docs/superpowers/specs/2026-12-01-f4b1-moderacao-design.md` (aprovado em 2026-12-01). As regras de produto estão na secção 3; este plano não as repete.

**Execução:** nativa (`superpowers:executing-plans`), com uma revisão final do branch (`code-review` high + `security-review`, `graphify_impact` antes).

## Global Constraints

- Branch `claude/nifty-heisenberg-03uoiz` (push autorizado); nada em `main` nem no remoto sem autorização.
- Migração nova `supabase/migrations/20261202000000_f4b1_moderacao.sql`; as anteriores não se editam (funções mudam-se com `create or replace` ou drop + create).
- Todas as funções novas: `security definer`, `set search_path = ''`, `if not (select private.is_admin()) then raise … 'NOT_ALLOWED'`, `revoke … from public, anon, authenticated` e `grant … to authenticated`; erros `P0001` com o código na mensagem.
- Nenhuma leitura devolve `reporter_id` nem o nome de quem denunciou; uma pessoa denunciada aparece só pelo `buyer_display_name` do pedido.
- Textos: motivo para o dono até 280 caracteres; nota interna e nota da suspensão até 500; normalizados como no F4a.
- Interface em PT-AO com «tu»; a administração é desktop em modo denso (como A01 e A07); alvos ≥ 44 px no telemóvel (V03c); axe sem violações.
- Textos finais: os da folha «X05 · Textos novos do F4b1» aprovada na Task 1; os do plano são do spec.
- `npm run db:types` e commit de `src/types/database.ts` com cada mudança da migração. A verificação é o `npm run verify` completo (Docker na sessão: ver `AGENTS.md`).
- Skills por tarefa: na secção de cada tarefa. Cada `Ruling:` novo vai para `docs/estado/decisoes.md` e para o Graphify (`remember`).

## Review Focus

1. **Duas administrações a decidir a mesma denúncia ao mesmo tempo:** a segunda recebe `ALREADY_DECIDED` e nada é aplicado duas vezes (nem notificações em duplicado) — Task 4 (pgTAP com a denúncia já resolvida e `for update` na função).
2. **Uma ação direta no A02/A03 com denúncias abertas:** as denúncias fecham e cada denunciante recebe um único `report_resolved`; repetir a ação não volta a notificar — Task 3.
3. **O dono de um produto oculto tenta voltar a publicá-lo editando:** continua oculto (o `moderation_status` é só da administração) — Task 3 (pgTAP: `update` do dono não muda `moderation_status`).
4. **Uma loja suspensa com pedidos em curso:** os pedidos continuam (marcar pronto, entregar), só `accept_order` é recusado — Task 3.
5. **Ocultar a única avaliação visível de uma loja:** a média passa a `null` e o número a 0, sem violar `stores_rating_consistent` — Task 3.

---

### Task 1: Desenhos em falta («Lote 8 · F4b1 · Moderação»)

**Skills:** `frontend-design:frontend-design`, `design-skills:interaction-design`, `design:ux-copy`; ferramenta `Artifact` (canvas, design system em `project/ds/paia`).

- [ ] **Step 1:** Ler `project/canvas.json`, A02, A03, A04, V03 e X04; criar a página «Lote 8 · F4b1 · Moderação» com as pranchas da secção 6 do spec: A04b (decisões por alvo: avaliação e pessoa; «Sem ação» com nota obrigatória; vazio; resolvidas com decisão e quem decidiu), A03b (separador «Avaliações» e diálogo de ocultar), A02b (confirmar suspender e reativar; erro «a loja mudou»), V03c (`/vender/estado` suspensa com motivo, nota e data) e X05 (textos novos).
- [ ] **Step 2:** Pedir a aprovação do responsável e esperar.
- [ ] **Step 3:** Registar a aprovação no `docs/ESTADO.md`; commit `docs(estado): desenhos do F4b1 aprovados`.

---

### Task 2: Esquema da moderação

**Skills:** `supabase:supabase-postgres-best-practices`, `backend-design:data-modeling-discipline`, `backend-design:migration-safety`, `superpowers:test-driven-development`.

**Files:**
- Create: `supabase/migrations/20261202000000_f4b1_moderacao.sql`, `supabase/tests/f4b1_moderation_test.sql`
- Modify: `src/types/database.ts`; `supabase/seed.sql` (no fim: `select private.recalc_store_rating(id) from public.stores;`)

**Interfaces:**
- Produces:
  - enums `public.moderation_action` (`hide`, `show`), `public.suspension_reason` (`confirmed_reports`, `forbidden_products`, `owner_request`, `other`), `public.report_resolution` (`hidden`, `suspended`, `warning`, `no_action`);
  - `notification_type` + `product_hidden`, `product_shown`, `store_suspended`, `store_reactivated`, `report_resolved`;
  - `public.moderation_actions` (spec §5, sem `store_id`), `store_decisions.suspension_reason`, `reports.resolution_code`, `notifications.product_id`;
  - `CHECK notifications_target_by_type`: lojas (`store_approved`, `store_rejected`, `store_suspended`, `store_reactivated`) com `store_id` e sem `order_id`/`product_id`; produto (`product_hidden`, `product_shown`) com `product_id` e `store_id`; `report_resolved` sem alvo; os outros com `order_id` e sem `store_id`/`product_id`.

- [ ] **Step 1: pgTAP que falha** (`f4b1_moderation_test.sql`, cabeçalho e limpeza como o `f4a_trust_test.sql`): tipos e colunas existem; `moderation_actions` recusa zero e dois alvos e `hide` sem `reason` (23514); `store_decisions` recusa `suspended` sem `suspension_reason` e `suspension_reason` noutra decisão; `reports` recusa `resolved` sem `resolution_code`; o novo `CHECK` das notificações aceita `report_resolved` sem alvo e recusa `product_hidden` sem `product_id`; `anon` e `authenticated` não leem nem escrevem `moderation_actions` (42501); o seed com uma loja sem avaliações tem `rating_avg` nulo e `rating_count` 0.
- [ ] **Step 2:** `npx supabase test db` — FAIL.
- [ ] **Step 3:** Migração: tipos, colunas, `CHECK` (drop e add do `notifications_target_by_type`; `reports_resolution_recorded` passa a exigir `resolution_code` em `resolved`), tabela com RLS e `revoke`/`grant select, insert` ao `service_role`, índices (FKs, `moderation_actions (product_id, created_at)`, `(review_id, created_at)`); trigger de normalização do texto; o seed recalcula as médias. Correção do F4a: `create or replace` de `create_review` com `for no key update` na loja.
- [ ] **Step 4:** `npx supabase db reset && npx supabase test db` — PASS; `npm run db:types`; `npm run typecheck` (os `Record<NotificationType,…>` vão pedir os tipos novos: textos provisórios do spec e ícones, com teste em `tests/features/notifications/text.test.ts`).
- [ ] **Step 5: Commit** `feat(db): esquema da moderação (F4b1)`.

---

### Task 3: Ações de moderação no servidor

**Skills:** `backend-design:auth-and-authorization`, `backend-design:idempotency-and-side-effects`, `backend-design:error-handling-as-design`, `superpowers:test-driven-development`.

**Files:** Modify a migração e o pgTAP da Task 2; `src/types/database.ts`.

**Interfaces:**
- Produces:
  - `private.close_open_reports(p_admin uuid, p_product uuid, p_store uuid, p_review uuid, p_user uuid, p_order uuid, p_include_store_orders boolean, p_resolution public.report_resolution, p_note text) returns integer` — fecha as abertas do alvo (regra do «mesmo alvo» do spec §3; com `p_include_store_orders`, também as da loja ligadas a pedidos) e notifica cada denunciante uma vez com `report_resolved`; devolve quantas fechou.
  - `public.admin_moderate_product(p_id uuid, p_status public.moderation_status, p_reason text default null, p_note text default null) returns void` — `hidden` exige `p_reason` (`REASON_REQUIRED`); escreve `moderation_actions`, `products.moderation_*`, notifica o dono (`product_hidden`/`product_shown`, com `product_id` e `store_id`); ao ocultar fecha as denúncias do produto com `hidden`; o mesmo estado não faz nada.
  - `public.admin_moderate_review(p_id uuid, p_status public.moderation_status, p_reason text default null, p_note text default null) returns void` — como acima, sem notificar ninguém; recalcula a média (`private.recalc_store_rating`).
  - `public.admin_set_store_suspension(p_store_id uuid, p_suspended boolean, p_reason public.suspension_reason default null, p_note text default null, p_expected_status public.store_status default null) returns public.store_status` — só `approved` ↔ `suspended` (`INVALID_TRANSITION`); estado diferente do esperado: `ALREADY_DECIDED`; suspender exige `p_reason` e, com `other`, `p_note` (`MESSAGE_REQUIRED`); escreve `store_decisions`, atualiza `stores.status`, `decided_at`, `decided_by`; notifica o dono; ao suspender fecha as denúncias da loja (com as dos pedidos) com `suspended`.

- [ ] **Step 1: pgTAP que falha:** um não administrador recebe `NOT_ALLOWED` nas três; produto: ocultar grava o motivo, o registo, a notificação com `product_id`, fecha 2 denúncias abertas do produto e cria 2 `report_resolved`; repetir não cria nada; o dono não muda `moderation_status` com `update` direto (42501 ou sem efeito); mostrar grava `show` e `product_shown`; avaliação: ocultar a única avaliação da loja deixa `rating_avg` nulo e `rating_count` 0, mostrar repõe; loja: suspender sem motivo `REASON_REQUIRED`, `other` sem nota `MESSAGE_REQUIRED`, com `p_expected_status` desatualizado `ALREADY_DECIDED`, suspender uma `pending_approval` `INVALID_TRANSITION`; suspensa: `store_decisions` com `suspension_reason`, `store_suspended` ao dono, denúncias da loja (gerais e de pedidos) fechadas, um pedido `accepted` dessa loja ainda passa a `ready_for_handover` pelo dono e `accept_order` noutro pedido dá `STORE_NOT_APPROVED`; reativar grava `reactivated` e `store_reactivated`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS + `db:types` + `typecheck`.
- [ ] **Step 5: Commit** `feat(db): ocultar produtos e avaliações e suspender lojas`.

---

### Task 4: Denúncias e leituras da administração no servidor

**Skills:** `backend-design:auth-and-authorization`, `backend-design:query-discipline`, `backend-design:security-discipline`, `superpowers:test-driven-development`.

**Files:** os mesmos da Task 3.

**Interfaces:**
- Produces:
  - `public.admin_list_reports(p_status public.report_status, p_cursor_at timestamptz default null, p_cursor_id uuid default null, p_limit integer default 20) returns table (id uuid, target_kind text, target_label text, store_name text, order_code text, reason public.report_reason, created_at timestamptz, resolution_code public.report_resolution, resolved_at timestamptz)` — `target_kind` ∈ `product`, `store`, `order_store`, `user`, `review`; abertas da mais antiga, resolvidas da mais recente.
  - `public.admin_get_report(p_id uuid) returns jsonb` — alvo, motivo, descrição, pedido (código e estado), `same_target_open`, `context_open` (mesma loja ou pessoa noutros pedidos), decisão e quem decidiu (nome curto), nota interna; nunca `reporter_id`.
  - `public.admin_resolve_report(p_id uuid, p_resolution public.report_resolution, p_owner_reason text default null, p_suspension_reason public.suspension_reason default null, p_internal_note text default null) returns integer` — bloqueia a denúncia; resolvida: `ALREADY_DECIDED`; decisão que não serve o alvo: `INVALID_RESOLUTION` (produto: `hidden`/`no_action`; loja: `suspended`/`no_action`; avaliação: `hidden`/`no_action`; pessoa: `warning`/`no_action`; loja com pedido: `suspended`/`no_action`); `no_action` sem nota: `NOTE_REQUIRED`; aplica a ação pelas funções da Task 3 (ou só fecha, se o alvo já está oculto/suspenso) e devolve quantas fechou.
  - `public.admin_count_open_reports() returns integer`.
  - `public.admin_list_stores(p_q text default null, p_status public.store_status default null) returns table (id uuid, name text, slug text, owner_name text, products_count integer, orders_30d integer, status public.store_status, open_reports integer)` — só `approved` e `suspended`, por nome, até 50.
  - `public.admin_list_moderation_products(p_filter text, p_q text default null) returns table (id uuid, name text, store_name text, price_kz integer, moderation_status public.moderation_status, moderation_reason text, open_reports integer, top_reason public.report_reason)` — `p_filter` ∈ `reported`, `all`, `hidden` (`INVALID_FILTER`); até 50.
  - `public.admin_list_moderation_reviews(p_filter text) returns table (id uuid, rating smallint, comment text, store_name text, created_at timestamptz, moderation_status public.moderation_status, moderation_reason text, open_reports integer)` — mesmos filtros; nunca `buyer_id`.
  - `public.get_my_store_decisions` passa a devolver `suspension_reason` (drop + create com a coluna nova).

- [ ] **Step 1: pgTAP que falha:** não administrador `NOT_ALLOWED` em todas; nenhuma das funções tem `reporter_id` nos parâmetros de saída (consulta a `information_schema.parameters`, como no F4a); lista das abertas por ordem; `admin_get_report` com as contagens; resolver «Sem ação» sem nota `NOTE_REQUIRED`; `warning` num produto `INVALID_RESOLUTION`; resolver uma de 3 denúncias do mesmo produto fecha as 3, oculta o produto e cria 3 `report_resolved`; a segunda chamada `ALREADY_DECIDED`; resolver «Tive um problema» de um pedido não fecha a denúncia geral da mesma loja; `suspended` numa denúncia de loja fecha também as dos pedidos; pessoa `warning` fecha só as do mesmo pedido e não notifica a pessoa; `admin_count_open_reports`; filtros das leituras; `get_my_store_decisions` devolve o motivo ao dono.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS + `db:types` + `typecheck`.
- [ ] **Step 5: Commit** `feat(db): fila e decisão das denúncias e leituras da moderação`.

---

### Task 5: Camada de dados no cliente

**Skills:** `superpowers:test-driven-development`, `backend-design:error-handling-as-design`.

**Files:**
- Create: `src/features/admin/moderation-api.ts`, `src/features/admin/moderation-types.ts`, `src/features/admin/moderation-queries.ts`
- Modify: `src/lib/errors.ts` (`INVALID_RESOLUTION`, `NOTE_REQUIRED`, `REASON_REQUIRED` com texto da moderação), `src/features/notifications/text.ts` e `types.ts` (`productName`), `src/features/seller/api.ts` e `types.ts` (`suspensionReason` nas decisões)
- Test: `tests/features/admin/moderation-api.test.ts`, `tests/lib/errors.test.ts`, `tests/features/notifications/text.test.ts`, `tests/features/seller/api.test.ts`

**Interfaces:**
- Produces (camelCase das funções da Task 4): `listReports(status, cursor?)`, `getReport(id)`, `resolveReport({ id, resolution, ownerReason?, suspensionReason?, internalNote? }): Promise<number>`, `countOpenReports()`, `listAdminStores({ q?, status? })`, `setStoreSuspension({ storeId, suspended, reason?, note?, expectedStatus })`, `listModerationProducts(filter, q?)`, `moderateProduct({ id, status, reason?, note? })`, `listModerationReviews(filter)`, `moderateReview({ id, status, reason?, note? })`; chaves `['admin', userId, 'reports' | 'stores' | 'moderation', …]` (as da administração incluem o id do utilizador, ruling do F1).
- Textos das notificações (dica e destino): `product_hidden` → `/vender/produtos/:id`, `product_shown` → idem, `store_suspended` e `store_reactivated` → `/vender/estado` e `/vender/loja`, `report_resolved` → `/notificacoes` (sem dica).

- [ ] **Step 1:** testes que falham (parâmetros enviados, camelCase, erros com os textos da X05, textos das notificações). **Step 2:** FAIL. **Step 3:** implementar no padrão de `applications-api.ts`. **Step 4:** PASS + `typecheck`. **Step 5: Commit** `feat(f4b1): camada de dados da moderação`.

---

### Task 6: A04 · Denúncias

**Skills:** `frontend-design:frontend-design`, `design-skills:interaction-design`, `design:accessibility-review`, `superpowers:test-driven-development`.

**Files:** Create `src/features/admin/ReportsPage.tsx`, `src/features/admin/ReportDetail.tsx`; Modify `src/app/router.tsx` (`/admin/denuncias`, `RequireAdmin`), `src/features/admin/AdminShell.tsx` (secções «Lojas», «Produtos», «Denúncias · N»); Test `tests/features/admin/ReportsPage.test.tsx`, `tests/features/admin/RequireAdmin.test.tsx`, `tests/app/routes.test.tsx`.

- [ ] **Step 1: testes que falham:** separadores com o número; linha com alvo, motivo e data; o detalhe mostra as contagens e nunca um nome de denunciante; as decisões por alvo (produto, loja, avaliação, pessoa); ocultar/suspender sem motivo → erro e foco; «Sem ação» sem nota → erro; resolver chama `resolveReport`, mostra «Resolvemos N denúncias.» (X05), a denúncia sai das abertas e o foco vai para a seguinte (ou para o vazio); `ALREADY_DECIDED` → aviso e relê; não administrador vê o A07c (sem acesso); a navegação mostra «Denúncias · N».
- [ ] **Step 2–4:** FAIL → implementar (layout `a-app`/`a-cols` do A01) → PASS.
- [ ] **Step 5: Commit** `feat(f4b1): A04 · denúncias`.

---

### Task 7: A03 · Produtos e avaliações

**Skills:** as da Task 6.

**Files:** Create `src/features/admin/ModerationPage.tsx`, `src/features/admin/HideDialog.tsx`; Modify `src/app/router.tsx` (`/admin/produtos`); Test `tests/features/admin/ModerationPage.test.tsx`.

- [ ] **Step 1: testes que falham:** separadores «Produtos» e «Avaliações» (no endereço, como os do C10); filtros e pesquisa; «Ocultar» abre o diálogo com motivo obrigatório (até 280, contador) e nota interna opcional; «Mostrar» confirma; a linha passa a «Oculto»/«Visível» depois de relida; a avaliação mostra nota, comentário, loja e data e nunca quem avaliou; erros num alerta no diálogo.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5: Commit** `feat(f4b1): A03 · moderação de produtos e avaliações`.

---

### Task 8: A02 · Lojas

**Skills:** as da Task 6.

**Files:** Create `src/features/admin/StoresAdminPage.tsx`, `src/features/admin/SuspendDialog.tsx`; Modify `src/app/router.tsx` (`/admin/lojas`); Test `tests/features/admin/StoresAdminPage.test.tsx`.

- [ ] **Step 1: testes que falham:** lista com estado, pesquisa e filtro; «Suspender» abre o diálogo com motivo (rádio), nota para o dono (obrigatória em «Outro») e confirmação; envia `expectedStatus`; «Reativar» com confirmação; `ALREADY_DECIDED` → «Esta loja mudou entretanto. Atualizámos a lista.» (X05) e relê; foco de volta à linha.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5: Commit** `feat(f4b1): A02 · suspender e reativar lojas`.

---

### Task 9: O lado do dono e as correções do F4a

**Skills:** `frontend-design:frontend-design`, `design:accessibility-review`, `superpowers:test-driven-development`.

**Files:** Modify `src/features/seller/StoreStatusPage.tsx` (V03c), `src/features/reviews/ReviewPage.tsx`, `src/features/reviews/ReviewCard.tsx`, `src/features/reports/ReportSheet.tsx`, `src/features/seller/orders/components/SellerCancelSheet.tsx`; Test os ficheiros de teste correspondentes.

- [ ] **Step 1: testes que falham:**
  - V03c: loja suspensa mostra o motivo («Denúncias confirmadas»…), a nota e a data da última suspensão, e «Fala com a equipa do PAIÁ»;
  - K05: o prazo avalia-se ao montar (mudar a hora do sistema depois de abrir não tira o formulário);
  - `ReviewCard`: nome acessível «Denunciar a avaliação (há 2 dias)»;
  - `ReportSheet`: contador «N de 500» ligado ao campo;
  - `SellerCancelSheet`: «Cancelar pedido» sem motivo foca o primeiro rádio.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5: Commit** `feat(f4b1): loja suspensa com motivo e correções do F4a`.

---

### Task 10: Ponta a ponta, acessibilidade, documentação e verificação

**Skills:** `engineering:testing-strategy`, `design-skills:accessibility-audit`, `engineering:documentation`, `superpowers:verification-before-completion`.

**Files:** Create `e2e/moderation.spec.ts`; Modify `README.md` («Moderação»), `docs/ESTADO.md`, `docs/estado/*`.

- [ ] **Step 1: e2e** (administradora do seed `equipa@exemplo.test` com palavra-passe temporária; tudo reposto no fim): uma denúncia de produto (criada por SQL com `create_report` como uma conta nova) aparece na A04; a administradora oculta o produto, o produto some do catálogo e o dono tem a notificação; suspende e reativa uma loja na A02 (a loja some e volta no `/lojas`); oculta e mostra uma avaliação na A03 (a média da loja muda e volta); axe na A02, A03 (os dois separadores), A04 e com os diálogos abertos, em desktop (1280 px) além do telemóvel do projeto.
- [ ] **Step 2:** `npm run verify` — 10/10, com o resultado no `docs/ESTADO.md`.
- [ ] **Step 3:** estado, `Ruling:` (decisoes.md + Graphify), README.
- [ ] **Step 4: Commit** `test(f4b1): ponta a ponta, axe e documentação`.

---

### Revisão final do branch

- [ ] `graphify_impact` com `include_risk=true` em `AdminShell`, `notificationText`, `StoreStatusPage`, `translateDbError`.
- [ ] Revisor novo (`opus`) com `code-review` (high) e `security-review` sobre o diff contra `main`.
- [ ] Correções aceites com teste antes; estado; PR com autorização; acompanhar a revisão do Graphify.
- [ ] Depois do merge, **com autorização**: aplicar no remoto as migrações do F4a e do F4b1, por ordem, e comparar as funções, políticas e permissões com o local (como no F3).
