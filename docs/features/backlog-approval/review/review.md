# Revisão: backlog-approval

Escopo: `git diff origin/main...HEAD` em `feat/backlog-approval`, 62 arquivos (kanban-contract, sdk, api, app,
i18n, kit, `.claude`, docs). A revisão rodou em modo board, sem ninguém no teclado. Li o código e rodei só os
gates estáticos, sem subir o produto.

## Branch

- `feat/backlog-approval`, nomeada pelo board (`branchPattern`) e reutilizada. Base `origin/main`; já existe no
  remoto (`origin/feat/backlog-approval`).
- Não é protegida. O regex de nome passou (`branch OK: feat/backlog-approval`, forma sem `project`, que o
  padrão aceita). No modo board o nome vem do board, então não renomeei.

## Resultado

Nada bloqueante. Não apliquei correção de código: os pontos abaixo são transitórios ou já cobertos por teste
de propósito. O corte de MVP da spec está implementado, com uma divergência registrada (card de frontmatter
corrigido).

## Revisão: backlog-approval

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

- `apps/api/app/(routes)/boards/[id]/cards/[slug]/spec/approve/route.ts:48` e
  `packages/kanban-contract/src/backlogApproval.ts:99`: a API recusa a aprovação pelos `blockers` gravados no
  último sync. Os cards que já existem nos boards chegam do Firestore sem `blockers` (o mapper devolve `[]`)
  até a primeira sincronização depois do deploy. Nessa janela, um card `proposed` com dependência pendente é
  aprovado com 200 e fica pronto. O sync seguinte calcula o bloqueio, mantém a aprovação e tira o card do
  pronto, então o estado se corrige sozinho. Ação: nenhuma no código. Depois do deploy, sincronize cada board
  antes de aprovar pelo painel.
- `apps/api/(shared)/lib/card-sync.ts:343` (`syncedFields`): o sync calcula `ready` com o `specApproval` que
  leu antes de escrever, e `applySync` não roda em transação. Se uma aprovação entrar entre a leitura e a
  escrita do sync, o patch grava `ready: false` sem apagar o `specApproval`. O card fica aprovado e fora da
  fila, sem bloqueio e sem botão (já aprovado), até o próximo sync. A janela é curta e o próximo sync corrige.
  Ação: nenhuma. Vai para "Verificar no `/test`" (item 3 do handoff).

### 🟢 Sugestão / nit

- `apps/app/.../boards/(components)/notReadyGroups.ts:34`: o grupo padrão é "Aguardando aprovação" para todo
  card sem bloqueio. Antes do primeiro sync pós-deploy, um card `deferred` ainda sem `blockers` aparece nesse
  grupo, sem o botão. O próximo sync corrige. Não mexi porque o efeito é transitório e a correção exigiria
  mudar o tipo de `backlog` do helper e o teste dele.
- `packages/kanban-contract/src/specFrontmatter.ts:72` (`dependsOnOf`): `depends_on` escrito como texto
  (`depends_on: a`) ou com um item inválido (`[a, 3]`) vira lista vazia, e a spec passa sem checar dependência.
  O teste `specFrontmatter.test.ts:125` fixa esse comportamento de propósito, e o `specs/README.md` documenta
  `depends_on` como lista. Fica como está. Se aparecer spec com o formato errado, a saída é um bloqueio
  próprio, não uma leitura tolerante.
- `apps/api/(shared)/lib/card-sync.ts:291` (`brokenCardFixedBy`): quando o `id` corrigido difere do slug do
  card quebrado, o sync cria o card novo na mesma `order` e apaga (soft delete) o antigo, em vez de manter o
  mesmo documento. A spec pedia "casar pelo caminho" para não deixar órfão, e o resultado visível é esse: um
  card, na mesma posição, sem órfão. O id do documento muda, mas a troca só acontece com o card em Tarefas,
  sem execução e com bloqueio de frontmatter, então não há linha do tempo nem aprovação a perder. É a
  divergência da spec registrada aqui.

### ✅ OK

- Contrato primeiro: `CardBlocker`, `backlogBlockers`, `backlogApprovalRefusal`, `isCardReady` e os campos
  `approvableStatus`/`doneStatus` vivem em `@repo/kanban-contract`. A API usa a mesma regra no sync, na rota e
  dentro da transação de `approveBacklogSpec`, e a UI usa `backlogApprovalRefusal` para desabilitar o botão.
- `backlogApproval.ts` importa `SpecFrontmatterError` só como tipo, então o `index` do contrato continua sem
  puxar `yaml` para o bundle do app.
- Autorização: a rota segue em `requireBoardApi("prioritize")`, com papel efetivo; a UI mostra o botão com
  `canPrioritizeCards(effectiveRole)`. Card de outro board cai no `findBySlug` do board do guard (404).
- Os 8 `error.code` novos respondem 409 no formato `{ error: { code } }` e têm copy em `apiErrors`.
- Repositório e mapper: `blockers` entra no whitelist `PERSISTED_KEYS`; o mapper valida cada bloqueio contra
  `CARD_BLOCKER_REASONS` e `SPEC_FRONTMATTER_ERROR_CODES` e corta a mensagem em 200 caracteres; `sha` da
  aprovação vira `""` em aprovação antiga. `board.mapper` filtra `skipped` pelos motivos conhecidos.
- `sameFields` compara `blockers` por `JSON.stringify`. A ordem das chaves é a mesma no mapper e em
  `backlogBlockers`, então card sem mudança não é reescrito a cada sync.
- SDK: só tipos e um JSDoc em `approveSpec`; nenhuma action nova, porque a rota é a mesma.
- App: chamadas pelo `apiClient` via `useSpecDraftCrud`; erro por `handleClientError(new FormattedError(...))`;
  nenhum literal de UI em JSX; o motivo do botão desabilitado fica num elemento do pai e é referenciado por
  `aria-describedby`, e esse elemento sempre existe quando o botão está desabilitado (bloqueio implica
  `blockers[0]`).
- `BoardSyncSkipped` lê `board.backlogSync`; o `syncMutation` grava o `backlogSync` novo no cache do board e
  invalida a query, então a lista sobrevive ao recarregar e é trocada a cada sync.
- Comentários no código: nenhum aponta para artefato do fluxo, decisão ou critério.
- Raio de impacto conferido: `ready` só é lido para card em Tarefas (`card-move.ts:32`, `decide.ts:85`,
  `cycle.ts:45`, `cards/order`, `groupCardsByColumn`, `cycleCandidates`). O `ready: false` que o sync agora
  grava em card de coluna de etapa, quando a spec ganha bloqueio, não muda nada fora de Tarefas.

### 👁 Verificar no `/test`

1. Fluxos F1 a F9 do plano contra emuladores e o GitHub fake (`pnpm emulators`, `pnpm seed`, `pnpm dev`, board
   do `sample-app`, Sincronizar). Repro: depois do sync, conferir os grupos na ordem Aguardando aprovação,
   Dependências não entregues, Frontmatter inválido, Status fora do fluxo, Fora do índice, Entregues (fechado,
   com contador); `cycle-alerts` com "Depende de slack-alerts (...)", `ghost-dependent` com "Depende de
   ghost-spec, que não está no backlog", `legacy-sync` com "Bloqueada: status deferred".
2. Linha do erro de YAML. O handoff avisa que, com aspas sem fechar, o parser aponta o fim do bloco. Repro:
   abrir o card `yaml-broken` e anotar a linha exibida contra a linha 4 do arquivo (a do `title:`). Diferença
   de uma linha não bloqueia, mas registre o número medido.
3. Aprovação concorrente com o sync (🟡 acima). Repro: disparar o `POST .../spec/approve` e o
   `POST .../cards/sync` em paralelo várias vezes e conferir se algum card terminou com `specApproval`
   preenchido e `ready: false` sem bloqueio.
4. Light, dark e mobile (375 px) da lista agrupada, do motivo ao lado do botão desabilitado e das linhas
   "Bloqueio" e "Aprovação" na página do card; contraste do texto `text-muted-foreground text-xs` do motivo.
5. Viewer não vê "Aprovar" e recebe 403 no `POST` direto da rota. Repro: entrar como viewer no emulador e
   chamar a rota com o token dele.
6. `specApproval.at` serializado do `Timestamp` real: aprovar pelo painel, recarregar a página do card e
   conferir a data em "Aprovada por ... em ...", e o mesmo campo no `get_card`.
7. Aprovar um card `proposed` sem bloqueio: ele sai de "Não prontas" e entra no fim de Tarefas (maior
   `order`), e o toast diz que está em Tarefas. Aprovar de novo responde 409 `CARD_SPEC_ALREADY_APPROVED`.
8. Spec com frontmatter quebrado corrigida com outro `id`: editar `yaml-broken` no fake com `id: yaml-fixed` e
   sincronizar. Esperado: um card só, na mesma posição, sem órfão.
9. O `/analyze` real em modo board tratando `proposed` como `approved` com `card.specApproval` (precisa de
   runner; pode ficar 🔒 se não houver).
10. Rodar as suítes que o handoff diz ter passado (`pnpm --filter @repo/kanban-contract test` com 259,
    `pnpm --filter api test` com 1221, `pnpm --filter app test` com 773). Esta revisão não rodou nenhuma.

## Decisão D3: dependência pendente também tira do pronto a spec `approved`

Conclusão: a D3 está correta frente à spec e fica como está.

- A spec lista "`depends_on` não entregue" entre os bloqueios sem restringir a `proposed`, e diz que, se o
  arquivo "ganhar um bloqueio, o card que ainda está em Tarefas deixa de estar pronto e mostra o motivo".
  `isCardReady` aplica exatamente isso a qualquer status.
- O efeito em boards existentes: no primeiro sync, uma spec `approved` cuja dependência não está `done` sai
  da fila de Tarefas, deixa de ser candidata do ciclo (`cycle.ts:45`) e não pode ser arrastada para a primeira
  etapa (`CARD_NOT_READY`). Card já em coluna de etapa não é afetado.
- Neste repositório, nenhum card muda hoje: nenhuma spec está `approved`, e as 15 entregues aparecem no
  `BACKLOG.md` com status `done`. A única dependência pendente é a de `cycle-schedule` (`proposed`, depende de
  `cycle-runs` em `in-progress`), que é o caso que a spec usa como sinal de pronto.
- O custo: quem quer começar uma spec antes de a dependência ser mergeada precisa tirar a dependência do
  `depends_on`. A spec não prevê "forçar" pelo painel, e isso é coerente com a regra de que reabrir ou mudar o
  fluxo é decisão tomada no arquivo.
- Pré-requisito: o índice tem de listar todas as specs entregues. Por isso a mudança na skill `spec-audit`
  exige listar todas as arquivadas; em repositório importado cujo índice não as liste, a dependência aparece
  como "não está no backlog".

## Correções aplicadas

Nenhuma no código. Os únicos arquivos alterados por esta revisão são este `review.md` e o `STATE.md`.

## Raio de impacto

- `@repo/kanban-contract`: `isCardReady` mudou de assinatura (único chamador: `card-sync.ts`).
  `SpecFrontmatterResult` com `ok: false` agora traz `error`; os consumidores (`card-sync.ts`, `spec-draft.ts`)
  compilam. `AgentCardView.card.specApproval` é campo novo e nenhum código do runner o lê.
- `@repo/sdk`: `CardDTO.blockers` e `CardSpecApprovalDTO.sha` são obrigatórios. Literais de `CardDTO` nos
  testes do app ganharam `blockers: []`; typecheck do app e da api passa. `CardSyncSkipReason` perdeu
  `frontmatter_invalid`, e o único leitor é `BoardSyncSkipped`.
- `board.yml`: `approvableStatus` e `doneStatus` têm default, então `board.yml` existente continua válido.
- Rota `spec/approve`: card fora de Rascunhos agora responde com os códigos do backlog
  (`CARD_NOT_IN_TASKS`, `CARD_SPEC_ALREADY_APPROVED`, …) em vez de `CARD_NOT_DRAFT`. Só o app chama a rota.

## Lacunas de teste

Veredito sobre as lacunas do handoff:

- Sem teste de `BoardClient` (fiação do botão com `useSpecDraftCrud`): continua aberta.
- Sem teste da página do card (linhas "Bloqueio" e "Aprovação", botão): continua aberta.
- Sem teste de `BoardSyncSkipped` ("e mais N"): continua aberta. É barata: componente puro com
  `skippedTotal` maior que `skipped.length`.
- Sem teste de emulador para `approveBacklogSpec`: continua aberta. Só se justifica se o `/test` quiser provar
  a transação real; a regra já está coberta por `planBacklogApproval` e pela rota com fake.

Nova, apontada aqui:

- Aprovação de card sem `blockers` gravados (card anterior ao deploy): nenhum teste fixa o comportamento da
  janela descrita em 🟡. Fica como documentação; não pede teste.

## Gates estáticos

- `pnpm --filter api typecheck`: sem erro.
- `pnpm --filter app typecheck`: sem erro.
- `pnpm --filter @repo/kanban-contract typecheck`: sem erro.
- `pnpm --filter @repo/sdk typecheck`: sem erro.
- `pnpm check`: 944 arquivos, sem correção.
- `pnpm --filter api test apiErrorCodes`: 1 arquivo, 2 testes passam.

## Plano de commits

1. `docs(features): backlog-approval review`, com `docs/features/backlog-approval/review/review.md` e
   `docs/features/backlog-approval/STATE.md`.

Varri `docs/features/backlog-approval/` atrás de senha, token e e-mail; não há nada.

## Commits realizados

- `docs(features): backlog-approval review`: este relatório e o `STATE.md`. A revisão não gerou commit de
  código porque não houve correção. O commit foi enviado ao remoto (`git push` na `feat/backlog-approval`),
  com a aprovação que o disparo pelo board representa.
