# QA: reverter uma entrega direto do card concluído

Resultado: aprovado, sem defeito bloqueante. Tudo que depende do GitHub real segue não verificado. Ficou um achado
médio de acessibilidade (foco perdido ao fechar o diálogo).

## Cobertura

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter api test` (antes dos testes novos) | 208 arquivos, 2783 testes, passou |
| `pnpm --filter app test` (antes dos testes novos) | 244 arquivos, 2187 testes, passou |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passou |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes, passou |
| `pnpm --filter api typecheck` e `pnpm --filter app typecheck` | sem erros |
| `pnpm check` | 1745 arquivos, sem erros |
| `pnpm stack:run pnpm test` (root, sem cache) | 14/14 tarefas; `api` 2792, `app` 2190, `kanban-contract` 991, emulador 24 arquivos e 222 testes |
| `pnpm stack:run pnpm e2e` | 25 passaram |

Testes criados:

- `apps/api/__tests__/deliveryRevert.test.ts`: novo pedido depois de revert fechado, reserva vencida procura a PR
  antes, slug inexistente.
- `apps/api/__tests__/pullRequestActionRoutes.test.ts`: recusas do merge (cabeça trocada, check falhando, recusa do
  GitHub, sem revert aberto) e 404 para slug de outro board e para quem não é membro.
- `apps/api/__tests__/pullRequestSync.test.ts`: leitura atrasada não reabre revert mergeado.
- `apps/api/__tests__/cardOpenReverts.emulator.test.ts`: a consulta de reverts abertos no Firestore.
- `apps/app/__tests__/boardCardItem.test.tsx` e `boardListView.test.tsx`: selo "Revertida".

## Decisões de custo de teste

- `listOpenReverts` ganhou teste de emulador. Ele filtra por um campo aninhado, e o repositório falso aceitaria um
  caminho escrito errado. O emulador não cobra índice composto, então ele não prova que o Firestore de produção
  dispensa índice; são duas igualdades, que o índice de campo único atende.
- Rotas, serviço, sync e selos ficaram em teste com mock. Cliente GitHub, mapper, webhook, contrato e os
  componentes do painel e do diálogo já tinham teste do `/develop`.

## Critérios de aceite

Status por item em [`criterios-aceite.md`](criterios-aceite.md): 17 verificados, 0 reprovados, 2 não verificados
(mutation com o App real e segundo revert no GitHub real).

## Verificar no `/test`

| # | Item | Veredito | Medido |
|---|------|----------|--------|
| 1 | Mutation no GitHub real | 🔒 sem infra | Só o contrato: `REVERT_MUTATION` valida contra `docs.github.com/public/fpt/schema.docs.graphql` (baixado em 2026-12-24) com `graphql@16`. Permissões, erro de conflito e `.github/workflows/` seguem sem prova |
| 2 | Segundo revert com a branch antiga | 🔒 sem infra | Por leitura, o pedido chama a mutation de novo e só adota PR aberta; uma recusa vira `DELIVERY_REVERT_REJECTED`. O falso reaproveita a mesma PR (#6366) |
| 3 | `listOpenReverts` no emulador | confirmado | `mergeability` seguia `unknown` 70 s depois do pedido sem leitura do board; `clean` logo após `GET /cards` |
| 4 | Webhook repetido e sync | confirmado | Dois `merged --target revert` depois do merge pelo board: 200 `handled: true`, um só "mergeada"; sync com `doneBySync: true` manteve o card em `done` |
| 5 | Fechar por webhook e abrir o segundo | confirmado | "Fechada sem merge por @octo-merger", botão de volta, um evento para dois webhooks iguais; `reopened` escondeu o botão; segundo pedido abriu |
| 6 | Recusas do falso | confirmado | `DELIVERY_REVERT_REJECTED` e `DELIVERY_REVERT_PERMISSION_MISSING` no toast e no painel, link `.../pull/7682` e `.../pull/6621`, motivo mantido no diálogo |
| 7 | `viewer` | confirmado | 403 `BOARD_ROLE_INSUFFICIENT` em `revert` e `revert/merge`, 200 em `revert/sync`; só "Sincronizar agora" no painel |
| 8 | Base quebrada | confirmado | Um "Reverter entrega", na mesma linha de "Abrir card de correção"; para `viewer`, o contêiner vazio fica em `display: none` |
| 9 | Reserva parada | confirmado | `requestedAt` de 3 minutos atrás: "A abertura da PR de revert não terminou. Tente de novo." e o botão de volta |
| 10 | Claro e escuro, 1440 e 390 px | confirmado | `scrollWidth` igual a `clientWidth` (390 e 1440) com motivo de 300 caracteres |
| 11 | Foco depois do diálogo | confirmado, é defeito médio | `document.activeElement` é `BODY` depois do sucesso, do Cancelar e do Esc, abrindo pelo teclado |

Do handoff, o item sobre reiniciar a API (PRs do falso em memória) não foi medido: só afeta o GitHub falso.

## Evidências

- Card mergeado mostra "Reverter entrega". O diálogo dizia "Reverter a PR #2147?", "Cards que declaram depender
  deste (1)" e o título do dependente (dependência gravada direto no documento do emulador).
- Painel aberto: `#5551 Revert "Busca por texto nos cards"`, `revert-2147-feat/search-cards → main`, "Checks
  passando", "Em dia com main".
- Confirmação do merge: "O GitHub faz o merge de revert-2147-feat/search-cards em main e desfaz a entrega da PR
  #2147. O card continua em Concluído."
- Depois do merge: "Revertida", "A entrega da PR #2147 foi revertida.", nenhum botão de revert, merge ou sync.
- Números do fluxo: "Concluídas 1", entrega com "Revertida"; o markdown copiado trouxe "**Busca por texto nos
  cards** (revertida)".
- Contraste: selo "Revertida" 5,16 no claro e 7,93 no escuro; alerta de erro entre 5,28 e 6,36; linha "Pedido por"
  6,00 e 7,08.
- Alvos: "Reverter entrega" com 28 px de altura em 390 px.
- Console do navegador sem erro. O log da API repete um aviso de `node:crypto` no Edge em
  `web-push-config.ts`, que não vem deste diff.
- Doze prints enviados ao card (detalhe, diálogo, base quebrada, erro, quadro, lista e Números). Os locais ficam em
  `test/e2e/`, que o git ignora.

## Qualidade visual (Impeccable)

| Dimensão | Nota | Motivo |
|----------|------|--------|
| Acessibilidade | 3 | Contraste e rótulos em ordem; foco cai no `body` ao fechar o diálogo |
| Performance | 4 | Nada novo além de uma consulta por minuto na API |
| Theming | 4 | Tokens do design system nos dois temas |
| Responsivo | 4 | Sem estouro em 390 px; botões do diálogo empilham |
| Integridade | 4 | Reaproveita o painel e os tons da PR |

O `impeccable detect` rodou só por regex nos quatro `.tsx` novos ou alterados e não apontou nada; as regras de
página renderizada não rodaram.

Achados, nenhum bloqueante:

- Médio: foco perdido ao fechar o diálogo, nos dois temas.
  `boards/(components)/RevertDeliveryButton.tsx:43` monta o diálogo só quando aberto e sem `DialogTrigger`, e não há
  `onCloseAutoFocus` em `RevertDeliveryDialog.tsx:115`. `StageRunDialogs.tsx` já trata o mesmo caso.
- Baixo: numa recusa, o diálogo continua aberto e o único aviso dentro do fluxo é o toast, que some em poucos
  segundos. O painel atrás guarda o motivo.
- Baixo: depois de uma falha ou de um revert fechado, o botão para tentar de novo fica no painel da PR, acima do
  painel "PR de revert" que explica o problema.

## Ambiente do e2e

- Primeira pilha: portas 57498 a 57505, liberadas pelo `stack:down`.
- Segunda pilha (usada no navegador): app 57658, API 57659, emuladores 57660 a 57665, liberadas pelo `stack:down`.
- Para o webhook, `GITHUB_WEBHOOK_SECRET` de `apps/api/.env.example` recebeu um valor local só durante a subida da
  pilha e o arquivo voltou ao original.
- `pnpm stack:run` cuidou das pilhas de `test` e `e2e`.
- Dados alterados só no emulador, que já foi encerrado: contas `qa-delivery-revert@example.com` e
  `qa-delivery-viewer@example.com`, um board, e ajustes diretos em documentos de card (branch, dependência,
  `doneBySync`, reserva parada). Nada em projeto Firebase real.

## Lacunas

| Lacuna | Veredito |
|--------|----------|
| Selo "Revertida" em `BoardCardItem` e `BoardListView` | fechada |
| Teste com emulador para `listOpenReverts` | fechada |
| Sync do revert com leitura atrasada | fechada |
| Revert fechado abre outro; reserva vencida procura a PR antes | fechada |
| Recusas do merge do revert | fechada |
| Comportamento com GitHub real (itens 1 e 2) | aberta, depende de App instalado; pendência em `docs/PRE-PRODUCTION.md` |
| Corrida de sincronização na PR da entrega | fora de escopo, anterior à branch e não medida aqui |
| CI da base no merge do revert | fora de escopo |
