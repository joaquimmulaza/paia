# PAIÁ: decisões tomadas durante a execução (Rulings)

> Decisões que não estavam nos planos e continuam a valer, por área. Lê só a secção da área que vais tocar (`grep -n '^### ' docs/estado/decisoes.md`). As decisões de produto do responsável estão no `context.md` §17.
> Este ficheiro saiu do `docs/ESTADO.md` em 2026-12-01, sem mudar o texto, para o estado ler-se com menos tokens. Não reescrevas linhas antigas: acrescenta.

### Gerais

- Ruling: `.gitattributes` com `* text=auto eol=lf` — mantém o Prettier estável no Windows.
- Ruling: as portas locais do Supabase são 553xx, não as predefinidas 543xx — outro projeto local usa as predefinidas.
- Ruling: o `supabase/config.jsonc` (formato da CLI 3.4) substitui o `config.toml`.
- Ruling: `edge_runtime` está desligado localmente — a imagem estava corrompida; volta a ligar com a primeira Edge Function.
- Ruling: zod 4 em vez do zod 3 do plano — o zod 3 tinha um aviso de segurança alto sem correção.
- Ruling: o Graphify (MCP hospedado, repositório indexado a partir de `main`) entra no fluxo para a estrutura do código; a frescura confirma-se comparando `commitSha` com `HEAD`, e a memória do Graphify (`remember`) não se usa — o `docs/ESTADO.md` continua a ser a única memória comum — custo: nenhum; um agente sem o MCP trabalha como antes.
- Ruling (2026-12-01, substitui a anterior quanto à memória): o estado divide-se em `docs/ESTADO.md` (curto, lê-se sempre) e `docs/estado/` (decisões, histórico, pendentes; lê-se por secção). As decisões novas escrevem-se aqui (fonte de verdade, no git) **e** como nota na memória do Graphify (`remember`, com a tag `ruling`), para os agentes as encontrarem por ficheiro ou símbolo com `recall`. A memória do Graphify não é a única cópia: cada nota precisa de ser aceite pelo responsável no painel do Graphify, fica fora do git e os agentes sem o MCP não a leem — custo: escrever cada decisão em dois sítios.
- Ruling: o que não estiver desenhado (ecrã, estado, aviso ou texto) é desenhado primeiro no Claude Design, no canvas dos ecrãs, e só depois implementado — regra do responsável; os estados do A07 que tinham ido para o código sem desenho foram desenhados depois (A07b, A07c, K03b) e o código alinhado.
- Ruling: `.claude/` fica fora do ESLint e do Prettier — as worktrees que a app cria lá dentro partiam o `npm run verify`.
- Ruling: o React fica no 18.3; os componentes shadcn podem ser escritos à mão quando a CLI os não oferece para React 18.
- Ruling: os testes e2e correm com `workers: 1` e repõem exatamente o estado do seed no fim — a instabilidade do e2e custaria cada `verify` seguinte.
- Ruling: o `Button` tem `type="button"` por omissão — os formulários têm de passar `type="submit"`.
- Ruling (2026-11-30, correção do registo): com a confirmação de email ligada (remoto), o GoTrue não dá erro para um email já registado e devolve um utilizador sem identidades; `signUp` trata `identities: []` como «Não foi possível criar a conta. Se já tens conta, entra.», a mesma mensagem que o local já dava (`user_already_exists`). Verificado no remoto (só leitura): não há contas duplicadas (10 utilizadores, 10 emails, 10 perfis). Os emails ficam em `auth.users` (Authentication → Users no painel), não em `public.profiles`, de propósito — custo: a mensagem revela que o email existe (enumeração já aceite, ver «Antes do piloto»).
- Ruling (2026-11-30, confirmar o email): a ligação do email abre `/confirmar` (como o `/recuperar`), lida pelo próprio ecrã com `detectSessionInUrl: false` — custo: o responsável tem de juntar o endereço às Redirect URLs.
- Ruling (2026-11-30, confirmar o email): o aviso do K01d usa o tom de erro do K01 (danger-tint) e não o warning-tint da prancha, porque o tom warning do `AuthErrorAlert` tem o ícone de «reposto» — custo: pequena diferença de cor face à prancha.
- Ruling (2026-11-30, confirmar o email): o reenvio do K01d vai para o email com que se tentou entrar; depois de um erro o botão fica para tentar outra vez, e o foco volta ao botão ou vai para «Enviámos outra ligação.» — custo: nenhum.
- Ruling (2026-11-30, confirmar o email): `startRecoverySession` ficou com o nome (só faz `setSession`) e serve também o `/confirmar` — custo: nome menos exato.

### Base de dados

- Ruling: o trigger `private.prevent_privileged_columns` impede mudar `id`, `affiliation`, `terms_accepted_at` e `created_at` em `profiles` — segunda barreira, pedida pelo spec §9.
- Ruling: `cascade` em `profiles → auth.users` e `academic_info → profiles`; `restrict` em `admin_users.user_id` e `created_by` — a eliminação de conta é feita pelo suporte (spec §20.7).
- Ruling: FK composta `(user_id, affiliation)` para que só estudantes tenham `academic_info`.
- Ruling: `revoke execute` global por omissão, `auto_expose_new_tables = false` e grants explícitos, incluindo para o `service_role`.
- Ruling: o texto é normalizado por trigger (espaços e caracteres invisíveis); as descrições mantêm as quebras de linha, com a normalização feita linha a linha.
- Ruling: as políticas RLS do catálogo estão inline e encadeadas por colunas com grant, sem funções auxiliares definer — o schema `private` fica fechado.
- Ruling: uma categoria escondida esconde só o mosaico e o filtro; os produtos continuam visíveis, com a categoria a `null` — a UI aceita categoria `null`.
- Ruling: `INVALID_CURSOR` tem uma mensagem PT-AO; um 22P02 (id que não é UUID) nas RPC do catálogo é tratado como `NOT_FOUND` dentro de `run()` do catálogo, não no `translateDbError` partilhado.
- Ruling: criar um destaque para uma loja cujo destaque ativo já terminou desliga o terminado na mesma transação e insere o novo; um destaque no ar ou agendado continua a dar `FEATURE_EXISTS`.
- Ruling: o formulário de A07 não envia posição; a base põe o destaque novo no fim. Guardar, ligar e ordenar usam o mesmo trinco consultivo (`hashtext('public.store_features:admin_position')`).
- Ruling: reordenar envia o conjunto completo dos destaques ativos da administração; em `NOT_FOUND`, a UI volta a ler a lista e mostra «A lista mudou. Atualizámos a ordem; tenta outra vez.».

### Interface

- Ruling: o `formatKz` usa U+00A0 como separador de milhares e as datas usam `dateStyle: 'short'` (ano com 2 dígitos) — falta a decisão do responsável (ver abaixo).
- Ruling: o logótipo PNG original está copiado para `public/logo.png` — um recorte transparente e otimizado fica para o F5.
- Ruling: o cartão «A minha loja» do perfil só aparece a estudantes (`context.md` §4).
- Ruling: as imagens dos cartões têm `alt=""` (o título ao lado dá-lhes nome); a página do produto mantém um `alt` descritivo.
- Ruling: os botões de quantidade têm 44 px de altura — a regra dos alvos de toque prevalece sobre os 40 px do ecrã.
- Ruling: C03 (produto) nunca mostra a navegação inferior; o «Voltar» do cabeçalho chega.
- Ruling: um `?categoria=` desconhecido em C04 é tratado como «Tudo».
- Ruling: depois de «Procurar em tudo», o foco vai para o texto do número de resultados.
- Ruling: A07 tem um quinto estado, «Loja não aprovada», para um destaque ativo e no período de uma loja que deixou de estar aprovada; as linhas inativas mostram «— Sem ordem» sem setas — falta a confirmação do responsável.
- Ruling: A07 recalcula o estado a cada 60 s com `useNow` (`src/lib/use-now.ts`).
- Ruling: o contador da nota (280 caracteres) normaliza como a base, mas é mais estrito se houver espaços Unicode raros.
- Ruling: o cliente faz `removeQueries(['me'])` quando o utilizador muda, e as chaves da administração incluem o id do utilizador.

### F2 · Vender

- Ruling: `submit_my_store()` sem parâmetro (o desenho técnico tinha `submit_store(store_id)`) — uma loja por conta torna o id redundante — custo: renomear uma RPC.
- Ruling: sem notificações no F2; `admin_decide_store` passa a escrevê-las no F3 — custo: acrescentar o insert no F3.
- Ruling: o endereço da loja só é recalculado quando a base do nome muda; a ordem dos bloqueios é sempre advisory lock → linha da loja — custo: deadlock se uma função futura a inverter.
- Ruling: a categoria de uma loja ou de um produto tem de estar visível, exceto a que já tem — custo: uma regra a mais.
- Ruling: `store_decisions` só aceita SELECT e INSERT, também para `service_role` (só acrescenta) — custo: nenhum.
- Ruling: `admin_decide_store` recebe `p_expected_submitted_at` (protege contra ecrãs desatualizados), recusa a própria loja e guarda o UPDATE pelo estado; o A01 envia o envio que o admin analisou, não o da última leitura — custo: nenhum.
- Ruling: os triggers de fotos, caminhos e categorias ignoram `postgres`, `supabase_admin` e `service_role` (o seed e os testes do F1 inserem produtos publicados sem fotos); `authenticated` é sempre verificado. Uma função SECURITY DEFINER futura que escreva produtos tem de voltar a verificar estas regras (há um comentário na migração) — custo: SQL feito como `postgres` pode criar produtos publicados sem foto.
- Ruling: as funções públicas do catálogo (`search_products`, `get_product`, `get_store`) filtram com `is_listed_product`, para o dono não ver os seus produtos ocultos no catálogo — custo: uma pesquisa por linha (aceitável à escala do campus).
- Ruling: `media_select_owner` e `media_delete_owner` usam `can_delete_media` (só o dono da loja, em draft, rejected ou approved); apagar um produto apaga também os ficheiros das fotos — custo: uma loja suspensa não limpa ficheiros até ao F4.
- Ruling: `listMyProducts`, `getMyProduct` e `countMyProducts` filtram por `store_id`; 0 linhas afetadas em `updateProduct`/`deleteProduct` dá `notAllowed` — custo: mensagem genérica.
- Ruling: a loja suspensa mostra só «A tua loja está suspensa. Fala com a equipa do PAIÁ.» — o F4 desenha o resto — custo: texto a rever no F4.
- Ruling: as fotos de um produto novo esperam no telemóvel até haver nome, preço e stock válidos e sobem ao guardar — custo: sair sem guardar perde-as.
- Ruling: o A01 mostra até 50 candidaturas por separador, sem «Carregar mais», e o histórico tem só a submissão atual — custo: paginação e uma tabela de eventos se o piloto crescer.
- Ruling: `asyncUtilTimeout` de 10 s no Testing Library e 60 s por teste no Playwright, para a suite não falhar sob carga — custo: uma falha real demora mais a aparecer.
- Ruling: a compressão de imagens corre sem web worker (`useWebWorker: false`), para não descarregar código de um CDN externo — custo: a compressão bloqueia um pouco a interface em fotos grandes.

### F3 · Pedidos

- Ruling: as tabelas dos pedidos leem-se só por RPC (o desenho do F3); o §9 do desenho técnico, que fala de leitura direta, fica desatualizado — custo: nenhum.
- Ruling: `notifications` sem `title`/`body` (o texto é feito no cliente a partir do tipo); `review_request`, `product_hidden` e `store_suspended` entram no F4 por `alter type … add value` — custo: uma migração no F4.
- Ruling: `notifications.id` é uuid (vai ao cliente); `delivery_proposals` e `order_events` são `bigint identity` — custo: nenhum.
- Ruling: FK composta `orders (checkout_group_id, buyer_id)` e unique (`checkout_group_id`, `store_id`); `order_items.store_id` com FKs compostas para `orders` e `products` (um pedido nunca tem produtos de outra loja) — custo: o checkout preenche `store_id` em cada item.
- Ruling: CHECK de `orders` mais fortes do que o §6 (datas por estado e por ordem, colunas de cancelamento e conclusão só no estado certo) e CHECK estrito por modalidade (campos de outra modalidade a nulo) — custo: uma migração nova para afrouxar um CHECK.
- Ruling: as notificações de pedido têm só `order_id`; as de loja, só `store_id` — custo: nenhum.
- Ruling: `get_my_cart` não mostra preço, stock nem foto de um produto indisponível (só o nome e a loja) — custo: nenhum.
- Ruling: no máximo 50 linhas por carrinho (`CART_FULL`) — custo: um carrinho muito grande tem de ser dividido.
- Ruling: o código do pedido usa o alfabeto `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (o intervalo `[A-HJ-NP-Z2-9]` do plano deixava passar o L) — custo: nenhum.
- Ruling: `create_checkout` recusa um `p_request_id` nulo com `INVALID_DELIVERY`; `expected_total_kz` tem de ser um inteiro > 0 (senão `INVALID_DELIVERY`) — custo: trocar o código.
- Ruling: `preferred_at` tem de vir em ISO 8601 com fuso explícito (`Z` ou `±hh:mm`); o cliente envia `toISOString()`; um fuso fora do intervalo dá `INVALID_TIME` — custo: nenhum.
- Ruling: o `detail` de `PRICE_CHANGED` é o produto da loja com o `updated_at` mais recente (o servidor só recebe o total por loja); o cliente relê o carrinho e marca as linhas que mudaram — custo: se o responsável quiser o produto exato, `p_deliveries` passa a levar os preços por produto.
- Ruling: a primeira proposta de local fica sem mensagem; as observações ficam em `order_delivery_details.notes` — custo: nenhum.
- Ruling: `buyer_display_name` é a primeira palavra mais a inicial maiúscula da segunda e um ponto («Ana de Sousa» → «Ana D.») — custo: nenhum.
- Ruling: os checkouts da mesma conta correm em série (trinco consultivo por comprador); os produtos são bloqueados por ordem de id antes das linhas do carrinho (sem bloqueio mútuo com quem apaga um produto); uma lista de entregas maior do que as lojas do carrinho é recusada logo — custo: nenhum.
- Ruling: o servidor não dá folga ao «Quando?» (a hora tem de ser ≥ agora); o cliente oferece horas com folga e, em `INVALID_TIME`, volta a mostrar as opções — custo: um erro raro se o envio demorar.
- Ruling: com a loja não aprovada (suspensa), só `accept_order` é recusado (`STORE_NOT_APPROVED`); rejeitar, propor e confirmar o local, pronto, entregue e cancelar na entrega continuam (o §8 diz «os pedidos em curso continuam») — custo: nenhum.
- Ruling: quem confirma um local envia o id da proposta que viu (`p_expected_proposal_id` em `accept_order` ao confirmar, `agree_location` e `confirm_location`); se não for a última, `STALE_PROPOSAL` e nada muda — custo: um argumento a mais; protege contra ecrãs desatualizados.
- Ruling: «a última proposta» é a de maior id (gravadas em série com o pedido bloqueado) — custo: nenhum.
- Ruling: o vendedor nunca propõe «Combinar com o vendedor» e esse modo nunca fica combinado; a proposta usa o mesmo JSON do checkout (`message` em vez de `notes`); «igual à última» compara local, hora e mensagem — custo: nenhum.
- Ruling: aceitar grava dois eventos (`accepted` e o do local) e uma notificação (`order_accepted`); a contraproposta ao aceitar grava-se sempre — custo: nenhum.
- Ruling: repetir uma transição para o estado atual não faz nada (também quando a outra parte já cancelou: o motivo do segundo é descartado e o cliente relê o pedido) — custo: um «feito» que foi da outra parte.
- Ruling: o código do motivo do vendedor é texto; desconhecido, vazio ou nulo dá `REASON_REQUIRED`; motivos acima de 280 caracteres dão `INVALID_TEXT` — custo: nenhum.
- Ruling: a reposição do stock fica no máximo de 9999 — custo: unidades acima de 9999 perdem-se.
- Ruling: `get_order_contacts` não exige a loja aprovada (as partes podem precisar de se contactar) e devolve o primeiro nome e o telefone — custo: nenhum.
- Ruling: a conclusão automática corre de hora a hora (`17 * * * *`, job `paia-auto-complete`), isola cada pedido (um erro deixa um aviso e fica para a hora seguinte) e usa `for update skip locked` — custo: um pedido bloqueado espera uma hora.
- Ruling: as leituras dos pedidos recusam um filtro desconhecido com `INVALID_FILTER` e ajustam o limite a 1..50; `mark_notifications_read` aceita até 200 ids (`INVALID_INPUT` acima) e `null` marca todas — custo: duas mensagens a mais no cliente.
- Ruling: `item_count` é o número de produtos diferentes; `needs_action` (comprador) é «entregue» ou «aceite com contraproposta do vendedor»; `stale_new_count` são pendentes há mais de 2 horas — custo: nenhum.
- Ruling: o código do pedido nas leituras aceita minúsculas e espaços nas pontas; um código mal formado dá `NOT_FOUND` — custo: nenhum.
- Ruling: o jsonb do pedido leva só `type`, `actor_role` e `created_at` nos eventos, o `id` de cada proposta e `last_proposal_id`; `checkout_group_id` só para o comprador; nunca telefones nem ids de pessoas — custo: nenhum.
- Ruling: `admin_decide_store` é recriada na migração do F3 (corpo do F2 mais a notificação `store_approved`/`store_rejected`) — custo: nenhum.
- Ruling: as chamadas à base lançam `RpcError` (texto PT-AO, `code` e `detail`; rede → `NETWORK`, erro sem código → `UNKNOWN`) e os ecrãs decidem pelo `code`; `send`/`exec` passaram para `src/lib/rpc.ts` — custo: nenhum.
- Ruling: os textos de erro dependem do contexto: com `'order'`, `INVALID_TRANSITION` e `STALE_PROPOSAL` dão «Este pedido mudou. Atualizámos o estado.» e `STORE_NOT_APPROVED` dá «Esta loja não está a aceitar pedidos agora.»; fora desse contexto ficam os textos do F2 — custo: o V08 com a loja suspensa tem de escolher o texto do F2 pelo `code`.
- Ruling: `CheckoutError` (com `code` e `productId`) também sai de `addToCart` e `setCartQuantity`; uma hora sem fuso nunca é enviada (`INVALID_TIME` local); uma hora igual a agora conta como passada — custo: nenhum.
- Ruling: `markNotificationsRead` envia em lotes de 200; a chave dos contactos é `['orders','contacts',id]`; as contagens e o carrinho só pedem dados com sessão (`enabled`) — custo: nenhum.
- Ruling: o pedido da ligação de recuperação responde sempre «Vê o teu email» (não revela contas); só a rede, os 5xx e o limite (qualquer 429) mostram erro — custo: um erro de configuração do email fica escondido.
- Ruling: `/recuperar` lê ele próprio o fragmento da ligação (o cliente tem `detectSessionInUrl: false`), limpa-o do endereço antes de mostrar nada, e só mostra o formulário a uma sessão de recuperação (`amr` com `recovery` ou `otp`); `current_password_required` e `reauthentication_needed` mostram «Esta ligação já não serve» — custo: quem volta depois de a sessão expirar pede outra ligação.
- Ruling: o C08 fixa o carrinho que mostrou ao abrir (totais e `expected_total_kz` saem dele, sem releitura ao voltar ao separador); uma releitura com outro preço mostra «O preço mudou» antes de enviar — custo: uma mudança de quantidade noutro separador só aparece pelo erro do servidor.
- Ruling: o `request_id` do envio fica no sessionStorage, ligado ao carrinho, é reutilizado só depois de um erro de rede, caduca ao fim de 30 min e é apagado sempre que o carrinho aparece vazio depois de uma tentativa — custo: nenhum.
- Ruling: no `PRICE_CHANGED`, o produto nomeado é o que mudou de preço entre o C08 e o carrinho relido; depois de `INVALID_TIME`, todas as lojas voltam a «O mais cedo possível» — custo: nenhum.
- Ruling: o produto escolhido por um visitante (C06) fica no sessionStorage durante 30 min e entra no carrinho depois de entrar ou de criar conta (a criação de conta respeita `?voltar=`) — custo: nenhum.
- Ruling: um produto da própria loja reconhece-se pelo endereço da loja (os tipos do catálogo não trazem o id da loja); o contador do carrinho conta linhas — custo: nenhum.
- Ruling: `list_my_orders` devolve também o local (bloco, sala, ponto de encontro), para o C09 o mostrar como no canvas — custo: nenhum.
- Ruling: o comprador muda o local combinado só em «Aceite» («Mudar o local», que reabre a negociação); em «A aguardar» não há botão (pode cancelar e voltar a pedir) — custo: nenhum.
- Ruling: o C12 diz «O vendedor…» em vez de «A vendedora…» do canvas, porque o PAIÁ não guarda o género — custo: nenhum.
- Ruling: os avisos «Este pedido mudou» vivem numa região `role="status"` sempre presente e somem quando o pedido muda ou uma folha abre; o pedido concluído mostra os cinco passos feitos — custo: nenhum.
- Ruling: `/pedidos` exige sessão; o `PlaceholderPage` do F0 foi apagado; `tests/setup.ts` tem por omissão uma resposta 0 para o contador de pedidos — custo: nenhum.
- Ruling: `playwright.config.ts` aceita `PW_CHROMIUM_PATH` para usar um Chromium já instalado (sessões na nuvem com outra versão do Playwright); sem a variável nada muda — custo: nenhum.
- Ruling (Task 10): o V06b já funcionava: o diálogo de apagar do F2 mostra o texto de `PRODUCT_HAS_ORDERS` (o teste novo passou à primeira); só se juntou o teste — custo: nenhum.
- Ruling (Task 10): `acceptOrder` segue a assinatura da Task 6 (`{ confirm: true, expectedProposalId }` ou `{ confirm: false, proposal, expectedProposalId }`), não o `acceptOrder(id, true)` do plano — custo: nenhum.
- Ruling (Task 10): o nome do comprador vai sem artigo e os textos não têm género («Marta S. pediu», «Marta S. recebe um aviso», «tu e Marta S. passam a ver o telefone um do outro»), porque o PAIÁ não guarda o género — custo: nenhum.
- Ruling (Task 10): o primeiro passo do vendedor é «Recebido» (`OrderSteps` ganhou `labels`); o vendedor não tem histórico (o V09 do canvas não o mostra) — custo: nenhum.
- Ruling (Task 10): os ecrãs dos pedidos do vendedor só exigem sessão, não a loja aprovada: uma loja suspensa continua a ver os pedidos e cada ação dá o texto do F2 («Esta loja não está aprovada.») — custo: nenhum.
- Ruling (Task 10): o V07 mostra uma lista por separador (o canvas mostra «Novos» e «Em curso» juntos); os números dos separadores vêm de `count_store_orders` — custo: nenhum.
- Ruling (Task 10): no V04, os contadores dos pedidos ficam numa linha própria (2) por cima dos três dos produtos do F2; «Precisa de ti» só aparece com pedidos novos e mostra até 5, sem as propostas de local do comprador (essas aparecem no V07, «O comprador propôs outro local») — custo: o vendedor só vê a proposta do comprador pela notificação ou pelo V07.
- Ruling (Task 10): no V09c, «Estava combinado:» passou a «Antes: [proposta anterior]», porque a proposta anterior pode não ter sido combinada — custo: nenhum.
- Ruling (Task 12): os dois pedidos do seed (da Sara: «A aguardar» na Doces da Ana e «Entregue» nos Salgados do Bloco) criam-se pelas funções do servidor, com `request.jwt.claims` de cada conta, para terem o stock, os eventos e as notificações certos — custo: o seed fica dependente das assinaturas dessas funções.
- Ruling (Task 12): no `e2e/orders.spec.ts`, a compradora é uma conta nova; os vendedores são contas do seed com uma palavra-passe gerada só durante o teste e o email confirmado, que no fim voltam a não servir para entrar; os pedidos da compradora, a conta e o stock voltam ao estado do seed. O `e2e/password-reset.spec.ts` usa uma conta nova (não há palavra-passe do seed a repor) — custo: nenhum.
- Ruling (Task 12): o axe corre em C07, C08, C09, C10, C11, C12, C13, K04, V04, V07, V08, V09 (pronto e rejeitado), K01b e K01c, com as folhas fechadas — custo: as folhas abertas (C11b, C11c, V08b, V09b) só têm os testes de unidade.
- Ruling (Task 12): os testes da base do F1 e do F2 passam a apagar os pedidos do seed antes dos produtos (como o F3 já fazia); sem isso, o trigger `PRODUCT_HAS_ORDERS` abortava-os — custo: nenhum.
- Ruling (Task 12): o processo da skill `10x-Team:qa-engineer` (perguntas e o estado em `.10x/`) não se aplicou: o plano já fixa os casos e o projeto não usa `.10x/` — custo: nenhum.
- Ruling (Task 11): sem sessão, o sino é a ligação a `/notificacoes`, que pede para entrar e volta (o `RequireAuth`); não abre a C06, cujo texto é sobre comprar um produto — custo: o visitante vê o ecrã de entrar em vez da folha.
- Ruling (Task 11): as notificações novas ficam em brand-tint e a negrito, com «Não lida» só para os leitores de ecrã (o `p-sr` do canvas); tocar marca como lida sem esperar e abre o destino — custo: se a marcação falhar, a notificação volta a aparecer por ler.
- Ruling (Task 11): dicas novas por baixo da frase: «Aceita ou rejeita.» (pedido novo) e «Confirma ou propõe outro.» (local proposto pelo comprador); «A tua loja precisa de correções.» abre `/vender/estado` — custo: nenhum.
- Ruling (Task 11): o canal do Realtime monta-se em `Providers` (componente `NotificationsRealtime`, com o id da sessão); a troca de conta limpa a cache e muda o canal — custo: nenhum.
- Ruling (Task 10): a folha de proposta do vendedor chama-se «Mudar o local» com o local combinado e «Propor outro local» nos outros casos, começa no local atual sem hora e só oferece sala e ponto de encontro — custo: nenhum.

### Ícone da aplicação (antecipado do F5, 2026-11-30, pedido do responsável)

- Feito no branch `claude/confident-allen-fe3gap`: a marca recortada do logótipo (só o elemento gráfico, sem a palavra) em `design/paia-mark.png`, os ícones em `public/icons/` (192, 512, maskable 512 com 20 % de margem, apple-touch 180, favicon 32), `public/manifest.webmanifest` com os valores do §14 e as ligações no `index.html`. Teste: `tests/app/pwa-icons.test.ts`.
- Ruling: os ícones geram-se com `python3 scripts/pwa-icons.py` (Pillow), a partir de `Orange Community Mark and PAIÁ Logo.png`: o branco do fundo passa a transparente por «cor para alfa» e a cor da arte recupera-se sem alterações; o projeto não tinha nenhuma biblioteca de imagem em Node — custo: regenerar precisa de Python com Pillow.
- Ruling: margens de 10 % nos ícones «any», 14 % no apple-touch (o iOS arredonda os cantos) e 3 % no favicon, que é transparente; os outros ícones são opacos sobre `paper` — custo: nenhum.
- Ruling: só o manifesto e os ícones; o service worker, o `vite-plugin-pwa`, a página offline (S01) e o convite de instalação (S03) continuam no F5. O Chromium já lê o manifesto sem erros nem impedimentos de instalação — custo: sem offline até ao F5.

### F4a · Avaliações e denúncias

- Ruling: o convite a avaliar vai na dica da notificação `order_completed` do comprador («Avalia a tua compra.»), não no texto principal; `review_received` tem o ícone `Star` — custo: só visual.
- Ruling: `reviews` e `reports` ficam fechadas; o `service_role` só tem SELECT e INSERT (padrão do F3) — custo: nenhum.
- Ruling: `create_review` e `create_report` validam o texto (> 500 → `INVALID_TEXT`) antes do insert e traduzem um `check_violation` do trigger para `INVALID_TEXT` — custo: nenhum.
- Ruling: um motivo fora do enum chega como 22P02 e o cliente traduz para `NOT_FOUND`; o cliente só envia motivos da lista fixa (`src/features/reports/reasons.ts`) — custo: mensagem genérica num caso que a interface não deixa acontecer.
- Ruling: um comentário ou descrição vazio não é enviado (o default `null` da função), como o F3 faz com `p_reason` — custo: nenhum.
- Ruling: os textos de erro das avaliações e denúncias estão em `src/lib/errors.ts`, com o contexto novo `'report'` (limite diário, alvo desaparecido, prazo); são provisórios até a X04 ser aprovada — custo: trocar textos.
- Ruling: as sessões na nuvem correm o Docker à mão (`dockerd &`) e o `npm run verify` completo — custo: nenhum.
- Ruling: o ReportButton recebe `target` (o que se denuncia) e `ariaLabel`; sem sessão leva a `/entrar?voltar=` e o visitante toca outra vez; `useOwnStoreSlug` passou a exportado para esconder «Denunciar» no que é teu — custo: nenhum.
- Ruling: aviso aprovado na X04 para `PRODUCT_HAS_ORDERS`: «Este produto já não se pode apagar. Oculta-o.» (com pedidos ou com denúncias) — custo: nenhum.
- Ruling: as datas das avaliações na loja usam `reviewAgo` («hoje», «há N dias/semanas/meses», «há mais de um ano»); no pedido, a data absoluta (`formatDayTime`) — custo: nenhum.
- Ruling: `list_my_orders` ganhou `can_review` (drop + create na migração do F4a) para o C10 só mostrar «Avaliar esta compra» quando ainda dá — custo: mais uma função do F3 recriada a comparar no remoto.
- Ruling: as regras dos botões dos pedidos ficam em `src/features/reviews/order-actions.ts` (`buyerActions`, `sellerCanReport`); o servidor decide sempre — custo: nenhum.
- Ruling: no K05, `ALREADY_REVIEWED` e `REVIEW_WINDOW_CLOSED` voltam ao pedido com o texto num aviso; outros erros ficam num alerta no K05 — custo: nenhum.
- Ruling: «Tive um problema» não aparece num pedido rejeitado (só entregue, e concluído ou cancelado há ≤ 30 dias) — custo: nenhum.
- Ruling: a avaliação no pedido (comprador e vendedor) usa `OrderReviewCard`; o `ReviewCard` (com «Denunciar») fica para a loja — custo: nenhum.
- Ruling: o seed tem duas avaliações na Mimos da Teresa (Kiko 5 com comentário, Rita 4 sem), criadas pelas funções do servidor; a média dessa loja passa a ser a real (4,5 · 2) — custo: o seed depende das assinaturas de `create_review` e do ciclo do pedido.

### F4b1 · Moderação

- Ruling: o `CHECK` das notificações compara `type::text` (os valores novos do enum não se usam como literais na mesma transação da migração) — custo: nenhum.
- Ruling: `list_my_notifications` e `get_my_store_decisions` recriadas (drop + create) para trazer o produto e o motivo da suspensão — custo: mais duas funções a comparar no remoto.
- Ruling: as três ações de moderação recusam a própria loja e os próprios produtos (`NOT_ALLOWED`), como o `admin_decide_store` — custo: um administrador que vende precisa de outro administrador.
- Ruling: `admin_resolve_report` devolve quantas denúncias fecha e liga a ação nova à denúncia; as listas da administração devolvem até 50, sem cursor (como o A01) — custo: paginação se o piloto crescer.
- Ruling: a moderação usa `exec`/`RpcError` (com o código) e o contexto de erros `'moderation'`; as chaves começam por `['me','admin','moderation', userId]` — custo: dois padrões de chamada na administração.
- Ruling: o seed recalcula as médias das lojas no fim (só a Mimos da Teresa tem avaliações: 4,5 · 2) — custo: nenhum.
- Ruling: o menu da administração tem Candidaturas, Lojas, Produtos, Denúncias (com o número de abertas) e Destaques; classes partilhadas em `admin-ui.ts`, rótulos em `moderation-labels.ts` — custo: nenhum.
- Ruling: o V03c lê a última suspensão de `get_my_store_decisions` (com `suspension_reason`) — custo: nenhum.
- Ruling: correções do F4a feitas no F4b1: `create_review` com `for no key update`; K05 avalia o prazo ao abrir; nome acessível «Denunciar a avaliação (há N dias)»; contador na folha «Denunciar»; foco no motivo em falta do `SellerCancelSheet` — custo: nenhum.
- Ruling: `admin_resolve_report` liga à denúncia a última ação de moderação (`max(id)`) do alvo, e só se o alvo estava visível antes; ligar por `created_at = now()` apanharia ações anteriores da mesma transação — custo: se houver duas ações no mesmo alvo e na mesma chamada, só a última fica ligada.
- Ruling (revisão final do F4b1): `admin_resolve_report` recusa (`NOT_ALLOWED`) denúncias sobre a loja do próprio administrador ou sobre ele, como as `admin_moderate_*` e a suspensão — custo: com um só administrador dono de loja, as denúncias dessa loja esperam por outro administrador.
- Ruling (revisão final do F4b1): ao resolver por suspensão, as denúncias fecham primeiro com a nota interna e só depois a loja é suspensa (a suspensão fecha as restantes sem nota) — custo: nenhum.
- Ruling (revisão final do F4b1): ocultar o que já está oculto é idempotente e não pede motivo; no A04, «Ocultar» num alvo já oculto mostra «Já está oculto. Resolver só fecha as denúncias.» e não pede o motivo — custo: nenhum.
- Ruling (revisão final do F4b1): `admin_moderate_product` e `admin_moderate_review` verificam se quem chama é administrador antes de validar os textos — custo: nenhum.
- Ruling (responsável, 2026-12-01): um produto com ações de moderação, tal como com pedidos ou denúncias, não se apaga; o trigger `prevent_delete_ordered_product` devolve `PRODUCT_HAS_ORDERS` («Este produto já não se pode apagar. Oculta-o.») e o histórico fica — custo: o vendedor só pode despublicar esses produtos.
- Ruling (revisão do Graphify no PR #8): antes dos CHECKs novos, a migração do F4b1 dá `resolution_code = 'no_action'` às denúncias já resolvidas e `suspension_reason = 'other'` às suspensões antigas, para não falhar no remoto se houver linhas feitas fora da aplicação — custo: essas linhas antigas ficam com um código genérico.
- Ruling (revisão do Graphify no PR #8): `admin_resolve_report` tranca primeiro o alvo (produto, avaliação, loja ou pedido) e só depois a denúncia, a mesma ordem de `admin_moderate_*` e da suspensão; duas decisões sobre o mesmo alvo esperam uma pela outra e a segunda recebe `ALREADY_DECIDED` em vez de um deadlock (verificado com sessões concorrentes) — custo: decisões sobre o mesmo alvo ficam em série.
- Ruling (incidente de 2026-12-01): a Vercel publica `main` a cada merge, por isso as migrações de uma fase aplicam-se no remoto (com autorização do responsável) logo a seguir ao merge, e o PR diz-o; até lá, a produção corre código novo sobre a base antiga — custo: uns minutos de funcionalidades novas com erro entre o merge e a migração.
- Ruling (responsável, 2026-12-01): a moderação de produtos e avaliações parte das denúncias («Com denúncias» por omissão), mas também se oculta sem denúncia («Todos»); não há aprovação produto a produto. O vazio de «Com denúncias» leva a «Todos» (A03c) em vez de mudar o filtro sozinho — custo: um clique a mais quando não há denúncias.

### F4b2 · Gestão e suporte

- Ruling: os motivos da equipa (cancelar e ver contactos) são normalizados e têm 5 a 280 caracteres (`private.team_reason`) — custo: nenhum.
- Ruling: uma categoria com nome vazio dá `NAME_REQUIRED`; um nome sem letras nem números gera o slug `categoria`; as escritas de categorias são serializadas com um advisory lock — custo: nenhum.
- Ruling: a pesquisa de pedidos devolve vazio para o que não é um prefixo de código; a de pessoas exige 2 caracteres (`INVALID_FILTER`) — custo: nenhum.
- Ruling: a página do vendedor continua sem histórico (desde o F3); o V09e mostra o estado e o motivo e o histórico «A equipa do PAIÁ cancelou o pedido.» fica no comprador — custo: o vendedor vê a hora só na notificação.
- Ruling: o aviso de pedido mudado no suporte é fixo, sem o «[o que mudou]» do X06; o detalhe relido mostra o estado novo — custo: um texto menos específico.
- Ruling: no formulário do produto, uma categoria escondida aparece como «Categoria atual (escondida pela equipa)» e continua escolhida — custo: um texto fora do X06.
- Ruling: o detalhe do pedido no suporte liga ao comprador e a «dono da loja» (sem o nome do dono) — custo: um clique.
- Ruling: `admin_get_user(p_user_id)` abre uma pessoa pelo endereço a partir de um pedido (sem contactos) — custo: uma função a mais.
- Ruling (revisão final do F4b2): o sufixo do slug de uma categoria corta o hífen no fim (nunca «--2»); a pesquisa de pedidos ignora `#` e todos os espaços; ao reordenar, o foco espera pela lista nova e passa para o outro botão quando a categoria chega à ponta — custo: nenhum.
