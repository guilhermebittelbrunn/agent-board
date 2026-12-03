# Revisão: correção automática de CI na PR do card

Revisão do diff `origin/main...feat/pr-checks-autofix` (42 arquivos), rodada em modo board dentro de um
ciclo. Leitura de código e gates estáticos; nada foi executado.

## Branch

- `feat/pr-checks-autofix`, reutilizada. É a branch do card, nomeada pelo board a partir de `main`; a base já
  estava mergeada.
- Regex de validação do nome: passou (`branch OK: feat/pr-checks-autofix`). Nada foi renomeado nem criado.

## Revisão: pr-checks-autofix

### 🔴 Bloqueante

Nenhum. O defeito de maior peso é o comando `/fix-checks` ausente (abaixo, em 🟡). Ele não bloqueia porque o
`onChecksFailed` está comentado no `.kanban/board.yml` deste repositório e no do kit, então nenhum board real
dispara o comando hoje.

### 🟡 Atenção

| Arquivo:linha | Problema | Ação |
|---------------|----------|------|
| `apps/api/(shared)/lib/pull-request/pull-request-checks.ts:80-84` | `marked` só virava `true` dentro do callback da transação e nunca voltava a `false`. O Firestore reexecuta o callback quando a transação aborta por contenção; se a primeira tentativa decidia marcar e a segunda via a cabeça já reivindicada (e devolvia `null`), `claim` devolvia o card como marcado. Resultado: um segundo `triggerStage` (recusado com `CARD_RUN_ACTIVE` se o primeiro já tiver gravado) ou, na escalada, uma segunda linha "continuam falhando" na linha do tempo. O conflito automático não tem o problema porque reatribui `marked` a cada tentativa. | Corrigido: `marked = false` no início do callback. |
| `kit/.claude/commands/fix-checks.md`, `.claude/commands/fix-checks.md` (ausentes) | A spec põe no corte "o kit ganha um comando de correção de CI". O comando não existe: a escrita em `.claude/` foi recusada no `/develop` e de novo nesta revisão ("sensitive file"). Também ficaram de fora `KIT_COMMANDS` do `kit/apply.mjs` e a allow list de `gh run list`, `gh run view` e `gh pr checks` no `.claude/settings.json`. Quem descomentar `onChecksFailed: /fix-checks` sem criar o arquivo faz o board disparar uma execução sem comando. | Pendência (ver "Decisões em aberto"). O `onChecksFailed` continua comentado nos dois `board.yml`, que agora avisam isso. |
| `kit/README.md:71-77` | O parágrafo dizia "o kit traz `/fix-checks`". O kit não traz. | Corrigido: o texto diz que o comando ainda não vem no kit, que o `apply.mjs` não o copia e que a chave só deve ser ligada com o comando presente. |
| `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts:245-253` | O push de pessoa é inferido como `synchronize` sem execução ativa. O push do próprio agente chega como pessoa se o webhook atrasar até depois do `complete_stage` da execução de correção, e aí o contador volta a 0. O teto de 2 vira, nesse caso, o fusível diário de 10 (`MAX_AUTO_CHECK_FIX_RUNS_PER_DAY`). O `sender` do webhook não distingue porque o runner empurra com a credencial da pessoa. Decisão D3 do plano, risco R3. | Mantido. Entra em "Verificar no `/test`". |

### 🟢 Sugestão / nit

| Arquivo:linha | Problema | Ação |
|---------------|----------|------|
| `apps/api/(shared)/lib/pull-request/pull-request-checks.ts:235-240` | Com o teto estourado e o card em `failed` ou `waiting_input`, o filtro com os dados guardados passava, o board lia as suítes no GitHub a cada leitura (até uma por minuto por board) e a transação recusava a escalada no fim. A decisão sobre os dados guardados e a fresca têm o mesmo `kind`, porque ele depende só de `checksAttempts` e `checksRunsAt`. | Corrigido: escalada só segue para a leitura do GitHub com o card em `idle`. Sem mudança de comportamento. |
| `apps/api/(shared)/lib/pull-request/pull-request-events.ts:35-36` | O texto da escalada diz "depois de {max} correções automáticas" também quando quem disparou foi o fusível diário, com menos tentativas desde o último push. | Mantido; registrado. |
| `apps/api/(shared)/lib/github/github-rest-client.ts:502` | `listCheckSuites` descarta suítes com `latest_check_runs_count === 0`. Uma suíte do Actions criada sem execuções ainda pode sumir da leitura e deixar a cabeça parecendo assentada. É código anterior a este diff. | Mantido; entra em "Verificar no `/test`". |
| `packages/kanban-contract/src/pullRequest.ts:337` | O disparo automático não olha `pendingAsk`. Se um `/mediate` deixou pergunta aberta e o CI falha numa cabeça nova, a execução `pr_checks` descarta a pergunta (o `planTrigger` faz isso em qualquer disparo). O conflito automático tem o mesmo comportamento. | Mantido, por seguir o padrão do repositório. |

### ✅ OK

- Contrato primeiro (regra 12): `onChecksFailed`, `maxCheckFixRunsPerPr`, `pr_checks`, `autoChecksDecision`,
  `personPushPatch` e `failedChecks` vivem em `@repo/kanban-contract`; a API e o app importam de lá.
- Uma vez por SHA: `checksAttemptSha` e `checksEscalatedSha` barram a mesma cabeça, e a reivindicação relê o
  card na transação antes de marcar.
- Só com todos os checks assentados: a decisão final usa a leitura fresca de `listCheckSuites`, que mapeia
  suíte não concluída para `in_progress`; o webhook sozinho não basta.
- Teto: `checksAttempts >= maxAttempts` escala; `maxCheckFixRunsPerPr: 0` desliga. O schema limita de 0 a 5.
- Corrida webhook × sync: os dois caminhos passam por `claim` com releitura transacional. No `tickSafely`, o
  conflito tem prioridade e `autoChecksDecision` recusa PR em conflito.
- Transições (regra 14): o card não muda de coluna. A escalada grava `waiting_input` sem `pendingAsk`, o mesmo
  formato que `resolveTransition` produz num `needs_rework` sem `onRework`, e "Rodar de novo" funciona nesse
  estado (`canRunAgain`).
- Conteúdo como dado (regra 16): `get_card` leva app, nome, conclusão e SHA, sem log; o prompt do runner não
  muda.
- Uma retentativa de execução `pr_checks` que falhou repete o `onChecksFailed` (`decide.ts`, "A retry
  repeats the command that failed").
- O DTO do SDK omite `checksRunsAt`, como já omitia `conflictRunsAt`.
- i18n: as chaves novas estão no dicionário; nenhum `error.code` novo.

### 👁 Verificar no `/test`

| Afirmação | Repro sugerido |
|-----------|----------------|
| Card `qa-pr-checks-failing` em Aguardando PR e uma leitura do board criam a execução `pr_checks` e a linha "Checks da PR #n falharam (...)". | Emulador com o repositório de exemplo (que já liga `onChecksFailed`), abrir o board, conferir execução e linha do tempo. |
| Segunda leitura depois do fim da execução falsa não dispara de novo (uma vez por SHA). | Terminar a execução, recarregar o board duas vezes, contar execuções `pr_checks` do card. |
| Dois chamadores simultâneos (webhook e leitura) disparam uma execução só, na transação real do Firestore. | Teste de emulador chamando `fixChecksAutomatically` duas vezes em `Promise.all` sobre o mesmo card; esperar uma execução e um `checksAttempts` igual a 1. Cobre a correção do `marked`. |
| Push do agente que chega depois do `complete_stage` zera o contador (risco aceito). | Medir no emulador: execução `pr_checks` termina, depois chega `synchronize`; conferir `checksAttempts` e se o fusível de 10 por 24 h segura o laço. |
| "Sua vez" com o motivo `checks` para card em `waiting_input` com `checksEscalatedSha` igual à cabeça; claro, escuro e 375 px. | Gravar o card assim no Firestore do emulador e abrir o detalhe. |
| Linha "CI vermelho na PR roda /fix-checks" na prévia das colunas da Configuração. | Repositório de exemplo, tela Configuração. |
| Rótulo "CI vermelho da PR" no resultado do recarregamento depois de mudar `onChecksFailed`. | Mudar o campo no YAML do exemplo e recarregar o board. |
| Suíte do Actions recém-criada sem execuções não faz a cabeça parecer assentada. | Fake do GitHub devolvendo uma suíte `queued` com `latest_check_runs_count: 0` ao lado de uma `failure`; conferir que nada dispara. |
| PR real com lint quebrado recebe o commit do agente. | Não verificável enquanto `/fix-checks` não existir; fica 🔒. |

## Raio de impacto

- `AgentCardView.pullRequest` ganhou `headSha` e `failedChecks`, obrigatórios no tipo. Consumidores: a rota
  `get_card`, o MCP do runner (repassa o JSON) e `apps/api/__tests__/agentToolsRoutes.test.ts`. Agente que lê
  só os campos antigos não quebra.
- `CardPullRequest` ganhou quatro campos opcionais; o mapper lê documento antigo como `null`, `0` e `[]`.
- `CardPullRequestPatch.state` aceita só `waiting_input` e `idle`; usado por `pull-request-checks.ts` e pelo
  reset no webhook.
- `RUN_TRIGGERS` ganhou `pr_checks`. Não há `switch` exaustivo nem rótulo por gatilho no app
  (`rg '"pr_conflict"' apps/app` só acha a tela de notificações, que trata outro enum).
- `STAGE_FIELDS` ganhou `onChecksFailed`; o resultado do recarregamento lê o rótulo pelo nome do campo.
- `YourTurnReason` ganhou `checks`; o único consumidor (`nextStepOf.ts:97`) indexa o dicionário, e o typecheck
  cobre a chave.

## Lacunas de teste

| Lacuna | Veredito |
|--------|----------|
| `BoardColumnsPreview` e `BoardReloadResult` sem teste novo (herdada) | Continua aberta. |
| `Timestamp[]` de `checksRunsAt` sem teste de emulador (herdada) | Continua aberta. |
| Reexecução do callback da transação em `claim` | Nova. O fake de `updatePullRequest` chama o callback uma vez; um teste que o chame duas vezes (a segunda com a cabeça já marcada) prova a correção do `marked`. |
| Escalada com card fora de `idle` não lê o GitHub | Nova. `pullRequestChecks.test.ts` pode cobrir com card `failed` e `checksAttempts: 2`, esperando `listSuitesMock` sem chamada. |

## Decisões tomadas sem pergunta

| Decisão | Regra | Produto |
|---------|-------|---------|
| Não criar `/fix-checks` contornando a recusa da ferramenta (por `Bash`, por exemplo). Registrar como pendência para o dono do repositório criar o comando com o texto do plano. | least_impact | não |
| Manter `onChecksFailed` comentado no `.kanban/board.yml` deste repositório e no do kit, com aviso de que o comando ainda não existe. | least_impact | sim |
| Corrigir o `kit/README.md` em vez de remover o parágrafo: a chave existe e funciona; só o comando falta. | least_impact | não |
| Manter a heurística de push de pessoa (`synchronize` sem execução ativa), com o fusível diário como contenção. | spec | não |
| Não bloquear o disparo automático com pergunta pendente, como o conflito automático. | repo_pattern | não |

## Decisões em aberto

1. Criar `kit/.claude/commands/fix-checks.md` e a cópia em `.claude/commands/fix-checks.md`, acrescentar
   `fix-checks.md` em `KIT_COMMANDS` do `kit/apply.mjs`, as três entradas de `gh` no `.claude/settings.json` e,
   se fizer sentido, a linha em `.claude/commands/commands.md`. O esqueleto está pronto na seção 10.5 do plano.
   Recomendação: fazer numa sessão com permissão de escrita em `.claude/` antes de fechar a spec; até lá a spec
   não pode ser dada como entregue, porque o item "o kit ganha um comando de correção de CI" segue aberto.

## Gates

| Gate | Resultado |
|------|-----------|
| `pnpm --filter api typecheck` | sem erro |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm --filter @repo/kanban-contract typecheck` | sem erro |
| `pnpm --filter @repo/sdk typecheck` | sem erro |
| `pnpm --filter @repo/internationalization typecheck` | sem erro |
| `pnpm check` | 1174 arquivos, nenhum problema |
| `pnpm --filter api test apiErrorCodes` | 2 de 2 |

## Plano de commits

1. `fix(api): make the automatic checks claim safe on transaction retries`
   - `apps/api/(shared)/lib/pull-request/pull-request-checks.ts`
2. `docs(claude): warn that the kit does not ship the checks command yet`
   - `kit/README.md`
   - `kit/.kanban/board.yml`
   - `.kanban/board.yml`
3. `docs(features): pr-checks-autofix review`
   - `docs/features/pr-checks-autofix/review/review.md`
   - `docs/features/pr-checks-autofix/STATE.md`

## Commits realizados

- `e0c7c090` fix(api): make the automatic checks claim safe on transaction retries
- `74dff25b` docs(claude): warn that the kit does not ship the checks command yet
- `docs(features): pr-checks-autofix review`, o commit que traz este arquivo

Os três foram enviados para `origin/feat/pr-checks-autofix` no fim da etapa, como o modo board determina.
