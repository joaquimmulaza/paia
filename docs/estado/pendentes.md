# PAIÁ: pontos adiados e decisões pendentes do responsável

> O que ficou por fazer (e para quando) e o que espera uma decisão do responsável. O resumo está no `docs/ESTADO.md`.
> Este ficheiro saiu do `docs/ESTADO.md` em 2026-12-01, sem mudar o texto, para o estado ler-se com menos tokens. Não reescrevas linhas antigas: acrescenta.

## Pontos adiados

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

### Do F4a, para o F4b ou mais tarde (revisão final de 2026-12-01: 0 Critical, 0 Important)

- **Produto denunciado:** não se apaga nunca (FK `restrict`, decisão 9 do spec) e um vendedor pode deduzir que houve uma denúncia num produto que nunca teve pedidos. Resolver no F4b com a moderação: arquivar, ou `on delete set null` com uma cópia do nome do produto na denúncia.
- `create_review` bloqueia a loja com `FOR UPDATE`; trocar por `FOR NO KEY UPDATE` (não bloqueia as FKs dos checkouts e produtos dessa loja).
- O K05 reavalia o prazo a cada 30 s e pode esconder o formulário (perdendo o comentário) se os 30 dias passarem enquanto se escreve; avaliar o prazo uma vez ao abrir e deixar o `REVIEW_WINDOW_CLOSED` do servidor tratar o resto.
- Textos: o nome acessível do «Denunciar» numa avaliação («Denunciar a avaliação de há 2 dias») e um contador ao vivo dos 500 caracteres na folha «Denunciar».
- Seed: Doces da Ana, Salgados do Bloco, Gelados Fresquinhos e Acessórios do Kiko têm médias ilustrativas sem avaliações; recalcular as lojas no fim do seed ou pôr a zero (só local).
- Do F3: o `SellerCancelSheet` passa `ref` ao `RadioGroup`, que não a reencaminha (React 18); o foco no motivo em falta não acontece.

### Do F4b1

- No Chromium, o nome acessível das entradas do menu da administração com contador tem um espaço antes da vírgula («Denúncias , 1 aberta»), por causa das `span` `inline-flex` (já acontecia em «Candidaturas» desde o F2). Os leitores de ecrã leem bem; corrigir quando se mexer no menu.
- As listas da administração (lojas, produtos, avaliações) mostram até 50 linhas, sem paginação.
- ~~Apagar produtos com denúncias ou moderação~~: decidido e feito (ver `docs/estado/decisoes.md`).
- Revisão final do F4b1, adiados:
  - `admin_moderate_product`/`_review` sem `expected_status` (com uma lista desatualizada, um administrador pode desfazer sem aviso a ocultação de outro);
  - `REASON_REQUIRED` na suspensão mostra o texto do motivo escrito (só aparece numa corrida, porque o cliente valida antes);
  - a pesquisa da administração não escapa `%` nem `_` no `LIKE`.

### Do F4b2 (revisão final)

- **Para o F5 (eliminação de conta):** `admin_access_log.admin_id` é `restrict` e bloqueia apagar a conta de um administrador que já viu contactos; o motivo em texto livre fica depois de a pessoa visada apagar a conta (`user_id` a nulo). Decidir com a análise da Lei 22/11.
- A pesquisa de pessoas (`admin_search_users`) não escapa `%` e `_` no LIKE (só administradores, sem contactos).
- A validação local dos motivos usa `trim().length`; «a    b» passa no cliente e o servidor recusa (o erro aparece no alerta do diálogo, não no campo).
- `admin_get_order` devolve campos de texto livre que o A06 não mostra (notas da entrega, mensagens das propostas, comentário da avaliação).
- Os CHECKs novos da migração não usam `NOT VALID` + `VALIDATE` (aceitável no volume do piloto); o valor `admin` em `order_party` não se pode remover depois.
- Reordenar categorias com a lista desatualizada mostra o aviso genérico (a lista relê sozinha).
