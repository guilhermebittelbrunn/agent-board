# Revisão: melhoras-gerais-em-ui-ux

Escopo: `git diff origin/main...HEAD` sem os arquivos de `specs/` que vieram do merge de `main`. Leitura de
código e gates estáticos; ninguém subiu app nem browser nesta etapa.

## Branch

`feat/melhoras-gerais-em-ui-ux`, reutilizada. No modo board quem nomeia a branch é o board, então não houve
criação nem renomeação. A base `origin/main` já estava mergeada (`f870e4f1`). O nome passa no regex do
padrão `<project>/<type>/<title>` na forma sem project (`feat/<title>`), que é a forma aceita para mudança
em vários apps.

## Veredito

Nenhum achado bloqueante e nada que exija reimplementar. Dois achados de texto foram corrigidos aqui.

## Achados

| Severidade | Onde | Problema | Ação |
|------------|------|----------|------|
| 🟡 | `packages/internationalization/translations/apps/app/pages/common/boards.ts:377` | O `aria-label` de "Descartar todas" era "Descartar as {count} tarefas com status fora do fluxo". O texto visível não estava contido no nome acessível (WCAG 2.5.3, rótulo no nome): quem usa comando de voz e diz "Descartar todas" não acha o botão. Com um card só, o texto lia "Descartar as 1 tarefas". | Corrigido: "Descartar todas as tarefas com status fora do fluxo ({count})". O teste `notReadyCards.test.tsx:199` acompanha. |
| 🟡 | `packages/internationalization/translations/apps/app/pages/common/boards.ts:427` | `discardedMany` e `discardStartedMany` só aparecem no lote, mas o lote pode terminar com um único card descartado (dois cards, uma recusa). O anúncio saía "1 tarefas foram para Descartados". | Corrigido com texto que serve para 1 ou N: "Tarefas que foram para Descartados: {count}." e "O board vai rodar {stage} uma vez por tarefa descartada ({count})." |
| 🟢 | `apps/app/.../boards/(components)/NotReadyCards.tsx:213` | `discardableCards(group)` é calculado três vezes no mesmo render, e `GroupList` (linha 135) repete o filtro `cardDiscardRefusal(card) === null` em vez de reaproveitar o helper. Custo desprezível (o grupo é pequeno). | Não alterado, para não refatorar fora da tarefa. |
| 🟢 | `packages/internationalization/translations/apps/app/pages/common/boards.ts:329` | `partial` ("{discarded} de {total} foram para Descartados") fica no plural com `discarded = 1`. "1 de 3 foram" é concordância aceita em português. | Nenhuma. |
| 🟢 | `apps/app/shared/components/runners/RunnersStatus.tsx:176` | O nome completo do board aparece no `title` do selo, que não abre por toque nem por teclado. O nome acessível (`sr-only`, "No board <nome>") cobre leitor de tela; no mobile, quem enxerga vê só o nome cortado. A spec pede "dica e nome acessível", o que está atendido. | Nenhuma; registrado para o `/test` olhar no mobile. |
| ✅ | `apps/api/app/(routes)/runners/route.ts:13` | Uma leitura `getAll` deduplicada, só com os boards das execuções ativas; nenhuma leitura quando nada roda. `listByIds` descarta board apagado (`deletedAt`) e id inválido. | |
| ✅ | Segurança de `GET /runners` | Ver seção própria abaixo. | |
| ✅ | `DiscardCardDialog.tsx`, `useCardDiscardDialogs.tsx`, `discardCards.ts` | O lote vai card a card pela rota de hoje (papel `trigger` na API), uma recusa não interrompe o resto, as recusas voltam traduzidas por `handleClientError(new FormattedError(...))` e o diálogo reabre só com os cards que ficaram, com o mesmo motivo. Cancelar fica desabilitado enquanto o lote roda. | |
| ✅ | `useBoardCardCrud.tsx:246` | `discardManyMutation` grava cada card devolvido no cache (lista e detalhe), recarrega a linha do tempo de cada um e invalida a lista quando houve recusa, como o descarte de um card faz. | |
| ✅ | `useCardDiscardDialogs.tsx:123` | `onDiscard` e `onDiscardAll` só existem com `canTrigger`; sem eles, `NotReadyCards` não desenha nenhuma das duas ações. A API continua exigindo `trigger`. | |
| ✅ | `RunnersStatus.tsx:158` | Coluna `w-24` com o selo de status e os selos de board em `w-full`; o `cn` (tailwind-merge) faz `w-full` vencer o `w-fit` do `Badge`, que já tem `overflow-hidden`, e o nome cortado tem `min-w-0 truncate`. | |
| ✅ | i18n | Nenhuma string solta em JSX; chaves novas no arquivo-folha da área; `version` e `versionUnknown` saíram e não têm mais uso. | |
| ✅ | Comentários | O JSDoc de `boardName` no SDK e os comentários novos descrevem regra, sem citar o fluxo. | |

## Segurança (`security-audit`, modo guidance)

Superfície: a rota `GET /runners` passou a devolver `boardName`. A fronteira é "a pessoa só vê dados dos
próprios runners".

- Os runners vêm de `runnerRepository.listByUser(ctx.profile.id)`, sob `requireSessionApi`.
- As execuções vêm só de `currentRunIds` desses runners.
- Um runner só pega execução disparada pelo dono: `claimNext` filtra `triggeredBy.userId == stored.userId`
  (`apps/api/(shared)/repositories/runner.repository.ts:396`). Disparar exige o papel `trigger` no board.

Então o nome só sai para quem disparou uma etapa naquele board. O caso de borda é a pessoa perder o acesso
com a execução ainda ativa: ela continua vendo o nome até a execução terminar. É o mesmo dado que ela já via
ao disparar, e o `boardId` e o `slug` já saíam na resposta antes desta mudança. Não vi achado. O nome é
renderizado como texto pelo React, sem HTML.

## Animação (`review-animations`) e UI (`web-design-guidelines`)

O diff não traz motion novo; a única transição do arquivo (`ChevronDownIcon` do grupo Entregues) é anterior.
Na leitura da UI, o único problema foi o rótulo no nome do botão "Descartar todas", já corrigido. Os botões
`sm` das linhas seguem o tamanho do botão Aprovar ao lado, e a linha tem `min-h-11`.

## Correspondência com a spec

O corte de MVP de `specs/features/melhoras-gerais-em-ui-ux.md` está implementado. Uma divergência,
registrada como decisão D8 do plano: "Descartar todas" leva só os cards que a API aceitaria descartar
(`cardDiscardRefusal`). Card com execução ativa ou PR aberto fica fora do lote e sem botão na linha. A spec
fala em "todas as tarefas do grupo"; a decisão segue o filtro que o menu do card já usa.

## Correções aplicadas

- `packages/internationalization/translations/apps/app/pages/common/boards.ts`: `discardAllAria`,
  `discardedMany` e `discardStartedMany` com o texto acima.
- `apps/app/__tests__/notReadyCards.test.tsx:199`: o nome acessível esperado passa a ser
  "Descartar todas as tarefas com status fora do fluxo (1)".

## Raio de impacto

`RunnerCurrentRunDTO.boardName: string | null` é campo novo e obrigatório no tipo. Consumidores no repo:
`GET /runners` (produtor), `runnerBoards` e `RunnersStatus`. `RunnerList` (Minhas credenciais),
`BoardCredentialsClient` e `runnerAvailability` leem `currentRuns` sem usar o campo novo. O runner
(`apps/runner`) não consome `RunnerDTO`. O typecheck de `app`, `api` e `@repo/sdk` passou.

`DiscardCardDialog` trocou a prop `card` por `request`. O único uso é `useCardDiscardDialogs`, também
usado por `CardDiscardBanner`, que só consome `onReopen` e `dialogs`.

## Verificar no `/test`

1. Largura do selo de board igual à do selo de status e corte com reticências num nome longo, em claro,
   escuro e mobile. Repro: runner online com uma execução num board de nome com mais de 20 caracteres;
   comparar `getBoundingClientRect().width` dos dois selos.
2. Cabeçalho da lista. Repro: com um runner online, abrir a lista e conferir que não há título, explicação
   nem link de credenciais; com todos offline ou sem runner, conferir que os três aparecem.
3. Dois boards num runner de duas vagas. Repro: gravar no emulador um `runner` com `slots: 2` e duas `run`
   `active: true` em boards diferentes; conferir dois selos. Com as duas no mesmo board, um selo.
4. Descarte por linha, no kanban e na Lista. Repro: spec `rejected` no índice; Descartar; o motivo abre com
   "Status rejected fora do fluxo do board"; apagar o texto bloqueia o envio; confirmar leva o card para
   Descartados, e ele continua lá depois de Sincronizar.
5. "Descartar todas" com três cards. Repro: três specs `rejected`/`deferred`/`superseded`; um único motivo;
   as três vão para Descartados e o grupo some. Ouvir o anúncio "Tarefas que foram para Descartados: 3.".
6. Lote com recusa. Repro: abrir o diálogo do lote, disparar uma etapa num dos cards por outra aba e
   confirmar; esperar "2 de 3 foram para Descartados" com o card que ficou e o motivo traduzido, o
   formulário com o mesmo motivo e o título do diálogo agora para o card que restou.
7. Anúncio do resultado parcial. O bloco é um `<output>` inserido já com conteúdo; leitor de tela pode não
   anunciar região viva que nasce preenchida. Repro: no caso 6, verificar com a árvore de acessibilidade se
   o texto é anunciado ou só fica visível.
8. Board com `discard.via`: o diálogo do lote diz quantas execuções vai disparar, e cada card dispara a etapa
   de registro.
9. Viewer sem `trigger`: nenhuma das duas ações aparece, e `POST .../discard` chamado direto volta recusado.
10. Lote grande e `AUTH_RATE_LIMITED`: não medido. Repro opcional com mais de 60 cards no grupo.

## Lacunas de teste

- `useCardDiscardDialogs` e `discardManyMutation` sem teste próprio (anúncio do lote, reabertura do diálogo
  com os recusados): continua aberta. Um teste de hook com `apiClient` mockado cobre.
- `RunnersStatus` sem medição de largura (jsdom não faz layout): continua aberta, coberta pelo item 1 acima.
- O texto novo dos anúncios do lote não tem asserção: aberta, entra junto com a primeira lacuna.

## Decisões tomadas nesta revisão

- Rótulo acessível de "Descartar todas" passa a conter o texto visível. Regra: `least_impact` (só texto).
  Toca texto visível a leitor de tela, então é de produto.
- Anúncios do lote reescritos para servir a 1 ou N tarefas, em vez de criar chave no singular e lógica para
  escolher. Regra: `least_impact`. Produto (texto anunciado).
- Repetição de `discardableCards` em `NotReadyCards` fica como está. Regra: `policy` (mudanças mínimas).

## Gates

- `pnpm turbo run typecheck --filter=app --filter=api --filter=@repo/sdk --filter=@repo/internationalization`:
  4 de 4 sem erros.
- `pnpm check`: 1502 arquivos, nenhum erro.
- `apiErrors` não mudou; `apiErrorCodes` não foi rodado. Os números de suíte são os do handoff (app 1741
  testes, api 2320); a suíte não roda nesta etapa.

## Plano de commits

1. `fix(internationalization): label-in-name for discard all and count-neutral batch announcements`
   - `packages/internationalization/translations/apps/app/pages/common/boards.ts`
   - `apps/app/__tests__/notReadyCards.test.tsx`

   O teste vai junto porque assere a string alterada; separar deixaria um commit com a suíte quebrada.
2. `docs(features): melhoras-gerais-em-ui-ux review`
   - `docs/features/melhoras-gerais-em-ui-ux/review/review.md`
   - `docs/features/melhoras-gerais-em-ui-ux/STATE.md`

## Commits realizados

- `fba4eb1c` fix(internationalization): label-in-name for discard all and count-neutral batch announcements
- O commit `docs(features): melhoras-gerais-em-ui-ux review` leva este arquivo e o `STATE.md`.

Antes da revisão, a branch recebeu `origin/main` num commit de merge (`f870e4f1`) sem conflito; só entraram
arquivos de `specs/`. Os commits foram enviados ao remoto com `git push` na branch
`feat/melhoras-gerais-em-ui-ux`, disparado pelo board.
