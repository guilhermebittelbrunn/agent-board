# Revisão: pendências de infraestrutura marcáveis

## Branch

`feat/infra-pending-checklist`, reutilizada. Em modo board quem nomeia a branch é o board, e o orquestrador
informou que ela já está validada. Conferi o nome contra o regex do padrão e ele passa (forma sem projeto,
usada quando a mudança toca vários apps). Base: `origin/main`.

A implementação já estava commitada pelo `/develop` (seis commits, de `4c127159` a `fce2e2d1`). As duas
correções desta revisão ficaram no working tree, para commits novos.

## Achados

| Severidade | Onde | Problema | Ação |
|---|---|---|---|
| 🟢 | `apps/app/.../boards/(components)/InfraPendingList.tsx:69` | Cada item tem um botão com o mesmo rótulo ("Marcar como feita" ou "Reabrir"). Quem navega por leitor de tela ouve a lista de botões sem saber a qual pendência cada um se refere. | Corrigido: o texto da pendência ganhou `id` (via `useId`) e o botão aponta para ele com `aria-describedby`. |
| 🟢 | `apps/api/(shared)/mappers/card-event.mapper.ts:247` | O comentário dizia que a marca fora do "intervalo da lista" é descartada, mas o código compara com `MAX_INFRA_PENDING`, não com o tamanho da lista. | Corrigido o texto do comentário. |
| 🟢 | `apps/api/app/(routes)/boards/[id]/cards/[slug]/infra-pending/route.ts:58` | A resposta devolve o evento sem passar por `withArtifactPreviews`, ao contrário do `GET .../events`. O app não usa o corpo (só invalida a lista), então não há efeito visível. | Registrado, sem mudança. |
| ✅ | rota `infra-pending` | Guard `requireBoardApi("trigger")`; body validado por `markInfraPendingInputSchema` do contrato; card buscado pelo escopo do board; o evento só é aceito se for `report` do mesmo card e o índice existir, com 404 `CARD_INFRA_PENDING_NOT_FOUND` nos demais casos (sem vazar existência de evento de outro board). | OK |
| ✅ | `card-event.repository.ts:510` | Leitura e escrita na mesma transação; marca repetida não escreve nem gera ação; `isUsableDocumentId` antes do `doc()`. | OK |
| ✅ | `InfraPendingList.tsx`, `CardEventItem.tsx`, `CardPullRequest.tsx` | Texto vindo do agente renderizado como texto puro, nunca como markdown. | OK |
| ✅ | `useBoardCardCrud.tsx:289` | Usa `invalidateQueries` em vez de `setQueryData`. Correto aqui: a marca grava também uma ação nova na linha do tempo, que só aparece recarregando os eventos. Não é o toggle de `enabled` da regra. | OK |
| ✅ | i18n | Todas as strings novas no dicionário; `CARD_INFRA_PENDING_NOT_FOUND` em `apiErrors`. | OK |

Sem bloqueante. Nada exige reimplementar.

## Segurança (modo guidance)

Superfícies tocadas: rota nova com guard de papel, conteúdo do agente exibido na UI e a regra do kit lida pelos
agentes.

- Fronteira: pessoa com papel `viewer` tentando marcar. O guard exige `trigger` no servidor; a UI só esconde o
  botão como conveniência.
- Referência direta a objeto: `eventId` vem do body, mas o repositório confere `event.cardId === card.id`, e o
  card vem do board do guard. Um evento de outro board devolve 404.
- O texto da pendência é dado do agente (até 300 caracteres, validado em `complete_stage`) e aparece como texto.
  A ação na linha do tempo copia esse texto; continua texto puro.
- `by.userId` fica no Firestore; o DTO expõe só o `login`.
- A regra nova do kit pede texto de pendência, não segredo. Não muda o que o disparo leva ao agente.

Nenhum achado de segurança.

## Correções aplicadas

- `apps/app/.../boards/(components)/InfraPendingList.tsx`: `useId` + `id` no texto do item + `aria-describedby`
  no botão.
- `apps/api/(shared)/mappers/card-event.mapper.ts`: comentário de `asInfraPendingDone` descreve o limite real.

## Raio de impacto

- `@repo/kanban-contract`: `CARD_ACTIONS` ganhou `infra_pending_done` e `infra_pending_reopened`. Todos os
  `Record<CardAction, …>` (dicionário da linha do tempo, `CARD_ACTION_GROUP`) foram atualizados; o typecheck dos
  13 workspaces passa. `personEventGroup` devolve `null` para as duas ações, então elas não contam como
  intervenção nem aprovação nas métricas de fluxo. `KIT_VERSION` foi para 7: repositórios importados com kit 6
  passam a ver o aviso de kit desatualizado.
- `@repo/sdk`: `CardEventDTO` (`report.infraPendingDone`, `action.infraPendingText`) e `CycleInfraPendingDTO`
  (`index`, `done`). Consumidores: `CardEventItem`, `CardPullRequest`, `CycleInfraPending`, `CycleDetailClient`,
  `toCycleDetail` e fixtures de teste. O runner não lê esses tipos.
- Firestore: campo novo `infraPendingDone` no documento `report`; documentos antigos sem o campo voltam com mapa
  vazio. Sem índice nem regra nova (eventos não são legíveis pelo cliente).

## Verificar no `/test`

1. Escrita real no Firestore: `pnpm --filter api test:emulator` com JDK 21, conferindo
   `cardInfraPending.emulator.test.ts`. É a afirmação de maior risco: o mapa é regravado inteiro dentro da
   transação, e só o emulador prova que a marca antiga (com `Timestamp`) sobrevive à regravação e volta como ISO.
2. Fluxo de ponta a ponta: relatório fora de ciclo com duas pendências, marcar no painel da PR, linha do tempo
   ganha a ação com o texto, marcar de novo não duplica a ação, reabrir, diálogo do merge mostra só as abertas e
   o merge continua funcionando.
3. Viewer: botão ausente e `POST /boards/<id>/cards/<slug>/infra-pending` com a sessão dele devolve 403
   `BOARD_ROLE_INSUFFICIENT`.
4. Ciclo: a marca feita no card aparece na tela do ciclo e o botão de lá funciona (invalida `cycles(boardId)` e
   os eventos do card).
5. Tela: claro, escuro e 390 px; diálogo do merge com 10 itens de 300 caracteres não estoura a largura.
6. Painel da PR aberto direto no detalhe do card: a seção aparece sem piscar enquanto `useListCardEvents` carrega.
7. Leitor de tela: o botão anuncia a pendência a que se refere (correção desta revisão).

## Lacunas de teste

- Estado de erro do toggle na UI sem teste de componente: continua aberta (o hook tem teste do toast e da
  recarga).
- `kit/apply.mjs --update` aplicando a regra nova num repositório importado: continua aberta.
- `aria-describedby` do botão: nova, aberta; um teste em `cardPullRequest.test.tsx` cobre barato.

## Decisões em aberto

Nenhuma.

## Gates estáticos

- `pnpm turbo run typecheck`: 13/13 antes das correções; `app` e `api` de novo depois delas, verdes.
- `pnpm check`: 1508 arquivos, sem erro.
- `pnpm --filter api test apiErrorCodes`: 2/2.

## Plano de commits

1. `fix(api): describe the infra pending mark limit accurately` — `apps/api/(shared)/mappers/card-event.mapper.ts`
2. `fix(app): tie each infra pending button to its item for screen readers` —
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/InfraPendingList.tsx`
3. `docs(features): infra-pending-checklist review` — `docs/features/infra-pending-checklist/review/review.md`,
   `docs/features/infra-pending-checklist/STATE.md`

Commits realizados: (preenchido pelo orquestrador)

## Commits realizados

- fix(api): describe the infra pending mark limit accurately
- fix(app): tie each infra pending button to its item for screen readers
- docs(features): infra-pending-checklist review

Enviados ao remoto na branch do card.
