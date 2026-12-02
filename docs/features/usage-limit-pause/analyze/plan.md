# Plano: etapa espera o limite da assinatura voltar em vez de falhar

- **Spec:** [`specs/features/usage-limit-pause.md`](../../../../specs/features/usage-limit-pause.md) (aprovada no board; o arquivo ainda diz `proposed`)
- **Fase do roadmap:** 3, Automação (gate G4: uma semana de backlog sem intervenção)
- **Branch:** `feat/usage-limit-pause` (criada pelo board)
- **Modo:** análise dentro de um ciclo; ninguém respondeu perguntas, as decisões estão na seção 12

---

## Etapa 1: análise

### 1. Contexto

O runner local roda `claude -p` com o login da assinatura da pessoa. Quando a janela de 5 horas ou o teto
semanal acaba, a sessão termina e o runner fecha a etapa como falha comum: `complete_stage` com
`outcome: "failed"` e `runnerExit: "exited"` (`apps/runner/src/run-job.ts:527-542`), que a API traduz para
`endReason: "agent"` (`packages/kanban-contract/src/runner.ts:106-113`). `agent` é repetível
(`packages/kanban-contract/src/run.ts:54-60`), então o board agenda novas tentativas em 30 s, 2 min e 5 min
(`run.ts:73-92`, aplicado em `apps/api/(shared)/repositories/run.repository.ts:537-540`). As três batem no
mesmo limite e o card termina `failed`. Num ciclo de madrugada a pessoa acorda com a fila parada.

**Objetivo:** reconhecer o fim por limite de uso, guardar a hora de reset, segurar a etapa até lá sem gastar
tentativa e rodar de novo sozinho depois do reset. Enquanto isso, os runners da mesma pessoa não pegam outras
etapas.

**Corte de MVP (da spec, sem mudança):**

1. O runner reconhece o fim de sessão por limite de uso e extrai a hora de reset quando a mensagem traz.
2. A run fecha com o motivo novo `usage_limited` e a hora de reset; não consome tentativa automática.
3. O board agenda a mesma etapa para depois do reset, com folga; sem hora na mensagem, espera 60 min e tenta
   uma vez.
4. Durante a espera, os runners da mesma credencial não pegam outra etapa dela.
5. O card mostra que está esperando o limite do Claude e a hora em que volta; a pessoa pode cancelar a espera
   ou disparar na hora.

**Fora de escopo:** mostrar o consumo da assinatura no board (`docs/board/DECISIONS.md`, custos fora);
trocar de credencial ou de modelo sozinho; notificação nova para "esperando o limite"; o executor de nuvem
(ele já tem `cloud_rate_limited`, `apps/api/(shared)/lib/orchestrator/cloud-executor.ts:69`); reagendar
descoberta (ela falha com o motivo novo, sem esperar).

**Apps impactados:** `packages/kanban-contract`, `packages/sdk` (só herda tipos do contrato),
`apps/api`, `apps/runner`, `apps/app`, `packages/internationalization`, `docs/board`.

### 1.1 Fontes, links e anexos

| Fonte | Lida? | O que trouxe |
|-------|-------|--------------|
| Spec `usage-limit-pause` | sim | problema, corte, recomendações das duas perguntas |
| https://code.claude.com/docs/en/errors (seção "You've hit your session limit") | sim | formatos atuais: `You've hit your session limit · resets 3:45pm`, `You've hit your weekly limit · resets Mon 12:00am`, `You've hit your Opus limit · resets 3:45pm`, `You've hit your Sonnet limit · resets 3:45pm`. A página não descreve como o modo `-p`/`stream-json` entrega a mensagem |
| https://claudeissues.com/issue/57096-... | **não** (fetch recusado pela sessão) | referência não lida; o formato `out of extra usage` entra no parser só pelo título do relato |
| https://www.datacamp.com/tutorial/claude-code-usage-limits | não | só contexto da janela de 5 h e do teto semanal, já dito na spec |

Formatos que o parser precisa reconhecer, com a origem de cada um:

| Formato | Origem | Hora de reset |
|---------|--------|---------------|
| `You've hit your session limit · resets 3:45pm` (também `weekly`, `Opus`, `Sonnet`) | doc oficial | hora local, às vezes com dia da semana (`Mon 12:00am`) |
| `You've hit your limit · resets 3pm (America/Sao_Paulo)` | relato citado na spec | hora com fuso entre parênteses |
| `Claude AI usage limit reached\|1752000000` | formato antigo do CLI | epoch em segundos depois do `\|` |
| `5-hour limit reached ∙ resets 3am` | formato intermediário do CLI | hora local |
| `... out of extra usage ...` | título do relato 57096 | geralmente sem hora |

Como o modo `-p` entrega isso no `stream-json` não está na doc. O que se observa nas versões do CLI: um
`assistant` sintético (`message.model: "<synthetic>"`, às vezes com `error: "rate_limit"`) com o texto acima e,
em seguida, o evento `result` com `is_error: true` e o mesmo texto em `result`. O parser lê os dois e não
depende de `subtype`. As fixtures dos testes são sintéticas; o `/develop` deve trocar uma delas por uma linha
real do log `~/.agent-board-runner/logs/<runId>.jsonl` se tiver uma à mão (pendência registrada, não bloqueia).

### 2. Dados (Firestore)

Nenhuma coleção nova. Campos novos:

| Coleção | Campo | Tipo | Default | Por quê |
|---------|-------|------|---------|---------|
| `run` | `usageResetAt` | `Timestamp \| null` | ausente = `null` | a hora de reset que o runner informou; vai junto do `close` (`...close` em `run.repository.ts:476-481`) |
| `run` | `trigger` aceita `usage_limit` | enum | - | marca a run agendada pela espera; é o que diz "já esperamos uma vez sem hora" |
| `card.activeRun` | `waitsForUsageLimit` | `boolean` | ausente = `false` | o card diz "esperando o limite" em vez de "nova tentativa"; vale também para cards adiados pela trava |
| `runner` | `usageLimitedUntil` | `Timestamp \| null` | ausente = `null` | a trava da credencial: até quando os runners da pessoa não pegam etapa |

Sem `userId` novo: a run já tem `triggeredBy.userId` e o runner já tem `userId`. Sem soft delete.

**Consultas:** nenhuma nova. A trava usa `runnerRepository.listByUser` (já existe,
`runner.repository.ts:149`) e o adiamento reaproveita a consulta de candidatos do `claimNext`
(`runner.repository.ts:342-349`: `executor == local`, `active == true`, `runnerId == null`,
`triggeredBy.userId == X`), que já tem índice. Nada passa pelo `BaseRepository` genérico.

**Dados existentes:** documentos sem os campos novos leem como `null`/`false` nos mappers. Run antiga com
`endReason` desconhecido já cai em `null` (`run.mapper.ts:191`, `card.mapper.ts:279`).

### 3. Contrato: `@repo/kanban-contract` e `@repo/sdk`

O SDK reexporta os tipos do contrato (`packages/sdk/src/types/board/run.ts:1-14`), então `CardActiveRunDTO`,
`CardLastRunDTO`, `RunDTO.trigger` e `RunDTO.endReason` ganham os valores novos sem edição. A única mudança
própria do SDK é a action `runNow`.

Contrato:

- `RUN_END_REASONS` ganha `usage_limited`; `RUN_TRIGGERS` ganha `usage_limit`; `RUNNER_EXITS` ganha
  `usage_limited`.
- `endReasonOfRunnerExit("usage_limited")` devolve `usage_limited`.
- `isRetryableFailure` não muda: `usage_limited` fica fora do conjunto repetível. A espera é outro caminho.
- `completeStageInputSchema` ganha `usageResetAt?: string` (ISO com fuso). Só tem efeito com
  `runnerExit: "usage_limited"`.
- `CardActiveRun` ganha `waitsForUsageLimit?: boolean`.
- Regras puras novas em `run.ts`: `usageLimitResumeAt` e `waitsForUsageLimit` (assinaturas na Etapa 2).

Quem quebra: os `Record<RunnerExit, ...>` em `apps/runner/src/report.ts:9` e
`apps/api/(shared)/lib/runner/runner-finish.ts:12`, e o `failed` das descobertas no dicionário
(`boards.ts`, bloco `discoveries.detail.failed`, indexado por `RunEndReason` em `DiscoveryNotices.tsx:30`).
O `typecheck` aponta os três.

### 4. API (`apps/api`)

#### 4.1 Rotas e guard

| Rota | Método | Guard | Papel | Muda? |
|------|--------|-------|-------|-------|
| `/agent/tools/complete_stage` e MCP `complete_stage` | POST | token da run | - | aceita `runnerExit: "usage_limited"` + `usageResetAt` |
| `/runner/claim` | POST | `requireRunnerToken` | - | com a trava ativa, adia os candidatos e não entrega nada |
| `/runner/runs/[runId]/finish` | POST | `requireRunnerToken` | - | aceita `exit: "usage_limited"` (nota nova na linha do tempo) |
| `/boards/[id]/cards/[slug]/run-now` | POST | `requireBoardApi("trigger")` | quem pode disparar | **nova**: começa já a run que está esperando |
| `/boards/[id]/cards/[slug]/stop` | POST | `requireBoardApi("trigger")` | - | não muda; é o "cancelar espera" |

O guard da rota nova resolve o papel efetivo como todas as rotas de board (`app/(guards)/board`). Além do
papel, o handler exige que quem pede seja quem disparou a run, porque a ação também solta a trava dos runners
dessa pessoa.

#### 4.2 Validação na borda

- `complete_stage`: o schema do contrato (`agentContract.ts:89-96`) ganha
  `usageResetAt: z.iso.datetime({ offset: true }).optional()` (zod 4, `packages/kanban-contract/package.json:17`).
- `run-now`: sem corpo. O slug vem da rota.

#### 4.3 Persistência

- `runRepository.finishOnCard`/`applyCompletion`: quando o plano traz `resumeAt`, a run nova nasce com
  `notBefore = resumeAt` e trigger `usage_limit`; `retries` fica como estava. O `activeRun` do card ganha
  `waitsForUsageLimit: true`.
- `runRepository.startNow(cardId, by, now, stageTimeoutMinutes)`: transação no card e na run.
- `runnerRepository.holdForUsage(userId, until, now)` e `clearUsageHold(userId, now)`.
- `runnerRepository.claimNext`: com `usageLimitedUntil > now`, adia os candidatos e devolve `null`.
- Mappers: `runner.mapper` lê `usageLimitedUntil`; `card.mapper` lê e grava `waitsForUsageLimit`;
  `run.mapper` não precisa ler `usageResetAt` (o dado fica no documento para histórico, sem DTO).

#### 4.4 Erros

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `CARD_NOT_FOUND` | 404 | já existe |
| `CARD_RUN_NOT_ACTIVE` | 409 | já existe; card sem run ativa |
| `CARD_RUN_NOT_WAITING` | 409 | **novo**; a run já foi pega por um runner ou não tem espera pela frente |
| `CARD_RUN_NOT_OWNED` | 403 | **novo**; quem pediu não é quem disparou a run |

Os dois novos entram em `apiErrors` (`packages/internationalization/translations/packages/shared/utils.ts`,
junto de `CARD_RUN_NOT_ACTIVE`, linha 125). O teste `apiErrorCodesTranslated.test.ts` cobra.

### 5. Front-end (`apps/app`)

- Sem rota nova. Muda o card no board e no detalhe, pelos componentes que já mostram a vez do card.
- `cardTurnStatus` (`(components)/cardTurnStatus.ts:41-63`) ganha o estado
  `{ kind: "usage_limit"; resumeAt: string }`, antes do `retry`, quando a run viva tem `notBefore` no futuro e
  `waitsForUsageLimit`.
- `CardTurnBadge` mostra "Limite do Claude · volta às {time}". `nextStepOf` mostra a frase longa com data e
  hora. `needsClock` continua valendo (a run tem `notBefore`).
- `CardRunControls`: com o estado `usage_limit`, o botão "Parar" vira "Cancelar espera" (mesmo comando
  `stop`) e aparece "Rodar agora" (comando novo `run_now`).
- `useBoardCardCrud`: `runNowMutation`, no molde do `stopMutation` (`(hooks)/useBoardCardCrud.tsx:180-191`).
- `useStageRunDialogs`: `run_now` chama a mutation direto, sem diálogo (não é destrutivo), e anuncia no
  `aria-live` como o `stop`.
- `cardRunReason`: card `failed` com `endReason: "usage_limited"` (a espera sem hora já aconteceu) mostra o
  motivo.
- Formatação da hora: `apps/app/shared/lib/formatDisplayDateTime.ts` ganha `formatDisplayTime` e
  `useFormatDisplayTime` (só `timeStyle: "short"`, no fuso de exibição). A frase longa usa o
  `useFormatDisplayDateTime` que já existe, porque o reset semanal pode cair em outro dia.
- Sem formulário, sem tabela, sem `queryKeys` novos (a mutation grava o card no cache com `storeCard`).

### 5.4 i18n (pt-br)

Árvore completa na Etapa 2, seção 10.6. Todo texto novo passa pelo dicionário; `aria-label` dos dois botões
incluídos.

### 6. Autorização e segurança

- **Papel efetivo:** `run-now` usa `requireBoardApi("trigger")`, o mesmo do `stop`. O handler ainda exige
  `run.triggeredBy.userId === profile.id` (`CARD_RUN_NOT_OWNED`), porque soltar a trava mexe nos runners de
  uma pessoa, e assinatura é de uso pessoal (`runner-claim.ts:26-31`).
- **Quem pode declarar o limite:** o `runnerExit` chega pelo token da run, o mesmo que o agente usa. Um agente
  levado por conteúdo de card poderia chamar `complete_stage` com `runnerExit: "usage_limited"` e uma hora
  distante. Contenção: a espera tem teto de 8 dias (`USAGE_LIMIT_MAX_WAIT_MS`), só alcança as runs da própria
  pessoa, aparece no card, e "Rodar agora" desfaz tudo. Distinguir runner de agente pede um segundo token, fora
  do corte. Fica em Riscos.
- **Segredos:** nada novo sai da API. A hora de reset não é segredo.
- **Conteúdo do card é dado:** o parser roda no runner sobre a saída do CLI, não sobre texto do card.

### 7. Testes (Vitest), do mais barato ao mais caro

| Teste | Nível | Arquivo | Prova |
|-------|-------|---------|-------|
| Parser do limite | unit puro (runner) | `apps/runner/__tests__/usageLimit.test.ts` (novo) | reconhece os cinco formatos da tabela 1.1; extrai epoch; resolve `3:45pm` para hoje ou amanhã conforme `now`; `Mon 12:00am` para a próxima segunda; respeita `(America/Sao_Paulo)`; texto sem limite devolve `null`; 429 de throttle (`Server is temporarily limiting requests`) e spend limit **não** contam; hora fora de `(now, now+8d]` vira `resetAt: null` |
| Leitura do stream | unit | `apps/runner/__tests__/turns.test.ts` | `result` com `is_error: true` e texto de limite traz `usageLimit`; `assistant` sintético também; `result` comum fica igual |
| Supervisor | unit com processo fake (já existe o molde) | `apps/runner/__tests__/supervisor.test.ts` | linha de limite no stdout termina com `exit: "usage_limited"` e `usageLimit.resetAt` |
| `runJob` | unit (molde existente) | `apps/runner/__tests__/runJob.test.ts` | com exit `usage_limited`, o `complete_stage` vai com `runnerExit: "usage_limited"` e `usageResetAt`, e o resumo tem o título de limite |
| Regras do contrato | unit puro | `packages/kanban-contract/__tests__/run.test.ts` e `runner.test.ts` | `usageLimitResumeAt`: reset futuro + 5 min, reset passado ou ausente = 60 min, teto de 8 dias; `waitsForUsageLimit`: espera com hora sempre, sem hora só se a run anterior não era `usage_limit`; `endReasonOfRunnerExit("usage_limited")`; `isRetryableFailure("failed", "usage_limited") === false` |
| Plano de conclusão | unit puro | `apps/api/__tests__/orchestratorDecide.test.ts` | `planCompletion` com `usage_limited`: mesma etapa, `queued`, `retries` igual, trigger `usage_limit`, `resumeAt`; rascunho de spec fica em `drafts`; segunda vez sem hora vira `failed`; ciclo parado não agenda (fica `waiting_input`, como o retry); `cycleItem` fica `null` enquanto espera |
| Conclusão no orquestrador | rota/orquestrador com repositórios fake | `apps/api/__tests__/orchestratorRetry.test.ts` | `completeRun` com `usage_limited` grava a run nova com `notBefore`, escreve a nota de espera na linha do tempo e não emite `stage_failed` nem `retry_scheduled` |
| Notificações | unit | `apps/api/__tests__/boardNotifications.test.ts` | `stageResultType` devolve `null` quando a etapa ficou esperando o limite |
| Trava no claim | transação com Firestore fake | `apps/api/__tests__/runnerClaimTransaction.test.ts` | runner com `usageLimitedUntil` futuro não recebe trabalho; candidatos com `notBefore` anterior ganham `notBefore = trava` e prazo deslocado pela mesma diferença; o card ganha `waitsForUsageLimit`; candidato já adiado não é regravado; trava vencida entrega normalmente |
| Helper de adiamento | unit puro | `apps/api/__tests__/runnerClaim.test.ts` | `deferForUsageHold` desloca `notBefore` e `deadlineAt`; devolve `null` quando a run já espera até depois da trava |
| `complete_stage` | rota com `vi.mock` | `apps/api/__tests__/agentToolsRoutes.test.ts` | `runnerExit: "usage_limited"` chama `holdForUsage` e `completeRun` com `endReason: "usage_limited"` e `usageResetAt`; `usageResetAt` inválido = 400 `VALIDATION_FAILED` |
| `run-now` | rota com `vi.mock` do repositório e do guard | `apps/api/__tests__/cardRunsRoutes.test.ts` | 200 com o card sem `notBefore`; 409 `CARD_RUN_NOT_ACTIVE`; 409 `CARD_RUN_NOT_WAITING` (run já pega, ou sem espera); 403 `CARD_RUN_NOT_OWNED`; solta a trava antes de mexer na run |
| Finish do runner | unit | `apps/api/__tests__/runnerRoutes.test.ts` | `exit: "usage_limited"` aceito, nota "Encerrada no limite de uso do Claude." |
| Badge e próximo passo | componente/unit | `apps/app/__tests__/cardNextStep.test.tsx`, `cardRunActions.test.tsx` | estado `usage_limit` mostra a hora; botões "Cancelar espera" e "Rodar agora" com `aria-label`; card de retry comum continua "Nova tentativa em X" |
| Hook | hook com SDK mockado | `apps/app/__tests__/useBoardCardCrud.test.tsx` | `runNowMutation` grava o card no cache e mostra o erro por `apiErrors` |

Nenhum teste novo no emulador. A transação do `claimNext` já tem teste com Firestore fake
(`runnerClaimTransaction.test.ts`), e o adiamento não depende de índice novo: usa a mesma consulta.

### 8. O que o `/test` vai percorrer

Não dá para gastar a assinatura de verdade, então o estado vem de dados semeados no emulador:

1. **Card esperando o limite:** com `pnpm emulators` + `pnpm seed`, gravar num card de uma etapa
   `activeRun: { phase: "waiting_runner", notBefore: <agora + 2 h>, waitsForUsageLimit: true }` e a run
   correspondente com `trigger: "usage_limit"`, `executor: "local"`, `runnerId: null`. Conferir o selo
   "Limite do Claude · volta às HH:MM" no board e a frase longa no detalhe.
2. **Rodar agora:** clicar, conferir que o selo some e o card passa a "Esperando runner".
3. **Cancelar espera:** clicar, confirmar no diálogo de parar, conferir o card parado com "Parado por <login>".
4. **Falha final:** card `failed` com `lastRun.endReason: "usage_limited"` mostra o motivo novo.
5. **Card de retry comum** (`waitsForUsageLimit` ausente) continua "Nova tentativa em X min".

Tema claro e escuro, desktop e mobile (390 px) no board e no detalhe do card. O fluxo do runner (parser →
`complete_stage` → espera) fica provado pelos testes unitários; o `/test` pode, além disso, rodar o runner
contra a API local com um `agent.command` falso que imprime a linha de limite (o `runJob.test.ts` já usa esse
recurso) se quiser ver a ponta a ponta.

### 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **O runner reconhece o limite de uso da assinatura**
  Quando a sessão `claude -p` termina com uma mensagem de limite (`You've hit your session limit · resets 3:45pm`, `weekly`, `Opus`, `Sonnet`, `You've hit your limit · resets 3pm (America/Sao_Paulo)`, `Claude AI usage limit reached|<epoch>`, `5-hour limit reached ∙ resets 3am`, `out of extra usage`), no `result` com `is_error: true` ou no `assistant` sintético, o runner fecha a etapa com `runnerExit: "usage_limited"`. Texto que não bate com nenhum formato segue o caminho de hoje (`exited`, motivo `agent`, com as tentativas automáticas). Throttle temporário (`Server is temporarily limiting requests`) e spend limit de API key não contam como limite da assinatura.

- [ ] **A hora de reset é extraída quando existe**
  Epoch depois do `|` vira o instante exato. Hora sem data (`3:45pm`, `3pm`, `15:00`) é a próxima ocorrência depois de agora, no fuso entre parênteses ou, sem ele, no fuso da máquina do runner. Dia da semana (`Mon 12:00am`) é a próxima ocorrência desse dia. Hora que cai fora de `(agora, agora + 8 dias]` é descartada e o runner manda `usageResetAt` vazio.

- [ ] **A run fecha com `usage_limited` e não gasta tentativa**
  A run termina com `status: finished`, `outcome: failed`, `endReason: usage_limited` e `usageResetAt` no documento. O card volta para `queued` na mesma etapa, com `retries` igual ao de antes, e a run nova tem trigger `usage_limit`. O contador "Tentativa N de M" não aparece por causa dessa espera.

- [ ] **A etapa volta sozinha depois do reset**
  Com hora de reset, a run nova tem `notBefore` = reset + 5 minutos e o runner só a pega depois disso; o prazo da etapa conta a partir do `notBefore`. Sem hora (ou com hora já passada), a espera é de 60 minutos. Se a run que veio dessa espera bater no limite de novo e a mensagem continuar sem hora, o card fica `failed` com o motivo `usage_limited`, sem as três tentativas automáticas. Com hora, a espera se repete (o teto semanal pode levar dias).

- [ ] **Os runners da mesma pessoa não pegam outra etapa durante a espera**
  Ao registrar o limite, a API grava `usageLimitedUntil` em todos os runners de quem disparou a run. Enquanto a trava vale, o `claim` desses runners não entrega trabalho e adia as runs locais dessa pessoa que estavam esperando runner: `notBefore` vai para o fim da trava, o prazo anda a mesma diferença e o card passa a mostrar a espera do limite. Essas runs não terminam como `no_runner` nem como `timeout` por causa da espera. Runs de outras pessoas no mesmo board não mudam.

- [ ] **O card mostra a espera com a hora**
  No board, o selo diz "Limite do Claude · volta às HH:MM" (hora no fuso de exibição). No detalhe, o "O que acontece agora" diz que o limite acabou, quando a etapa roda de novo (data e hora) e que isso não conta como tentativa. Card em nova tentativa comum continua com "Nova tentativa em X". Sem runner online, a frase avisa para iniciar um, como já faz no retry.

- [ ] **Cancelar a espera**
  Com o card esperando o limite, o botão "Parar" aparece como "Cancelar espera" e abre o mesmo diálogo de confirmação. Confirmado, a run fecha como `stopped`, o card fica parado na coluna com quem parou, e um card de ciclo sai do ciclo como `stopped`, como qualquer parada. A trava dos runners continua (o limite é real).

- [ ] **Rodar agora**
  Com o card esperando, "Rodar agora" solta a trava dos runners da pessoa, tira o `notBefore` da run e recalcula o prazo a partir de agora. O card passa a "Esperando runner" e o runner pega na próxima consulta. A API responde `CARD_RUN_NOT_WAITING` (409) se um runner já pegou a run ou se ela não tem espera, `CARD_RUN_NOT_ACTIVE` (409) sem run ativa e `CARD_RUN_NOT_OWNED` (403) se quem pede não disparou a run; a tela mostra o texto de `apiErrors`. Dois cliques seguidos: o segundo recebe `CARD_RUN_NOT_WAITING` e o card fica certo.

- [ ] **Ciclo segue depois do reset**
  Um card de ciclo que bate no limite continua no ciclo (o item não fecha) e roda a etapa depois do reset, na mesma noite, sem a pessoa agir. Se o ciclo foi parado antes de o limite chegar, nada novo começa: o card fica esperando você, como no retry de hoje. Uma falha final por limite sem hora conta como `failed` para o `onFailure` do ciclo.

- [ ] **Linha do tempo e notificações**
  A linha do tempo ganha uma nota do board dizendo que o limite de uso acabou e em quanto tempo a etapa volta, sem contar como tentativa; o relatório do runner tem título próprio ("parou no limite de uso do Claude"). Nenhuma notificação de falha ou de nova tentativa sai por causa da espera.

- [ ] **Descoberta que bate no limite**
  Uma descoberta não é reagendada: ela falha com o motivo novo e a tela mostra o texto de `usage_limited`. A trava dos runners vale do mesmo jeito.

- [ ] **Compatibilidade**
  Documentos antigos sem os campos novos continuam lendo como antes. Runner antigo nunca manda `usage_limited` e segue como hoje. A API tem de subir antes da instalação do runner novo; runner novo contra API antiga tem o `complete_stage` recusado e a run fecha como `runner_lost`.

---

## Etapa 2: blueprint técnico

### 10.1 Contrato (`packages/kanban-contract`)

`src/run.ts`:

```ts
export const RUN_END_REASONS = [
    // ...os de hoje
    "runner_lost",
    "usage_limited",
] as const;

export const RUN_TRIGGERS = [
    // ...os de hoje
    "discovery",
    "usage_limit",
] as const;

const USAGE_LIMIT_MARGIN_MS = 5 * 60_000;
const USAGE_LIMIT_FALLBACK_WAIT_MS = 60 * 60_000;
/** The weekly allowance resets within a week; anything further is not a reset time. */
export const USAGE_LIMIT_MAX_WAIT_MS = 8 * 24 * 60 * 60_000;

/** A reset time still ahead of `now`; a past or unparsable one counts as unknown. */
function futureReset(resetAt: string | null, now: Date): number | null {
    const at = resetAt === null ? Number.NaN : Date.parse(resetAt);
    return Number.isFinite(at) && at > now.getTime() ? at : null;
}

/** When a stage stopped by the subscription's usage limit runs again. */
export function usageLimitResumeAt(resetAt: string | null, now: Date): Date {
    const reset = futureReset(resetAt, now);
    const wait =
        reset === null
            ? USAGE_LIMIT_FALLBACK_WAIT_MS
            : Math.min(reset - now.getTime() + USAGE_LIMIT_MARGIN_MS, USAGE_LIMIT_MAX_WAIT_MS);
    return new Date(now.getTime() + wait);
}

/**
 * Without a reset time the board waits once; a run that came from that wait and hit the limit
 * again, still without a time, fails like any other stage instead of looping.
 */
export function waitsForUsageLimit(input: {
    resetAt: string | null;
    now: Date;
    previousTrigger: RunTrigger | undefined;
}): boolean {
    return (
        futureReset(input.resetAt, input.now) !== null ||
        input.previousTrigger !== "usage_limit"
    );
}

export type CardActiveRun = {
    // ...campos de hoje
    /** The wait is the subscription's usage limit, not a retry. */
    waitsForUsageLimit?: boolean;
};
```

`src/runner.ts`:

```ts
export const RUNNER_EXITS = [
    // ...os de hoje
    "rejected",
    "usage_limited",
] as const;

export function endReasonOfRunnerExit(runnerExit: RunnerExit | undefined): RunEndReason {
    if (runnerExit === "turn_limit" || runnerExit === "usage_limited") {
        return runnerExit;
    }
    return runnerExit === "rejected" ? "runner_outdated" : "agent";
}
```

`src/agentContract.ts` (`completeStageInputSchema`):

```ts
    runnerExit: z.enum(RUNNER_EXITS).optional(),
    /** Sent with `runnerExit: "usage_limited"` when the CLI said when the allowance comes back. */
    usageResetAt: z.iso.datetime({ offset: true }).optional(),
```

### 10.2 SDK (`packages/sdk`)

`src/actions/boardCard/action.ts`, ao lado de `stop` (linha ~228):

```ts
    async runNow(boardId: string, slug: string): Promise<CardDTO> {
        const { data } = await this.client.request<Response<CardDTO>>({
            url: `${cardPath(boardId, slug)}/run-now`,
            method: "POST",
        });
        return data.data;
    }
```

Tipos: nenhum arquivo muda; `CardActiveRunDTO = CardActiveRun` já carrega o campo novo.

### 10.3 API (`apps/api`)

**Rota nova** `app/(routes)/boards/[id]/cards/[slug]/run-now/route.ts`, no molde do `stop/route.ts`:

```ts
export const POST = requireBoardApi<CardRouteParams>("trigger", async (_req, ctx) => {
    const result = await runWaitingStageNow({
        board: ctx.board,
        slug: ctx.params.slug,
        by: { userId: ctx.profile.id, login: ctx.member.login },
    });
    if (!result.ok) {
        return Response.json({ error: { code: result.code } }, { status: result.status });
    }
    return Response.json({ data: await presentCard(result.card) });
});
```

Resposta de exemplo (200): `{ "data": { "id": "...", "activeRunId": "r2", "activeRun": { "id": "r2", "phase": "waiting_runner", "notBefore": null, "waitsForUsageLimit": false, ... }, ... } }`.
Erro de exemplo (409): `{ "error": { "code": "CARD_RUN_NOT_WAITING" } }`.

**Orquestrador** `lib/orchestrator/orchestrator.ts`:

```ts
export async function completeRun(input: {
    // ...
    /** The reset time the runner read from the CLI, with `endReason: "usage_limited"`. */
    usageResetAt?: string | null;
}) {
    // finishOnCard: close ganha `usageResetAt: input.usageResetAt ? new Date(...) : null`
    // plan: planCompletion({ ..., usageResetAt: input.usageResetAt ?? null })
    if (result.next?.trigger === "usage_limit") {
        await appendBoardUpdate(cardRef, usageLimitWaitText({
            known: input.usageResetAt != null,
            waitMs: result.nextNotBefore ? result.nextNotBefore.getTime() - now.getTime() : 0,
        }));
    }
    // o resto igual
}

/** Starts now a run that waits for its time: the usage limit's or a retry's. */
export async function runWaitingStageNow(input: { board: Board; slug: string; by: RunPerson; now?: Date }): Promise<StopResult> {
    const now = input.now ?? new Date();
    const card = await cardRepository.findBySlug(input.board.id, input.slug);
    // CARD_NOT_FOUND / CARD_RUN_NOT_ACTIVE
    const run = await runRepository.findById(card.activeRunId);
    // CARD_RUN_NOT_OWNED quando run.triggeredBy.userId !== input.by.userId
    await runnerRepository.clearUsageHold(input.by.userId, now);   // antes do startNow: o claim não pode adiar de novo
    const started = await runRepository.startNow({
        cardId: card.id,
        by: input.by,
        now,
        stageTimeoutMinutes: effectiveConfig(input.board).limits.stageTimeoutMinutes,
    });
    if (!started.ok) return started;
    if (started.queued) await pumpBoard(input.board, now);
    // relê e devolve o card
}
```

A ordem importa: conferir o dono antes de soltar a trava, senão qualquer membro soltaria a trava de outra
pessoa. O `startNow` confere dono e espera de novo dentro da transação.

**Decisão de conclusão** `lib/orchestrator/decide.ts`:

```ts
export type CompletionPlan = {
    card: { /* igual */ };
    next: {
        stage: StageConfig;
        trigger: "transition" | "pr_comment" | "retry" | "usage_limit";
        command?: string;
    } | null;
    /** When the next run may start, for a wait the plan decides itself. */
    resumeAt?: Date | null;
    cycleItem: CycleItemResult | null;
};

export function planCompletion(input: {
    card: ...;
    run: Pick<RunRecord, "stageKey"> & Partial<Pick<RunRecord, "command" | "trigger">>;
    outcome: StageOutcome;
    endReason: RunEndReason;
    usageResetAt?: string | null;
    // ...
}): CompletionPlan {
    const cycleStartsRuns = cycle === null || cycle.status === "running";
    // depois do teste de etapa desconhecida, antes do caminho do rascunho e do resolveTransition:
    if (
        cycleStartsRuns &&
        input.outcome === "failed" &&
        input.endReason === "usage_limited" &&
        waitsForUsageLimit({ resetAt: input.usageResetAt ?? null, now: input.now, previousTrigger: run.trigger })
    ) {
        return planUsageLimitWait(input, cycle);
    }
    // o resto igual: usage_limited sem espera cai em resolveTransition com retryable=false → failed
}

/** The same stage again after the reset; the retry count stays, a spec draft stays in Drafts. */
function planUsageLimitWait(input, cycle): CompletionPlan {
    const stage = stageRunnersOf... // findStageConfig(config, run.stageKey)
    return withCycleItem({
        card: {
            lane: run.stageKey === SPEC_STAGE_KEY ? "drafts" : "stage",
            stageKey: run.stageKey,
            state: "queued",
            reworkLoops: card.reworkLoops,
            retries: card.retries,
        },
        next: run.command === undefined || run.command === stage.command
            ? { stage, trigger: "usage_limit" }
            : { stage, trigger: "usage_limit", command: run.command },
        resumeAt: usageLimitResumeAt(input.usageResetAt ?? null, input.now),
    }, cycle, false);
}
```

`promotedPhase` não muda. `newRunFor` não muda (o trigger chega pelo `next.trigger`).

**Repositório de runs** `repositories/run.repository.ts`:

```ts
// applyCompletion
const nextNotBefore =
    next?.trigger === "retry"
        ? new Date(now.getTime() + retryBackoffMs(position.retries))
        : (planned.resumeAt ?? null);
// ...
activeRun: nextRunId === null
    ? null
    : activeRunDocument(queuedRun(nextRunId, nextNotBefore, next?.trigger === "usage_limit")),

const queuedRun = (id: string, notBefore: Date | null, waitsForUsageLimit = false): CardActiveRun => ({
    /* igual */, waitsForUsageLimit,
});

const promotedRun = (run: RunRecord): CardActiveRun => ({
    /* igual */, waitsForUsageLimit: run.trigger === "usage_limit",
});

/** A person starting now a run that waits for its time; only before a runner took it. */
async startNow(input: { cardId: string; by: RunPerson; now: Date; stageTimeoutMinutes: number }):
    Promise<OrchestratorRefusal | { ok: true; queued: boolean }> {
    // transação: card vivo → activeRunId → run ativa
    // run.triggeredBy.userId !== by.userId → CARD_RUN_NOT_OWNED 403
    // run.runnerId !== null || !(notBefore > now) → CARD_RUN_NOT_WAITING 409
    // run: notBefore = null; se status running, deadlineAt = now + timeout
    // card.activeRun: notBefore = null, waitsForUsageLimit = false
}
```

**Repositório de runners** `repositories/runner.repository.ts`:

```ts
/** Every runner of the person waits for the subscription to come back; a later hold wins. */
async holdForUsage(userId: string, until: Date, now: Date): Promise<void> {
    const runners = await this.listByUser(userId);
    await Promise.all(
        runners
            .filter((runner) => runner.usageLimitedUntil === null || Date.parse(runner.usageLimitedUntil) < until.getTime())
            .map((runner) => this.db.collection(this.table).doc(runner.id).update({ usageLimitedUntil: until, updatedAt: now }))
    );
}

async clearUsageHold(userId: string, now: Date): Promise<void> {
    // mesma leitura; grava null só nos que têm trava
}

// claimNext, depois do isBusy e da leitura dos candidatos:
const hold = activeUsageHold(stored, now);          // Date | null
if (hold !== null) {
    const deferred = candidates.flatMap((run) => {
        const shift = deferForUsageHold(run, hold);
        return shift === null ? [] : [{ run, shift }];
    });
    const cardRefs = await Promise.all(deferred.map(({ run }) => this.cardOfRun(transaction, run)));  // leituras antes das escritas
    deferred.forEach(({ run, shift }, index) => {
        transaction.update(this.runRef(run.id), { notBefore: shift.notBefore, deadlineAt: shift.deadlineAt, updatedAt: now });
        const cardRef = cardRefs[index];
        if (cardRef) {
            transaction.update(cardRef, {
                activeRun: activeRunDocument({
                    id: run.id, phase: "waiting_runner", runnerName: null, claimedAt: null,
                    startedAt: run.startedAt, notBefore: shift.notBefore.toISOString(), waitsForUsageLimit: true,
                }),
                updatedAt: now,
            });
            bumpBoardInTransaction(transaction, this.db, run.boardId, { now });
        }
    });
    touchInTransaction(transaction, runnerRef, { stored, now, extra: reported });
    return null;
}
```

`lib/runner/runner-claim.ts`:

```ts
/** The hold still in force on this runner, if any. */
export function activeUsageHold(runner: Pick<RunnerRecord, "usageLimitedUntil">, now: Date): Date | null

/**
 * A run that would start before the hold ends starts when it ends instead, and keeps its whole
 * stage time: the deadline moves by the same amount.
 */
export function deferForUsageHold(
    run: Pick<RunRecord, "startedAt" | "notBefore" | "deadlineAt">,
    hold: Date
): { notBefore: Date; deadlineAt: Date } | null
```

`waitsUntil` (`runner-claim.ts:20-24`) passa a ser exportado ou reaproveitado dentro de `deferForUsageHold`.
`findUnclaimed` e `pickClaimable` não mudam: os dois já contam a partir do `notBefore`.

**Ferramentas do agente** `lib/agent-contract/agent-tools.ts` (`completeStage`, linha 64) e
`discovery-tools.ts` (linha ~113):

```ts
const endReason = endReasonOfRunnerExit(event.input.runnerExit);
const usageResetAt = endReason === "usage_limited" ? (event.input.usageResetAt ?? null) : null;
if (endReason === "usage_limited") {
    await runnerRepository.holdForUsage(
        ctx.run.triggeredBy.userId,
        usageLimitResumeAt(usageResetAt, ctx.now),
        ctx.now
    );
}
const result = await completeRun({ ..., endReason, usageResetAt });
```

A trava é gravada antes do `completeRun` porque o `pumpBoard` que ele chama já promove runs, e a próxima
consulta do runner precisa encontrar a trava.

**Linha do tempo** `lib/orchestrator/retry-events.ts`:

```ts
export const usageLimitWaitText = (input: { known: boolean; waitMs: number }): string =>
    input.known
        ? `O limite de uso do Claude acabou. A etapa roda de novo sozinha ${waitText(input.waitMs)}, depois do reset, sem contar como tentativa.`
        : `O limite de uso do Claude acabou e a mensagem não disse quando volta. O board tenta a etapa de novo ${waitText(input.waitMs)}, uma vez, sem contar como tentativa.`;
```

`waitText` ganha horas ("em 4 h 12 min") acima de 60 min. O texto fica na API como os outros desse arquivo:
é nota gravada no card, no mesmo padrão de `stageRetryText`.

**Notificações** `lib/board-notifications.ts`:

```ts
export function stageResultType(input: { outcome; retried; waitingUsageLimit?: boolean; cardState }) {
    if (input.waitingUsageLimit) return null;
    // igual
}
// notifyStageResult passa waitingUsageLimit: input.result.next?.trigger === "usage_limit"
```

**Finish do runner** `lib/runner/runner-finish.ts`: `EXIT_NOTE.usage_limited = "Encerrada no limite de uso do Claude."`.

**Mappers:** `runner.mapper.ts` (`usageLimitedUntil: instantOrNull(record.usageLimitedUntil)` e no
`RunnerRecord`); `card.mapper.ts` `toActiveRun` lê `waitsForUsageLimit: run.waitsForUsageLimit === true`
(`activeRunDocument` já espalha o objeto). Fixtures de teste que montam `RunnerRecord`
(`__tests__/runnerFixtures.ts`) ganham `usageLimitedUntil: null`.

**Tabela de erros:**

| `error.code` | Status | Rota |
|--------------|--------|------|
| `CARD_NOT_FOUND` | 404 | run-now |
| `CARD_RUN_NOT_ACTIVE` | 409 | run-now |
| `CARD_RUN_NOT_WAITING` | 409 | run-now |
| `CARD_RUN_NOT_OWNED` | 403 | run-now |
| `VALIDATION_FAILED` (já existe, `agent-tools.ts:170-173`) | 400 | complete_stage com `usageResetAt` inválido |

### 10.4 Runner (`apps/runner`)

**Arquivo novo** `src/usage-limit.ts` (puro, sem I/O):

```ts
export type UsageLimit = { resetAt: string | null };

const LIMIT_TEXT = [
    /usage limit reached/i,
    /hit your (?:session |weekly |opus |sonnet )?limit/i,
    /\blimit reached\s*[∙·]\s*resets/i,
    /out of extra usage/i,
];
const EPOCH_RESET = /usage limit reached\|(\d{10,13})/i;
const CLOCK_RESET = /resets\s+(?:(mon|tue|wed|thu|fri|sat|sun)\w*\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s*\(([^)]+)\))?/i;

/** The usage limit the text reports, with its reset time when the text says it; `null` otherwise. */
export function readUsageLimit(text: string, now: Date, localTimeZone?: string): UsageLimit | null

/** The instant of a wall-clock time in an IANA zone, through `Intl` (no date library in the runner). */
function zonedInstant(parts: {...}, timeZone: string): Date
```

Regras: texto sem nenhum `LIMIT_TEXT` → `null`. Epoch de 10 dígitos é segundos, de 13 é milissegundos. Hora
sem `am/pm` é 24 h. Fuso inválido nos parênteses cai no fuso local. Resultado fora de
`(now, now + USAGE_LIMIT_MAX_WAIT_MS]` vira `resetAt: null`.

**`src/turns.ts`:**

```ts
export type StreamEvent =
    | ...
    | { kind: "assistant"; messageId: string | null; tools: string[]; usageLimit: UsageLimit | null }
    | { kind: "result"; costUsd: number | null; maxTurnsReached: boolean; usageLimit: UsageLimit | null }
    | ...;
// result: usageLimit = record.is_error === true && typeof record.result === "string" ? readUsageLimit(record.result, new Date()) : null
// assistant: só quando message.model === "<synthetic>" ou record.error === "rate_limit"; lê o texto dos blocos `text`
```

`readStreamLine` recebe `now` opcional para os testes.

**`src/supervisor.ts`:** `SupervisorResult` ganha `usageLimit: UsageLimit | null`. No `lines.on("line")`,
guarda o último `usageLimit` de `assistant` e o do `result`; no `result` com limite, `reason ??= "usage_limited"`
(mesmo padrão de `maxTurnsReached`, linha 116-118). Sem `stop()`: a sessão já está terminando.

**`src/run-job.ts`:** `SessionOutcome` ganha `usageResetAt: string | null`; `runSession` copia de
`result.usageLimit`. O `complete_stage` (linha 528-541) manda `usageResetAt` quando existe. O `failureSummary`
recebe o detalhe "O limite volta em <data/hora local>" ou "A mensagem não disse quando o limite volta".

**`src/report.ts`:** `REASON.usage_limited = "A assinatura do Claude chegou ao limite de uso e a sessão parou."`;
o título do resumo passa a ser `### <comando> — parou no limite de uso do Claude` quando `exit` é
`usage_limited` (o resto do molde do contrato fica igual). `runnerClosesStage("usage_limited")` continua
`true`.

**`src/activity.ts`:** a linha do `result` diz "limite de uso do Claude atingido" quando o texto bate, para o
terminal do runner explicar a parada.

Nada muda na consulta do runner (`poll.ts`): quem segura é a API.

### 10.5 App (`apps/app`)

Arquivos tocados (todos em `app/[locale]/(authenticated)/(common)/(pages)/boards/` salvo indicação):

```
(components)/cardTurnStatus.ts      + kind "usage_limit"
(components)/CardTurnBadge.tsx      + selo com a hora
(components)/nextStepOf.ts          + frase longa (com e sem runner online)
(components)/CardRunControls.tsx    + "Rodar agora", rótulo "Cancelar espera"
(components)/cardRunReason.ts       + motivo usage_limited
(components)/useStageRunDialogs.tsx + comando run_now
(components)/DiscoveryNotices.tsx   (só pega a chave nova do dicionário)
(hooks)/useBoardCardCrud.tsx        + runNowMutation
apps/app/shared/lib/formatDisplayDateTime.ts  + formatDisplayTime / useFormatDisplayTime
```

```ts
// cardTurnStatus.ts
export type CardTurnStatus =
    | ...
    | { kind: "usage_limit"; resumeAt: string }
    | { kind: "retry"; inMs: number }
    | ...;

if (turn === "waiting_runner") {
    const notBefore = run?.notBefore ? Date.parse(run.notBefore) : null;
    if (notBefore !== null && notBefore > now && run?.waitsForUsageLimit) {
        return { kind: "usage_limit", resumeAt: run.notBefore as string };
    }
    // igual
}
```

```tsx
// CardRunControls.tsx
export type CardRunCommand = "rerun" | "approve" | "stop" | "run_now";
const waitingUsage = cardTurnStatus(card, now).kind === "usage_limit";
// actions.stop && waitingUsage → rótulo actionsCopy.cancelWait / cancelWaitAria
// actions.stop && waitingUsage → botão extra { command: "run_now", label: actionsCopy.runNow, aria: actionsCopy.runNowAria, variant: "default" }
```

O `CardRunControls` já renderiza o `CardTurnBadge`, que usa `useNow`. Para não ter dois relógios, o estado
pode vir de uma chamada única de `cardTurnStatus` com o `now` do `useNow(needsClock(card) ? ... : null)`
subido para o `CardRunControls`, ou de um teste mais simples que não depende do relógio:
`card.activeRun?.waitsForUsageLimit === true && card.activeRun.notBefore !== null`. O plano recomenda a
segunda forma (o botão aparece enquanto a espera existe; se o tempo passou, a API responde
`CARD_RUN_NOT_WAITING` e o card se atualiza).

```ts
// useStageRunDialogs.tsx
if (command === "run_now") {
    runNowMutation.mutate(card, {
        onSuccess: () => onAnnounce?.(fillMessage(cardCopy.startedNow, { title: card.title })),
    });
    return;
}
```

```ts
// useBoardCardCrud.tsx
const runNowMutation = useMutation({
    mutationFn: (card: CardDTO) => apiClient.boardCard.runNow(boardId, card.slug),
    onSuccess: async (card) => { storeCard(card); await refreshEvents(card); },
    onError: async (error) => { showError(error); await queryClient.invalidateQueries({ queryKey: cardsKey }); },
});
```

Nenhum `"use client"` novo: os arquivos tocados já são client.

### 10.6 i18n (pt-br)

`packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
board.card.runActions: {
    // ...
    runNow: "Rodar agora",
    runNowAria: "Rodar agora: {title}",
    cancelWait: "Cancelar espera",
    cancelWaitAria: "Cancelar espera: {title}",
},
board.card.turn: {
    // ...
    usageLimit: "Limite do Claude · volta às {time}",
},
board.card.runReason: {
    // ...
    usageLimited: "O limite de uso do Claude não voltou depois da espera. Rode de novo quando ele voltar.",
},
board.card.startedNow: "{title} vai rodar agora.",
cardDetail.nextStep: {
    // ...
    usageLimit: "O limite de uso do Claude acabou. {column} roda de novo sozinha em {when}, e isso não conta como tentativa. Se o limite já voltou, use Rodar agora.",
    usageLimitOffline: "O limite de uso do Claude acabou. {column} roda de novo em {when}, mas nenhum runner seu está online. Inicie um no terminal:",
},
discoveries.detail.failed: {
    // ...
    usage_limited: "A assinatura do Claude chegou ao limite de uso. Comece a descoberta de novo depois que ele voltar.",
},
```

`packages/internationalization/translations/packages/shared/utils.ts` (`apiErrors`):

```ts
CARD_RUN_NOT_WAITING: "Esta etapa já começou ou não está esperando a hora dela.",
CARD_RUN_NOT_OWNED: "Só quem disparou a etapa pode rodar agora, porque ela usa a assinatura dessa pessoa.",
```

`board.card.startedNow` fica ao lado de `board.card.stopped` (usado em `useStageRunDialogs.tsx:123`); o
`/develop` confere o caminho exato com a skill `i18n-sync`.

### 10.7 Documentação

- `docs/board/CONTRACT.md`: linha do `complete_stage` (83) cita `runnerExit: "usage_limited"` e
  `usageResetAt`; a seção de runner (perto da 223) descreve a trava e o adiamento.
- `docs/board/ARCHITECTURE.md`: lista de motivos do fim (104) com `usage_limited`, lista de disparos com
  `usage_limit`, e o parágrafo de novas tentativas (54) com a espera do limite, que não conta tentativa.

### 10.8 Ordem de implementação e de commit

1. `feat(kanban-contract)`: motivos, disparo, saída do runner, `usageResetAt`, `waitsForUsageLimit`,
   `usageLimitResumeAt`, testes do contrato.
2. `feat(sdk)`: `runNow`.
3. `feat(api)`: plano de conclusão + `applyCompletion` + `completeRun` + ferramentas do agente + nota na linha
   do tempo + notificação (com testes de decisão e de orquestrador).
4. `feat(api)`: trava dos runners (`holdForUsage`, adiamento no `claimNext`, mapper, testes de transação).
5. `feat(api)`: rota `run-now` + `startNow` + `clearUsageHold` (com teste de rota).
6. `feat(runner)`: `usage-limit.ts`, `turns.ts`, `supervisor.ts`, `run-job.ts`, `report.ts`, `activity.ts`
   (com testes).
7. `feat(app)`: status, selo, próximo passo, botões, hook, formatador de hora (com testes).
8. `feat(internationalization)`: chaves e `apiErrors`.
9. `docs(board)`: CONTRACT e ARCHITECTURE.
10. `docs(features)`: `usage-limit-pause`.

### 10.9 Env e configuração

Nenhuma variável nova. Nenhum índice novo no Firestore. As constantes (5 min de folga, 60 min sem hora,
8 dias de teto) ficam no contrato, sem chave no `board.yml`.

**Ordem de deploy:** a API sobe antes de instalar o runner novo (`pnpm --filter runner install-bin`). Runner
novo contra API antiga tem `complete_stage` e `finish` recusados pelo enum e a run termina como
`runner_lost`, que é repetível; o comportamento volta ao de hoje, sem perda.

---

## 11. Riscos

| Risco | Efeito | Contenção |
|-------|--------|-----------|
| O CLI muda o texto do limite | o parser não reconhece | cai no caminho de hoje (`agent` + tentativas); o parser aceita várias formas e tem fixture por formato |
| Hora sem fuso interpretada no fuso errado | espera curta ou longa demais | o runner roda na mesma máquina que o CLI, então o fuso local é o do CLI; com fuso nos parênteses, ele vence |
| Limite acusado com uso baixo (relato citado na spec) | a fila espera sem precisar | espera fixa de 60 min só uma vez; "Rodar agora" solta na hora |
| Agente declara `usage_limited` por conta própria | trava a fila da pessoa até 8 dias | teto de 8 dias, efeito só nas runs da própria pessoa, visível no card, desfeito por "Rodar agora" |
| Run promovida cedo ocupa vaga da coluna (`wipLimit`) durante a espera | outro card da mesma etapa fica na fila | mesmo comportamento do retry local de hoje (`decide.ts:676-711`); com a trava, esse outro card também esperaria |
| Runner registrado depois da trava não tem `usageLimitedUntil` | pega uma etapa, bate no limite e trava a pessoa de novo | autocorrige no primeiro minuto; não vale um campo por pessoa só para isso |
| Pessoa com dois logins em máquinas diferentes | a trava segura também o runner que tinha cota | a trava é por pessoa (decisão 4); "Rodar agora" solta |

---

## 12. Decisões tomadas sem você

| # | Decisão | Regra | Tipo |
|---|---------|-------|------|
| 1 | Sem hora de reset na mensagem, a etapa espera 60 min uma vez; se a run dessa espera bater no limite de novo, ainda sem hora, o card fica `failed` com `usage_limited`, sem as três tentativas automáticas (elas bateriam no mesmo limite). | `spec` | produto |
| 2 | "Mesma credencial" = runners locais de quem disparou a run. A trava fica em todos os runners dessa pessoa (`usageLimitedUntil`) e só segura etapas dela; o ciclo não pausa inteiro. | `spec` | produto |
| 3 | A espera reaproveita o `notBefore` das novas tentativas: run nova com trigger `usage_limit`, promovida cedo para o runner local, prazo contado do `notBefore`. Nenhum estado novo de card (`queued`/`waiting_runner` continuam). | `repo_pattern` | técnica |
| 4 | Folga de 5 min depois do reset e teto de 8 dias para qualquer espera (o teto semanal reseta em até 7 dias). | `least_impact` | técnica |
| 5 | O runner informa o limite por `runnerExit: "usage_limited"` + `usageResetAt` no `complete_stage` que ele já manda, em vez de ferramenta nova. | `repo_pattern` | técnica |
| 6 | Runs que esperavam runner quando a trava começou são adiadas no `claim` do runner travado: `notBefore` e prazo andam juntos, e o card mostra a espera do limite. Sem isso, elas terminariam como `no_runner` em 4 min e gastariam as tentativas. | `least_impact` | técnica |
| 7 | "Cancelar espera" reaproveita o "Parar" (mesma rota e diálogo), só com o rótulo trocado enquanto o card espera o limite. A trava continua. | `repo_pattern` | produto |
| 8 | "Rodar agora" é rota nova (`POST .../run-now`), só para quem disparou a run; solta a trava dos runners dessa pessoa e tira o `notBefore`. A API aceita qualquer run em espera; a tela só mostra o botão na espera do limite. | `least_impact` | produto |
| 9 | Textos visíveis: selo "Limite do Claude · volta às HH:MM", botões "Rodar agora" e "Cancelar espera", frase longa com data e hora no detalhe. | `spec` | produto |
| 10 | Sem notificação nova para a espera; as notificações de falha e de nova tentativa não saem nesse caso. A nota na linha do tempo e o card bastam no MVP. | `least_impact` | produto |
| 11 | Descoberta que bate no limite falha com o motivo novo, sem reagendar; a trava dos runners vale igual. | `least_impact` | produto |
| 12 | Limite de modelo (Opus/Sonnet) conta como limite de uso e espera o reset; trocar de modelo sozinho está fora do corte. | `spec` | produto |
| 13 | Testes no nível mais barato: parser e regras puras, `planCompletion` puro, transação do `claim` com Firestore fake, rotas com `vi.mock`. Nenhum teste novo no emulador. | `policy` | técnica |
| 14 | A referência 57096 não foi lida (fetch recusado). O formato `out of extra usage` entra no parser pelo título do relato; as fixtures são sintéticas a partir da doc oficial. | `least_impact` | técnica |

## 13. Perguntas em aberto

Nenhuma bloqueia. Fica uma pendência para o `/develop`: se houver um log real de sessão que bateu no limite
(`~/.agent-board-runner/logs/<runId>.jsonl`), usar a linha `result` dele como fixture, sem dado pessoal.
