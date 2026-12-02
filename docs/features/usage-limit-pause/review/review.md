# Revisão: etapa espera o limite da assinatura voltar

Escopo: `git diff origin/main...HEAD` na branch `feat/usage-limit-pause` (68 arquivos em
`packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/runner`, `apps/app`,
`packages/internationalization` e `docs/board`). A revisão foi feita no modo board, dentro de um ciclo,
sem perguntas.

## Branch

- Nome: `feat/usage-limit-pause`. Quem definiu foi o board (`branchPattern`); a revisão reutilizou a
  branch, sem renomear e sem criar outra.
- Base: `main`. O merge de `origin/main` já estava feito (`e93caa54`, sem conflito).
- Regex do padrão do repositório: `branch OK: feat/usage-limit-pause`. Nenhuma ação necessária.

## Revisão: usage-limit-pause

### 🔴 Bloqueante

Nenhum. Nada exige reimplementar.

### 🟡 Atenção

- `apps/runner/src/usage-limit.ts:10-11`: o parser de hora só reconhecia `resets <hora>`. A mensagem
  antiga do CLI, "Claude usage limit reached. Your limit will reset at 3pm (America/Santiago).", era
  detectada como limite, mas sem hora. A run caía na espera fixa de 60 minutos e, se o reset estivesse
  mais longe, voltava a bater no limite e o card falhava. **Corrigido**: o padrão agora aceita
  `reset`/`resets` com `at` opcional (`/\bresets?\s+(?:at\s+)?…/`).
- `apps/app/.../useStageRunDialogs.tsx:87-90`: "Rodar agora" é o primeiro botão do card que dispara
  mutation direto, sem diálogo. Não havia trava de duplo clique, e o segundo clique mostrava o erro de
  `CARD_RUN_NOT_WAITING` (§2 do checklist: submit com `isPending` bloqueia duplo clique). **Corrigido**: o
  comando é ignorado enquanto `runNowMutation.isPending`.
- `apps/app/.../CardTurnBadge.tsx:79`: o selo usa só a hora ("Limite do Claude · volta às 00:00"), mas o
  `notBefore` pode estar a até 8 dias (teto semanal, `USAGE_LIMIT_MAX_WAIT_MS`). Com "resets Mon
  12:00am" numa quarta, o selo diz uma hora sem dizer o dia. O detalhe do card (`nextStepOf`) usa data e
  hora e está certo. **Não corrigido**: mexer no formato do selo muda texto visível. Registrado em
  decisões, com recomendação.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:515-520` (`pickPromotions` com `startsEarly`): a
  run de espera é local, então é promovida na hora e ocupa uma vaga do `wipLimit` da etapa durante toda a
  espera, que pode ser de horas. Um card de outra pessoa na mesma etapa fica na fila nesse tempo. O plano
  aceitou esse custo (tabela de riscos) por ser o comportamento do retry local de hoje. Sem ação.
- `apps/app/.../CardRunControls.tsx:52`: "Rodar agora" aparece para qualquer membro com papel de disparo,
  mas a API só aceita quem disparou a run (`CARD_RUN_NOT_OWNED`, 403, com texto em `apiErrors`). O
  `CardActiveRun` não traz quem disparou, então esconder o botão exigiria campo novo no contrato. O erro
  tem texto próprio. Sem ação.

### 🟢 Sugestão / nit

- `apps/api/(shared)/lib/orchestrator/run-now.ts:47`: `clearUsageHold` roda antes de `startNow`, então um
  pedido recusado com `CARD_RUN_NOT_WAITING` também solta a trava dos runners. Inverter a ordem abriria
  uma corrida pior: um runner faz poll entre os dois passos e adia a run de novo até o fim da trava. A
  ordem atual fica.
- `apps/api/(shared)/repositories/run.repository.ts:129`: `promotedRun` grava `waitsForUsageLimit: true`
  para toda run `usage_limit`, inclusive depois de um "Rodar agora" que já zerou o `notBefore`. A tela não
  mostra nada de errado porque `cardTurnStatus` e `CardRunControls` exigem `notBefore` preenchido. Só
  higiene de dado.
- `apps/api/(shared)/lib/runner/usage-hold.ts:27`: a trava é gravada em todo `usage_limited`, inclusive na
  segunda batida sem hora, quando o card falha. Os outros cards da pessoa esperam mais 60 minutos. Faz
  sentido (a assinatura continua sem saldo), mas a linha do tempo não conta isso.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:197`: `known: usageResetAt !== null` não confere se
  a hora ainda está no futuro. Se o `usageResetAt` chegar vencido por alguns segundos, o contrato usa a
  espera de 60 minutos e o texto diz "depois do reset". O runner já descarta hora no passado, então o caso
  é raro.
- `packages/internationalization/.../boards.ts:284`: `runReason.usageLimited` diz "não voltou depois da
  espera". O card também fica `failed` com `usage_limited` quando o ciclo está pausado ou parado
  (`cycleStartsRuns` falso), e aí não houve espera.
- `apps/runner/src/activity.ts:162-165`: um `result` com `subtype: "success"` e `is_error: true` que não é
  limite agora imprime "sessão terminou com success". Antes não imprimia nada.

### ✅ OK

- Contrato: `usage_limited` em `RUN_END_REASONS` e `RUNNER_EXITS`, `usage_limit` em `RUN_TRIGGERS`,
  `usageResetAt` validado com `z.iso.datetime({ offset: true })`. `endReasonOfRunnerExit` mapeia o motivo
  novo. Os `Record<RunnerExit, …>` (`report.ts`, `runner-finish.ts`) e o dicionário de descobertas
  ganharam a chave; o typecheck confirma que nada ficou sem ela.
- Espera sem gastar tentativa: `planUsageLimitWait` (`decide.ts`) mantém `retries` e `reworkLoops`, e
  `waitsForUsageLimit` só espera sem hora quando a run anterior não veio de uma espera `usage_limit`. A
  segunda batida sem hora cai no caminho de falha comum, e `usage_limited` não está em
  `RETRYABLE_END_REASONS`, então não há laço.
- Hora de reset: `usageLimitResumeAt` soma 5 minutos de folga, limita a 8 dias e trata hora passada como
  desconhecida. O runner só confia em hora entre agora e 8 dias, e a constante copiada tem teste de
  igualdade (`runnerConstants.test.ts`).
- Fuso no parser: `zonedInstant` resolve o instante por duas passadas de `Intl` (lida com horário de
  verão). O fuso entre parênteses vence o da máquina, e fuso inválido cai no da máquina.
- Falso positivo: o texto do modelo não conta. Só valem `result` com `is_error: true` e a mensagem
  `assistant` sintética (`model: "<synthetic>"` ou `error: "rate_limit"`). Throttle e spend limit ficam de
  fora pelos padrões.
- Trava no `claim`: `activeUsageHold` é lido do runner dentro da transação do `claimNext`, e
  `deferForHold` faz todas as leituras (`cardOfRun`) antes das escritas. O adiamento é idempotente (uma run
  que já espera além da trava não é tocada) e move o prazo junto com o `notBefore`.
- A trava é gravada antes de `completeRun`, que já promove runs (`usage-hold.ts`).
- Rota `run-now`: `requireBoardApi("trigger")` (papel efetivo), sem body (não há o que validar com Zod),
  `{ error: { code } }` com `HTTP_STATUS`, dono conferido antes de soltar a trava e de novo dentro da
  transação (`startNowRefusal`). `CARD_RUN_NOT_WAITING` e `CARD_RUN_NOT_OWNED` têm texto em `apiErrors`.
- SDK: `boardCard.runNow` segue o molde das outras actions (`this.client.request`, devolve `data.data`).
  O app chama só por `apiClient`.
- App: nenhum texto solto. Selo, frase de próximo passo, botões, `aria-label` e anúncio vêm do dicionário.
  O selo usa `suppressHydrationWarning` e o formatador ligado ao fuso de exibição, como o resto do card.
- Comentários seguem `.claude/rules/code-comments.md`: nenhum cita artefato do fluxo.
- Corte de MVP da spec: os cinco itens estão implementados. O desvio 3 do handoff (ciclo parado deixa o
  card `failed`, não `waiting_input`) diverge do plano, não da spec, e fica registrado aqui.

### 👁 Verificar no `/test`

1. Afirmação mais arriscada, a que sustenta a feature: o formato real que `claude -p` emite no
   `stream-json` quando a assinatura acaba. As fixtures do parser são sintéticas (handoff, pendências).
   Repro: rodar o runner com `agent.command` apontando para o `stub-agent` com
   `STUB_USAGE_LIMIT="You've hit your limit · resets 3pm (America/Sao_Paulo)"` e conferir `usageResetAt` no
   `complete_stage`. Se houver um log real em `~/.agent-board-runner/logs/*.jsonl` com limite, passar as
   linhas por `readStreamLine` e conferir `kind`, `usageLimit` e `exitCode`.
2. Formato antigo corrigido nesta revisão: `readUsageLimit("Claude usage limit reached. Your limit will
   reset at 3pm (America/Santiago).", now, "UTC")` devolve a hora de 15h em Santiago, e
   `"You've hit your limit · resets 3:45pm"` continua igual. Teste unitário em `usageLimit.test.ts`.
3. Selo "Limite do Claude · volta às HH:MM" no board e frase longa no detalhe, claro e escuro, desktop e
   390 px. Repro do handoff: card com `activeRun: { phase: "waiting_runner", notBefore: <agora + 2 h>,
   waitsForUsageLimit: true }` e run `trigger: "usage_limit"`, `executor: "local"`, `runnerId: null`.
   Repetir com `notBefore` a 4 dias para ver o selo sem data (achado 🟡).
4. "Rodar agora" contra a API real: o selo some e o card passa a "Esperando runner". Duplo clique rápido
   agora manda um pedido só; um segundo clique depois da resposta não acha mais o botão.
5. "Rodar agora" por um membro que não disparou a run: a API responde 403 e o toast mostra o texto de
   `CARD_RUN_NOT_OWNED`.
6. "Cancelar espera" abre o diálogo de parar e deixa o card "Parado por <login>".
7. `startNow` grava `activeRun.notBefore` com chave de ponto. O Firestore fake grava a chave literal, então
   o efeito no documento só se prova no emulador (`pnpm stack:run pnpm test` ou teste de emulador).
8. Ponta a ponta com runner e API locais: nota na linha do tempo ("O limite de uso do Claude acabou…"),
   `usageLimitedUntil` em todos os runners da pessoa, `notBefore` da run nova e nenhuma notificação de
   retry.
9. Runs de outra pessoa no mesmo board não são adiadas pela trava (hoje provado só com Firestore fake).

## Correções aplicadas

| Arquivo | O que mudou |
|---------|-------------|
| `apps/runner/src/usage-limit.ts:11` | `CLOCK_RESET` aceita `reset`/`resets` com `at` opcional e começa em limite de palavra |
| `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/useStageRunDialogs.tsx:88-90` | `run_now` é ignorado enquanto `runNowMutation.isPending` |

Antes e depois do padrão do parser:

```ts
// antes
/resets\s+(?:(mon|tue|wed|thu|fri|sat|sun)\w*\s+)?(\d{1,2})…/i
// depois
/\bresets?\s+(?:at\s+)?(?:(mon|tue|wed|thu|fri|sat|sun)\w*\s+)?(\d{1,2})…/i
```

## Raio de impacto

- `packages/kanban-contract`: os valores novos de `RunEndReason`, `RunTrigger` e `RunnerExit` chegam a
  todos os apps. Os consumidores exaustivos (`report.ts`, `runner-finish.ts`, `discoveries.detail.failed`)
  foram ajustados, e o typecheck de api, app e runner passa. `CardActiveRun.waitsForUsageLimit` é
  opcional, então documento antigo lê como `false` no mapper.
- `packages/sdk`: só a action nova `runNow`. `RunDTO` e `CardDTO` herdam os tipos do contrato.
- Runner antigo com API nova: nunca manda `usage_limited`, e tudo segue como hoje. Runner novo com API
  antiga: o schema do `complete_stage` recusa `runnerExit: "usage_limited"`. Por isso a API sobe primeiro
  (pendência de deploy do handoff).

## Lacunas de teste

Vereditos sobre as lacunas do handoff:

- Índice do Firestore para os candidatos do `claimNext` com a trava: **continua aberta**. A consulta não
  mudou, mas não rodou no emulador.
- `startNow` com chave de ponto no `update` do card: **continua aberta** (item 7 da lista acima).
- Botão "Rodar agora" disparando `runNowMutation` pelo `useStageRunDialogs`: **continua aberta**, e agora
  inclui a trava de `isPending` desta revisão.

Lacunas novas:

- `usageLimit.test.ts` não tem caso para "Your limit will reset at 3pm (Zona)".
- Nenhum teste cobre `runWaitingStageNow` com `CARD_RUN_NOT_WAITING` depois de soltar a trava (o efeito
  colateral do 🟢 sobre `run-now.ts:47`).

## Decisões tomadas sem você

| Decisão | Regra | Produto |
|---------|-------|---------|
| Branch reutilizada sem renomear: quem nomeia no modo board é o board | `policy` | não |
| Parser aceita "will reset at" além de "resets" | `least_impact` | não |
| Trava de duplo clique no "Rodar agora" com `isPending` | `repo_pattern` (§2 do checklist) | não |
| Selo com só a hora mantido; recomendação: mostrar data e hora quando o reset passa de 24 h | `least_impact` | sim |
| Ordem `clearUsageHold` antes de `startNow` mantida | `least_impact` | não |
| "Rodar agora" visível para quem não disparou; a API recusa com texto próprio | `least_impact` | sim |
| Vaga do `wipLimit` ocupada durante a espera, como no retry local | `spec` (risco aceito no plano) | não |

## Gates

| Gate | Resultado |
|------|-----------|
| `pnpm turbo run typecheck` em app, api, runner, `@repo/kanban-contract`, `@repo/sdk`, `@repo/internationalization` | 6 de 6 tarefas ok |
| `pnpm check` | "Checked 1179 files. No fixes applied." |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passando |

A suíte de testes não rodou aqui (é do `/test`). O handoff mediu contrato 402, API 1794, runner 253, app
1080, SDK 16 e i18n 33 antes destas correções.

## Plano de commits

1. `fix(runner): read the reset time from the "will reset at" usage limit message`
   `apps/runner/src/usage-limit.ts`
2. `fix(app): ignore repeated run now clicks while the request is pending`
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/useStageRunDialogs.tsx`
3. `docs(features): usage-limit-pause review`
   `docs/features/usage-limit-pause/review/review.md`, `docs/features/usage-limit-pause/STATE.md`

## Commits realizados

- `02387881` fix(runner): read the reset time from the "will reset at" usage limit message
- `834bcb55` fix(app): ignore repeated run now clicks while the request is pending
- `docs(features): usage-limit-pause review`, com este arquivo e o `STATE.md`

Antes destes commits, a branch recebeu `origin/main` por merge (`e93caa54`), sem conflito. A execução veio do
board, que já conta como aprovação; os commits foram enviados para `origin/feat/usage-limit-pause`.
