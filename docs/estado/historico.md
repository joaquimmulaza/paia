# PAIÁ: histórico (tarefas feitas e produção)

> As tarefas feitas de cada fase, com os commits, e os detalhes do que está online. Só é preciso para saber em que commit entrou alguma coisa.
> Este ficheiro saiu do `docs/ESTADO.md` em 2026-12-01, sem mudar o texto, para o estado ler-se com menos tokens. Não reescrevas linhas antigas: acrescenta.

## «Agora» em 2026-11-30 (antes da divisão do estado)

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


## Online (produção), detalhes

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

## Pontos adiados já resolvidos

### Resolvidos no F2 (as linhas da secção «Para o F2» abaixo são as antigas)

- Política SELECT do dono em `stores`: decidida explicitamente no F2.
- Cache limpa quando o utilizador muda: feito.
- Carregamento de fotos (Storage + compressão): feito.

### Para o F2 (Vender)

- Uma nova política SELECT em `stores` para o dono ou o admin alarga a visibilidade dos produtos, através da política inline. É preciso decidi-lo explicitamente.
- A cache de mutações não é limpa quando o utilizador muda (necessário quando houver mutações do utilizador).
- O carregamento de fotografias (políticas de escrita do Storage, `browser-image-compression`) tem de estar pronto antes do lançamento público.
- A ligação entre `kind` e `*_option_id` nos dados académicos não é imposta; não há histórico de quem deu o papel de administrador.

### Para o F3 (Pedidos)

- A quantidade em C03 não está limitada ao stock (fazer junto com o carrinho).
- O carrinho, o contador, a folha C06 e o sino das notificações ainda dizem «Disponível em breve».

### F4a · Avaliações e denúncias (branch `claude/nifty-heisenberg-03uoiz`, em curso)

| Tarefa | Commits |
| --- | --- |
| 2. Esquema: tipos, `reviews`, `reports`, RLS e produto denunciado | `956dc88`, `1451eaa` |
| 3. Avaliações no servidor (`create_review`, `list_store_reviews`, `order_json`) | `7cd95a6` |
| 4. Denúncias no servidor (`create_report`) | `8d1b155` |
| 5. Camada de dados no cliente | `98f30e6` |
| 1. Desenhos no canvas («Lote 7 · F4a · Confiança», com a X04) | sem commit; aprovados pelo responsável em 2026-12-01 |
| 6. Folha «Denunciar» e denúncias de produtos e lojas | `6b640ee` |
| 7. Avaliações na página da loja e lista completa | `b85f694` |
| 8. K05 e o pedido do comprador (com `can_review` em `list_my_orders`) | `c45ee87` |
| 9. Pedido do vendedor (denunciar o comprador, avaliação recebida) | `c0b5a8c` |
| 10. Seed, ponta a ponta (`e2e/trust.spec.ts`), README e verificação | commit desta tarefa |

Última verificação completa (2026-12-01, na sessão na nuvem com o Docker): `npm run verify` com os 10 passos a passar: 1179 testes Vitest, 1119 pgTAP e 17 ponta a ponta, com axe sem violações.

### F4b1 · Moderação (branch `claude/nifty-heisenberg-03uoiz`, em curso)

| Tarefa | Commits |
| --- | --- |
| 2. Esquema da moderação | `3c8bc86` |
| 3. Ocultar, mostrar, suspender e reativar no servidor | `4b2de1b` |
| 4. Fila e decisão das denúncias e leituras | `e187cb2` |
| 5. Camada de dados no cliente | `3ac2afa` |
| 1. Desenhos («Lote 8 · F4b1 · Moderação», com a X05) | sem commit; aprovados pelo responsável em 2026-12-01 |
| 6. A04 · Denúncias | `d11d3d8` |
| 7. A03 · Produtos e avaliações | `58bd870` |
| 8. A02 · Lojas | `ac9488f` |
| 9. Loja suspensa (V03c) e correções do F4a | `f08cc67` |
| 10. Ponta a ponta (`e2e/moderation.spec.ts`), README e verificação | commit desta tarefa |

Última verificação completa (2026-12-01, na sessão): `npm run verify` 10/10 — 1216 Vitest, 1222 pgTAP, 18 ponta a ponta, axe sem violações.

- **F4a e F4b1 no remoto (2026-12-01, com autorização do responsável):** depois do merge do PR #8, a produção falhava na administração (Lojas, Produtos, Denúncias, e as Candidaturas pelo contador) e dizia «Já passaram 30 dias» num pedido concluído na véspera: a Vercel já servia o código do F4, mas o remoto parou no F3. Aplicadas `20261201000000_f4a_confianca` e `20261202000000_f4b1_moderacao` com o MCP do Supabase, uma de cada vez, e as versões alinhadas no histórico. Antes: 0 suspensões e sem tabelas `reports`/`reviews` (os CHECKs novos não tinham linhas a validar). Depois, iguais ao local: as 117 funções de `public` e `private` (md5 uma a uma), os grants a `anon`/`authenticated` em funções, tabelas e colunas, as constraints, as colunas, as políticas, o RLS e os enums. O pedido concluído traz `review_deadline`. Avisos de segurança: os esperados (RLS sem políticas nas tabelas lidas por funções; funções `SECURITY DEFINER` que verificam quem chama; «Leaked password protection» desligada).
- **A03c · vazio da moderação com caminho (2026-12-01, desenho aprovado pelo responsável, Lote 8 v61):** «Com denúncias» sem resultados mostra «Também podes ver todos os produtos…» e «Ver todos os produtos» (nas avaliações, «Ver todas as avaliações»), que muda o filtro para «Todos»/«Todas» e põe o foco no filtro. Só cliente; sem migração.

### F4b2 · Gestão e suporte (branch `claude/nifty-heisenberg-03uoiz`)

| Tarefa | Commits |
|---|---|
| 1. Desenhos («Lote 9 · F4b2 · Gestão e suporte», canvas v62, com o X06) | sem commit; aprovados pelo responsável em 2026-12-01 |
| 2. Esquema, cancelamento pela equipa e registo de acessos | `1b8efb6` |
| 3. Categorias (base de dados) | `599de0b` |
| 4. Leituras do suporte e contactos com motivo | `0fc8a52` |
| 5. Cancelado pela equipa no cliente | `04614a6` |
| 6. A05r · Categorias | `4620e0b` |
| 7. A06 · Pedidos e cancelar | `96ac16f` |
| 8. A06c · Utilizadores e contactos | `e7edf40` |
| 9. Ponta a ponta (`e2e/support.spec.ts`), README e verificação | commit desta tarefa |

- **F4b2 no remoto (2026-12-01, com autorização do responsável, antes do merge do PR #10):** aplicadas `20261203000000_f4b2_tipos` e `20261203000100_f4b2_gestao_suporte` com o MCP do Supabase, uma de cada vez, e as versões alinhadas no histórico. São aditivas e compatíveis com o código anterior (a coluna nova de `list_my_notifications` é ignorada pelo cliente antigo). Depois, iguais ao local: as 130 funções de `public` e `private` (md5 uma a uma), os grants a `anon`/`authenticated` em funções e tabelas, as constraints, as colunas e os enums; `admin_access_log` com RLS.
