# Critérios de Aceite (Checklist)

Status: ✅ verificado, ❌ reprovado, 🔒 não verificável sem GitHub real. "Emulador" quer dizer app e API
rodando contra os emuladores do Firebase, com o GitHub falso.

- [x] ✅ **A ação aparece só em entrega por merge**
  Um card em Concluído com a PR mergeada mostra "Reverter entrega" para `operator` ou acima. Card fora de Concluído,
  sem PR mergeada ou já revertido não mostra, e a API responde `DELIVERY_NOT_REVERTIBLE` ou
  `DELIVERY_ALREADY_REVERTED`. Um card antigo sem `nodeId` lê o identificador no GitHub antes de reverter. Meio:
  unit, rota e emulador.

- [x] ✅ **Com a base quebrada, a ação fica ao lado da correção**
  O bloco "CI da base" mostra "Abrir card de correção" e "Reverter entrega" na mesma linha, e o botão não se repete
  no fim do painel. Depois do revert mergeado, o bloco troca o selo por "Revertida", perde os dois botões e uma
  suíte vermelha atrasada não marca o card de novo. Meio: unit e emulador.

- [x] ✅ **A confirmação informa o que vai acontecer**
  O diálogo cita o número da PR e a base, diz que o merge do revert é manual e lista os cards que declaram depender
  deste. Sem dependentes, mostra "Nenhum card declara depender deste." Se a lista não carregar, o diálogo avisa e
  deixa confirmar. Meio: componente e emulador.

- [x] ✅ **O motivo é opcional e vai para a PR**
  Sem motivo, o corpo da PR não tem a linha "Motivo". Com 301 caracteres o formulário mostra "O motivo passa de 300
  caracteres." e a API responde 400 `VALIDATION_FAILED`. Quando o GitHub recusa, o texto continua no diálogo.
  Meio: unit, rota e emulador.

- [x] ✅ **A PR de revert aparece no card original**
  O painel "PR de revert" mostra quem pediu, quando, o motivo, o link, os checks e as reviews. O painel da PR da
  entrega continua com os dados dela e o card não sai de Concluído. O DTO não leva `userId` nem `nodeId`. Meio:
  rota e emulador.

- [x] ✅ **Pedido repetido não abre outra PR**
  Com a PR aberta, um novo `POST .../pull-request/revert` responde 200 com a mesma PR. Dois pedidos simultâneos
  geram um só registro na linha do tempo, e o teste de serviço confere uma única chamada ao GitHub, com
  `DELIVERY_REVERT_IN_PROGRESS` para o segundo. Meio: unit, rota e emulador.

- [x] ✅ **O merge do revert tem as exigências das outras PRs**
  Cabeça trocada recusa com `PULL_REQUEST_HEAD_CHANGED`, check falhando com `PULL_REQUEST_CHECKS_NOT_PASSING`,
  recusa do GitHub com `PULL_REQUEST_NOT_MERGEABLE` e ausência de revert aberto com `PULL_REQUEST_NOT_OPEN`. A PR de
  revert continua aberta em todos os casos. Meio: rota.

- [x] ✅ **Depois do merge, a entrega fica marcada**
  Pelo botão do board ou pelo webhook, o card continua em Concluído com "Revertida", e a linha do tempo registra o
  pedido e o merge. O webhook repetido não duplica o evento. Meio: rota, webhook e emulador.

- [x] ✅ **Revert fechado sem merge devolve a ação**
  A entrega continua valendo, sem selo, e "Reverter entrega" volta. Reabrir a mesma PR esconde o botão. Fechar de
  novo permite um segundo pedido. Meio: unit, webhook e emulador.

- [x] ✅ **Falha do GitHub fica visível**
  Conflito mostra o texto de `DELIVERY_REVERT_REJECTED` e falta de permissão o de
  `DELIVERY_REVERT_PERMISSION_MISSING`, no toast e no painel, com o link da PR original. O erro continua depois de
  recarregar e a pessoa pode tentar de novo. Meio: rota e emulador.

- [x] ✅ **Pedido interrompido não trava o card**
  Uma reserva sem PR e sem erro com mais de 2 minutos mostra "A abertura da PR de revert não terminou. Tente de
  novo." e o botão volta ao recarregar. O pedido seguinte procura a PR que ficou antes de criar outra. Meio: unit e
  emulador.

- [x] ✅ **Eventos do revert não disparam a etapa de PR**
  Comentário, review e check na PR de revert não rodam comando de comentário nem correção de checks, e o card não
  muda de coluna. Meio: webhook.

- [x] ✅ **O sync não mexe no card revertido**
  Com `doneBySync` verdadeiro e a spec ainda fora de entregue, o sync do backlog mantém o card revertido em
  Concluído. O card também não aparece entre as suspeitas de entrega não arquivada. Meio: unit e emulador (o
  emulador cobriu a coluna; as suspeitas, só o unit).

- [x] ✅ **Números do fluxo mantêm a contagem**
  O card revertido continua contado em "Concluídas", aparece nas entregas com o selo "Revertida" e sai no markdown
  copiado como "(revertida)". Meio: unit e emulador.

- [x] ✅ **A API confere o papel e o board**
  `viewer` recebe 403 `BOARD_ROLE_INSUFFICIENT` ao pedir ou mergear, não vê os botões e pode sincronizar. Quem não é
  membro recebe 404 `BOARD_NOT_FOUND`, e um slug de outro board recebe 404 `CARD_NOT_FOUND` nas três rotas. Meio:
  rota e emulador.

- [x] ✅ **O revert aberto é conferido sem ninguém abrir o card**
  A mergeabilidade saiu de `unknown` para `clean` só com a leitura da lista de cards, 70 segundos depois do pedido.
  A consulta por `deliveryRevert.pullRequest.state` devolve só os cards vivos do board com revert aberto. Meio:
  emulador.

- [x] ✅ **Tema e tela pequena**
  Painel, diálogo, selos e Números do fluxo foram vistos em claro e escuro, em 1440 px e 390 px, sem rolagem
  horizontal, inclusive com motivo de 300 caracteres quase sem espaço. O contraste medido dos textos novos ficou
  entre 5,16 e 7,93. Meio: emulador.

- [ ] 🔒 **O GitHub aceita a mutation com as permissões atuais do App**
  O input, o payload e os campos da mutation passam na validação contra o schema GraphQL público do GitHub. Falta
  confirmar com um App instalado se Contents e Pull requests em escrita bastam, que erro volta num conflito e o que
  acontece com PR que mexeu em `.github/workflows/`.

- [ ] 🔒 **Segundo revert depois de fechar o primeiro, no GitHub real**
  O board chama a mutation de novo e, se o GitHub recusar porque a branch `revert-<n>-<branch>` já existe, o card
  mostra `DELIVERY_REVERT_REJECTED`, com um texto que fala em conflito. O GitHub falso não reproduz esse caso.

## Roteiro de teste manual

### No emulador

1. `pnpm stack:up` e entre em `STACK_APP_URL` pelo botão "Entrar com GitHub" (conta criada no popup do emulador).
2. Importe `agent-board-demo/sample-app`, sincronize e leve "Busca por texto nos cards" até Aguardando PR.
3. No card, marque a PR como pronta e faça o merge. Esperado: card em Concluído com "Reverter entrega".
4. Clique em "Reverter entrega", escreva um motivo e confirme. Esperado: painel "PR de revert" aberto e o botão
   some.
5. Faça o merge no painel. Esperado: selo "Revertida" no painel, no quadro, na lista e em Números do fluxo, onde o
   total de concluídas não muda.
6. Em outro card mergeado, abra o revert e rode
   `node scripts/github-webhook.mjs <boardId> <slug> closed --target revert` em `apps/api` (precisa do
   `GITHUB_WEBHOOK_SECRET` na API e no script). Esperado: "fechada sem merge" e o botão de volta.
7. Para as recusas, grave `branch` como `feat/qa-pr-revert-conflict` ou `feat/qa-pr-revert-denied` no documento do
   card antes de levá-lo até a PR. Esperado: toast e alerta com o motivo e o link da PR original.
8. Convide um `viewer` e entre com ele. Esperado: nenhum botão de reverter ou de merge.

### Com GitHub real (repositório de teste com o App instalado)

1. Mergeie uma PR pelo board e clique em "Reverter entrega". Esperado: PR nova no GitHub contra a base, com o
   motivo no corpo e a branch `revert-<n>-<branch>`. Anote o nome da branch se for outro.
2. Confira se o CI do repositório roda nessa PR.
3. Feche a PR no GitHub sem merge, mantenha a branch e peça outro revert. Anote o que volta.
4. Altere na base o mesmo trecho de uma PR mergeada e tente revertê-la. Esperado: `DELIVERY_REVERT_REJECTED`.
5. Reverta uma PR que mexeu em `.github/workflows/` sem a permissão Workflows. Esperado: erro com motivo e link.
6. Faça o merge do revert pelo GitHub. Esperado: o webhook marca o card como "Revertida".
