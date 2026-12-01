# F4a · Avaliações e denúncias: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o comprador avalia a loja depois de um pedido concluído, a página da loja mostra as avaliações, e qualquer pessoa com sessão denuncia um produto, uma loja, um pedido (comprador ou vendedor) ou uma avaliação, para a fila da administração do F4b.

**Architecture:** duas tabelas fechadas (`reviews`, `reports`) numa migração nova, lidas e escritas só por funções SECURITY DEFINER (padrão do F3); `private.order_json` passa a levar a avaliação e os prazos. No cliente, duas pastas novas (`src/features/reviews`, `src/features/reports`), uma folha «Denunciar» única e duas rotas novas; os pedidos (comprador e vendedor) e o catálogo (C03, C04) trocam os «Disponível em breve» pelas ações reais.

**Tech Stack:** Supabase (Postgres 15+, pgTAP), React 18.3, TypeScript, TanStack Query, react-hook-form + zod 4, shadcn/ui (Radix) com o visual Cartaz, Vitest + Testing Library, Playwright + axe.

**Spec:** `docs/superpowers/specs/2026-12-01-f4a-avaliacoes-denuncias-design.md` (aprovado em 2026-12-01). Lê-o antes de cada tarefa; este plano não repete as regras de produto da secção 3.

**Execução:** nativa (`superpowers:executing-plans`), por escolha do responsável; uma revisão final do branch (`code-review` high + `security-review`, com `graphify_impact` antes).

## Global Constraints

- Branch `claude/nifty-heisenberg-03uoiz`; nada em `main` nem no Supabase remoto sem autorização do responsável.
- Migração nova `supabase/migrations/20261201000000_f4a_confianca.sql`; as do F0–F3 não se editam (uma função do F3 muda-se com `create or replace` na migração nova).
- Funções: `security definer`, `set search_path = ''`, nomes qualificados, `revoke execute … from public, anon, authenticated` e `grant` explícito; erros `P0001` com a mensagem igual ao código; `NOT_FOUND` uniforme para o que não existe ou não é de quem chama.
- Tabelas novas com RLS ligado, sem políticas nem grants de tabela para `anon`/`authenticated`.
- Texto normalizado como no F1 (`private.normalize_multiline`), vazio → `null`, até 500 caracteres; acima dá `INVALID_TEXT`.
- Prazos: 30 dias (`interval '30 days'`); limite: 20 denúncias por pessoa em 24 horas.
- Interface em PT-AO, com «tu»; datas no fuso `Africa/Luanda`; alvos de toque ≥ 44 px; foco visível; sem scroll horizontal a 375 px; axe sem violações.
- Textos finais dos ecrãs, avisos, erros e motivos: os da folha «X04 · Textos novos do F4a» aprovada na Task 1. Os textos citados neste plano são os do spec e podem mudar na X04.
- Depois de mudar a migração: `npm run db:types` e commit de `src/types/database.ts` no mesmo commit.
- Esta sessão não tem Docker: correm `npm run lint`, `npm run typecheck` (ou `tsc -b`), `npx vitest run` e `npm run build`; os passos pgTAP, e2e e o `npm run verify` completo ficam marcados «por correr no computador do responsável» até lá correrem.
- Skills por tarefa: na secção de cada tarefa. Cada `Ruling:` novo vai para `docs/estado/decisoes.md` e para o Graphify (`remember`, uma decisão por nota).

## Review Focus

1. **Testes antigos que apagam o seed:** `supabase/tests/f1_*`, `f2_*` e `f3_*` apagam pedidos, produtos e lojas; com avaliações no seed e FKs `restrict`, abortam. Cada um tem de apagar `reports` e `reviews` primeiro (Task 2).
2. **Dois envios simultâneos** da 20.ª e 21.ª denúncia, ou da mesma avaliação: o limite e o «uma por pedido» têm de aguentar (trinco consultivo; unique de `order_id` traduzido para `ALREADY_REVIEWED`) (Tasks 3 e 4).
3. **A pessoa denunciada ou avaliada descobrir quem foi:** nenhuma leitura devolve `reporter_id`, `buyer_id` de uma avaliação, nem um sinal de denúncia ao vendedor (o produto denunciado dá o mesmo `PRODUCT_HAS_ORDERS`) (Tasks 2–4).
4. **Visitante sem sessão** que toca em «Denunciar», entra e volta: tem de voltar à mesma página (`?voltar=`), sem erro e sem a folha aberta sozinha (Task 6).
5. **Pedido no limite do prazo** (concluído há 29 dias e 23 h; há 30 dias e 1 min): o botão some e o servidor recusa com o código certo, sem o cliente mostrar «Avaliar» depois de o servidor recusar (Tasks 3 e 8).

---

### Task 1: Desenhos em falta no canvas («Lote 7 · F4a · Confiança»)

**Skills:** `frontend-design:frontend-design`, `design-skills:interaction-design`, `design:ux-copy`, `design-skills:ux-writing`; ferramenta `Artifact` (canvas https://claude.ai/artifact/A7SP9jQzLiYYApzrY2Y6Sy, design system já instalado em `project/ds/paia`).

**Files:** só o canvas (sem commit no repositório).

- [ ] **Step 1:** Ler `project/canvas.json` e os ecrãs de referência (K05, C03, C04, C10, C12, V09, X03); criar a página «Lote 7 · F4a · Confiança» com as pranchas da secção 6 do spec: R01 folha «Denunciar» (variantes por alvo, «Outro», a enviar, erros), R02 confirmação, K05b (erros e a publicar), C04b (sem comentários, «Denunciar» por avaliação), C04c lista completa («Carregar mais», vazio), C12b/C14 (cartão «Avaliar esta compra», avaliação feita, prazo passado, «Tive um problema» por estado), V09d («Denunciar o comprador», avaliação recebida) e X04 (textos novos: notificações, avisos, erros, motivos).
- [ ] **Step 2:** Mostrar ao responsável a ligação da página e pedir aprovação. Esperar.
- [ ] **Step 3:** Registar a aprovação (e o que mudou) no `docs/ESTADO.md`; commit `docs(estado): desenhos do F4a aprovados`.

---

### Task 2: Esquema: tipos, `reviews`, `reports`, RLS e proteção dos produtos

**Skills:** `supabase:supabase`, `supabase:supabase-postgres-best-practices`, `backend-design:data-modeling-discipline`, `backend-design:migration-safety`, `backend-design:review-migration`, `superpowers:test-driven-development`.

**Files:**
- Create: `supabase/migrations/20261201000000_f4a_confianca.sql`
- Create: `supabase/tests/f4a_trust_test.sql`
- Modify: `supabase/tests/f1_catalog_test.sql`, `f2_seller_test.sql`, `f3_orders_test.sql` (limpeza inicial: `delete from public.reports; delete from public.reviews;` antes das linhas que apagam pedidos e produtos)
- Modify: `src/types/database.ts` (gerado)

**Interfaces:**
- Produces:
  - `public.report_reason` enum: `expired`, `forbidden_product`, `misleading`, `personal_contacts`, `forbidden_products`, `offensive`, `scam`, `not_received`, `different_item`, `quality`, `seller_behaviour`, `no_show`, `personal_data`, `off_topic`, `other`.
  - `public.report_status` enum: `open`, `resolved`.
  - `notification_type` com `review_received`.
  - Unique `orders (id, store_id, buyer_id)`.
  - `public.reviews` e `public.reports` com as colunas, `CHECK` e índices da secção 5 do spec.
  - Motivos por alvo (o `CHECK reports_reason_by_target`): produto → `expired, forbidden_product, misleading, personal_contacts, other`; loja sem pedido → `forbidden_products, offensive, scam, other`; loja com pedido → `not_received, different_item, quality, seller_behaviour, other`; utilizador (sempre com pedido) → `no_show, offensive, other`; avaliação → `offensive, personal_data, off_topic, other`.

- [ ] **Step 1: Testes pgTAP que falham** em `f4a_trust_test.sql` (mesmo cabeçalho e limpeza do `f3_orders_test.sql`, `plan(N)`), com estes casos:
  - `has_table`/`has_type`/`enum_has_labels` dos tipos e tabelas novos; `review_received` em `notification_type`;
  - `reviews`: `throws_ok` para nota 0 e 6, comentário de 501 caracteres, `store_id`/`buyer_id` que não são os do pedido (FK composta), duas avaliações do mesmo pedido (23505); `moderation_status = 'hidden'` sem `moderation_reason` (23514);
  - `reports`: `throws_ok` (23514) para zero alvos, dois alvos, `order_id` com `product_id`, `reported_user_id` sem `order_id`, motivo de outro alvo (`no_show` num produto), `other` sem descrição; 23505 para a segunda denúncia aberta do mesmo denunciante sobre o mesmo alvo e pedido; `lives_ok` para a mesma loja com e sem pedido; `lives_ok` para a segunda depois de a primeira passar a `resolved`;
  - acesso: como `anon` e como `authenticated`, `throws_ok` (42501) em `select`, `insert`, `update` e `delete` diretos em `reviews` e `reports`;
  - um produto com uma denúncia não se apaga: `throws_ok(…, 'P0001', 'PRODUCT_HAS_ORDERS')` como o dono.
- [ ] **Step 2:** Correr `npm run db:test` — FAIL (tabelas inexistentes). *(Sem Docker nesta sessão: marcar «por correr» e seguir.)*
- [ ] **Step 3: Migração**: tipos, `alter type … add value` (fora de transação explícita: o ficheiro de migração da CLI corre cada instrução; não usar o valor novo na mesma migração antes de um `commit`; se a CLI o exigir, o `review_received` vai num ficheiro próprio `20261201000001_f4a_notification_type.sql` **antes** do principal, com o principal a passar a `…000002`), unique em `orders`, tabelas, `CHECK`, índices, RLS ligado, `revoke all` para `anon`/`authenticated`, triggers de normalização do texto (como `products`), e `create or replace` do trigger de apagar produtos do F3 para recusar também quando há `reports.product_id`.
- [ ] **Step 4:** Limpeza inicial nos testes do F1, F2 e F3; `npm run db:test` — PASS (por correr); `npm run db:types`.
- [ ] **Step 5:** `npx tsc -b` e `npx vitest run` — PASS (os tipos novos não partem nada).
- [ ] **Step 6: Commit** `feat(db): esquema das avaliações e denúncias (F4a)`.

---

### Task 3: Avaliações no servidor

**Skills:** `backend-design:idempotency-and-side-effects`, `backend-design:error-handling-as-design`, `backend-design:auth-and-authorization`, `supabase:supabase-postgres-best-practices`, `superpowers:test-driven-development`.

**Files:**
- Modify: `supabase/migrations/20261201000000_f4a_confianca.sql`
- Modify: `supabase/tests/f4a_trust_test.sql`
- Modify: `src/types/database.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces:
  - `public.create_review(p_order_id uuid, p_rating integer, p_comment text default null) returns table (id uuid, rating smallint, comment text, created_at timestamptz)`; erros `NOT_AUTHENTICATED`, `NOT_FOUND`, `NOT_ALLOWED`, `REVIEW_WINDOW_CLOSED`, `INVALID_RATING`, `INVALID_TEXT`, `ALREADY_REVIEWED`.
  - `public.list_store_reviews(p_slug text, p_cursor_at timestamptz default null, p_cursor_id uuid default null, p_limit integer default 20) returns table (id uuid, rating smallint, comment text, created_at timestamptz, is_mine boolean)`; `anon` e `authenticated`; `NOT_FOUND`, `INVALID_CURSOR`.
  - `private.order_json` com `review` (`{rating, comment, created_at}` ou `null`), `review_deadline` e `report_deadline` (timestamptz ou `null`).

- [ ] **Step 1: Testes pgTAP que falham** (secção nova em `f4a_trust_test.sql`), com pedidos preparados como `postgres` em `completed` (`completed_at` ajustável):
  - feliz: o comprador avalia (4, «Bom bolo»); `stores.rating_avg = 4.0`, `rating_count = 1`; segunda avaliação noutro pedido da mesma loja (5, sem comentário) → `4.5` e `2`; uma notificação `review_received` para o dono com o `order_id`;
  - recusas: sem sessão `NOT_AUTHENTICATED`; outra conta `NOT_FOUND`; pedido `delivered` `NOT_ALLOWED`; `completed_at = now() - interval '30 days 1 minute'` `REVIEW_WINDOW_CLOSED`; `29 days 23 hours` passa; nota 0 e 6 `INVALID_RATING`; 501 caracteres `INVALID_TEXT`; repetida `ALREADY_REVIEWED`; comentário só com espaços grava `null`;
  - loja suspensa: avaliar passa;
  - `list_store_reviews`: como `anon`, só as visíveis com comentário, da mais recente; sem `buyer_id` nas colunas; `is_mine` verdadeiro só para o autor; loja `suspended` → `NOT_FOUND`; cursor só com uma das partes → `INVALID_CURSOR`; limite 0 → 1 linha, 999 → no máximo 50;
  - `get_my_order` e `get_store_order` levam `review`; `review_deadline = completed_at + 30 days`; `report_deadline` nulo num pedido `accepted` e `cancelled_at + 30 days` num cancelado.
- [ ] **Step 2:** `npm run db:test` — FAIL (por correr).
- [ ] **Step 3: Implementar** na migração: `create_review` (bloqueia o pedido com `for update` e depois a loja — ordem documentada num comentário; recalcula com `count`/`avg … filter (where moderation_status = 'visible')`, `round(…, 1)`; `exception when unique_violation then raise … 'ALREADY_REVIEWED'`; `private.notify(owner, 'review_received', order_id, null)`), `list_store_reviews` (loja pela regra de visibilidade do catálogo do F1/F2; o índice parcial da Task 2) e `create or replace function private.order_json` (corpo do F3 mais os três campos).
- [ ] **Step 4:** `npm run db:test` — PASS (por correr); `npm run db:types`; `npx tsc -b` — PASS.
- [ ] **Step 5: Commit** `feat(db): avaliações por RPC, média da loja e leitura pública`.

---

### Task 4: Denúncias no servidor

**Skills:** `backend-design:auth-and-authorization`, `backend-design:security-discipline`, `backend-design:idempotency-and-side-effects`, `backend-design:error-handling-as-design`, `superpowers:test-driven-development`.

**Files:**
- Modify: `supabase/migrations/20261201000000_f4a_confianca.sql`
- Modify: `supabase/tests/f4a_trust_test.sql`
- Modify: `src/types/database.ts`

**Interfaces:**
- Consumes: Tasks 2 e 3 (`report_deadline`).
- Produces: `public.create_report(p_kind text, p_id uuid, p_reason public.report_reason, p_description text default null) returns uuid`, só `authenticated`. `p_kind`: `product`, `store`, `review` (alvo direto, tem de estar visível no catálogo) ou `order` (o servidor decide: quem chama é o comprador → alvo `store_id` + `order_id`; é o dono da loja → alvo `reported_user_id` = comprador + `order_id`). Erros: `NOT_AUTHENTICATED`, `INVALID_INPUT` (kind desconhecido), `NOT_FOUND`, `NOT_ALLOWED`, `INVALID_REASON`, `DESCRIPTION_REQUIRED`, `INVALID_TEXT`, `ALREADY_REPORTED`, `RATE_LIMITED`.

- [ ] **Step 1: Testes pgTAP que falham:**
  - feliz por kind: produto visível, loja aprovada, avaliação visível (pelo dono da loja avaliada), pedido entregue (comprador → linha com `store_id` e `order_id`), pedido aceite (vendedor → linha com `reported_user_id` e `order_id`); nenhuma notificação criada; a função devolve um uuid;
  - `NOT_FOUND`: produto oculto ou de loja suspensa, loja suspensa (direta), avaliação oculta, pedido de outros, id inexistente;
  - pedido de loja suspensa pelo comprador (`order`) **passa**;
  - `NOT_ALLOWED`: o seu produto, a sua loja, a sua avaliação; comprador num pedido `pending_seller` ou `accepted`; comprador num concluído há 31 dias; vendedor num pedido nunca aceite (`rejected` a partir de `pending_seller`); vendedor num cancelado há 31 dias;
  - `INVALID_REASON` (`no_show` num produto; `not_received` do vendedor); `DESCRIPTION_REQUIRED` (`other` sem texto ou só espaços); `INVALID_TEXT` (501); `INVALID_INPUT` (`p_kind = 'user'`);
  - `ALREADY_REPORTED` na repetida aberta; a loja direta e o «Tive um problema» da mesma loja coexistem;
  - limite: 20 denúncias da mesma conta nas últimas 24 h passam; a 21.ª dá `RATE_LIMITED`; uma de há 25 h não conta;
  - `anon`: `throws_ok` 42501 ao executar `create_report`.
- [ ] **Step 2:** `npm run db:test` — FAIL (por correr).
- [ ] **Step 3: Implementar** `create_report`: `private.require_user()`; `pg_advisory_xact_lock(hashtext('public.reports:' || v_uid::text))` antes de contar as 24 h; validação do motivo contra o alvo resolvido (o `CHECK` da Task 2 é a segunda barreira; o `INVALID_REASON` sai da função antes do insert); texto normalizado; `exception when unique_violation then raise … 'ALREADY_REPORTED'`.
- [ ] **Step 4:** `npm run db:test` — PASS (por correr); `npm run db:types`; `npx tsc -b` — PASS.
- [ ] **Step 5: Commit** `feat(db): denúncias por RPC com limite diário e alvos por pedido`.

---

### Task 5: Camada de dados no cliente

**Skills:** `superpowers:test-driven-development`, `backend-design:error-handling-as-design`, `backend-design:testing-with-discernment`.

**Files:**
- Create: `src/features/reviews/types.ts`, `api.ts`, `queries.ts`
- Create: `src/features/reports/types.ts`, `reasons.ts`, `api.ts`
- Modify: `src/lib/errors.ts` (códigos novos e o contexto `'report'`)
- Modify: `src/features/orders/types.ts`, `src/features/orders/api.ts` (campos `review`, `reviewDeadline`, `reportDeadline` em `OrderDetail`)
- Modify: `src/features/notifications/text.ts`, `src/features/notifications/types.ts`
- Test: `tests/features/reviews/api.test.ts`, `tests/features/reports/api.test.ts`, `tests/features/reports/reasons.test.ts`, `tests/lib/errors.test.ts`, `tests/features/notifications/text.test.ts`, `tests/features/orders/api.test.ts`

**Interfaces:**
- Consumes: as funções das Tasks 3 e 4.
- Produces:
  - `type Review = { rating: number; comment: string | null; createdAt: string }`
  - `type StoreReview = { id: string; rating: number; comment: string; createdAt: string; isMine: boolean }`
  - `createReview(orderId: string, rating: number, comment: string | null): Promise<Review>`
  - `listStoreReviews(slug: string, cursor?: { createdAt: string; id: string }): Promise<Page<StoreReview>>` (página de 20, como `toPage` dos pedidos)
  - `useStoreReviews(slug: string)` (infinite query, chave `['reviews', 'store', slug]`) e `useCreateReview()` (invalida `['orders']`, `['reviews', 'store']` e a loja do catálogo)
  - `type ReportKind = 'product' | 'store' | 'review' | 'order'`
  - `type ReportAudience = 'product' | 'store' | 'review' | 'order_buyer' | 'order_seller'`
  - `REPORT_REASONS: Record<ReportAudience, { code: ReportReason; label: string }[]>` (códigos da Task 2, rótulos da X04, «Outro» sempre o último)
  - `createReport(input: { kind: ReportKind; id: string; reason: ReportReason; description: string | null }): Promise<string>` com o contexto `'report'`
  - `OrderDetail.review: Review | null`, `OrderDetail.reviewDeadline: string | null`, `OrderDetail.reportDeadline: string | null`
  - `ErrorContext = 'order' | 'report'`; com `'report'`, `RATE_LIMITED` dá o texto das denúncias e `NOT_FOUND` dá «Isto já não está disponível.» (X04).

- [ ] **Step 1: Testes que falham:**
  - `createReview` envia `{ p_order_id, p_rating, p_comment }` (comentário vazio → `null`) e devolve camelCase; um `P0001 ALREADY_REVIEWED` vira `RpcError` com esse `code` e o texto da X04;
  - `listStoreReviews` pede 21, devolve 20 e `next` com o último;
  - `createReport` envia `{ p_kind, p_id, p_reason, p_description }`; `RATE_LIMITED` com o contexto `'report'` dá o texto das denúncias e sem contexto continua o do checkout;
  - `REPORT_REASONS` tem, para cada audiência, exatamente os códigos da Task 2, e `other` no fim;
  - `notificationText` de `order_completed` para o comprador tem o convite («… Avalia a tua compra.») e vai para `/pedidos/:codigo`; para o vendedor continua sem convite; `review_received` vai para `/vender/pedidos/:codigo`;
  - `getMyOrder` mapeia `review`, `review_deadline` e `report_deadline`.
- [ ] **Step 2:** `npx vitest run tests/features/reviews tests/features/reports tests/lib/errors.test.ts tests/features/notifications tests/features/orders/api.test.ts` — FAIL.
- [ ] **Step 3:** Implementar nos ficheiros acima (padrão `exec`/`rows` de `src/features/orders/api.ts`).
- [ ] **Step 4:** O mesmo comando — PASS; `npx tsc -b` — PASS.
- [ ] **Step 5: Commit** `feat(f4a): camada de dados das avaliações e denúncias`.

---

### Task 6: Folha «Denunciar» e denúncias no catálogo (C03, C04)

**Skills:** `frontend-design:frontend-design`, `design-skills:interaction-design`, `design:accessibility-review`, `superpowers:test-driven-development`.

**Files:**
- Create: `src/features/reports/ReportSheet.tsx`, `src/features/reports/ReportButton.tsx`
- Delete: `src/features/catalog/components/ReportLink.tsx` (substituído)
- Modify: `src/features/catalog/ProductPage.tsx`, `src/features/catalog/StorePage.tsx`
- Test: `tests/features/reports/ReportSheet.test.tsx`, `tests/features/reports/ReportButton.test.tsx`, `tests/features/catalog/ProductPage.test.tsx`, `tests/features/catalog/StorePage.test.tsx`

**Interfaces:**
- Consumes: Task 5 (`createReport`, `REPORT_REASONS`).
- Produces:
  - `<ReportSheet open: boolean; onOpenChange(open: boolean): void; audience: ReportAudience; kind: ReportKind; id: string; title: string />` — R01; ao enviar com sucesso fecha, mostra o aviso (sonner) da R02 e devolve o foco ao botão que a abriu.
  - `<ReportButton audience kind id label variant?: 'link' | 'secondary' />` — sem sessão navega para `/entrar?voltar=<caminho atual>`; com sessão abre a `ReportSheet`.

- [ ] **Step 1: Testes que falham:**
  - a folha mostra os motivos da audiência em `radiogroup`; enviar sem motivo mostra o erro de campo da X04 e foca o grupo; «Outro» sem descrição → erro de campo, sem chamada; contador de 500 caracteres;
  - envio feliz chama `createReport` com `{ kind, id, reason, description }`, fecha, mostra o aviso da R02 e o foco volta ao botão;
  - `ALREADY_REPORTED`, `RATE_LIMITED` e `NETWORK` mostram o texto num `role="alert"` dentro da folha, que fica aberta; o botão «Enviar denúncia» fica desativado e com «A enviar…» durante o envio (sem envio duplo);
  - `ReportButton` sem sessão vai para `/entrar?voltar=%2Fproduto%2F<id>`;
  - C03: o botão não aparece num produto da própria loja; C04: não aparece na própria loja.
- [ ] **Step 2:** `npx vitest run tests/features/reports tests/features/catalog/ProductPage.test.tsx tests/features/catalog/StorePage.test.tsx` — FAIL.
- [ ] **Step 3:** Implementar com `Sheet`, `RadioGroup`, `react-hook-form` + zod, seguindo a R01; trocar o `ReportLink` nos dois ecrãs (o produto/loja próprios reconhecem-se como no F3: pelo endereço da loja).
- [ ] **Step 4:** O mesmo comando — PASS; `npm run lint` — PASS.
- [ ] **Step 5: Commit** `feat(f4a): folha «Denunciar» e denúncias de produtos e lojas`.

---

### Task 7: Avaliações na página da loja e lista completa

**Skills:** `frontend-design:frontend-design`, `design-skills:interaction-design`, `design:accessibility-review`, `superpowers:test-driven-development`.

**Files:**
- Create: `src/features/reviews/StoreReviewsSection.tsx`, `src/features/reviews/StoreReviewsPage.tsx`, `src/features/reviews/ReviewCard.tsx`
- Modify: `src/features/catalog/StorePage.tsx`, `src/app/router.tsx` (rota pública `/loja/:slug/avaliacoes`)
- Test: `tests/features/reviews/StoreReviewsSection.test.tsx`, `tests/features/reviews/StoreReviewsPage.test.tsx`, `tests/app/routes.test.tsx`

**Interfaces:**
- Consumes: Task 5 (`useStoreReviews`), Task 6 (`ReportButton` com `audience="review"`).
- Produces: `<StoreReviewsSection slug rating: { avg: number; count: number } | null />` e `<ReviewCard review: StoreReview />`.

- [ ] **Step 1: Testes que falham:**
  - sem avaliações (`count = 0`): sem secção «Avaliações» e sem média;
  - com avaliações e sem comentários: média e número, sem lista nem «Ver todas» (C04b);
  - com comentários: as 2 mais recentes («5 de 5», data relativa, comentário), «Ver todas» → `/loja/:slug/avaliacoes`, e «Denunciar» em cada uma exceto `isMine`;
  - lista completa: título, 20 por página, «Carregar mais» move o foco para a primeira nova (`use-load-more-focus`), vazio da C04c, loja inexistente → `NotFoundState`;
  - a rota `/loja/:slug/avaliacoes` existe e é pública.
- [ ] **Step 2:** `npx vitest run tests/features/reviews tests/app/routes.test.tsx` — FAIL.
- [ ] **Step 3:** Implementar; a data relativa usa o formatador que o F3 usa nos pedidos («há 2 dias»); sem nome de quem avaliou.
- [ ] **Step 4:** O mesmo comando — PASS.
- [ ] **Step 5: Commit** `feat(f4a): avaliações na página da loja e lista completa`.

---

### Task 8: K05 e o pedido do comprador

**Skills:** `frontend-design:frontend-design`, `design-skills:interaction-design`, `design:accessibility-review`, `design:ux-copy`, `superpowers:test-driven-development`.

**Files:**
- Create: `src/features/reviews/ReviewPage.tsx` (K05), `src/features/reviews/RatingPicker.tsx`
- Modify: `src/app/router.tsx` (`/pedidos/:codigo/avaliar`, com `RequireAuth`), `src/features/orders/OrderPage.tsx`, `src/features/orders/OrdersPage.tsx`
- Test: `tests/features/reviews/ReviewPage.test.tsx`, `tests/features/reviews/RatingPicker.test.tsx`, `tests/features/orders/OrderPage.test.tsx`, `tests/features/orders/OrdersPage.test.tsx`

**Interfaces:**
- Consumes: Task 5 (`useCreateReview`, `OrderDetail.review/reviewDeadline/reportDeadline`), Task 6 (`ReportButton` com `audience="order_buyer"`, `kind="order"`).
- Produces: `<RatingPicker value: number | null; onChange(n: number): void />` — 5 botões `aria-pressed`, rótulos «N de 5», o resumo («4 de 5 · Bom») em `role="status"`.

- [ ] **Step 1: Testes que falham:**
  - K05: «Publicar avaliação» sem nota → erro de campo e foco nos botões; com nota 4 e comentário chama `createReview(id, 4, 'texto')`, volta ao pedido e mostra o aviso da X04; `ALREADY_REVIEWED` e `REVIEW_WINDOW_CLOSED` levam ao pedido com o texto da K05b; «Agora não» volta ao pedido; pedido não concluído, com avaliação ou fora do prazo → mostra o estado da K05b em vez do formulário;
  - `RatingPicker`: setas não são obrigatórias; cada botão tem 56 px e anuncia «N de 5»; o resumo muda;
  - `OrderPage` (comprador): `completed` com prazo e sem avaliação → cartão «Avaliar esta compra» (ligação para o K05); com avaliação → a avaliação feita; prazo passado → sem cartão; «Tive um problema» em `delivered`, em `completed`/`cancelled` com `reportDeadline` no futuro, e não em `accepted` nem fora do prazo; já não há `comingSoon` no ficheiro;
  - `OrdersPage`: «Avaliar esta compra» só nos concluídos com prazo e sem avaliação, e leva ao K05.
- [ ] **Step 2:** `npx vitest run tests/features/reviews tests/features/orders` — FAIL.
- [ ] **Step 3:** Implementar; o prazo compara-se com `useNow` (`src/lib/use-now.ts`), para o botão sumir sem recarregar. Se `list_my_orders` não trouxer o que o `OrdersPage` precisa para decidir, o botão da lista abre o pedido (que decide) — registar como `Ruling:`.
- [ ] **Step 4:** O mesmo comando — PASS.
- [ ] **Step 5: Commit** `feat(f4a): K05 e avaliar e denunciar a partir do pedido do comprador`.

---

### Task 9: Pedido do vendedor

**Skills:** `frontend-design:frontend-design`, `design:accessibility-review`, `superpowers:test-driven-development`.

**Files:**
- Modify: `src/features/seller/orders/StoreOrderPage.tsx`
- Test: `tests/features/seller/orders/StoreOrderPage.test.tsx` (ou o ficheiro de testes existente do V08/V09)

**Interfaces:**
- Consumes: Task 5 (`OrderDetail`), Task 6 (`ReportButton` com `audience="order_seller"`, `kind="order"`), Task 7 (`ReviewCard`, em modo só leitura).

- [ ] **Step 1: Testes que falham:** «Denunciar o comprador» em `accepted`, `ready_for_handover`, `delivered`, e em `completed`/`cancelled` com `reportDeadline` futuro e `acceptedAt` preenchido; não aparece em `pending_seller`, nem num `rejected`, nem num cancelado antes de aceitar, nem fora do prazo; a avaliação recebida aparece num `completed` com `review`.
- [ ] **Step 2:** `npx vitest run tests/features/seller` — FAIL.
- [ ] **Step 3:** Implementar segundo a V09d.
- [ ] **Step 4:** O mesmo comando — PASS.
- [ ] **Step 5: Commit** `feat(f4a): denunciar o comprador e ver a avaliação no pedido do vendedor`.

---

### Task 10: Seed, ponta a ponta, acessibilidade, documentação e verificação

**Skills:** `10x-Team:qa-engineer`, `engineering:testing-strategy`, `design-skills:accessibility-audit`, `engineering:documentation`, `superpowers:verification-before-completion`.

**Files:**
- Modify: `supabase/seed.sql` (2–3 avaliações ilustrativas, pelas funções do servidor com `request.jwt.claims`, como os pedidos do F3; precisa de um pedido `completed` do seed)
- Create: `e2e/trust.spec.ts`
- Modify: `README.md` (secção «Avaliações e denúncias»: rotas, funções, limites)
- Modify: `docs/ESTADO.md`, `docs/estado/historico.md`, `docs/estado/decisoes.md`, `docs/estado/pendentes.md`

- [ ] **Step 1: e2e** (`e2e/trust.spec.ts`, com as regras do F3: contas novas ou do seed com palavra-passe temporária, tudo reposto no fim): comprador conclui um pedido, avalia (4, comentário) e vê o comentário no C04; denuncia um produto e a repetida mostra «Já denunciaste isto…»; vendedor denuncia o comprador num pedido aceite; axe (WCAG 2.2 AA) no K05, na lista de avaliações, no C04 com avaliações, nos pedidos com os botões novos e com a folha «Denunciar» aberta.
- [ ] **Step 2:** Correr o que corre nesta sessão: `npm run lint`, `npx tsc -b`, `npx vitest run`, `npm run build`, `npm run format:check` — todos PASS, com o resultado colado no `docs/ESTADO.md`.
- [ ] **Step 3:** `npm run verify` completo (10 passos, Docker) — **por correr no computador do responsável**; o `docs/ESTADO.md` diz exatamente o que falta correr.
- [ ] **Step 4:** Atualizar o estado (tarefas e commits no histórico; `Ruling:` novos em `decisoes.md` e no Graphify; pendentes do F4b) e o README.
- [ ] **Step 5: Commit** `test(f4a): ponta a ponta, seed, axe e documentação`.

---

### Revisão final do branch

- [ ] `graphify_impact` (com `include_risk=true`) em `order_json`, `notificationText`, `StorePage`, `OrderPage` e `StoreOrderPage`, para o revisor.
- [ ] Um revisor novo (`opus`) com `code-review` (nível `high`) e `security-review` sobre o diff do branch contra `main`.
- [ ] Corrigir o que for aceite (`superpowers:receiving-code-review`), commit `fix(f4a): …`, estado atualizado.
- [ ] PR para `main` só com autorização; acompanhar a revisão do Graphify (`review_status`) e os comentários.
