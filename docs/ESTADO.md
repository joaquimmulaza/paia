# PAIÁ: estado do trabalho

> **Este ficheiro é a memória comum entre agentes** (Cursor, Antigravity, Claude Code). É curto de propósito: lê-o sempre, inteiro. O resto do estado está em [`docs/estado/`](estado/) e lê-se só a secção de que precisas. Cada agente atualiza-o **no fim de cada tarefa, no mesmo commit da tarefa**, como descreve o [`AGENTS.md`](../AGENTS.md).
>
> **Última atualização:** 2026-12-01, com o spec do F4a escrito. F0 a F3 em `main` e online em https://paia-ugs.vercel.app.

## Agora

- **Fase atual:** F4 · Confiança. F4a (avaliações e denúncias) e F4b1 (moderação) feitos, em `main` e no remoto; **F4b2 · Gestão e suporte por desenhar**. Depois, a última fase: F5 · PWA e piloto.
- **Plano:** `docs/superpowers/plans/2026-12-01-f4a-avaliacoes-denuncias.md` (10 tarefas), aprovado pelo responsável em 2026-12-01. Execução nativa (`superpowers:executing-plans`), com uma revisão final do branch.
- **Feito no F4a (branch `claude/nifty-heisenberg-03uoiz`):** as 10 tarefas do plano, commits `f4a16fc..HEAD` (ver `docs/estado/historico.md`). Desenhos do Lote 7 e X04 aprovados pelo responsável em 2026-12-01, com as duas propostas (aviso neutro ao apagar um produto; legendas «Mau» e «Razoável»). `npm run verify` 10/10 na sessão: 1179 Vitest, 1119 pgTAP, 17 ponta a ponta.
- **Revisão final do F4a (2026-12-01, revisor opus):** 0 Critical, 0 Important, «pronto para merge»; 6 Minor adiados em `docs/estado/pendentes.md` («Do F4a»).
- **F4a em `main` (PR #7, `d298d35`)**; a migração do F4a ainda **não** está no remoto (vai com a do F4b1, com autorização).
- **F4b em duas partes** (decisão do responsável, 2026-12-01): F4b1 · Moderação (A02, A03, A04) e F4b2 · Gestão e suporte (A05, A06, cancelar pedidos, dados pessoais com motivo).
- **F4b1:** spec aprovado pelo responsável (2026-12-01); plano `docs/superpowers/plans/2026-12-01-f4b1-moderacao.md` (10 tarefas), à espera de revisão do responsável. Execução nativa com revisão final.
- **Feito no F4b1:** as 10 tarefas do plano (commits `c58bbf9..HEAD`, ver `docs/estado/historico.md`); Lote 8 e X05 aprovados pelo responsável. `npm run verify` 10/10: 1216 Vitest, 1222 pgTAP, 18 ponta a ponta.
- **Revisão final do F4b1:** feita; corrigidos os achados importantes 1 e 3 e os menores 6 e 7 (ver `docs/estado/decisoes.md`); o achado 2 foi decidido pelo responsável: um produto moderado não se apaga, como os denunciados.
- **F4a e F4b1 em `main` (PR #7 e #8) e no remoto** (2026-12-01, com autorização): ver `docs/estado/historico.md`.
- **F4b2:** desenho aprovado (`docs/superpowers/specs/2026-12-01-f4b2-gestao-suporte-design.md`); plano em `docs/superpowers/plans/2026-12-01-f4b2-gestao-suporte.md` (9 tarefas, execução nativa com revisão final).
- **Feito no F4b2:** as 9 tarefas do plano (ver `docs/estado/historico.md`); Lote 9 e X06 aprovados.
- **Revisão final do F4b2:** feita (0 Critical, 0 Important); corrigidos 3 Minor que uma pessoa encontrava; 6 adiados em `docs/estado/pendentes.md`.
- **F4b2 no remoto** (2026-12-01, com autorização): as duas migrações aplicadas e comparadas com o local; PR #10 aberto.
- **Tarefa seguinte:** merge do PR #10 (do responsável); depois o F5 · PWA e piloto, a começar pelo brainstorming.
- **Atenção:** a Vercel publica `main` a cada merge; as migrações de uma fase têm de entrar no remoto (com autorização) logo a seguir ao merge, senão a produção chama funções que ainda não existem.
- **Autorização do responsável (2026-12-01):** plano do F4a aprovado; push autorizado em geral para o branch da sessão `claude/nifty-heisenberg-03uoiz` (não vale para `main` nem para o Supabase remoto, que continuam a pedir autorização a cada ação).
- **Trabalho a meio:** nenhum.
- **Branches:** `main` tem F0–F3, o «confirmar o email» e os ícones da PWA. `claude/nifty-heisenberg-03uoiz` (a partir de `main` em `152d0ad`) tem o spec do F4a. Os branches das fases anteriores já estão em `main` e não se escreve mais neles.
- **Ambiente na nuvem:** o Docker arranca à mão (`dockerd &`) e o `npm run verify` completo corre na sessão (ver `AGENTS.md`, «Ambiente local»). Verificado em 2026-12-01: 10/10 em `main`.

## Online (produção)

- Site https://paia-ugs.vercel.app (Vercel, projeto `paia`). Cada push para `main` faz deploy de produção; os outros branches fazem pré-visualizações.
- Supabase remoto `paia` (`pkubomgkptdwlewgocqm`) com as migrações de F0 a F3, sem o seed. `pg_cron` com o job `paia-auto-complete`. Confirmação de email ligada, com o SMTP do Gmail.
- Detalhes (variáveis, comparações por md5, painel de Auth): [`docs/estado/historico.md`](estado/historico.md).

## Fases

| Fase | Estado | Plano |
| --- | --- | --- |
| F0 · Fundação | Feita, em main | `docs/superpowers/plans/2026-11-25-f0-fundacao.md` |
| F1 · Catálogo | Feita, em main | `docs/superpowers/plans/2026-11-26-f1-catalogo.md` |
| F2 · Vender | Feita, em main e online | `docs/superpowers/plans/2026-11-28-f2-vender.md` |
| F3 · Pedidos | Feita, em main e online | `docs/superpowers/plans/2026-11-28-f3-pedidos.md` |
| F4 · Confiança | F4a e F4b1 em main e no remoto; F4b2 por desenhar | `docs/superpowers/plans/2026-12-01-f4a-avaliacoes-denuncias.md` |
| F5 · PWA e piloto | Por planear (ícones já feitos) | — |

Os planos das fases feitas são histórico: não precisas de os ler para continuar.

## Onde está o resto do estado

| Ficheiro | O que tem | Quando o ler |
| --- | --- | --- |
| [`docs/estado/decisoes.md`](estado/decisoes.md) | Todas as linhas `Ruling:` (Gerais, Base de dados, Interface, F2, F3, ícone) | Antes de mexer numa área: só a secção dessa área (`grep -n '^### '`). Com o Graphify, `recall` com os ficheiros que vais mudar |
| [`docs/estado/pendentes.md`](estado/pendentes.md) | Pontos adiados e decisões pendentes do responsável, por fase | Ao planear uma fase e antes do piloto |
| [`docs/estado/historico.md`](estado/historico.md) | Tarefas feitas com os commits, detalhes de produção | Só para saber em que commit entrou alguma coisa |

## Pendentes que tocam o F4

- **Administração e pedidos presos:** não há forma de a administração cancelar um pedido abandonado ou de uma loja suspensa; o F4 deve trazer `admin_cancel_order`.
- **Notificações novas:** `review_request`, `product_hidden` e `store_suspended` entram por `alter type … add value`.
- **C12:** «Tive um problema» e «Avaliar» ficaram «Disponível em breve» até ao F4. O `ReportLink` (produto e loja) também.
- **Para o F4 ou o piloto:** limite de propostas de local por pedido; registo de quem pede os contactos; lembrete aos vendedores com pedidos pendentes (decisão do responsável).
- **Stock gravado por cima de vendas (V06b):** decidir antes do piloto.
- Outros adiados e as decisões pendentes do responsável (textos novos do F2 e do F3, datas «Hoje/Ontem», checklist do A01): [`docs/estado/pendentes.md`](estado/pendentes.md).

## Registo detalhado (só Claude Code)

O Claude Code guarda também um ledger por plano em `.superpowers/sdd/<data>-<fase>/progress.md`. O git ignora-o; este estado resume o que importa dele.
