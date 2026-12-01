# F4a · Avaliações e denúncias: desenho

> Data: 2026-12-01. Estado: **aprovado pelo responsável em 2026-12-01**, com as respostas à revisão do desenho incluídas.
> Fontes: `context.md` §8, §9 e §17 (limites anti-abuso de 2026-11-25); desenho técnico (`2026-11-25-paia-desenho-tecnico.md`) §5, §6, §8, §9, §12 e §19; desenho do F3 (`2026-11-28-f3-pedidos-design.md`); `docs/estado/pendentes.md` («Do F3, para decidir»); conversa com o responsável em 2026-12-01.
> Ecrãs: canvas https://claude.ai/artifact/A7SP9jQzLiYYApzrY2Y6Sy: K05 (avaliar), C03 e C04 («Denunciar produto», «Denunciar loja», avaliações da loja), C12 («Tive um problema»). As peças em falta (secção 6) são desenhadas no canvas antes de serem construídas.
> O F4 divide-se em duas partes, por decisão do responsável (2026-12-01): **F4a** (este documento: avaliações e denúncias, do lado do comprador e do vendedor) e **F4b** (administração: A02–A06, moderação, suspensões, `admin_cancel_order` e o que o vendedor vê de uma moderação).

## 1. Intenção

Com o F3, compra-se e vende-se no PAIÁ, mas a confiança ainda depende só da aprovação inicial da loja. **O F4a dá voz a quem compra e a quem vende:** o comprador avalia a loja depois de um pedido concluído, e qualquer pessoa com conta pode dizer à equipa do PAIÁ que algo está mal (um produto, uma loja, um pedido, um comprador ou uma avaliação). As denúncias alimentam a fila da administração que o F4b constrói.

**Sucesso:**
- um comprador avalia uma compra em menos de 30 segundos, a partir do pedido ou da notificação;
- quem visita uma loja vê a média, o número de avaliações e os comentários mais recentes;
- um problema chega à administração com contexto suficiente para decidir (o alvo, o motivo, a descrição e, quando existe, o pedido);
- nada disto revela quem denunciou nem o nome completo de quem avaliou.

## 2. Objetivos, fora de âmbito e anti-objetivos

**Objetivos:**
- avaliações: K05, avaliações na página da loja (C04) e a lista completa, botão «Avaliar» no pedido do comprador;
- denúncias: produto (C03), loja (C04), loja ligada a um pedido («Tive um problema»), comprador ligado a um pedido (vendedor) e avaliação (C04);
- notificação ao vendedor de uma avaliação nova; convite a avaliar na notificação de pedido concluído;
- base de dados, funções, RLS e testes de tudo isto.

**Fora de âmbito (F4b):**
- qualquer ecrã ou ação da administração (fila de denúncias A04, ocultar produtos e avaliações, suspender lojas, cancelar pedidos, A02, A03, A05, A06);
- o aviso ao denunciante do resultado da denúncia;
- o que o vendedor vê quando um produto é ocultado ou a loja é suspensa (notificações `product_hidden` e `store_suspended`).

**Fora de âmbito (sem fase):**
- o vendedor responder a uma avaliação;
- editar ou apagar uma avaliação publicada (o comprador não pode; a administração oculta no F4b);
- uma lista «As minhas denúncias»;
- denunciar uma pessoa sem pedido (não há perfis públicos).

**Anti-objetivos (seria um fracasso mesmo a funcionar):**
- uma denúncia que muda alguma coisa sozinha (esconde, suspende, bloqueia) — `context.md` §8;
- a pessoa denunciada saber que foi denunciada, ou por quem;
- uma avaliação que mostra o nome, o telefone ou outro dado pessoal de quem avaliou;
- mudar o ciclo do pedido do F3 (estados, conclusão automática) por causa de uma denúncia.

## 3. Regras de produto

### Avaliações

- Só o comprador do pedido avalia, só com o pedido **concluído** (`completed`, pelo comprador ou automaticamente), uma vez por pedido (`context.md` §8).
- Prazo: até **30 dias** depois de `completed_at`. Depois, «Avaliar» deixa de aparecer e o servidor recusa (`REVIEW_WINDOW_CLOSED`).
- Nota inteira de 1 a 5 (obrigatória) e comentário opcional até 500 caracteres. As legendas do K05 são «Muito mau» (1) e «Excelente» (5); a legenda do meio segue o K05 (`4 de 5 · Bom`).
- A avaliação publicada não se edita nem se apaga. Uma segunda tentativa dá `ALREADY_REVIEWED`.
- A loja pode estar suspensa: a avaliação grava-se na mesma (a compra aconteceu).
- A média (`stores.rating_avg`, uma casa decimal) e o número (`stores.rating_count`) contam todas as avaliações **visíveis**, com ou sem comentário, e são recalculados com `count`/`avg` dentro da função (desenho técnico §6), nunca por incremento.
- Na página da loja aparecem só as avaliações visíveis **com comentário**, da mais recente para a mais antiga: nota («5 de 5»), data relativa e comentário. **Sem nome** de quem avaliou (o K05 promete «sem o teu nome completo nem os teus contactos»; o C04 não mostra nome).
- A loja sem avaliações não mostra a secção «Avaliações» nem a média (decisão de 2026-11-25: «avaliações só quando existem»). Com avaliações mas sem comentários, mostra a média e o número, sem lista.
- O C04 mostra as 2 mais recentes e «Ver todas», que abre a lista completa com «Carregar mais» (paginação por cursor, 20 de cada vez).
- O vendedor recebe a notificação «[Comprador] avaliou o pedido #[código].» (texto final no canvas), que abre o pedido do vendedor. O pedido mostra a avaliação ao comprador e ao vendedor.
- Quando o pedido se conclui sozinho, o comprador já recebe hoje a notificação `order_completed` (F3). O texto dela passa a convidar a avaliar («O pedido #[código] foi concluído. Avalia a tua compra.») e abre sempre o pedido, que mostra o cartão «Avaliar esta compra» se ainda houver prazo e não houver avaliação (sem leituras a mais por notificação). Quando é o próprio comprador a confirmar, não há notificação (já está no pedido): depois de confirmar, o pedido passa a mostrar o cartão «Avaliar esta compra» (desenho na secção 6). O K05 não abre sozinho, para não interromper.

### Denúncias

| Quem | Alvo | Onde | Quando aparece | Motivos |
|---|---|---|---|---|
| Quem tem sessão | Produto | C03, «Denunciar produto» | Produto visível no catálogo, de outra loja | Fora da validade ou estragado · Produto não permitido · Fotos ou descrição enganosas · Contactos pessoais nas fotos ou no texto · Outro |
| Quem tem sessão | Loja | C04, «Denunciar loja» | Loja visível, que não é a sua | Produtos não permitidos · Comportamento ofensivo · Possível burla · Outro |
| Comprador do pedido | Loja, com o pedido ligado | Pedido do comprador, «Tive um problema» | Entregue; concluído ou cancelado há ≤ 30 dias | Não recebi o pedido · Recebi diferente do pedido · Problema com a qualidade · Comportamento do vendedor · Outro |
| Dono da loja do pedido | Comprador, com o pedido ligado | Pedido do vendedor, «Denunciar o comprador» | O pedido chegou a ser aceite (`accepted_at` preenchido): em curso, ou concluído ou cancelado há ≤ 30 dias | Não apareceu na entrega · Comportamento ofensivo · Outro |
| Quem tem sessão (incluindo o dono da loja avaliada) | Avaliação | Avaliações do C04 e lista completa, «Denunciar» | Avaliação visível; não é a sua | Ofensiva · Tem dados pessoais · Não é sobre esta compra · Outro |

- Uma só folha «Denunciar» para todos os casos: título com o alvo, motivos em rádio, descrição (obrigatória em «Outro», opcional nos outros, até 500 caracteres), «Enviar denúncia».
- Sem sessão, tocar em «Denunciar» leva a entrar (ou criar conta) e volta à mesma página (`?voltar=`, como no C06). A folha não reabre sozinha.
- Depois de enviar: a folha fecha e aparece «Recebemos a tua denúncia. A equipa do PAIÁ vai analisá-la.» (aviso). Nada mais muda no ecrã.
- **Limite:** 20 denúncias por pessoa em 24 horas (`context.md` §17, 2026-11-25). A 21.ª dá `RATE_LIMITED`: «Fizeste muitas denúncias hoje. Tenta outra vez amanhã.» (texto final no canvas).
- **Repetidas:** a mesma pessoa não tem duas denúncias abertas sobre o mesmo alvo **e o mesmo pedido** (uma denúncia geral da loja e um «Tive um problema» num pedido dessa loja são diferentes). A repetida dá `ALREADY_REPORTED`: «Já denunciaste isto. A equipa está a analisar.».
- Ninguém é avisado de uma denúncia: nem o alvo, nem o dono da loja, nem a outra parte do pedido. Não há notificação de denúncia no F4a.
- **Visibilidade:** o produto, a loja e a avaliação denunciados diretamente têm de estar visíveis no catálogo (senão `NOT_FOUND`). As denúncias ligadas a um pedido **não** exigem a loja visível: basta ser parte do pedido, porque é quando a loja está suspensa ou escondida que o problema mais importa.
- **Prazo das denúncias ligadas a um pedido:** sem limite enquanto o pedido está em curso; 30 dias depois de `completed_at` ou `cancelled_at`. O `order_json` devolve `report_deadline` (nulo em curso).
- Não se denuncia o que é seu (o seu produto, a sua loja, a sua avaliação): o botão não aparece e o servidor recusa com `NOT_ALLOWED`.
- Uma denúncia nunca muda o estado do pedido. «Tive um problema» num pedido entregue não para a conclusão automática (decisão do responsável, 2026-12-01).

## 4. Abordagens consideradas

1. **Funções do servidor sobre tabelas fechadas (escolhida).** `reviews` e `reports` sem leitura nem escrita direta; tudo por funções SECURITY DEFINER que verificam quem chama, o estado do pedido, o prazo, os limites e o que é seu. É o padrão do F3 (as tabelas dos pedidos leem-se só por RPC) e o desenho técnico §8 já lista `create_review`.
2. **Escrita direta com RLS.** Rejeitada: as regras (estado do pedido, prazo, limite diário, alvo visível e não seu) ficariam repartidas por políticas e triggers, e o F3 já decidiu não ler pedidos diretamente.
3. **Alvo genérico (`target_type` + `target_id`).** Rejeitada pela revisão do desenho técnico (§21, ponto 9): perde as chaves estrangeiras.
4. **Uma tabela de denúncias por alvo.** Rejeitada: a A04 (F4b) quer uma só fila.

Para o convite a avaliar, o responsável aprovou na conversa um trigger em `orders`; ao ler o F3, vi que a conclusão automática **já** notifica o comprador com `order_completed` e que, quando é o comprador a confirmar, ele está no ecrã do pedido. Por isso o convite reutiliza `order_completed` (texto e destino no cliente) e o pedido mostra o cartão «Avaliar». Sem trigger, sem tipo `review_request` e sem tocar nas funções do F3 (substitui o Ruling do F3 que previa `review_request`).

## 5. Desenho técnico resumido

**Migração nova** `supabase/migrations/20261201000000_f4a_confianca.sql` (as do F0–F3 não se editam).

**Tipos:**
- `report_reason` (enum) com os códigos de todos os motivos da secção 3 (por exemplo `expired`, `not_allowed`, `misleading`, `personal_contacts`, `forbidden_products`, `offensive`, `scam`, `not_received`, `different_item`, `quality`, `seller_behaviour`, `no_show`, `personal_data`, `off_topic`, `other`); um `CHECK` em `reports` liga cada alvo aos seus motivos.
- `report_status` (enum): `open`, `resolved` (o F4b resolve).
- `notification_type`: `alter type … add value 'review_received'` (com `order_id`; o `CHECK notifications_target_by_type` atual já aceita, porque não é de loja).

**`reviews`** (desenho técnico §6):
- `id uuid` pk; `order_id uuid not null unique` → `orders` (restrict); `store_id uuid not null` → `stores` (restrict); `buyer_id uuid not null` → `profiles` (restrict); FK composta para garantir que `store_id` e `buyer_id` são os do pedido (por exemplo `(order_id, store_id, buyer_id)` → um unique novo em `orders`);
- `rating smallint not null check (rating between 1 and 5)`; `comment text null` (normalizado como as descrições, 1–500 caracteres, nulo quando vazio);
- `moderation_status public.moderation_status not null default 'visible'` e `moderation_reason` com o mesmo `CHECK` de coerência dos produtos (o F4b escreve-os);
- `created_at timestamptz not null default now()`;
- índices: `(store_id, created_at desc, id desc) where moderation_status = 'visible' and comment is not null` para a lista; `buyer_id`.

**`reports`:**
- `id uuid` pk (o F4b abre uma denúncia por id); `reporter_id uuid not null` → `profiles` (restrict);
- alvos: `product_id` → `products`, `store_id` → `stores`, `reported_user_id` → `profiles`, `review_id` → `reviews`, todos anuláveis, com `check (num_nonnulls(product_id, store_id, reported_user_id, review_id) = 1)`;
- `order_id uuid null` → `orders`, obrigatório quando o alvo é `reported_user_id` e só permitido com `store_id` ou `reported_user_id` (`CHECK`);
- `reason public.report_reason not null`; `description text null` (normalizado, até 500; `CHECK`: obrigatório quando `reason = 'other'`);
- `status public.report_status not null default 'open'`; `resolution`, `resolved_by`, `resolved_at` (nulos no F4a; `CHECK` de coerência com `status`, para o F4b);
- `created_at`;
- índices únicos parciais `where status = 'open'`, um por alvo, com `nulls not distinct` no `order_id`: `(reporter_id, product_id)`, `(reporter_id, store_id, order_id)`, `(reporter_id, reported_user_id, order_id)`, `(reporter_id, review_id)`;
- índices: `(reporter_id, created_at)` para o limite diário; um índice por FK; `(status, created_at)` para a fila do F4b.
- **FK restrict nos produtos:** um produto denunciado não se apaga. O trigger do F3 (`PRODUCT_HAS_ORDERS`) passa a cobrir também as denúncias, com o **mesmo** código e texto, para não revelar ao vendedor que há uma denúncia. O vendedor oculta o produto em vez de o apagar.

**Acesso:** RLS ligado e nenhuma política nem `grant` de tabela para `anon` e `authenticated` em `reviews` e `reports` (só as funções). `revoke` explícito, como no F3.

**Funções** (SECURITY DEFINER, `search_path = ''`, erros P0001 com o código na mensagem, como no F3):
- `create_review(p_order_id uuid, p_rating integer, p_comment text)` → devolve a avaliação. Bloqueia o pedido (`for update`) e verifica: sessão (`NOT_AUTHENTICATED`), pedido do comprador (`NOT_FOUND` uniforme), `completed` (`NOT_ALLOWED`), prazo (`REVIEW_WINDOW_CLOSED`), nota (`INVALID_RATING`), texto (`INVALID_TEXT`), repetida (`ALREADY_REVIEWED`). Recalcula `rating_avg`/`rating_count` com a loja bloqueada (ordem: pedido → loja, documentada). Notifica o dono com `review_received`. A repetição concorrente cai no unique de `order_id` e vira `ALREADY_REVIEWED`.
- `create_report(p_target jsonb)` ou uma função por alvo — **escolha de quem constrói** —, com: sessão; limite diário (`RATE_LIMITED`, contado com trinco consultivo por denunciante para dois envios simultâneos não passarem os 20); alvo existente e visível para quem denuncia, senão `NOT_FOUND`; não ser seu (`NOT_ALLOWED`); regras do pedido da secção 3 (`NOT_ALLOWED` fora dos estados ou do prazo); motivo do alvo (`INVALID_REASON`); descrição (`DESCRIPTION_REQUIRED` em «Outro», `INVALID_TEXT`); repetida (`ALREADY_REPORTED`, também quando vem do unique parcial). Devolve só o id. Não notifica ninguém.
- `list_store_reviews(p_slug text, p_cursor_at timestamptz, p_cursor_id uuid, p_limit integer)` → `id, rating, comment, created_at, is_mine`; para `anon` e `authenticated` (`is_mine` é verdadeiro só para quem escreveu a avaliação e serve para esconder o seu «Denunciar»; nunca revela nada a outra pessoa); loja visível no catálogo, senão `NOT_FOUND`; limite 1..50; só visíveis com comentário. Nunca devolve `buyer_id`, `order_id` nem nomes.
- `private.order_json` ganha `review` (`{rating, comment, created_at}` ou `null`), `review_deadline` (`completed_at + 30 dias`) e `report_deadline` (secção 3), para o comprador e para o vendedor.
- `list_my_notifications` não muda (o `review_received` tem `order_id`; `for_seller` já é verdadeiro para o dono).

**Cliente:**
- `src/features/reviews/` (camada de dados, K05, lista) e `src/features/reports/` (folha «Denunciar», chamada, textos dos erros), no padrão `RpcError` do F3.
- Rotas novas: `/pedidos/:codigo/avaliar` (K05; sessão; desenho técnico §5) e `/loja/:slug/avaliacoes` (lista completa; pública).
- `ReportLink` deixa de dizer «Disponível em breve» e abre a folha; o mesmo para «Tive um problema» e «Avaliar» no `OrderPage`.
- `src/features/notifications/text.ts`: `order_completed` para o comprador com o convite (o destino continua a ser o pedido); `review_received` para o vendedor.
- Erros novos em `src/lib/errors.ts`, em PT-AO, com os textos finais do canvas.
- `npm run db:types` e `src/types/database.ts` no mesmo commit da migração.

**Testes:**
- pgTAP: o que `anon`, `authenticated` e um não comprador **não** conseguem (ler `reviews`/`reports` diretamente, avaliar o pedido de outro, antes de concluído, depois do prazo, duas vezes, denunciar o que é seu, passar o limite, repetir uma denúncia aberta, denunciar um comprador de um pedido nunca aceite, ler o `buyer_id` de uma avaliação); a média recalculada; o produto denunciado não se apaga com o código do F3; o `CHECK` de alvos e motivos.
- Vitest/Testing Library: K05 (escolha da nota anunciada, contador, erros), folha «Denunciar» (motivos por alvo, «Outro» obrigatório, foco, erros), C04 com e sem avaliações, botões nos pedidos por estado e prazo, textos das notificações.
- Playwright: comprador conclui um pedido do seed, avalia e vê a avaliação no C04; denúncia de um produto e a repetida; vendedor denuncia o comprador; axe nos ecrãs novos (K05, lista de avaliações, C04 com avaliações, pedidos com os botões novos) e com a folha aberta.
- Seed: duas ou três avaliações ilustrativas (com e sem comentário) nas lojas do seed, criadas pelas funções do servidor, como os pedidos do F3.

## 6. Desenhos em falta (primeira tarefa do plano)

No canvas, numa página «Lote 7 · F4a · Confiança», antes de qualquer código, para o responsável aprovar:

1. **Folha «Denunciar»** (uma prancha por alvo ou uma prancha com as variantes): título, motivos, descrição, «Outro» com descrição obrigatória, «Enviar denúncia», estado a enviar, e os erros (limite, já denunciado, sem ligação).
2. **Confirmação** depois de enviar (aviso).
3. **Lista completa de avaliações** («Ver todas»), com «Carregar mais» e o vazio.
4. **C04 sem comentários** (média e número sem lista) e **«Denunciar»** em cada avaliação.
5. **Pedido do comprador:** cartão «Avaliar esta compra» (concluído, com prazo), a avaliação feita, o prazo passado, e «Tive um problema» nos estados da secção 3.
6. **Pedido do vendedor:** «Denunciar o comprador» e a avaliação recebida.
7. **K05:** erros (`ALREADY_REVIEWED`, `REVIEW_WINDOW_CLOSED`) e o estado a publicar.
8. **Folha de textos novos** («X04 · Textos novos do F4a»), como a X02 e a X03: notificações, avisos, erros e motivos.

## 7. O que fica para quem constrói

- **Ordem:** a tarefa dos desenhos é a primeira e o código dos ecrãs espera pela aprovação deles; a migração e as funções podem começar depois da aprovação deste documento, porque os textos finais dos motivos e dos erros vivem no cliente.
- **Eliminação de conta:** as FKs novas para `profiles` são `restrict`, como as dos pedidos. A eliminação aprovada (`context.md` §17) anonimiza o perfil em vez de apagar a linha, por isso não fica bloqueada.

- Uma função `create_report` com o alvo em jsonb ou uma função por alvo.
- Os nomes finais dos códigos de `report_reason` (os da secção 5 são uma proposta).
- A ordem das tarefas no plano, desde que a primeira seja a dos desenhos e a migração venha antes dos ecrãs.
- Pequenos detalhes de interação que os desenhos aprovados não fixem, registados como `Ruling:`.

## 8. Decisões que o responsável confirma ao aprovar

Tomadas na conversa de 2026-12-01 ou propostas aqui:

1. O F4 divide-se em F4a e F4b (conversa).
2. «Tive um problema» não para a conclusão automática (conversa).
3. O vendedor denuncia o comprador, só a partir de um pedido aceite (conversa).
4. As avaliações denunciam-se (conversa).
5. Prazo de 30 dias para avaliar e para «Tive um problema» num pedido concluído (proposta, aceite na conversa sem objeção).
6. Avaliações sem nome, sem edição pelo comprador, sem resposta do vendedor; sem comentário contam para a média mas não aparecem na lista (proposta).
7. Os motivos de cada alvo da secção 3 (proposta; os textos finais ficam no canvas).
8. Sem lista «As minhas denúncias» e sem aviso do resultado no F4a (proposta).
9. Um produto com denúncias não se apaga, com o mesmo aviso de um produto com pedidos (proposta minha, secção 5).
10. O convite a avaliar reutiliza a notificação `order_completed` em vez de um tipo novo e de um trigger (proposta minha, secção 4; muda o que disse na conversa).
11. Denúncias ligadas a um pedido sem prazo enquanto o pedido está em curso e até 30 dias depois de concluído ou cancelado; não exigem a loja visível (minha decisão, secção 3).
12. O dono da loja pode denunciar as avaliações da sua loja; quem escreveu a avaliação não a denuncia (`is_mine`) (minha decisão).
13. Merge em `main` (e migração no remoto, com autorização) do F4a e do F4b em sequência próxima, para as denúncias não ficarem sem fila (conversa; decide-se no merge).
