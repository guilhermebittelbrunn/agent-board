# Revisão: status traduzidos, specs entregues em Concluído e modo lista

## Branch

`feat/melhorar-a-organizacao-de-status`, reutilizada. Execução em modo board: quem nomeia a branch é o board, então não criei nem renomeei nada. A branch não é protegida e já existe no remoto. O nome passa no regex de `.claude/rules/git-commits.md` (forma sem `project`, aceita para mudança em vários apps). Diff revisado: `git diff origin/main...HEAD`, 14 commits, sem a spec em `specs/` como objeto de revisão de código.

## Revisão: diff da branch contra `origin/main`

### 🔴 Bloqueante

Nenhum. Não há achado que exija voltar para o develop.

### 🟡 Atenção

- `apps/api/(shared)/repositories/card.repository.ts:59` e `:179`: a transação do `relocate` conferia raia, execução viva, ciclo e exclusão, mas não o `doneBySync`. Se uma pessoa movesse o card de Concluído para Tarefas e de volta para Concluído entre a leitura da sync e a transação, a raia continuava `done` e o card voltava para Tarefas, apesar de o `move` já ter zerado o marcador. Isso contraria a regra do contrato (só volta para Tarefas o card que a própria sync pôs em Concluído). A janela é curta, mas a correção é barata. Corrigido: o predicado `canRelocate` passou a exigir `doneBySync === true` quando a raia esperada é `done`.

### 🟢 Sugestão / nit

- `apps/api/(shared)/lib/card-sync.ts:360` e `:418`: o resumo conta o `relocate` como `updated` antes de a transação decidir. Quando a transação pula o card, o número da sincronização sai um acima do que foi gravado. O próximo sync corrige o estado, e o resumo só aparece como contagem. Deixei como está.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumnsPreview.tsx:152`: a prévia de colunas na criação de board ainda mostra o `readyStatus` cru ("Specs approved de specs/BACKLOG.md"). Está fora do corte da spec, que pede o selo em "Não prontas", na página do card e na lista. Trocar só pelo rótulo daria "Specs Aprovada", então mexer aqui pede ajuste de copy junto. Não alterei.
- `NotReadyCards.tsx`: cada linha de um grupo repete o selo do status que já está no título do grupo. É redundante, mas o plano descreve assim e o selo é o mesmo em todos os lugares. Sem ação.

### ✅ OK

- Contrato primeiro: `backlog.deliveredStatus` (padrão `done`), `backlogPlacement`, `SPEC_STATUSES`, `isKnownSpecStatus` e `isSpecDelivered` ficam em `@repo/kanban-contract`; API e app importam de lá. Nenhum tipo do domínio foi redefinido fora do pacote.
- Regra de raia: `backlogPlacement` (`packages/kanban-contract/src/boardLanes.ts`) só move card novo ou em `tasks` para `done`, e só devolve para `tasks` card em `done` com `doneBySync`. Card em `stage` ou `drafts` recebe `null`. Card com `cycleId` não recebe posicionamento (`card-sync.ts`, `planSpecCard`), e a transação repete a checagem de ciclo, execução viva e raia.
- O marcador é zerado em todo caminho de pessoa ou orquestrador: `move` em `card.repository.ts` e `planTrigger` em `orchestrator/decide.ts` gravam `doneBySync: false`.
- Mapper: `doneBySync` entra em `PERSISTED_KEYS` e o `toDTO` normaliza para booleano (`record.doneBySync === true`), então documentos antigos sem o campo leem `false`.
- SDK: `CardDTO.doneBySync` obrigatório. Typecheck verde em api, app, runner, sdk, kanban-contract e internationalization, o que cobre todos os consumidores do tipo.
- i18n: rótulos dos sete status, do controle de modo, dos grupos e do card entregue vêm de `boards.ts`. Nenhuma string solta em JSX nos arquivos novos; `aria-label` do `ToggleGroup` e contagens `sr-only` usam o dicionário.
- Hidratação do modo: o cookie `x-board-view` é lido no servidor (`apps/app/lib/server/boardViewMode.ts`) e chega ao `BoardClient` como `initialView`, no padrão de `resolvePreferredTimeZone`. A gravação fica num módulo `"use client"` separado (`shared/lib/boardViewPreference.ts`), e o servidor só importa o resolvedor e o nome do cookie. Valor inválido vira `kanban`.
- Acessibilidade: cada seção da lista é `section` com `aria-labelledby` apontando para um `h2` que contém o `CollapsibleTrigger` (botão do Radix com `aria-expanded`). Lista ordenada em Tarefas. O `ToggleGroup` ignora valor vazio, então clicar no item ativo não troca o modo.
- Menu da lista segue as regras do kanban: só com `prioritize`, sem execução viva, fora de Rascunhos, `queue` só em Tarefas. A ausência de Rodar de novo, Parar e Aprovar na lista é decisão registrada no plano (decisão 11, com base na spec).
- Comentários: nenhum cita o fluxo; os novos explicam o porquê (transação do relocate, foco depois de mover, tokens de cor).
- `apiErrors`: sem `error.code` novo.

### 👁 Verificar no `/test`

1. `cardSyncRelocate.emulator.test.ts` nunca rodou (a máquina do develop tem JDK 17, e o `test:emulator` exige 21). Repro: `pnpm --filter api test:emulator -- cardSyncRelocate` com JDK 21. É a única prova da transação contra o Firestore real.
2. A correção desta revisão não tem caso no emulador: card em `done` com `doneBySync: false` e `relocate` com `expectedLane: "done"` deve ficar em `done`. Repro: semear o card assim, chamar `applySync` com o patch de volta para `tasks` e conferir que a raia não mudou.
3. Primeiro paint em Lista sem mostrar colunas antes, e o esqueleto de lista de `loading.tsx` quando o cookie existe. Repro: trocar para Lista, recarregar com a rede lenta e olhar o primeiro quadro.
4. Voltar pelo histórico do navegador depois de trocar o modo. O `initialView` vem do payload do servidor e o cache do roteador pode reaproveitar o valor antigo. Repro: abrir o board em Kanban, trocar para Lista, ir para a página de um card e voltar com o botão do navegador.
5. A escolha vale em outro board (cookie com `path=/`). Repro: trocar o modo e abrir um segundo board.
6. Contraste AA do texto dos sete selos em claro e escuro, como a spec exige. Repro: medir com `agent-browser` nos dois temas.
7. Layout em 390 px: linha da lista quebrando em duas e seção Concluído recolhida.
8. Teclado: abrir e fechar seção pelo título; foco volta ao menu do card depois de mover pela lista.
9. Sync contra o GitHub falso: `fork-cleanup` em Concluído com "Entregue no repositório", grupos Proposta e Adiada em "Não prontas", página do card entregue mostrando o texto de entregue no lugar dos controles.
10. Viewer sem `prioritize`: lista sem menu, controle de modo presente.

## Correções aplicadas

- `apps/api/(shared)/repositories/card.repository.ts`: as condições da transação do `relocate` foram para o predicado `canRelocate`, que agora exige `doneBySync === true` quando a raia esperada é `done`. Para raia esperada `tasks` o comportamento não muda.

Antes:

```ts
if (
    !data ||
    data.deletedAt != null ||
    data.lane !== write.expectedLane ||
    isLiveRun(data.activeRunId) ||
    data.cycleId != null
) {
    return;
}
transaction.update(ref, write.patch);
```

Depois:

```ts
const canRelocate = (data, expectedLane) =>
    data !== undefined &&
    data.deletedAt == null &&
    data.lane === expectedLane &&
    !isLiveRun(data.activeRunId) &&
    data.cycleId == null &&
    (expectedLane === "tasks" || data.doneBySync === true);

if (canRelocate(data, write.expectedLane)) {
    transaction.update(ref, write.patch);
}
```

## Raio de impacto

- `@repo/sdk` (`CardDTO.doneBySync`, obrigatório): mapper da API, app (selo, lista, página do card) e fixtures de teste do app e da API. O runner compila sem mudança.
- `@repo/kanban-contract` (`BoardConfig.backlog.deliveredStatus` com default): API (`card-sync.ts`), app (via `BoardViewDTO.config`), runner (typecheck verde). `board.yml` existente sem o campo continua válido.
- `CardSyncWrite` ganhou `relocate`: só `card-sync.ts`, `card.repository.ts` e `fakeCardRepository` conhecem a variante.
- `boards.ts`: os textos `emptyBacklog.body` e `neverSyncedBody` mudaram e agora recebem o rótulo traduzido do `readyStatus`.

## Lacunas de teste

Veredito para cada lacuna do handoff:

- Emulador `cardSyncRelocate` não executado: continua aberta (item 1 acima).
- `useMovedCardMenuFocus` sem teste de foco na lista: continua aberta.
- `BoardViewToggle` e `BoardClient` sem teste de componente para a troca de modo gravando o cookie: continua aberta.
- `loading.tsx` assíncrono sem teste: continua aberta, mas de baixo valor; o esqueleto se confere na tela (item 3).
- "Volta a Tarefas" e "card em etapa com spec `done`" provados só em `cardSync.test.ts`: fora de escopo, é a cobertura que o plano previa para a regra pura.

Lacuna nova desta revisão: o emulador não cobre card em `done` com `doneBySync: false` sendo pulado pela transação (item 2 acima).

## Decisões em aberto

Nenhuma.

## Gates estáticos

- `pnpm turbo run typecheck --filter=api --filter=app --filter=@repo/kanban-contract --filter=@repo/sdk --filter=runner --filter=@repo/internationalization`: 6 de 6 tarefas verdes, rodado depois da correção.
- `pnpm check`: 949 arquivos, sem erros.
- `pnpm --filter api test apiErrorCodes`: 2 de 2 testes passando.
- Suítes Vitest e emulador não foram rodadas aqui; o handoff registra 1205 testes na API, 781 no app e 250 no contrato antes da correção.

## Plano de commits

1. `fix(api): only return a card to tasks when the sync put it in done`
   - `apps/api/(shared)/repositories/card.repository.ts`
2. `docs(features): melhorar-a-organizacao-de-status`
   - `docs/features/melhorar-a-organizacao-de-status/review/review.md`
   - `docs/features/melhorar-a-organizacao-de-status/STATE.md`

## Commits realizados

- `fca84f4` fix(api): only return a card to tasks when the sync put it in done
- `docs(features): melhorar-a-organizacao-de-status` com este arquivo e o `STATE.md`, o último commit da etapa.

Os dois commits foram enviados para `origin/feat/melhorar-a-organizacao-de-status`. Pelo modo board, o disparo da etapa vale como aprovação de commit e de push.
