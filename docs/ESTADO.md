# PAIÁ: estado do trabalho

> **Este ficheiro é a memória comum entre agentes** (Cursor, Antigravity, Claude Code). Cada agente atualiza-o **no fim de cada tarefa, no mesmo commit da tarefa**, como descreve o [`AGENTS.md`](../AGENTS.md). Não reescrevas linhas antigas: se uma decisão mudar, acrescenta uma linha nova que a substitui.
>
> **Última atualização:** 2026-11-28, com o F2 · Vender em `main` e online em https://paia-ugs.vercel.app (Supabase remoto com F0, F1 e F2).

## Agora

- **2026-12-01:** F3 e «confirmar o email» estão em `main` (PRs #3 a #5). Começou o **F4 · Confiança** (desenho com `superpowers:brainstorming`, branch `claude/nifty-heisenberg-03uoiz`). O Graphify passou a fazer parte do fluxo (ver `AGENTS.md`, «Graphify: o mapa do código»).
- **Confirmar o email no registo (2026-11-30, branch `claude/pensive-ptolemy-iax6br`):** feito — K02b, K01d, K02c e a rota `/confirmar` (desenho aprovado pelo responsável; spec `docs/superpowers/specs/2026-11-30-confirmar-email-design.md`, plano `docs/superpowers/plans/2026-11-30-confirmar-email.md`). Commits `01564d1..HEAD`. **Ação do responsável antes do merge:** juntar `https://paia-ugs.vercel.app/confirmar` às Redirect URLs do Supabase remoto; sem isso, a ligação do email cai no Site URL e a sessão não abre. Falta o merge em `main`, só com autorização.
- **Fase atual:** F3 · Pedidos, **em revisão**: as 12 tarefas estão feitas no branch `f3-pedidos-vendedor`; falta a revisão final do branch (desenho em `docs/superpowers/specs/2026-11-28-f3-pedidos-design.md`). O F2 está feito, em `main` e online.
- **Plano:** `docs/superpowers/plans/2026-11-28-f3-pedidos.md` (12 tarefas), aprovado pelo responsável em 2026-11-28. As Tasks 1–9 correram por subagentes; a partir da Task 10 (2026-11-30), por ordem do responsável, a execução é inline (`superpowers:executing-plans`) com uma só revisão final.
- **Tarefa seguinte:** revisão final feita (ver «Do F3, para decidir»); falta o merge em `main` só com autorização do responsável. A migração do F3 já está no remoto; este branch não muda a base (só o `seed.sql`, que é só local).
- **Trabalho a meio:** branch `f3-pedidos-vendedor` (a partir de `main` em `7cf96d6`), com as Tasks 10, 11 e 12 feitas. Em `main` e online está o F3 até à Task 9 (ver «Online»): o comprador tem carrinho, checkout e pedidos; o vendedor só vê os pedidos recebidos depois de este branch entrar em `main`.
- **Branches:**
  - `main` tem F0, F1, F2 e o F3 até à Task 9;
  - `f3-pedidos-vendedor` tem as Tasks 10 a 12 do F3 (em curso);
  - `claude/serene-cannon-ahzxid` já está junto em `main` (Tasks 1–9 do F3);
  - `f0-fundacao`, `f1-catalogo` e `f2-vender` estão já juntos em `main` e não se escreve mais neles.
- **Autorizações do responsável para o F3 (2026-11-28):** `pg_cron` para a conclusão automática, também no remoto; rotas do vendedor em `/vender/pedidos`. O responsável acrescentou `https://paia-ugs.vercel.app/recuperar` às Redirect URLs do Supabase remoto.

## Online (produção)

- **Site:** https://paia-ugs.vercel.app (Vercel, projeto `paia`, equipa `joaquim-mulazas-projects`), escolhido pelo responsável em 2026-11-28. `paia.vercel.app` pertence a um projeto de outra conta; o endereço automático `paia-dun.vercel.app` continua a funcionar.
- **Deploy:** o repositório `joaquimmulaza/paia` está ligado à Vercel por Git (2026-11-28). Cada push para `main` faz deploy de produção; os outros branches fazem deploys de pré-visualização.
- **Variáveis na Vercel:** `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (a chave pública anon), em production e preview. Nenhuma chave secreta.
- **`vercel.json`:** Vite, `npm run build`, `dist`, e rewrite de todas as rotas para `index.html` (SPA).
- **F3 no remoto (2026-11-30, com autorização do responsável):** a migração `20261128100000_f3_pedidos.sql` foi aplicada numa só transação e a versão alinhada no histórico. A impressão (md5) das funções, políticas, permissões por tabela, coluna e função, colunas e CHECK de `public` e `private` é igual à local (`64a45fef…`), tirando o EXECUTE do `service_role` nas funções `public` (predefinição do Supabase). O job `paia-auto-complete` (`17 * * * *`, utilizador `postgres`) está ativo e `notifications` está na publicação `supabase_realtime`. Avisos de segurança: os esperados, mais «Leaked password protection» desligada (pertence ao painel de Auth; ver pontos adiados).
- **Supabase remoto `paia` (`pkubomgkptdwlewgocqm`):** F0 e F1 aplicados em 2026-11-27, **sem o seed** (só as 8 categorias da migração). O catálogo online está vazio até F2.
  - O histórico remoto de migrações está alinhado com os ficheiros (`20261125000000_f0_base`, `20261126000000_f1_catalogo`), por isso `supabase db push` só aplica migrações novas.
  - Na aplicação houve uma correção de transporte (`f1_fix_unicode`): repôs os caracteres Unicode de `normalize_text` e `normalize_multiline`. O código das 23 funções, as políticas, os grants por coluna, as colunas e as categorias são iguais ao local (comparado por md5). Única diferença: o remoto dá também EXECUTE ao `service_role` nas funções `public` (predefinição do Supabase).
  - Avisos de segurança do Supabase: só os esperados (tabelas fechadas sem políticas, `admin_users` e `store_features`; funções SECURITY DEFINER que verificam `is_admin` ou só devolvem colunas públicas).
  - Administradores: 1 (a conta do responsável, desde 2026-11-28).
- **Confirmação de email:** ligada no remoto (o local não a tem). Decisão do responsável (2026-11-28): SMTP do Gmail (smtp.gmail.com:587, palavra-passe de aplicação, cerca de 500 emails por dia) em vez do SMTP do Supabase (2 por hora). A palavra-passe é posta pelo responsável no painel e nunca vai para ficheiros. Mais tarde, com domínio próprio: Resend ou Brevo autenticado.
- **Painel do Supabase (2026-11-28):** SMTP do Gmail do PAIÁ ligado pelo responsável; Site URL e Redirect URLs em `https://paia-ugs.vercel.app`. Testado: o email de recuperação chegou e a ligação abre o `paia-ugs`.

## Fases

| Fase                 | Estado         | Plano                                                       |
| -------------------- | -------------- | ----------------------------------------------------------- |
| F0 · Fundação        | Feita, em main | `docs/superpowers/plans/2026-11-25-f0-fundacao.md`          |
| F1 · Catálogo        | Feita, em main | `docs/superpowers/plans/2026-11-26-f1-catalogo.md`          |
| F2 · Vender          | Feita, em main e online | `docs/superpowers/plans/2026-11-28-f2-vender.md`            |
| F3 · Pedidos         | Feita, em main e online | `docs/superpowers/plans/2026-11-28-f3-pedidos.md` |
| F4 · Confiança       | Em desenho (2026-12-01) | —                                                           |
| F5 · PWA e piloto    | Por planear    | —                                                           |

## Tarefas feitas

### F0 · Fundação (`49bb46a..b48c556`)

| Tarefa                                              | Commits                     |
| --------------------------------------------------- | --------------------------- |
| 1. Repositório, esqueleto e qualidade               | `d6ce3b9`, `da141e2`        |
| 2. Tokens do Cartaz e tema Tailwind                 | `97bd185`, `3b4ab46`        |
| 3. Formatação, telefone e erros                     | `6d2ee68`                   |
| 4. Componentes shadcn/ui com o visual Cartaz        | `ab7a556`, `1295cb1`        |
| 5. Supabase local, migração base e RLS testada      | `3e81d26`, `3101a0a`, `a85ee70` |
| 6. Cliente Supabase, schemas e autenticação         | `19b0550`, `19a3063`        |
| 7. Ecrãs Entrar (K01), Criar conta (K02), Perfil (K03) | `d622957`, `c1d9b51`     |
| 8. Verificação completa, ponta a ponta e axe        | `acf2be0`                   |
| Revisão final e correções                           | `b48c556`                   |

### F1 · Catálogo (`c1de97a..f7c4cf4`)

Os hashes são os de `main`; o branch `f1-catalogo` tem os mesmos commits com outros hashes.

| Tarefa                                                         | Commits                |
| -------------------------------------------------------------- | ---------------------- |
| 1. Esquema do catálogo, RLS e leitura pública                  | `617b0af`, `9463004`   |
| 2. Pesquisa, páginas de detalhe, Storage e dados ilustrativos  | `7e11631`              |
| 3. Destaques de lojas geridos pela administração               | `d6b89df`, `c27ea3e`   |
| 4. Camada de dados do catálogo                                 | `148bf22`              |
| 5. Desenhos novos no Claude Design (A07, C01b, X01)            | sem commit; aprovados pelo responsável em 2026-11-27 |
| 6. Componentes do catálogo                                     | `f553880`, `33737fc`   |
| 7. Ecrãs Início (C01) e Lojas (C05)                            | `b212ef3`              |
| 8. Explorar (C02) e Sem resultados (K07)                       | `05a2ce9`, `fc076a3`   |
| 9. Produto (C03) e Loja (C04)                                  | `d599df1`, `05bb16b`   |
| 10. Administração e ecrã Destaques (A07)                       | `475ef29`, `d27106e`   |
| 11. Ponta a ponta, acessibilidade e verificação                | `ce49132`, `5d20a5b`   |
| Revisão final e correções                                      | `a349ced`, `134b9c5`, `1dd55b4` |
| Estados, avisos e ligação «Administração» desenhados (A07b, A07c, K03b) e alinhados | `f7c4cf4` |

Última verificação completa: `npm run verify` com os 10 passos a passar: 476 testes Vitest, 344 pgTAP e 13 ponta a ponta, com axe sem violações.

### F3 · Pedidos (branch `claude/serene-cannon-ahzxid`, em curso)

| Tarefa | Commits |
| --- | --- |
| 2. Esquema dos pedidos, carrinho e RLS | `56e9b4b`, `c3c4090` |
| 3. Checkout | `1cb5648`, `1091ee2` |
| 4. Ciclo do pedido, acordo de local, contactos e conclusão automática | `79969f4`, `59344a2`, `6ef4f31` |
| 5. Leituras dos pedidos e notificações | `32e7f8c`, `de0a21f` |
| 6. Camada de dados no cliente | `e21cbb8` |
| 7. Recuperação da palavra-passe (K01b, K01c) | `5cd04c4`, `5b61bc2` |
| 8. Carrinho e checkout (C06–C09, C07b, S02) | `d6fc31d`, `348b4d0` |
| 9. Pedidos do comprador (C10–C13, C11b, C11c, K06) | `de77456`, `72d61cc` |
| 10. Pedidos do vendedor (V04, V04c, V07–V09, V08b, V09b, V09c) | `f6af593` (branch `f3-pedidos-vendedor`) |
| 11. Notificações (K04, sino e contadores em tempo real) | `8df68fe` (branch `f3-pedidos-vendedor`) |
| 12. Ponta a ponta, seed, acessibilidade, README e verificação | `75a3f93` (branch `f3-pedidos-vendedor`) |
| 1. Desenhos em falta no canvas (página «Lote 6 · F3 · Pedidos»: C07b, C11b, C11c, V08b/V09b, V09c, V04c/X04, K01b/K01c, X03) | sem commit; aprovados pelo responsável em 2026-11-28, incluindo os três pontos da X03 (código com 6 caracteres, datas «Hoje/Ontem» em todo o lado, «Tive um problema» e «Avaliar» até ao F4) |

### F2 · Vender (branch `f2-vender`, em revisão)

| Tarefa                                                          | Commits                          |
| --------------------------------------------------------------- | -------------------------------- |
| 1. Loja do vendedor no servidor (endereço, rascunho, envio)     | `270fa03`, `eb42477`             |
| 2. Decisão das candidaturas pela administração                  | `384c006`, `52bba0a`             |
| 3. Produtos, fotos e Storage do vendedor                        | `b980216`, `68dba36`, `800cc00`  |
| 4. Camada de dados do vendedor                                  | `1de78b1`                        |
| 5. Candidatura de loja (V01–V03, K03c)                          | `10dfe3e`, `593934c`             |
| 6. Painel da loja e gestão de produtos (V04b–V06b)              | `a3f97d2`, `a01865d`, `3ea4771`  |
| 7. Candidaturas na administração (A01)                          | `b302cad`, `a700601`, `a46b584`  |
| 8. Ponta a ponta, seed, acessibilidade, README e verificação    | `ca04441`                        |
| Revisão final (code-review high + security-review) e correções  | `ecfb45c`, `89bf9ec`             |

Correção depois do F2 (2026-11-28): o «Quero vender» da página Início (C01) ainda mostrava «Disponível em breve»; passou a ser uma ligação para `/vender`. Revi os outros avisos «Disponível em breve»: carrinho, adicionar ao carrinho, notificações, «Pedidos recebidos» no V04b e a página Pedidos ficam para o F3; denúncias para o F4; «Esqueci-me da palavra-passe» continua sem ecrã na aplicação para definir a nova palavra-passe (o email de recuperação chega, mas falta a página).

Rotas novas: `/vender`, `/vender/pedido`, `/vender/estado`, `/vender/pedido/ver`, `/vender/loja`, `/vender/loja/editar`, `/vender/produtos`, `/vender/produtos/novo`, `/vender/produtos/:id` e `/admin/candidaturas`. Migração nova: `supabase/migrations/20261128000000_f2_vender.sql`. O `seed.sql` ganhou uma estudante sem loja (`sara@exemplo.test`) e o logótipo (um caminho, sem ficheiro) da loja pendente.

Pontos do F1 que o F2 resolveu:

- a política SELECT do dono em `stores` foi decidida explicitamente (o dono vê a sua loja e os seus produtos; o catálogo público não lhe mostra os ocultos por engano);
- a cache é limpa quando o utilizador muda (`queryClient.clear()`);
- o carregamento de fotos está feito: políticas de escrita no Storage por caminho da loja e compressão no cliente com `browser-image-compression`.

Última verificação completa (em `89bf9ec`): `npm run verify` com os 10 passos a passar, duas vezes seguidas: 694 testes Vitest, 569 pgTAP e 14 ponta a ponta, com axe sem violações. A revisão final do branch deu «pronto para merge» depois das correções.

Testes estabilizados: os `findBy`/`waitFor` do Testing Library esperam até 10 s (`configure({ asyncUtilTimeout: 10_000 })` em `tests/setup.ts`) em vez de 1 s, porque a suite inteira em paralelo ultrapassava o segundo em `FeaturesPage`, `routes` («terminar sessão») e `session-cache`. O limite de cada teste ponta a ponta passou de 30 s para 60 s, e o axe espera que os avisos (sonner) saiam do ecrã.

## Decisões

Estas são as decisões tomadas durante a execução que não estavam nos planos e que continuam a valer. As decisões de produto do responsável estão no `context.md` §17.

### Gerais

- Ruling: `.gitattributes` com `* text=auto eol=lf` — mantém o Prettier estável no Windows.
- Ruling: as portas locais do Supabase são 553xx, não as predefinidas 543xx — outro projeto local usa as predefinidas.
- Ruling: o `supabase/config.jsonc` (formato da CLI 3.4) substitui o `config.toml`.
- Ruling: `edge_runtime` está desligado localmente — a imagem estava corrompida; volta a ligar com a primeira Edge Function.
- Ruling: zod 4 em vez do zod 3 do plano — o zod 3 tinha um aviso de segurança alto sem correção.
- Ruling: o Graphify (MCP hospedado, repositório indexado a partir de `main`) entra no fluxo para a estrutura do código; a frescura confirma-se comparando `commitSha` com `HEAD`, e a memória do Graphify (`remember`) não se usa — o `docs/ESTADO.md` continua a ser a única memória comum — custo: nenhum; um agente sem o MCP trabalha como antes.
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

## Pontos adiados

### Resolvidos no F2 (as linhas da secção «Para o F2» abaixo são as antigas)

- Política SELECT do dono em `stores`: decidida explicitamente no F2.
- Cache limpa quando o utilizador muda: feito.
- Carregamento de fotos (Storage + compressão): feito.

### Para o F2 (Vender)

- Uma nova política SELECT em `stores` para o dono ou o admin alarga a visibilidade dos produtos, através da política inline. É preciso decidi-lo explicitamente.
- A cache de mutações não é limpa quando o utilizador muda (necessário quando houver mutações do utilizador).
- O carregamento de fotografias (políticas de escrita do Storage, `browser-image-compression`) tem de estar pronto antes do lançamento público.
- A ligação entre `kind` e `*_option_id` nos dados académicos não é imposta; não há histórico de quem deu o papel de administrador.

### Do F3, para decidir

- **Revisão final do branch `f3-pedidos-vendedor` (2026-11-30, revisor opus, code-review high + security-review):** 0 Critical, 2 Important, 5 Minor. Corrigido: a região «Este pedido mudou» passou a um sítio fixo do pedido do vendedor (`9b33d35`). O outro Important (o foco perdia-se depois de aceitar) parecia não se reproduzir, mas o teste falhava às vezes com a máquina ocupada: o foco passou a ir para o estado só depois de o pedido relido estar no ecrã. Os Minor ficam adiados:
  - «Sim, confirmo este local» sem proposta (`lastProposalId` nulo) segue pelo caminho da proposta. É improvável, porque o checkout cria sempre a proposta inicial.
  - «Mudar o local» e «Cancelar pedido» continuam ativos enquanto «Marcar como pronto/entregue» está a correr. O servidor protege com `INVALID_TRANSITION`.
  - `notificationText` não tem guarda para um código de pedido nulo. Hoje não acontece, por causa do cascade.
  - A limpeza do `e2e/orders.spec.ts` confia no cascade para os itens, os detalhes, as notificações e o carrinho.
  - O pedido «Entregue» do seed conclui-se sozinho 2 dias depois de um `db reset`.
- **Comparação com o canvas (2026-11-30, a 375 px):** o logótipo passou a `public/paia-logo.png`, recortado à marca e transparente (18 KB em vez de 1 MB). O `logo.png` tinha quase metade da altura em margem branca, e a marca ficava com ~14 px; agora tem 32 px no cabeçalho, a pedido do responsável. O V04 mostra sempre «Publicar produto», o V07 tem os separadores numa linha e o V09 mostra os itens e o total no cartão do local, como no canvas. Fica de fora: no V08, o título «Pedido #XXXXXX» com a etiqueta parte em duas linhas a 375 px (o código passou de 4 para 6 caracteres).
- **Dívida de produto:** «Precisa de ti» (V04) não mostra as propostas de local do comprador.

- **Stock gravado por cima de vendas (do F2):** o formulário do produto (V06b) grava o stock como valor absoluto. Se houver compras entre abrir e guardar o formulário, o stock volta ao valor antigo e a loja pode vender acima do que tem. Proposta: o V06b envia o stock que leu e o servidor recusa se mudou entretanto. Para decidir antes do piloto.
- **Deteção no piloto:** não há métricas nem alertas. Antes do piloto, guardar uma consulta no Logs Explorer do Supabase para `PRICE_CHANGED`, `OUT_OF_STOCK`, `INVALID_TIME` e `CART_EMPTY`, e ver a quota do Realtime (200 ligações).

- **Administração e pedidos presos (para o F4):** não há forma de a administração cancelar um pedido abandonado ou de uma loja suspensa; até ao F4, faz-se à mão em SQL, respeitando as CHECK e repondo o stock. O F4 deve trazer `admin_cancel_order`.
- **Para o F4 ou o piloto:** sem limite de propostas de local por pedido; sem registo de quem pediu os contactos (um vendedor pode aceitar e cancelar para ver o telefone; vigiar os cancelamentos por loja em `order_events`); um lembrete aos vendedores com pedidos pendentes é decisão do responsável.
- **Depois do `db push` autorizado:** confirmar `select jobname, username, schedule from cron.job` e `cron.job_run_details` do `paia-auto-complete`; e que `select count(*) from orders where status = 'delivered' and delivered_at < now() - interval '50 hours'` dá 0.

- **Proteção de palavras-passe expostas (painel do Supabase, Auth):** o aviso do Supabase diz que está desligada; ligá-la (se o plano gratuito a tiver) antes do piloto aberto.
- **Verificar no painel remoto do Supabase (só leitura, pelo responsável):** Authentication → «Secure password change» ligado, como no local; sem ele, uma sessão roubada muda a palavra-passe sem a atual.
- **Pré-visualizações da Vercel:** um endereço que não esteja nas Redirect URLs do Supabase manda a ligação de recuperação para `/` com as chaves no endereço. Antes de usar pré-visualizações com contas reais, acrescentá-las às Redirect URLs ou limpar o fragmento em `/`.

### Do F2, para mais tarde

- Verificar à mão no Safari/iOS: o canvas do Safari pode não gerar WebP; só depois disso o bucket pode passar a aceitar só `image/webp`.
- Ficheiros órfãos no Storage (Trocar/Remover imagem, envios interrompidos, uploads sem limite por produto): rever à mão no piloto e criar uma limpeza.
- Menores registados na revisão final e sem urgência: regex do caminho de `product_images` mais solta do que a do Storage; `updated_at` dos produtos legível por `authenticated`; corrida rara entre juntar uma foto e reordenar (erro genérico); foco de «Tentar outra vez» no envio de imagens; navegação inferior no V05 que o canvas não tem; texto de categoria vazia por confirmar; testes em falta (duplo clique, edição de loja recusada, TOKEN_REFRESHED).

### Para o F3 (Pedidos)

- A quantidade em C03 não está limitada ao stock (fazer junto com o carrinho).
- O carrinho, o contador, a folha C06 e o sino das notificações ainda dizem «Disponível em breve».

### Antes do piloto ou do lançamento público

- Confirmação de email no registo e CAPTCHA (hoje a enumeração de emails no registo é aceite em desenvolvimento).
- ~~Registo com a confirmação de email ligada (online)~~: resolvido em 2026-11-30 (K02b, K01d, K02c, `/confirmar`).
- **Do «confirmar o email», para decidir:** «Espera um minuto» / «daqui a um minuto» também aparece quando o limite é o por hora do SMTP; quem já tem sessão e abre uma ligação expirada vê o K02c (o «Entrar» leva-o ao perfil); o botão de reenvio do K01d está dentro do `role="alert"`. Não verificados: `npm run verify` com Docker (pgTAP, e2e e axe), e o fluxo real com email no remoto.
- Carregamento por rota (o bundle tem mais de 700 kB) e um índice de trigramas para a pesquisa, quando o catálogo crescer.
- Logótipo completo recortado e transparente (o cabeçalho ainda usa `paia-logo.png`). Os ícones da PWA estão feitos (2026-11-30); falta a aprovação do responsável antes do piloto (§14).
  - Ícones da PWA aprovados pelo responsável em 2026-11-30 e juntos em `main`.
- Análise da Lei 22/11 e textos legais (Termos, Política de privacidade).

### Menores, sem fase marcada

- `search_key` é uma RPC pública e é `IMMUTABLE` sobre `unaccent`. Se um dia houver um índice sobre ela, é preciso registar esse risco.
- Corrida no foco depois de um `NOT_FOUND` ao reordenar em A07. O interruptor volta a ter foco depois de uma falha.
- No e2e, uma RPC de reordenação que falha aparece primeiro como um timeout de 20 s.
- A verificação de diferenças nos tokens e nos tipos compara a árvore de trabalho com o índice; a pré-verificação aceita `VAR=""`.

## Decisões pendentes do responsável

### Pendente do responsável (ícone da PWA)

- Aprovar os ícones em `public/icons/` (spec §14: «o responsável aprova-os antes do piloto»), em especial a versão maskable e a margem do apple-touch.
- Aprovado pelo responsável em 2026-11-30, com autorização para juntar em `main` (deploy de produção pela Vercel).

### Pendente do responsável (F3)

- **Textos novos da Task 10, que o canvas não tinha:** as frases de estado do vendedor («Marta S. propôs outro local. Confirma ou propõe outro antes de marcares como pronto.», «Propuseste outro local. Esperas que [nome] aceite ou proponha outro.», «O pedido está pronto. Entrega-o no local combinado e marca como entregue.», «Marcaste o pedido como entregue. [nome] confirma a receção, ou o pedido fica concluído sozinho ao fim de 2 dias.», «[nome] confirmou que recebeu o pedido.», «Rejeitaste este pedido. O stock voltou para a loja.», «Cancelaste o pedido na entrega.», «[nome] cancelou o pedido.»); «Aceitar pedido» (com o local confirmado); «A tua proposta · À espera da resposta de [nome].»; «Antes: [proposta]»; as linhas do V07 «O comprador propôs outro local» e «Local combinado · o mais cedo possível»; «agora mesmo», «há N min», «há N horas» e «Há mais de um dia à espera.»; «Não tens pedidos novos.»; «Este pedido não existe ou não é da tua loja.»; «Partilhado porque aceitaste o pedido. Só serve para este pedido.»; as descrições das modalidades do vendedor («Levas à sala do comprador.», «Escreves onde se encontram.»).

- **Textos novos da Task 9, que o canvas não tinha:** as frases de estado do pedido («O vendedor vai aceitar ou recusar. Recebes uma notificação quando responder.», «O vendedor aceitou o teu pedido. O local está combinado.», «O vendedor aceitou o teu pedido. Falta ele confirmar o local que propuseste.», «O pedido está pronto. O vendedor vai entregá-lo no local combinado.», «Confirmaste que recebeste o pedido.», «O pedido ficou concluído automaticamente 2 dias depois da entrega.», «O pedido foi cancelado.»); «Local pedido» e «A tua proposta … À espera da confirmação do vendedor.»; os motivos do vendedor no C13 («Não apareceste na entrega.», «Desististe do pedido.»); as linhas do histórico além das do canvas («Propuseste outro local.», «Aceitaste o local.», «O vendedor confirmou o local.», «O vendedor marcou o pedido como pronto.», «O vendedor marcou o pedido como entregue.», «Confirmaste que recebeste o pedido.», «O pedido ficou concluído automaticamente.», …); «Enviado a dd/mm/aa, hh:mm» no C10; «Este pedido não existe ou não é teu.»; a descrição de «Mudar o local» («Combinado: [local] · [hora]. Se propuseres outro, o vendedor tem de aceitar antes de preparar a entrega.»).

- **Textos novos da Task 8, que o canvas não tinha:** os singulares («1 produto mudou desde que o juntaste. Corrige-o para continuar.», «Pedido enviado», «Enviámos 1 pedido. O vendedor vai aceitar ou recusar. Recebes uma notificação quando responder.»); «[produto] já não está à venda.»; «Esgotado» e «Esgotou entretanto.» (à venda com stock 0); o carrinho vazio («Junta produtos das lojas da universidade e envia o pedido daqui.» com «Explorar produtos»); «Estes pedidos não existem ou não são teus.» (C09); a opção «A hora escolhida». O C06 diz «Depois de entrares, [produto] vai para o carrinho.», sem o artigo «a», porque o artigo depende do produto.

### Pendente do responsável (F2)

- **Datas «Hoje/Ontem» ou absolutas:** o V03 e o A01 do canvas mostram «Hoje/Ontem»; o código mostra datas absolutas (`formatDateTime`), como no F1. Decidir junto com o formato de datas abaixo.
- **Ordem dos separadores no A01:** o A01 e o A01b do canvas têm ordens diferentes. Está implementado «Por analisar / Recusadas / Aprovadas», como no A01b. Confirmar.
- **Checklist de aprovação:** a lista de 4 itens do A01 é uma proposta do desenho, só informativa (não impede aprovar). Confirmar os itens e se deve ser obrigatória.
- **Textos novos do F2:** a folha «X02 · Textos novos do F2» no canvas (página Lote 3) lista todos os microtextos que a implementação acrescentou. Rever e mudar no canvas o que quiseres.
- **Supabase remoto:** a migração `20261128000000_f2_vender.sql` foi aplicada no remoto em 2026-11-28, com autorização do responsável (versão alinhada no histórico; as 45 funções, as políticas e os grants por coluna são iguais ao local, comparados por md5). O seed nunca vai para o remoto.

### Anteriores

- O separador de milhares do Kz (U+00A0 ou U+202F) e o ano com 2 ou 4 dígitos nas datas.
- O estado «Loja não aprovada» e «— Sem ordem» em A07, e os microtextos novos de A07 (por exemplo «Escolhe uma loja da lista.», «A nota pode ter até 280 caracteres.», «Indica uma data e hora válidas.»).
- O email real do responsável que está no `context.md`.
- A revisão dos 39 ecrãs no canvas (estado «Em revisão» no `context.md`).

## Registo detalhado (só Claude Code)

O Claude Code guarda também um ledger por plano em `.superpowers/sdd/<data>-<fase>/progress.md`, com as revisões e os briefs. O git ignora-o e ele só existe no computador onde o trabalho foi feito. Este ficheiro resume o que importa desse ledger; não precisas dele para continuar.
