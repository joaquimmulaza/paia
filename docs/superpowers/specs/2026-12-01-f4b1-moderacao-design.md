# F4b1 · Moderação: desenho

> Data: 2026-12-01. Estado: **aprovado pelo responsável em 2026-12-01**, com as respostas à revisão do desenho incluídas.
> Fontes: `context.md` §8, §9 e §17; desenho técnico (`2026-11-25-paia-desenho-tecnico.md`) §6, §8, §9 e §12; desenho do F4a (`2026-12-01-f4a-avaliacoes-denuncias-design.md`); `docs/estado/pendentes.md` («Do F4a»); conversa com o responsável em 2026-12-01.
> Ecrãs: canvas https://claude.ai/artifact/A7SP9jQzLiYYApzrY2Y6Sy, «Lote 4 · Administração» (A02 Lojas, A03 Produtos, A04 Denúncias). As peças em falta (secção 6) são desenhadas no canvas antes de serem construídas.
> O F4b divide-se em duas partes, por decisão do responsável (2026-12-01): **F4b1 · Moderação** (este documento) e **F4b2 · Gestão e suporte** (A05 Categorias, A06 Utilizadores e pedidos, `admin_cancel_order`, `admin_get_user_support` com `admin_access_log`).

## 1. Intenção

O F4a deixa as pessoas avaliar e denunciar, mas ninguém vê as denúncias nem pode agir. **O F4b1 dá à equipa do PAIÁ a fila de denúncias e as três ações de moderação** — ocultar um produto, ocultar uma avaliação, suspender (e reativar) uma loja — sempre com motivo, registo de quem fez e aviso ao dono. Com o F4b1, o F4a pode ir para o remoto: as denúncias deixam de ficar sem fila.

**Sucesso:**
- uma denúncia é vista, decidida e fechada em menos de um minuto, sem sair da A04;
- cada ação fica registada com quem, quando e porquê, e o dono do conteúdo sabe o que aconteceu e porquê;
- quem denunciou sabe que a denúncia foi analisada, sem saber a decisão.

## 2. Objetivos, fora de âmbito e anti-objetivos

**Objetivos:**
- A04 · Denúncias: fila (abertas, resolvidas), detalhe, decisão por alvo, nota interna;
- A03 · Produtos e avaliações: ocultar e voltar a mostrar, com motivo;
- A02 · Lojas: lista, suspender (motivo e nota para o dono) e reativar;
- o lado do dono: notificações e o motivo no ecrã (produto oculto, avaliação oculta não precisa — ver §3, loja suspensa);
- o aviso a quem denunciou;
- `moderation_actions` (registo só de acrescentar);
- as correções pequenas que a revisão do F4a deixou (secção 3, «Correções do F4a»).

**Fora de âmbito (F4b2):** categorias (A05), utilizadores e pedidos (A06), cancelar pedidos pela administração, abrir dados pessoais com motivo registado.

**Fora de âmbito (sem fase):** bloquear contas de pessoas (decisão do responsável, 2026-12-01: só registar; desenhar no F4b2 ou depois, se for preciso); apagar conteúdo pela administração (só se oculta); recurso formal do dono.

**Anti-objetivos:**
- uma ação sem motivo, sem autor ou sem registo;
- quem denunciou, ou o denunciado, ficar a saber quem foi a outra parte;
- quem denunciou ficar a saber a decisão tomada sobre outra pessoa;
- uma suspensão parar pedidos em curso (regra do F3: continuam).

## 3. Regras de produto

### A04 · Denúncias

- Separadores «Abertas · N» e «Resolvidas»; da mais antiga para a mais recente nas abertas (a mais esperada primeiro) e da mais recente nas resolvidas. Paginação por cursor.
- Linha da lista: o alvo («Gelado de manga · Produto · Gelados Fresquinhos», «Gelados Fresquinhos · Loja», «Avaliação de 2 de 5 · Doces da Ana», «Comprador do pedido #6PL0K2 · Utilizador»), o motivo e quando chegou («Hoje, 08:50»).
- Detalhe: alvo, motivo, descrição, pedido ligado (código e estado), e «Outras denúncias abertas sobre isto: N». **Nunca** o nome de quem denunciou. Para uma pessoa denunciada, mostra o nome curto que o pedido já mostra («Marta S.»).
- Decisão (rádio), conforme o alvo:
  - produto: «Ocultar o produto», «Sem ação»;
  - loja: «Suspender a loja», «Sem ação»;
  - avaliação: «Ocultar a avaliação», «Sem ação»;
  - pessoa: «Aviso registado», «Sem ação».
- Suspender pede um **motivo para o dono** (a lista do A02) e uma nota para o dono; ocultar um produto ou uma avaliação pede um **motivo para o dono em texto livre** (até 280 caracteres, as colunas `moderation_reason` que já existem). «Sem ação» e «Aviso registado» pedem só a **nota interna**, que nunca sai da administração. A nota interna é opcional nas ações e obrigatória em «Sem ação».
- Resolver uma denúncia fecha **todas as abertas sobre o mesmo alvo** com a mesma decisão, e cada denunciante recebe o aviso «A tua denúncia foi analisada.». **O mesmo alvo** é o da regra de repetidas do F4a: o mesmo produto; a mesma avaliação; a mesma loja sem pedido; a mesma loja **no mesmo pedido**; a mesma pessoa **no mesmo pedido**. Cada problema ligado a um pedido é um caso à parte. Exceção: **suspender uma loja** fecha também as denúncias abertas dessa loja ligadas a pedidos, porque a decisão já é sobre a loja toda. *Decisão minha.*
- «Outras denúncias abertas sobre isto: N» conta as do mesmo alvo; por baixo, «Sobre esta loja (ou pessoa), noutros pedidos: N», como contexto.
- **Uma ação direta no A02 ou no A03** (ocultar, suspender) fecha também as denúncias abertas sobre esse alvo, com a decisão correspondente e o aviso a cada denunciante. Assim, nenhuma denúncia fica à espera de um segundo passo. *Decisão minha.*
- **«Aviso registado»** fica só na denúncia (`resolution_code = warning`) e no histórico da pessoa; **a pessoa não é avisada**, porque o aviso revelaria a denúncia. O contacto, se for preciso, é do suporte (F4b2). *Decisão minha.*
- O contador «Abertas · N» e o da navegação contam **denúncias** (uma linha por denúncia), não alvos; uma decisão pode baixá-lo em mais do que um. *Decisão minha.*
- Se o alvo já foi ocultado ou suspenso por outra via, a decisão de ocultar ou suspender só fecha as denúncias (não repete a ação).
- Uma denúncia resolvida não se reabre; uma nova denúncia sobre o mesmo alvo começa outra vez.

### A03 · Produtos e avaliações

- Separador «Produtos» (filtro «Com denúncias» por omissão, «Todos», «Ocultos pela administração»; pesquisa por produto ou loja): ocultar pede o motivo para o dono; «Mostrar» volta a pôr visível (com nota interna opcional).
- Separador «Avaliações» (novo; filtro «Com denúncias», «Todas», «Ocultas»): a nota, o comentário, a loja e a data, **sem** quem avaliou. Ocultar uma avaliação tira-a da página da loja e recalcula a média e o número; «Mostrar» volta a contá-la.
- Quem avaliou não é avisado de nada (a avaliação era pública e não identificada; o aviso revelaria a denúncia). *Decisão minha; ver secção 8.*

### A02 · Lojas

- Lista das lojas aprovadas e suspensas (as candidaturas ficam no A01), com proprietário (nome curto), produtos, pedidos nos últimos 30 dias e estado; pesquisa por loja ou proprietário.
- Suspender: motivo para o dono (Denúncias confirmadas · Produtos não permitidos · Pedido do dono · Outro) e nota para o dono (obrigatória em «Outro»), com confirmação. A loja deixa de aparecer e de aceitar pedidos novos; os pedidos em curso continuam (F3).
- Reativar: com confirmação e nota opcional; a loja volta a aparecer.
- Tudo fica em `store_decisions` (`suspended`, `reactivated`, que já existem) e o dono é avisado.

### O lado do dono

- **Produto oculto:** notificação «A equipa do PAIÁ ocultou [produto].» com a dica do motivo; no V05 já aparece «Ocultado pela equipa: [motivo]» (F2). Só a administração o volta a mostrar; o dono pode editar ou apagar (se não tiver pedidos nem denúncias).
- **Produto mostrado outra vez:** notificação «[produto] voltou a estar visível.».
- **Loja suspensa:** notificação «A tua loja foi suspensa.»; o `/vender/estado` passa a mostrar o motivo, a nota e a data, e «Fala com a equipa do PAIÁ».
- **Loja reativada:** notificação «A tua loja foi reativada.»; volta ao painel normal.
- **Avaliação oculta:** sem aviso a ninguém.

### Quem denunciou

- Notificação «A tua denúncia foi analisada.» quando a denúncia fecha, sem decisão nem nome. Abre `/notificacoes` (não há página da denúncia).

### Correções do F4a (da revisão final)

- `create_review` bloqueia a loja com `FOR NO KEY UPDATE` (em vez de `FOR UPDATE`).
- O K05 avalia o prazo uma vez ao abrir; o servidor trata o resto (`REVIEW_WINDOW_CLOSED`).
- O nome acessível do «Denunciar» numa avaliação passa a «Denunciar a avaliação (há 2 dias)»; a folha «Denunciar» ganha o contador «N de 500».
- O `SellerCancelSheet` (F3) foca o motivo em falta (a `ref` num `div` à volta do grupo, como na folha «Denunciar»).
- O seed recalcula as médias das lojas no fim (as ilustrativas sem avaliações passam a zero).
- Produto denunciado que não se apaga: **fica como está** (decisão 9 do F4a); revisitar quando houver arquivo de produtos.

## 4. Abordagens consideradas

1. **Funções da administração, uma por ação, com a resolução da denúncia a aplicar a ação na mesma transação (escolhida).** É o padrão do F2 (`admin_decide_store`) e o que o desenho técnico §8 já lista.
2. **O ecrã chamar duas funções** (ocultar e depois resolver). Rejeitada: uma falha a meio deixava o produto oculto e a denúncia aberta.
3. **Escrita direta com RLS de administrador.** Rejeitada: desde o F0, o que é da administração passa por funções que verificam `is_admin` e deixam registo.

## 5. Desenho técnico resumido

**Migração nova** `supabase/migrations/20261202000000_f4b1_moderacao.sql`.

**Esquema:**
- `moderation_actions` (desenho técnico §6): `id bigint identity`, `admin_id` → `auth.users` (restrict), `product_id`, `review_id` (um só, `num_nonnulls = 1`; as lojas ficam em `store_decisions`), `action` (enum `moderation_action`: `hide`, `show`), `reason` (texto do motivo para o dono, até 280; obrigatório em `hide`), `note` (interna, até 500), `report_id` (opcional, a denúncia que levou à ação), `created_at`. Só acrescenta (SELECT e INSERT, também para o `service_role`). As suspensões continuam em `store_decisions`.
- `store_decisions` ganha `suspension_reason` (enum `suspension_reason`: `confirmed_reports`, `forbidden_products`, `owner_request`, `other`), obrigatório só em `suspended` (`CHECK`). A `message` é a nota para o dono.
- `reports` ganha `resolution_code` (enum `report_resolution`: `hidden`, `suspended`, `warning`, `no_action`), obrigatório em `resolved`; o `resolution` existente guarda a nota interna. O `CHECK` de coerência é atualizado.
- `notifications`: tipos novos `product_hidden`, `product_shown`, `store_suspended`, `store_reactivated`, `report_resolved`; coluna nova `product_id` (→ `products`, `on delete cascade`, indexada); o `CHECK notifications_target_by_type` passa a: tipos de loja com `store_id`, de produto com `product_id` e `store_id`, `report_resolved` sem alvo, os outros com `order_id`. `list_my_notifications` devolve também `product_name`.

**Funções** (SECURITY DEFINER, `search_path = ''`, `private.require_admin()` no início — `NOT_ALLOWED` para quem não é administrador, como no F1 e F2):
- `admin_list_reports(p_status, cursor…)`, `admin_get_report(p_id)` (com «outras abertas sobre isto» e o pedido ligado; nunca `reporter_id`).
- `admin_resolve_report(p_id, p_resolution, p_owner_reason, p_owner_note, p_internal_note, p_expected_status)`: valida a decisão contra o alvo (`INVALID_RESOLUTION`), bloqueia a denúncia, aplica a ação (chamando as auxiliares abaixo) e fecha todas as abertas sobre o mesmo alvo, com `report_resolved` a cada denunciante. Repetir sobre uma já resolvida dá `ALREADY_DECIDED` (código do F2).
- `admin_moderate_product(p_id, p_status, p_reason, p_note)`, `admin_moderate_review(p_id, p_status, p_reason, p_note)` (recalcula a média com `private.recalc_store_rating`), `admin_set_store_suspension(p_store_id, p_suspended, p_reason, p_note, p_expected_status)`; cada uma escreve o registo e notifica o dono; repetir o mesmo estado não faz nada (como as transições do F3).
- Leituras: `admin_list_stores(p_q, p_status, cursor…)`, `admin_list_moderation_products(p_filter, p_q, cursor…)` (com o número de denúncias abertas), `admin_list_moderation_reviews(p_filter, cursor…)`, `admin_count_open_reports()` (o contador da navegação).
- O dono lê a última suspensão da sua loja numa leitura sua (por exemplo, `get_my_store` passa a trazer `suspension` ou uma função `get_my_store_suspension()`) — **escolha de quem constrói**.

**Cliente:**
- `AdminShell`: «Lojas», «Produtos», «Denúncias · N» (as rotas `/admin/lojas`, `/admin/produtos`, `/admin/denuncias` do desenho técnico §5).
- Textos das notificações novas em `src/features/notifications/text.ts`; o `/vender/estado` com o motivo da suspensão.
- Erros novos em `src/lib/errors.ts` com os textos da folha de textos do lote.

**Testes:**
- pgTAP: o que `anon`, `authenticated` e um não administrador **não** conseguem (todas as funções novas e `moderation_actions`); que nenhuma leitura devolve `reporter_id`; resolver fecha as abertas do mesmo alvo e notifica cada denunciante; ocultar e mostrar recalculam a média; a suspensão não para pedidos em curso e recusa `accept_order` (F3); repetir não faz nada; `ALREADY_DECIDED`, `INVALID_RESOLUTION`; os `CHECK` novos.
- Vitest/Testing Library: A02, A03 (dois separadores), A04 (decisão por alvo, motivo obrigatório, nota obrigatória em «Sem ação», foco, erros), textos das notificações, `/vender/estado` suspenso.
- Playwright: a administração resolve uma denúncia de produto (oculta), o dono vê a notificação e o produto some do catálogo; suspende e reativa uma loja; axe nos ecrãs novos (desktop) e com os diálogos abertos.

## 6. Desenhos em falta (primeira tarefa do plano)

No canvas, numa página «Lote 8 · F4b1 · Moderação»:

1. **A04b · Denúncias por alvo:** o detalhe e as decisões de uma avaliação e de uma pessoa denunciadas; «Sem ação» com a nota obrigatória; o vazio; as resolvidas (com a decisão e quem decidiu).
2. **A03b · Avaliações:** o separador novo e o diálogo de ocultar (motivo).
3. **A02b · Diálogos:** confirmação de suspender e de reativar, erros (a loja mudou entretanto).
4. **V03c · Loja suspensa:** o `/vender/estado` com o motivo, a nota e a data.
5. **X05 · Textos novos do F4b1:** notificações (dono e denunciante), avisos, erros, motivos e decisões.

## 7. O que fica para quem constrói

- Como o dono lê a suspensão (campo em `get_my_store` ou função própria).
- Os nomes finais dos enums (os da secção 5 são uma proposta).
- A ordem das tarefas, desde que os desenhos venham primeiro e a migração antes dos ecrãs.

## 8. Decisões que o responsável confirma ao aprovar

1. F4b em duas partes; F4b1 = moderação (conversa).
2. Sem bloqueio de contas; uma pessoa denunciada recebe «Aviso registado» ou «Sem ação» (conversa).
3. Resolver uma denúncia fecha as outras abertas sobre o mesmo alvo (proposta aceite na conversa).
4. Quem denunciou recebe só «A tua denúncia foi analisada.» (proposta aceite na conversa).
5. O dono é avisado ao ocultar, ao mostrar outra vez, ao suspender e ao reativar (proposta aceite na conversa; «mostrar outra vez» é acrescento meu).
6. Quem escreveu uma avaliação oculta não é avisado (minha decisão, secção 3).
6b. «O mesmo alvo» segue a regra de repetidas do F4a; suspender uma loja fecha também as denúncias dela ligadas a pedidos; uma ação direta no A02/A03 fecha as denúncias abertas do alvo; «Aviso registado» não avisa a pessoa; os contadores contam denúncias (minhas decisões, secção 3).
6c. O motivo de ocultar um produto ou uma avaliação é texto livre; o da suspensão é uma lista com nota (minha decisão).
7. Nota interna obrigatória em «Sem ação», opcional nas ações (minha decisão).
8. Fila das abertas da mais antiga para a mais recente (minha decisão).
9. As correções do F4a da secção 3 entram neste plano (minha decisão).
10. Depois do merge do F4b1: aplicar no remoto as migrações do F4a e do F4b1, em sequência, **com autorização**.
