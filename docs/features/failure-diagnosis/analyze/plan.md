# Plano: falha da etapa explicada, com a próxima ação sugerida

Spec de origem: [`specs/features/failure-diagnosis.md`](../../../../specs/features/failure-diagnosis.md).
Branch: `feat/failure-diagnosis`. Plano feito em modo board, dentro de um ciclo, sem perguntas: as decisões estão na
seção 11, com a regra usada.

As referências `arquivo:linha` são de `origin/main` em `e793f5d9`. A branch está atrás desse commit, e o `/develop`
começa trazendo a base (`git merge --no-edit origin/main`); antes do merge as linhas não batem. `boards/` abrevia
`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

## 1. Contexto

**Resumo.** `describeFailure`, no contrato, transforma o motivo de fim (e o erro que o Claude Code informou, quando
houver) numa causa e numa ação sugerida. O card falho mostra a causa numa faixa, com o botão da ação em destaque. A
lista de execuções usa a mesma causa.

**Problema.** O card falho mostra uma frase e os botões de sempre. `cardRunReason` é uma cadeia de `if` que termina em
`null` (`boards/(components)/cardRunReason.ts:83-139`), e `runButtons` não olha o motivo
(`boards/(components)/CardRunControls.tsx:44-97`). Sem credencial ou com o runner desatualizado, o único botão é
"Rodar de novo", que repete o erro.

**Objetivos (corte da spec, sem alteração):**

1. Mapa único no contrato, que cobre todo `RunEndReason` e tem caso padrão para erro desconhecido.
2. Faixa no card falho com a causa e o botão da ação sugerida em destaque. Ação externa leva à tela certa. "Rodar de
   novo" continua disponível, com peso menor.
3. A mesma causa na lista de execuções.
4. A API guarda o erro da CLI, para separar erro do Claude Code de etapa que o agente concluiu como `failed`.
5. Textos no dicionário.

**Fora do escopo:** ação sugerida na notificação push, diagnóstico do log por IA e executar a ação sem a confirmação da
pessoa (os três, da spec). Também não mudam: descoberta, auditoria e preparo de repositório (têm textos próprios), a
visão Lista, o rascunho no quadro, os números do fluxo e a regra de repetição automática.

**Apps impactados:** `packages/kanban-contract`, `packages/sdk`, `packages/internationalization`, `apps/runner`,
`apps/api`, `apps/app` e docs do board.

### 1.1 O que a spec supõe e o código ou a documentação corrigem

| A spec diz | O que há | Efeito no plano |
|------------|----------|-----------------|
| `server_error`, `max_output_tokens` e `rate_limit` são `subtype` do resultado | São valores do campo `error` da mensagem `assistant`. O `subtype` do `result` só tem `success`, `error_max_turns`, `error_during_execution`, `error_max_budget_usd` e `error_max_structured_output_retries`. Quando um erro de API encerra a sessão, o `result` vem com `is_error: true` e `subtype: "success"` ([headless](https://code.claude.com/docs/en/headless) e referência TypeScript do Agent SDK, lidas em 2026-12-23) | O runner lê os dois campos e manda um código só, `cliError`. Guardar o `subtype` cru gravaria `success` justamente nos casos que a spec quer separar |
| A linha do tempo não mostra o motivo de fim | `runOutcomeLabel` já mostra, menos para `agent`, que vira só "Falhou" (`boards/(components)/cardRunLabels.ts:32-48`, usado em `CardRuns.tsx:82-84`) | A mudança nessa tela é passar o rótulo por `describeFailure` |
| "Refazer" | O botão se chama "Rodar de novo" (`packages/internationalization/translations/apps/app/pages/common/boards.ts:717`) | O nome visível não muda |

## 2. Dados (Firestore)

Nenhuma coleção, índice, regra ou leitura nova.

| Documento | Campo | Tipo | Ausente em doc antigo | Para quê |
|-----------|-------|------|------------------------|----------|
| `run` | `cliError` | `string`, só quando houver | lido como `null` | erro que o Claude Code informou |
| `card.lastRun` | `cliError` | `string \| null` | `undefined` | mesma causa no card, sem ler o `run` |
| `card.lastRun` | `executor` | `"fake" \| "local" \| "cloud" \| null` | `undefined` | saber se pode existir registro da sessão |
| `card.lastRun` | `triggeredBy` | `{ userId, login } \| null` | `undefined` | saber de quem é o runner ou a credencial |

`lastRunOf` já monta `lastRun` com o `run` na mão, dentro da transação que encerra a execução
(`apps/api/(shared)/lib/orchestrator/decide.ts:1024-1040`, `apps/api/(shared)/repositories/run.repository.ts:1039-1055`),
e o `...close` já é espalhado no documento do `run` (`run.repository.ts:942-948`). Os campos entram nas escritas que
existem.

**Orçamento de leituras.** O card já traz `lastRun`. O id da pessoa logada vem de `useMyAccount`, que o menu do
perfil já carrega em toda tela (`apps/app/shared/components/ui/ProfileDropdown.tsx:39`), com a mesma `queryKey`. O
clique em "Ver registro da sessão" lê o que a aba Execuções já lia. `apps/api/__tests__/cardReadBudget.test.ts` tem de
passar sem edição nas contagens.

## 3. Contrato

### 3.1 `describeFailure`

```ts
describeFailure(run: { endReason: RunEndReason | null; cliError?: string | null }): {
    cause: FailureCause;
    action: FailureAction;
}
```

Ações, lista fechada: `rerun`, `continue`, `open_log`, `open_runners`, `open_scheduled_tasks`, `open_settings`.
Causas: os `RunEndReason` menos `agent`, mais `stage_failed`, `claude_unavailable`, `output_limit`, `claude_login`,
`claude_error` e `unknown`.

| Motivo de fim | Causa | Ação | Por quê |
|---------------|-------|------|---------|
| `agent`, sem `cliError` | `stage_failed` | `open_log` | O board já repetiu sozinho (`packages/kanban-contract/src/run.ts:63-80`) e nada diz que mais uma vez adianta |
| `agent` + `server_error` | `claude_unavailable` | `rerun` | Falha do serviço, que costuma passar. Um 529 que encerra a sessão também chega como `server_error`; `overloaded` só aparece em eventos `api_retry`, que o runner não lê |
| `agent` + `max_output_tokens` | `output_limit` | `open_log` | Repetir pode dar no mesmo; o registro mostra onde parou |
| `agent` + `authentication_failed` | `claude_login` | `open_runners` | Repete o erro até o login voltar; a lista de runners mostra o login inválido e o comando (`boards.ts:2310-2311`) |
| `agent` + qualquer outro código | `claude_error` | `open_log` | Caso padrão, inclui códigos que ainda não existem |
| `timeout` | `timeout` | `open_log` | Já foi repetida, com o mesmo prazo; o registro separa sessão travada de sessão lenta |
| `dispatch_failed` | `dispatch_failed` | `rerun` | A sessão não abriu: não há registro nem ajuste a fazer |
| `stopped` | `stopped` | `rerun` | Foi decisão de uma pessoa. O card fica `idle`, então não ganha faixa |
| `no_runner` | `no_runner` | `open_runners` | Falta runner online |
| `no_credential` | `no_credential` | `open_scheduled_tasks` | Só sai quando a etapa não aceita runner local ou quando a pessoa pediu nuvem sem ter tarefa agendada (`packages/kanban-contract/src/credential.ts:118-127`, `apps/api/(shared)/lib/orchestrator/orchestrator.ts:708-730`) |
| `turn_limit` | `turn_limit` | `continue` | A sessão parou no meio. Sem sessão guardada, a tela troca por `open_log` (5.2) |
| `runner_outdated` | `runner_outdated` | `open_runners` | Repete o erro até atualizar; o comando fica na frase |
| `cloud_unauthorized` | `cloud_unauthorized` | `open_scheduled_tasks` | O token é trocado ali |
| `cloud_rate_limited` | `cloud_rate_limited` | `rerun` | Só falta esperar; a frase diz "mais tarde" |
| `runner_lost` | `runner_lost` | `open_runners` | A lista mostra se a máquina voltou |
| `usage_limited` | `usage_limited` | `rerun` | Se o limite ainda valer, o `claim` segura a execução até ele voltar (`docs/board/CONTRACT.md`, trecho de `usageLimitedUntil`), então repetir não gasta nada |
| `sandbox_unavailable` | `sandbox_unavailable` | `open_settings` | A seção Etapas mostra o sandbox que o board pede (`boards/(pages)/[id]/settings/BoardSettingsClient.tsx:177-188`); não há registro, porque a sessão não abriu |
| `null` | `unknown` | `open_log` | Documento antigo |

**Garantia de que motivo novo não fica de fora.** `FailureCause` deriva de `RunEndReason`, e a ação sai de um
`Record<FailureCause, FailureAction>`: motivo novo sem entrada quebra o `typecheck`. O Vitest não confere tipo, então
um teste percorre `RUN_END_REASONS` em execução. No app, o mapa de frases usa `satisfies Record<FailureCause, …>`, e
o título indexa o dicionário pela causa, o que exige a chave.

### 3.2 `cliError` em `complete_stage`

`completeStageInputSchema` (`packages/kanban-contract/src/agentContract.ts:119-138`) ganha
`cliError: cliErrorSchema.optional().catch(undefined)`, com `cliErrorSchema = z.string().regex(/^[a-z0-9_]{1,64}$/)`.
Valor fora do formato é descartado sem recusar o encerramento da etapa, como já se faz em `deniedCount`
(`packages/kanban-contract/src/runner.ts:224`).

`reportedCliError(input)` devolve o código só quando `outcome` é `failed` e `runnerExit` é `exited` ou `error`. As
outras saídas têm motivo próprio ou não são erro da CLI.

### 3.3 SDK

`CardLastRunDTO` é `CardLastRun` (`packages/sdk/src/types/board/run.ts:18`) e herda os campos novos. `CardRunDTO`
(`:76-100`) ganha `cliError: string | null`. Nenhuma action muda.

## 4. Runner e API

### 4.1 Caminho do erro

1. **Runner, leitura** (`apps/runner/src/turns.ts:52-103`). O evento `assistant` passa a trazer `error`
   (`record.error`, se for texto). O evento `result` passa a trazer `failure`: o próprio `subtype` quando começa com
   `error_` e não é `error_max_turns`; `"unknown"` quando `is_error` é `true` com outro `subtype`; `null` no resto.
2. **Runner, decisão** (`apps/runner/src/supervisor.ts:148-172`, `:201-234`). Guarda o `error` da última mensagem da
   sessão principal; uma mensagem normal o zera. No `result`, `"unknown"` cede ao `error` guardado. Vale o último
   `result`. Sessão que morre sem `result` e com código de saída diferente de zero usa o `error` guardado.
3. **Runner, envio** (`apps/runner/src/run-job.ts:859-878`). Vai no mesmo `complete_stage` de `runnerExit`.
4. **API** (`apps/api/(shared)/lib/agent-contract/agent-tools.ts:184-195`). `completeStage` passa
   `reportedCliError(event.input)` a `completeRun`, que o põe no `close`, como `usageResetAt`
   (`orchestrator.ts:255-263`).

### 4.2 Por que `complete_stage`, e não o `finish`

O `finish` usa o token do runner, que o agente não tem, mas chega depois de a execução fechar. Gravar ali exigiria ler o
card, atualizar `lastRun` e avisar o board outra vez, e ainda descobrir se a etapa foi fechada pelo runner ou pelo
agente. No `complete_stage` a gravação é atômica e, se o agente já tiver fechado a etapa, a chamada do runner volta
`ignored` (`CONTRACT.md`, "O que o runner faz por `run`"): um relatório do agente nunca recebe a causa da CLI.

O custo é que o token do `complete_stage` é o da execução, e um agente poderia mandar `cliError`. É a mesma exposição
que `runnerExit` e `usageResetAt` têm hoje. Fica contida porque o campo só vale junto de `runnerExit`, tem formato
fechado, aparece como texto escapado e não entra em `isRetryableFailure`, em transição nem em trava de runner.

O schema das ferramentas MCP sai de `z.toJSONSchema` (`apps/api/(shared)/lib/agent-contract/mcp.ts:145-151`), então o
campo aparece para o agente, como `runnerExit` já aparece. `apps/api/__tests__/agentMcp.test.ts:102` acusa se o
`.catch` não puder ser convertido; não medi isso com a versão de Zod do repo.

### 4.3 Compatibilidade

| Combinação | O que acontece |
|------------|----------------|
| Runner novo, API antiga | O schema não é estrito e descarta a chave: comportamento de hoje |
| Runner antigo, API nova | Campo ausente: causa `stage_failed` |
| App novo, documento antigo | Campos `undefined`: faixa com a causa do `endReason`, tratada como sendo da própria pessoa |
| App antigo, documento novo | Ignora os campos |

Não há ordem obrigatória de publicação. O código só começa a ser gravado depois que a API estiver no ar e o runner for
reinstalado (`pnpm --filter runner install-bin`).

### 4.4 Nuvem

A tarefa agendada não passa pelo runner, então não há `cliError` nem registro da sessão. Falha do agente na nuvem vira
`stage_failed` sem botão sugerido; a frase continua sendo a primeira linha do relatório. `cloud_unauthorized`,
`cloud_rate_limited`, `dispatch_failed` e `no_credential` funcionam pela tabela.

### 4.5 Erros

Nenhuma rota nova, nenhum `error.code` novo, nada em `apiErrors`.

## 5. Front-end (`apps/app`)

### 5.1 Onde aparece

| Superfície | Componente | Muda |
|------------|------------|------|
| Card no quadro | `CardRunControls` (`BoardClient.tsx:161`) | faixa no lugar da frase |
| Detalhe do card, página e painel | `CardRunControls inline` (`CardDetailClient.tsx:198`) | faixa no cabeçalho |
| Detalhe do rascunho | `CardRunControls` (`SpecDraftDetail.tsx:235`) | faixa |
| "O que acontece agora" | `nextStep.failed` (`boards.ts:1420`) | texto: hoje manda "rode de novo", o que contradiz a faixa |
| Aba Execuções | `runOutcomeLabel` | causa também para falha do agente |

A faixa aparece só com `state: "failed"`, sem execução ativa, na faixa `stage` ou `drafts` e com
`lastRun.stageKey === card.stageKey`: as condições de `cardRunReason` hoje (`cardRunReason.ts:21-41`). Enquanto a
repetição automática está marcada, o card está `queued`, com `activeRunId`, e não mostra faixa; a tentativa que falhou
já aparece com a causa na aba Execuções. "Parado por X" e "aguarda sua aprovação" continuam como linha simples. Card
de ciclo segue as mesmas regras.

### 5.2 Da ação do contrato para o botão

O contrato diz o que resolve a falha. A tela confere se esta pessoa pode fazer aquilo:

| Ação | Vira botão em destaque quando | Senão |
|------|-------------------------------|-------|
| `rerun` | `cardRunActions().rerun` | nada em destaque |
| `continue` | `rerun` permitido, `cardContinueRefusal` é `null` e a pessoa é quem disparou (a API recusa as outras com `CARD_CONTINUE_NOT_OWNED`) | tenta `open_log` |
| `open_log` | o registro pode existir: `executor` é `local` ou desconhecido, e a execução terminou há menos de 30 dias (`RUN_SESSION_RETENTION_DAYS`) | nada em destaque |
| `open_runners`, `open_scheduled_tasks` | a pessoa é quem disparou | nada em destaque, e a frase vira `ownedByOther` |
| `open_settings` | sempre; a seção Etapas não depende de papel (`BoardSettingsClient.tsx:240-253`) | n/a |

"Quem disparou" compara `lastRun.triggeredBy.userId` com o id da conta. Sem um dos dois (documento antigo, conta ainda
carregando), a tela supõe que é a própria pessoa, como hoje. "Rodar de novo" e "Continuar" seguem as permissões atuais
e ficam em `outline` quando não são a sugestão. "Continuar" recusado continua visível e desabilitado.

Destinos: `open_runners` → `COMMON_ROUTES.boards.credentials` (`settings?section=runners`,
`apps/app/app/[locale]/(authenticated)/(common)/paths.ts:56-62`); `open_scheduled_tasks` →
`settings?section=scheduled`; `open_settings` → `settings?section=stages`. As duas últimas entram em `paths.ts`.

### 5.3 "Ver registro da sessão"

Endereço: `/boards/<id>/cards/<slug>?run=<runId>`. `CardContentTabs` lê o parâmetro com `useSearchParams`, como
`ArtifactPreviewProvider.tsx:29`, e abre a aba Execuções com aquele item expandido e com foco. Trocar de aba ou fechar
o item tira o parâmetro do endereço, então clicar de novo volta a abrir.

- **No quadro:** `onDetailClick` (`useOpenDetail.ts:32-39`) abre no painel ou, no modo página e no celular, o link navega.
- **No painel já aberto:** o mesmo `onDetailClick`; o corpo remonta porque a `key` é o `href` (`DetailOverlay.tsx:140`).
- **Na página do card:** `BoardDetailOverlayProvider` envolve também essa rota (`boards/(pages)/[id]/layout.tsx:18`),
  então `onDetailClick` abriria um painel por cima da própria página. Ali o clique troca o endereço com
  `history.replaceState(null, "", href)`, sem ida ao servidor.

`runId` de outro card ou inexistente: a aba abre sem item expandido. A API continua filtrando execuções pelo card.

### 5.4 Direção visual

Tela · o card falho no quadro e o cabeçalho do detalhe · estados: com ação sugerida, sem ação sugerida, só leitura,
de outra pessoa.

- A faixa usa a receita que `CardNextStep` já usa para falha, `border-destructive/30 bg-destructive/5`
  (`CardNextStep.tsx:31`), com `rounded-md px-3 py-2`. Sem borda lateral colorida (`docs/design/README.md`, "Padrões
  que se repetem"), sem ícone e sem cor nova.
- Ordem: causa em `text-xs font-medium text-foreground`; frase em `text-xs text-muted-foreground text-pretty`; botões.
- Um botão `default` no máximo, sempre o primeiro. Os outros `outline`, todos `size="sm"`. Links usam `Link` com
  `buttonVariants`, como `DraftCardControls.tsx:53-61`.
- No quadro a coluna é estreita: os botões quebram linha (`flex-wrap`). No detalhe, `w-full md:max-w-md`, texto
  alinhado à esquerda; no celular a faixa ocupa a largura.
- Sem animação. A faixa não é `role="alert"`: a lista atualiza por polling e o leitor de tela repetiria o aviso.
- O texto da causa carrega o significado; a cor só reforça. Conferir contraste do `muted-foreground` sobre
  `destructive/5` nos dois temas.

O sistema visual é o do `design-overhaul`. Não houve referência visual externa.

### 5.5 i18n (pt-br)

Em `packages/internationalization/translations/apps/app/pages/common/boards.ts`.

`cardDetail.runs.endReason` (`:1643-1657`) ganha as causas que não são motivo de fim. O título da faixa e o rótulo da
execução leem a mesma chave. `agent` continua, para os números do fluxo.

| Chave nova | Texto |
|------------|-------|
| `stage_failed` | Etapa terminou em falha |
| `claude_unavailable` | Serviço do Claude indisponível |
| `output_limit` | Resposta passou do limite |
| `claude_login` | Login do Claude recusado |
| `claude_error` | Erro do Claude Code |
| `unknown` | Motivo não registrado |

`board.card.runReason` (`:668-696`):

| Chave | Texto | |
|-------|-------|---|
| `claudeUnavailable` | O serviço do Claude falhou durante a etapa. Costuma ser passageiro: rode de novo. | nova |
| `outputLimit` | A resposta do Claude passou do tamanho máximo. Veja no registro onde a sessão parou antes de rodar de novo. | nova |
| `claudeLogin` | O Claude Code do runner está sem login válido. A etapa falha de novo até você entrar com claude auth login. | nova |
| `claudeError` | O Claude Code encerrou a sessão com o erro {code}. Veja o registro antes de rodar de novo. | nova |
| `unknown` | O board não registrou por que esta execução falhou. | nova |
| `ownedByOther` | Quem disparou foi {login}. O ajuste é no runner ou na credencial dessa pessoa. | nova |
| `noCredential` | Você não tem credencial que sirva a {column}. | sai "Veja Minhas credenciais" |
| `cloudUnauthorized` | A tarefa agendada de {column} recusou o disparo. Troque o token dela. | sai "em Minhas credenciais" |
| `sandboxUnavailable` | Esta máquina não roda o sandbox que o board pede. O motivo está na linha do tempo do card. | sai "e rode de novo" |

"Minhas credenciais" não é mais uma tela: a rota redireciona para a seção Runners da Configuração, e o botão agora leva
ao lugar. As outras frases ficam como estão. Em `stage_failed` a frase é a primeira linha do relatório
(`runSummaryHeadline`), como hoje; sem relatório, só o título.

`board.card.failureActions`, bloco novo (`…Aria` acrescenta `: {title}`):

| Chave | Texto |
|-------|-------|
| `openLog` | Ver registro da sessão |
| `openRunners` | Ver meus runners |
| `openScheduledTasks` | Ver tarefas agendadas |
| `openSettings` | Ver configuração do board |

`cardDetail.nextStep.failed` (`:1420`): "Sua vez: {column} falhou. A causa e o próximo passo estão no topo do card."

## 6. Autorização e segurança

- Ver a faixa e o registro: capacidade `view`, pelas rotas que já existem. Rodar de novo e continuar: `trigger`,
  conferido na API. Esconder ou destacar botão é só apresentação.
- `triggeredBy` expõe `userId` e `login` a quem vê o board. Os membros já veem os dois em `requestedBy`
  (`packages/sdk/src/types/board/card.ts:57`) e na atividade. Nenhum e-mail.
- `cliError` vem de fora: regex, 64 caracteres, texto escapado pelo React. A busca do código usa `Map`, para um valor
  como `constructor` cair no caso padrão.
- O parâmetro `run` da URL só escolhe um item da lista que a API devolveu para aquele card.

## 7. Testes

Todos unitários, em Vitest. Nenhum precisa de emulador: não há consulta, índice nem regra nova.

| Arquivo | O que prova |
|---------|-------------|
| `packages/kanban-contract/__tests__/failure.test.ts` (novo) | todo `RUN_END_REASONS` tem ação da lista fechada; a tabela 3.1; código desconhecido e `constructor` → `claude_error`; `null` → `unknown`; `no_credential`, `runner_outdated` e `turn_limit` não sugerem `rerun`; `cliError` é ignorado quando o motivo não é `agent`; `reportedCliError` por `runnerExit` e `outcome` |
| `packages/kanban-contract/__tests__/agentContract.test.ts` | `cliError` válido passa; inválido vira `undefined` e o resto continua válido |
| `apps/runner/__tests__/turns.test.ts` | `error` da mensagem e `failure` do `result`; os `toEqual` de `:39-59` ganham os campos |
| `apps/runner/__tests__/supervisor.test.ts` | `error` + `result` com `is_error`; mensagem normal depois do erro zera; sessão sem `result`; `null` em limite de turnos e de uso |
| `apps/runner/__tests__/runJob.test.ts` | `complete_stage` leva `cliError`; não leva quando é `null` |
| `apps/api/__tests__/agentToolsRoutes.test.ts` | repassa com `runnerExit: "error"`; descarta sem `runnerExit`, com `turn_limit` e com `outcome: "success"` |
| `apps/api/__tests__/agentMcp.test.ts` | a lista de ferramentas continua saindo |
| `apps/api/__tests__/orchestratorDecide.test.ts` | `lastRunOf` copia os três campos e nunca grava `undefined` |
| `apps/api/__tests__/cardMapper.test.ts`, `runMapper.test.ts` | documento antigo, novo e com valor inválido |
| `apps/app/__tests__/cardFailure.test.ts` (novo) | tabela 5.2 inteira |
| `apps/app/__tests__/cardRunActions.test.tsx` | faixa, botão em destaque, ordem, links; frases de `no_credential`, `cloud_unauthorized` e `sandbox_unavailable` mudam aqui; os casos sem falha não mudam |
| `apps/app/__tests__/cardRunLabels.test.ts` | rótulo da falha do agente e da CLI; "Pediu retrabalho" continua |
| `apps/app/__tests__/cardContentTabs.test.tsx`, `cardRuns.test.tsx` | `?run=` abre a aba e o item; trocar de aba limpa; id desconhecido não quebra |

## 8. O que o `/test` vai percorrer

Claro e escuro, desktop e 390 px.

- **F1, erro da CLI.** Emulador, `pnpm dev` e runner com o stub em `STUB_CLI_ERROR=server_error`. Depois das
  repetições automáticas, a faixa diz "Serviço do Claude indisponível" e destaca "Rodar de novo". Repetir com
  `authentication_failed` e com um código inventado.
- **F2, agente falhou.** `STUB_OUTCOME=failed`. "Ver registro da sessão" abre a execução certa a partir do quadro
  (painel e modo página), de dentro do painel e na página do card.
- **F3, runner e credencial.** `no_runner`, `runner_outdated`, `no_credential` e `cloud_unauthorized`, gravando
  `lastRun` no emulador. O botão cai na seção certa da Configuração.
- **F4, limite de turnos.** Com sessão guardada, "Continuar" em destaque; com uma continuação já feita, "Ver registro
  da sessão" em destaque e "Continuar" desabilitado.
- **F5, outra pessoa.** Membro que não disparou vê a frase com o login de quem disparou e nenhum botão em destaque.
  Leitor vê a faixa sem "Rodar de novo".
- **F6, estados sem faixa.** Repetição automática marcada, execução parada, plano aguardando aprovação.

O executor `fake` do emulador não gera registro da sessão: nele, `stage_failed` aparece sem botão em destaque. Para F2
é preciso um runner ligado.

**Verificar no `/test`:**

1. Com um `claude -p` real, provocar um erro barato (por exemplo, credencial inválida num ambiente de teste) e
   conferir no stream o campo `error` da mensagem e o `is_error` do `result`. A leitura deste plano vem da
   documentação; não vi um stream real com erro.
2. Voltar e avançar no navegador depois de "Ver registro da sessão" no painel.
3. Contraste da frase sobre a faixa nos dois temas.
4. Coluna do quadro com três botões na faixa ("Ver registro da sessão", "Continuar", "Rodar de novo").

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Todo motivo de fim tem causa, texto e ação**
  `describeFailure` devolve causa e ação da lista fechada para cada `RunEndReason` e para `null`. Um motivo novo sem
  entrada quebra o `typecheck` e o teste que percorre `RUN_END_REASONS`.

- [ ] **Código desconhecido da CLI não quebra nada**
  Um `cliError` que o board não conhece vira "Erro do Claude Code", com o código na frase e "Ver registro da sessão" em
  destaque. Um valor fora do formato é descartado, e a etapa fecha como falha normalmente, sem 400.

- [ ] **Faixa no card falho**
  O card com `state: "failed"` e sem execução ativa mostra a causa, a frase e no máximo um botão em destaque, o
  primeiro da fila. Card parado, aguardando aprovação, com perguntas ou com nova tentativa marcada não mostra faixa.

- [ ] **Falha que rodar de novo não resolve**
  Com `no_credential`, `runner_outdated` ou `turn_limit`, o botão em destaque não é "Rodar de novo". Ele continua na
  faixa, com peso menor, para quem pode disparar.

- [ ] **Ação externa leva à tela certa**
  Runner leva à seção Runners, credencial da nuvem à seção Tarefas agendadas e sandbox à seção Etapas da Configuração
  do board. O link aceita abrir em nova aba.

- [ ] **Limite de turnos**
  Com sessão guardada e dentro de 72 h, "Continuar" está em destaque para quem disparou. Depois de uma continuação ou
  do prazo, "Continuar" fica desabilitado e "Ver registro da sessão" assume o destaque. Sem sessão guardada,
  "Continuar" não aparece.

- [ ] **Falha de outra pessoa**
  Quando o ajuste é no runner ou na credencial de quem disparou, os outros membros veem "Quem disparou foi {login}" e
  nenhum botão em destaque. Em documento antigo, sem `triggeredBy`, a faixa se comporta como se fosse da própria pessoa.

- [ ] **Só leitura**
  Quem não tem `trigger` vê a causa e pode abrir o registro, sem "Rodar de novo" nem "Continuar". Uma causa cuja ação
  seria rodar de novo aparece sem botão em destaque.

- [ ] **Registro da sessão**
  O botão abre a aba Execuções com a execução que falhou expandida, no quadro, no painel e na página do card. Depois de
  trocar de aba, clicar de novo volta a abrir. Um `run` inexistente na URL abre a aba sem erro.

- [ ] **Sem registro, sem promessa**
  Execução na nuvem, no executor de teste, que nunca abriu ou com mais de 30 dias não oferece "Ver registro da sessão".

- [ ] **Mesma causa na lista de execuções**
  A execução que falhou mostra o texto do título da faixa. Execuções concluídas, com perguntas ou com retrabalho
  mantêm o rótulo de hoje, e as que estão vivas mostram o estado.

- [ ] **Erro da CLI separado de etapa reprovada**
  Quando o runner fecha a etapa por erro do Claude Code, `run.cliError` e `card.lastRun.cliError` têm o mesmo código.
  Quando o agente já fechou a etapa como `failed`, os dois ficam vazios e a causa é "Etapa terminou em falha".

- [ ] **O campo não muda decisões do board**
  `cliError` sem `runnerExit`, com outra saída ou com `outcome` diferente de `failed` é ignorado. Repetição
  automática, transição e trava por limite de uso se comportam igual com e sem ele.

- [ ] **Versões misturadas**
  Runner antigo com API nova e runner novo com API antiga encerram a etapa normalmente.

- [ ] **Sem leitura extra no Firestore**
  Abrir o quadro ou o card não faz consulta nova, e `cardReadBudget.test.ts` passa sem mudança nas contagens.

- [ ] **Tema, celular e teclado**
  A faixa é legível em claro e escuro, não estoura a coluna em 390 px, e os botões têm foco visível e nome acessível com
  o título do card.

## 10. Blueprint técnico

### 10.1 `packages/kanban-contract/src/failure.ts` (novo, exportado em `index.ts`)

```ts
import { z } from "zod";
import type { StageOutcome } from "./cardState";
import type { RunEndReason } from "./run";
import type { RunnerExit } from "./runner";

export const FAILURE_ACTIONS = [
    "rerun",
    "continue",
    "open_log",
    "open_runners",
    "open_scheduled_tasks",
    "open_settings",
] as const;
export type FailureAction = (typeof FAILURE_ACTIONS)[number];

type CliFailureCause =
    | "claude_unavailable"
    | "output_limit"
    | "claude_login"
    | "claude_error";

export type FailureCause =
    | Exclude<RunEndReason, "agent">
    | CliFailureCause
    | "stage_failed"
    | "unknown";

const CAUSE_OF_CLI_ERROR = new Map<string, CliFailureCause>([
    ["server_error", "claude_unavailable"],
    ["max_output_tokens", "output_limit"],
    ["authentication_failed", "claude_login"],
]);

const ACTION_OF_CAUSE: Record<FailureCause, FailureAction> = {
    stage_failed: "open_log",
    claude_unavailable: "rerun",
    output_limit: "open_log",
    claude_login: "open_runners",
    claude_error: "open_log",
    timeout: "open_log",
    dispatch_failed: "rerun",
    stopped: "rerun",
    no_runner: "open_runners",
    no_credential: "open_scheduled_tasks",
    turn_limit: "continue",
    runner_outdated: "open_runners",
    cloud_unauthorized: "open_scheduled_tasks",
    cloud_rate_limited: "rerun",
    runner_lost: "open_runners",
    usage_limited: "rerun",
    sandbox_unavailable: "open_settings",
    unknown: "open_log",
};

function causeOf(endReason: RunEndReason | null, cliError: string | null): FailureCause {
    if (endReason === null) {
        return "unknown";
    }
    if (endReason !== "agent") {
        return endReason;
    }
    return cliError === null
        ? "stage_failed"
        : (CAUSE_OF_CLI_ERROR.get(cliError) ?? "claude_error");
}

/** Why a run failed and what usually fixes it; the screen decides whether this person can do it. */
export function describeFailure(run: {
    endReason: RunEndReason | null;
    cliError?: string | null;
}): { cause: FailureCause; action: FailureAction } {
    const cause = causeOf(run.endReason, run.cliError ?? null);
    return { cause, action: ACTION_OF_CAUSE[cause] };
}

/** The codes change between Claude Code versions, so any short identifier is accepted. */
export const cliErrorSchema = z.string().regex(/^[a-z0-9_]{1,64}$/);

/** Only a session the runner itself closed can carry a CLI error; from anyone else it is dropped. */
export function reportedCliError(input: {
    outcome: StageOutcome;
    runnerExit?: RunnerExit;
    cliError?: string;
}): string | null {
    const closedByRunner =
        input.outcome === "failed" &&
        (input.runnerExit === "exited" || input.runnerExit === "error");
    return closedByRunner ? (input.cliError ?? null) : null;
}
```

`agentContract.ts`, depois de `usageResetAt`:

```ts
    /** Sent by the runner when Claude Code reported why the session broke. */
    cliError: cliErrorSchema.optional().catch(undefined),
```

`run.ts`, em `CardLastRun`:

```ts
    /** The error Claude Code reported; absent on runs closed before it was kept. */
    cliError?: string | null;
    /** `null` when the run never started; absent on runs closed before it was kept. */
    executor?: StageExecutorKind | null;
    triggeredBy?: RunPerson | null;
```

### 10.2 SDK

```ts
// CardRunDTO, depois de endReason
    /** The error Claude Code reported when the session broke; `null` otherwise. */
    cliError: string | null;
```

### 10.3 Runner

```ts
// turns.ts
// assistant: + error: typeof record.error === "string" ? record.error : null
// result:    + failure: resultFailure(record)

function resultFailure(record: Record<string, unknown>): string | null {
    const { subtype } = record;
    if (subtype === "error_max_turns") {
        return null;
    }
    if (typeof subtype === "string" && subtype.startsWith("error_")) {
        return subtype;
    }
    return record.is_error === true ? UNKNOWN_CLI_ERROR : null;
}
```

```ts
// supervisor.ts, no handler de linha
let messageError: string | null = null;
let resultFailure: string | null | undefined; // undefined: nenhum result chegou

if (event?.kind === "assistant") {
    messageError = event.error;
}
if (event?.kind === "result") {
    resultFailure =
        event.failure === UNKNOWN_CLI_ERROR
            ? (messageError ?? UNKNOWN_CLI_ERROR)
            : event.failure;
}

// em finish, depois de closingOf
const crashed = exitCode !== null && exitCode !== 0;
const cliError = resultFailure === undefined && crashed ? messageError : (resultFailure ?? null);
// SupervisorResult.cliError: closing.exit é "exited" ou "error" ? cliError : null
```

`SessionOutcome` ganha `cliError: string | null` (`null` em `outcomeOfFailure`), e o envio repete a forma de
`usageResetAt`:

```ts
...(outcome.cliError === null ? {} : { cliError: outcome.cliError }),
```

`apps/runner/scripts/stub-agent.mjs`: `STUB_CLI_ERROR=<código>` emite uma mensagem `assistant` com
`model: "<synthetic>"` e `error: <código>`, um `result` com `subtype: "success"` e `is_error: true`, e sai com 1, ao
lado de `STUB_USAGE_LIMIT` (`:266-275`).

### 10.4 API

```ts
// agent-tools.ts, completeStage
const result = await completeRun({
    ...,
    cliError: reportedCliError(event.input),
});

// decide.ts
export type RunClose = {
    ...
    /** The error Claude Code reported; kept on the run document. */
    cliError?: string | null;
};

export function lastRunOf(
    run: Pick<RunRecord, "id" | "stageKey"> &
        Partial<Pick<RunRecord, "executor" | "triggeredBy">>,
    ...
) {
    return {
        ...,
        cliError: close.cliError ?? null,
        executor: run.executor ?? null,
        triggeredBy: run.triggeredBy ?? null,
    };
}
```

- `completeRun` recebe `cliError?: string | null` e o espalha no `close` só quando não é `null`, igual a
  `usageResetAt`.
- `stopOnCard` (`run.repository.ts:1135`) passa só `id` e `stageKey`: os `?? null` evitam gravar `undefined`.
- `run.mapper.ts`: `cliError` no `RunRecord`, em `toDTO` (`textOrNull`) e em `toCardRunDTO`. `newRunDocument` não muda.
- `card.mapper.ts`, `toLastRun`: `executor` e `triggeredBy` ausentes ficam `undefined`, e `null` fica `null`. Essa
  diferença decide se a tela oferece o registro. `triggeredBy` usa `toRunPerson`.

Documento do card depois de uma falha da CLI:

```json
{
  "lastRun": {
    "id": "r1", "stageKey": "develop", "status": "finished", "outcome": "failed",
    "endReason": "agent", "stoppedByLogin": null, "summary": "### /develop — falhou no runner …",
    "cliError": "server_error", "executor": "local",
    "triggeredBy": { "userId": "u1", "login": "octo" }
  }
}
```

### 10.5 App

```
boards/(components)/
  cardFailure.ts          novo   causa + pessoa → título, frase e ação oferecida
  CardFailureNotice.tsx   novo   a faixa
  useOpenRunLog.ts        novo   clique em "Ver registro da sessão" (5.3)
  linkedRun.ts            novo   lê e monta ?run=, como artifactPreviewLink.ts
  cardRunReason.ts        a cadeia de if vira um mapa por causa
  CardRunControls.tsx     faixa quando falhou; prop currentUserId
  cardRunLabels.ts        runOutcomeLabel usa describeFailure; exporta a retenção
  CardContentTabs.tsx     aba controlada
  CardRuns.tsx            item controlado, foco no item ligado
  SpecDraftDetail.tsx     passa currentUserId
(pages)/[id]/BoardClient.tsx, (pages)/[id]/cards/[slug]/CardDetailClient.tsx   useMyAccount → currentUserId
(common)/paths.ts         boards.scheduledTasks(id), boards.stageSettings(id)
```

```ts
// cardRunLabels.ts
if (run.status === "queued" || run.status === "running") {
    return copy.status[run.status];
}
if (run.outcome === "failed" || (run.endReason !== null && run.endReason !== "agent")) {
    return copy.endReason[describeFailure(run).cause];
}
return run.outcome === null ? copy.endReason.agent : copy.outcome[run.outcome];
```

O título da faixa é `runOutcomeLabel(lastRun, copy)`, então os dois lugares não têm como divergir. Isso cobre também o
rascunho que falha por `needs_rework` (`decide.ts:554-559`): os dois dizem "Pediu retrabalho".

```ts
// cardFailure.ts
export type CardFailure = {
    title: string;
    body: string | null;
    suggested: FailureAction | null;
};

function offeredAction(action: FailureAction, ctx: OfferContext): FailureAction | null {
    switch (action) {
        case "rerun":
            return ctx.canRerun ? "rerun" : null;
        case "continue":
            return ctx.canRerun && ctx.isMine && ctx.continueRefusal === null
                ? "continue"
                : offeredAction("open_log", ctx);
        case "open_log":
            return mayHaveSessionLog(ctx.lastRun, ctx.now) ? "open_log" : null;
        case "open_runners":
        case "open_scheduled_tasks":
            return ctx.isMine ? action : null;
        default:
            return action;
    }
}
```

- `cardFailureOf(...)` devolve `null` fora das condições de 5.1; aí `CardRunControls` segue como hoje.
- `body` é `ownedByOther` quando a ação do contrato é `open_runners` ou `open_scheduled_tasks` e a pessoa não disparou;
  senão, `cardRunReason`.
- `CardRunControls` recebe `currentUserId` por prop. O hook fica nos pais, porque o teste do componente renderiza sem
  `QueryClient`.
- `data-run-controls` continua no contêiner dos botões: `restoreRunDialogFocus` procura o primeiro `button` ali
  (`runDialogFocus.ts:38-41`), e a ação em link não conta. O seletor `not-has-[button,p,span]:hidden` do detalhe segue
  satisfeito porque o título e a frase são `p`.

```tsx
// CardContentTabs.tsx
const linkedRunId = linkedRunOf(useSearchParams());
const [tab, setTab] = useState("task");
const [openRunId, setOpenRunId] = useState("");
const settle = (nextTab: string, nextRunId: string) => {
    setTab(nextTab);
    setOpenRunId(nextRunId);
    if (linkedRunId !== null) {
        clearLinkedRun();
    }
};
// Tabs value={linkedRunId === null ? tab : "runs"} onValueChange={(next) => settle(next, openRunId)}
// CardRuns openRunId={linkedRunId ?? openRunId} focusRunId={linkedRunId} onOpenRun={(id) => settle("runs", id)}
```

`clearLinkedRun` chama `replaceState` com o caminho sem a busca. Não espalhe o `history.state` atual: com a marca do
Next, o roteador fica no endereço anterior (`BoardDetailOverlayProvider.tsx:50-52`). Preserve só `boardDetail`, quando
houver, para o Avançar do navegador reabrir o painel. `Tabs` e `Accordion` passam a controlados, então confira que
abrir e fechar à mão funciona como antes.

### 10.6 Docs

- `docs/board/CONTRACT.md:84`: `cliError?` em `complete_stage`, preenchido só pelo runner, quando vale e que é só texto.
- `docs/board/ARCHITECTURE.md:132-133`: `cliError` no `run`; `cliError`, executor e quem disparou em `lastRun`.
- `docs/board/SCREENS.md`: `failure-diagnosis` nas linhas Quadro e Card aguardando você.
- `docs/design/README.md`, "Card no quadro": card falho com a causa e a ação sugerida.

### 10.7 Ordem de implementação e commits

0. Merge de `origin/main`.
1. `feat(kanban-contract): map run failures to a cause and a suggested action`
2. `feat(kanban-contract): accept the CLI error when the runner closes a stage`
3. `feat(sdk): expose the CLI error of a card run`
4. `feat(runner): report the error Claude Code ended the session with` (com `STUB_CLI_ERROR`)
5. `feat(api): keep the CLI error, executor and triggerer on the last run`
6. `feat(app): show the failure cause and the suggested action on a failed card`
7. `feat(app): open a run's session log from its address`
8. `feat(app): show the same failure cause in the run list`
9. `feat(internationalization): add failure causes and suggested actions`
10. `docs(board): describe the CLI error and the failure notice`

O app só passa no `typecheck` com o commit 9; rode os gates no fim da sequência.

### 10.8 Env e configuração

Nenhuma.

## 11. Decisões tomadas sem você

| # | Decisão | Regra | Produto | Alternativa descartada |
|---|---------|-------|---------|------------------------|
| 1 | O campo é `cliError`, montado a partir do `error` da mensagem e do `subtype` do `result` | spec | não | Guardar o `subtype` cru: seria `success` nos erros de API |
| 2 | Vai no `complete_stage`, como a spec diz, e só vale com `runnerExit` | spec | não | `finish`, que exigiria reabrir o card depois de fechado |
| 3 | `cliError` não muda a repetição automática, nem quando o login foi recusado | least_impact | não | Parar de repetir `authentication_failed`: é outra regra, com outros testes |
| 4 | Falha do agente, prazo vencido e erro desconhecido sugerem abrir o registro | spec | sim | Rodar de novo |
| 5 | `no_credential` leva a Tarefas agendadas | repo_pattern | sim | Runners: o código só emite esse motivo quando falta a nuvem |
| 6 | `usage_limited` e `cloud_rate_limited` sugerem rodar de novo, com a condição na frase | least_impact | sim | Abrir a lista de runners, que não mostra o limite |
| 7 | `sandbox_unavailable` leva à seção Etapas da Configuração | spec | sim | Registro da sessão, que não existe porque ela não abriu |
| 8 | Quem não disparou não recebe botão de runner ou credencial, e a frase diz quem disparou | repo_pattern | sim | Mostrar o botão: ele abriria os runners da pessoa errada |
| 9 | Sem registro possível, nada fica em destaque | spec | sim | Destacar "Rodar de novo" por falta de opção |
| 10 | O nome do botão continua "Rodar de novo" | repo_pattern | sim | "Refazer", como na spec |
| 11 | Saem das frases as menções a "Minhas credenciais", que não é mais uma tela | spec | sim | Manter o texto ao lado de um botão que leva a outro nome |
| 12 | Título da faixa e rótulo da execução leem a mesma chave do dicionário | least_impact | não | Bloco de títulos separado, que poderia divergir |
| 13 | Causas e ações ficam no contrato; permissão, prazo e destino ficam no app | repo_pattern | não | `describeFailure` receber papel e pessoa |
| 14 | A visão Lista e o rascunho no quadro continuam só com o selo | least_impact | sim | Levar a faixa para lá: hoje não mostram motivo nem botões de execução |

## 12. Riscos

- **O campo `error` não foi visto num stream real.** Se vier diferente, a causa vira "Erro do Claude Code" ou "Etapa
  terminou em falha", as duas com o registro como sugestão. Primeiro item do `/test`.
- **Falha do runner antes da sessão** (clone, instalação) termina como `agent`, com executor `local`. A faixa sugere o
  registro, e a aba pode dizer "Nenhum registro para esta execução". O motivo está no relatório, na linha do tempo do
  card.
- **Colunas estreitas.** A faixa ocupa mais altura que a frase. Só cards falhos crescem.

## 13. Pós-entrega

- Pendência fora do código: atualizar o runner em cada máquina (`pnpm --filter runner install-bin`) depois do merge. Até
  lá, os erros da CLI aparecem como "Etapa terminou em falha".
- Rollback: reverter os commits. Os campos ficam nos documentos, sem efeito.
- Repositório importado: nada a ajustar.

## Perguntas em aberto

Nenhuma que impeça o `/develop`.
