# F4b2 · Gestão e suporte: desenho

Data: 2026-12-01. Fase F4 · Confiança, segunda parte do F4b (o F4b1 · Moderação está em `main` e no remoto).
Fontes: `context.md` §§ painel administrativo e registo de decisões; desenho técnico §§ 6, 9, 11 e 20.7; ecrãs A05 e A06 do Lote 4 (https://claude.ai/artifact/A7SP9jQzLiYYApzrY2Y6Sy), ainda não revistos pelo responsável.

## 1. Intenção

Fechar o F4 com as ferramentas mínimas para a equipa gerir o catálogo e dar suporte no piloto. O responsável não consegue antecipar os casos de suporte. Por isso o âmbito é o dos quatro casos prováveis que aprovou (2026-12-01), e o resto aprende-se no piloto:

1. **Pedido preso.** Os pedidos sem resposta não expiram (decisão de 2026-11-25). Se um vendedor desaparece, o pedido fica «Por aceitar» e o stock fica reservado. A equipa vê o histórico e cancela o pedido.
2. **Entrega que correu mal.** A equipa vê no histórico quem fez o quê e quando, e decide pela denúncia que já existe (F4a/F4b1). Normalmente não precisa de dados pessoais.
3. **Contactar alguém.** Por exemplo, alguém com «Aviso registado» que repete o comportamento, ou um vendedor que não responde. A equipa vê o telefone e os dados académicos só depois de escrever o motivo, e cada acesso fica registado.
4. **Categorias.** A lista inicial é ilustrativa e «a confirmar». A equipa muda o nome, a ordem e a visibilidade, e adiciona categorias, sem migrações.

## 2. Objetivos, não objetivos e antiobjetivos

**Objetivos**
- A05 · Categorias: adicionar, mudar o nome, ordenar, mostrar e esconder.
- A06 · Utilizadores e pedidos:
  - procurar um pedido (pelo código) e ver o histórico, sem dados pessoais;
  - procurar uma pessoa (pelo nome) e ver o vínculo, a loja e os pedidos.
- Cancelar um pedido pela equipa, com motivo, em «Por aceitar», «Aceite» e «Pronto para entrega».
- Ver os contactos de uma pessoa (telefone, email, dados académicos) só com motivo; cada acesso fica em `admin_access_log`.

**Não objetivos (ficam para o F5 ou depois do piloto)**
- Eliminar conta e anonimização (§ 20.7; depende da Lei 22/11).
- Bloquear contas (decidido no F4b1: não há bloqueio).
- Mudar dados de uma pessoa ou de um pedido além do cancelamento.
- Dar ou tirar permissões de administração pela interface (só por procedimento técnico, `context.md`).
- Apagar categorias: uma categoria com produtos só se esconde (A05).
- Listas paginadas: até 50 linhas, como no F4b1.

**Antiobjetivos (falharia mesmo a funcionar)**
- Mostrar telefone, email ou dados académicos sem motivo e sem registo, ou guardá-los em cache no cliente além do ecrã aberto.
- O cancelamento pela equipa contar contra o vendedor ou o comprador, ou aparecer como se fosse deles.
- Esconder uma categoria tirar produtos do catálogo ou partir lojas que a usam.

## 3. Restrições

- As regras fixas do `AGENTS.md`:
  - só recursos gratuitos;
  - nada no remoto sem autorização; as migrações vão para o remoto logo a seguir ao merge, com autorização (incidente de 2026-12-01);
  - PT-AO com «tu»;
  - TDD;
  - a interface por desenhar é desenhada primeiro.
- As funções são `SECURITY DEFINER` com `search_path = ''`, verificam `private.is_admin()` e dão erros P0001 com código. As tabelas novas têm RLS sem grants a `anon` e `authenticated`.
- Um administrador nunca age sobre a sua própria loja, os seus pedidos ou ele próprio (regra do F4b1).
- As migrações já aplicadas não se editam; a do F4b2 é nova.

## 4. Abordagens consideradas (cancelamento pela equipa)

| | Abordagem | Custo |
|---|---|---|
| **A (escolhida)** | `admin_cancel_order(pedido, motivo)` reutiliza `private.transition_order` com o ator `admin`. O stock volta, os dois lados são avisados e `cancelled_by = 'admin'`. | Um valor novo em `order_party` e textos novos no histórico, na notificação e no pedido (desenhados primeiro). |
| B | A equipa cancela com `cancel_order_as_seller`. | O histórico diz que foi o vendedor e conta contra ele. |
| C | Sem cancelamento: a equipa contacta as pessoas. | O pedido de um vendedor que desapareceu fica preso para sempre (caso 1). |

O responsável escolheu a A com os três estados (2026-12-01): «Por aceitar», «Aceite» e «Pronto para entrega». Um pedido «Entregue» conclui-se sozinho e os problemas vão pela denúncia.

## 5. O que o responsável decidiu

- Os quatro casos e o âmbito pequeno (§ 1 e § 2).
- O cancelamento pela abordagem A, só nos três estados.
- A eliminação de conta fica para o F5.
- Dados pessoais: um botão «Ver contactos» no A06 pede o motivo e regista cada acesso. Pesquisa de pessoas pelo nome; a lista não mostra email nem telefone.
- Categorias como no A05, sem apagar.
- O motivo do cancelamento pela equipa é um só, visível ao comprador e ao vendedor (2026-12-01); não há nota interna.

## 6. Desenho

### 6.1 Base de dados (migração `2026120300000x_f4b2_gestao_suporte.sql`)

**Tipos**
- `alter type public.order_party add value 'admin'`, numa migração própria antes das que o usam (um valor novo não se usa na mesma transação). Com isso, `orders.cancelled_by` aceita `admin`.
  - `delivery_proposals.by_role` também é `order_party`, e uma proposta nunca é da equipa. O builder confirma se há CHECK a restringir `by_role` a `buyer`/`seller`; se não houver, acrescenta-o.
- Notificação: reutiliza `order_cancelled` (os dois lados). O texto distingue «Cancelado pela equipa do PAIÁ» pelo `cancelled_by` do pedido.

**`admin_access_log`** (desenho técnico § 6)
- Colunas: `id` (`bigint` identity), `admin_id` (→ `auth.users`, restrict), `user_id` (→ `profiles`, `on delete set null`, para não bloquear a eliminação de conta do F5; o registo do acesso fica), `reason` (texto normalizado, 5 a 280 caracteres), `created_at`.
- Só acrescenta: sem update nem delete para ninguém.
- Fechada: RLS sem políticas; `service_role` com select e insert.
- Índices em `(user_id, created_at)` e `admin_id`.

**Funções novas (todas só para administradores)**

| Função | O que faz |
|---|---|
| `admin_list_categories()` | Todas as categorias (visíveis e escondidas) com `products_count`, `stores_count` e a ordem. |
| `admin_save_category(id, name)` | Cria (id nulo) ou muda o nome. O slug é gerado do nome na criação e não muda depois (os URLs `?categoria=` mantêm-se). Nome repetido (sem maiúsculas): `NAME_TAKEN`. |
| `admin_set_category_visible(id, visible)` | Mostra ou esconde. Esconder não muda produtos nem lojas. |
| `admin_reorder_categories(ids uuid[])` | A ordem completa (como `admin_reorder_store_features`). Lista incompleta ou com ids alheios: `INVALID_INPUT`. |
| `admin_search_orders(q)` | Pedidos pelo código (prefixo, sem `#`, maiúsculas indiferentes). Devolve código, nome curto do comprador, loja, total, estado e data. Nunca ids de pessoas. Até 50. |
| `admin_get_order(code)` | O pedido como `order_json`, mais o histórico (`order_events` com o papel e a data), `can_cancel` e os ids do comprador e do dono da loja (só para ligar ao detalhe da pessoa no A06; nunca telefones). |
| `admin_cancel_order(order_id, reason, expected_status)` | Ver § 6.2. |
| `admin_list_user_orders(user_id)` | Os últimos 50 pedidos da pessoa como comprador e os da loja dela, com o papel («Comprou» ou «Vendeu»), o código, o estado e a data. |
| `admin_search_users(q)` | Pessoas pelo nome (`search_key`, contém). Devolve id, nome curto, vínculo, loja (nome e estado) e número de pedidos como comprador. Sem email, telefone nem dados académicos. Até 50. |
| `admin_get_user_contacts(user_id, reason)` | O nome completo, o email (de `auth.users`), o telefone e os dados académicos. O motivo é obrigatório (`REASON_REQUIRED`) e o acesso é registado na mesma transação. O próprio administrador: `NOT_ALLOWED`. |
| `admin_list_user_access(user_id)` | Os últimos 20 acessos aos contactos dessa pessoa: quem (nome curto), quando e o motivo. |

`admin_get_user_contacts` é `volatile`, porque escreve o registo. Por isso o cliente chama-o por RPC e nunca o guarda em cache: o TanStack Query não o lê no arranque, só quando se carrega no botão, e descarta-o ao fechar.

### 6.2 Cancelar um pedido pela equipa

- `private.transition_order` passa a aceitar `p_to = 'cancelled'` com `p_actor = 'admin'` a partir de `pending_seller`, `accepted` e `ready_for_handover`.
  - Grava `cancelled_by = 'admin'`, o motivo em `cancel_reason_text` e o evento com `actor_role = 'admin'`.
  - O stock volta, como em qualquer cancelamento.
  - Avisa o comprador e o dono da loja com `order_cancelled`.
- O CHECK `cancelled_by = 'seller'` implica `cancel_reason_code`; o builder acrescenta que `cancelled_by = 'admin'` implica `cancel_reason_text`.
- `admin_cancel_order`:
  1. verifica que quem chama é administrador;
  2. o motivo é obrigatório (5 a 280 caracteres);
  3. tranca o pedido;
  4. se o estado mudou, dá `ALREADY_DECIDED` (verifica `expected_status`, como em A02);
  5. se a loja é do administrador ou o comprador é ele, dá `NOT_ALLOWED`;
  6. num estado que não pode ser cancelado, dá `INVALID_TRANSITION`.
- Para o comprador e o vendedor:
  - o pedido mostra «Cancelado pela equipa do PAIÁ» e o motivo;
  - a notificação diz «A equipa do PAIÁ cancelou o pedido #CÓDIGO.»;
  - o histórico diz «Equipa do PAIÁ cancelou».
  - Os textos exatos vêm do desenho (X06).
- As denúncias do pedido não mudam: valem as regras do F4a (o comprador denuncia a loja; o vendedor denuncia o comprador se o pedido chegou a ser aceite), até 30 dias depois do cancelamento.

### 6.3 Ecrãs (desenhados no Lote 9 antes do código)

- **Menu da administração:** acrescenta «Categorias» e «Utilizadores e pedidos» (as rotas `/admin/categorias` e `/admin/suporte`, desenho técnico § 5).
- **A05 · Categorias:**
  - parte do quadro do Lote 4;
  - campo «Nome da nova categoria» e «Adicionar»; «Mudar nome» na linha (num diálogo); o interruptor «Visível»; «Subir» e «Descer» com 44 px;
  - mostra o número de produtos e de lojas.
  - Rever: o texto «Lista inicial ilustrativa, a confirmar».
- **A06 · Utilizadores e pedidos:** os separadores «Pedidos» e «Utilizadores».
  - **Pedidos:** a pesquisa pelo código, a lista e o detalhe com o histórico. «Cancelar pedido» só nos três estados; abre um diálogo com o motivo obrigatório e o aviso «O comprador e o vendedor são avisados e veem este motivo. O stock volta.».
  - **Utilizadores:** a pesquisa pelo nome e a lista (nome curto, vínculo, loja, pedidos). O detalhe tem «Ver contactos», que abre um diálogo com o motivo obrigatório. Depois mostra os contactos e a lista «Acessos aos contactos». O texto do A06 sobre não dar permissões fica.
- **Pedido (comprador C11 e vendedor V08) e notificações (K04):** o estado cancelado pela equipa (X06).
- Os textos novos ficam no X06, para rever.

### 6.4 Erros novos

`NAME_TAKEN` (categoria), `REASON_REQUIRED` (cancelar e contactos; já existe), `ALREADY_DECIDED` (já existe), `INVALID_TRANSITION` (já existe). Os textos PT-AO vão em `src/lib/errors.ts`, num contexto `support`.

## 7. Testes e verificação

- **pgTAP:**
  - cada função recusa `anon`, `authenticated` não administrador e o próprio caso do administrador;
  - `admin_access_log` regista uma linha por chamada a `admin_get_user_contacts` e não é visível nem alterável por ninguém;
  - o cancelamento pela equipa devolve o stock, avisa os dois e grava o evento com `admin`;
  - num estado errado ou mudado, dá erro;
  - esconder uma categoria tira-a do Início e dos filtros, mas os produtos continuam visíveis;
  - a ordem completa é obrigatória.
- **Vitest e Testing Library:** A05, A06 (os dois separadores), os diálogos com o foco no campo em falta e os textos do cancelado pela equipa em C11, V08 e K04.
- **Playwright** (`e2e/support.spec.ts`, desktop): criar e esconder uma categoria; procurar um pedido «Por aceitar», cancelá-lo com motivo e ver que o comprador o vê cancelado pela equipa; ver contactos com motivo e ver o acesso na lista. Axe sem violações.
- `npm run verify` com 10 passos.

## 8. Ordem do trabalho

1. Desenhos no Lote 9 (A05 revisto, A06 com os dois separadores e os diálogos, o cancelado pela equipa em C11, V08 e K04, e o X06 com os textos). Ficam à espera da aprovação do responsável e bloqueiam as tarefas de ecrã; a base de dados pode avançar entretanto.
2. Base de dados e testes pgTAP.
3. Ecrãs, ponta a ponta e verificação.

## 9. Decisões do agente (para rever)

- `admin_get_order` devolve os ids do comprador e do dono, para o A06 ligar o pedido à pessoa (casos 1 e 3). Os ids não são dados de contacto e só os administradores os veem.
- `admin_list_user_orders` mostra os pedidos como comprador e como vendedor (os pedidos presos são do lado da loja).
- `admin_access_log.user_id` é `on delete set null`.
- As denúncias de um pedido cancelado pela equipa seguem as regras do F4a, sem mudanças.

## 10. Fica para o builder

- O nome exato da migração e a ordem das tarefas do plano.
- A forma de `admin_get_order` (o `order_json` com o histórico, ou duas chamadas).
- Gerar o slug de uma categoria nova: reutilizar `private.store_slug_base` e o sufixo numérico de `next_free_store_slug`, adaptados.
- Se `products_count` e `stores_count` contam só os publicados ou todos (proposta: todos, porque é para a equipa).
