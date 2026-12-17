# Revisão: runner-secret-scan

## Branch

`feat/runner-secret-scan`, reutilizada. No modo board quem nomeia a branch é o board, então não houve criação nem renomeação. Base: `origin/main`, já mergeada antes da revisão. O regex de nome de branch do `revisor-codigo` passou (`feat/<slug>`, forma sem `project` para mudança em vários apps e pacotes).

Diff revisado: `git diff origin/main...HEAD` (12 commits, 33 arquivos) mais as correções desta etapa, que estão no working tree.

## Achados

### 🔴 Bloqueante (corrigido nesta etapa)

- `apps/runner/src/secret-scan.ts:278-324` (antes da correção) e `apps/runner/src/protected-branch-hook.ts:181`: o hook `PreToolUse` roda fora do sandbox do Claude Code e passou a executar `git add` (num índice temporário) e o Gitleaks, que roda `git diff`/`git log -p`, no diretório que o comando do agente indicava (`cd` ou `-C`). O `git add` executa o filtro `clean` e o `core.fsmonitor` da configuração do repositório, e o `git diff`/`git log` executam `textconv`. O sandbox protege só o `config` e o `hooks/` do clone do card (`sandbox.ts:166-169`). Um agente com sandbox ligado podia fazer `git init x`, gravar um filtro em `x/.git/config` (que fica dentro do worktree, com escrita liberada) e rodar `git -C x add f && git -C x commit -m y`: o hook reproduziria o `git add` e o filtro rodaria fora do sandbox, com rede livre e acesso às credenciais do runner. Principal afetado: a máquina do runner e os tokens de todas as execuções nela. Precondição: board com `sandbox.enabled: true` (o padrão é `false`) e Gitleaks no `PATH`. Sem sandbox, a sessão já roda qualquer comando, e o hook não acrescenta acesso.
  - Correção: `scanCardRepository` (`secret-scan.ts:429`) só varre quando `git rev-parse --path-format=absolute --git-common-dir` do diretório do alvo, com `realpath`, é igual ao `.git` do clone do card. O mesmo vale para cada `git add` reproduzido. Repositório de fora passa sem varredura e sem `git add` reproduzido. O `.git` do clone vai para a configuração do hook (`secretScan.gitCommonDir`), montado em `run-job.ts:509` com o mesmo valor que o `sandboxSettings` usa.

### 🟡 Atenção

- `apps/runner/src/secret-scan.ts:59` e `apps/runner/src/session.ts:8`: o orçamento de 40 s vale por alvo, e o timeout do hook é de 60 s para a linha inteira. Uma linha com `git commit` e `git push` lentos estoura o hook, e o Claude Code libera o comando sem aviso no card. O handoff já listava o risco. Mantido como está (falha aberta, coerente com a decisão do plano); corrigi o `docs/SETUP.md`, que dizia que o card sempre recebe aviso.
- Divergência da spec, registrada e não tratada como erro: a spec previa um tipo de evento novo em `cardEvent.ts` e texto em `apps/app`. O plano (decisão 3) usou `post_update`, como o hook de branch protegida já faz. O corte de MVP continua atendido: o card recebe arquivo e linha sem o valor.

### 🟢 Sugestão / nit

- `apps/runner/src/secret-scan.ts:471`: `timedOut` vem de `error.killed`, que também fica `true` quando a saída passa de `maxBuffer`. O efeito é só a mensagem "não respondeu em 40 s" no lugar de "terminou com erro"; a falha continua aberta.
- `apps/runner/src/secret-scan.ts:158` (`pushRevisions`): `git push --tags` e `--follow-tags` não varrem as tags, e `--mirror` vira `--branches`. Fora do caminho do board, que envia só a branch do card.
- `apps/runner/src/secret-scan.ts:317`: um `git add --pathspec-from-file=-` reproduzido fica esperando o stdin do `execFile` até o timeout de 5 s. Só custa tempo.
- Corrida residual: entre a checagem do `git-common-dir` e a varredura, um processo do agente em segundo plano poderia trocar o arquivo `.git` do worktree. A janela é de milissegundos e exige processo paralelo; fica registrada.

### ✅ OK

- Sem injeção de shell: `git` e Gitleaks rodam por `execFile` com vetor de argumentos (`secret-scan.ts:457`). As revisões do push passam por `REVISION` e recusam `-` no início (`secret-scan.ts:158-180`); o intervalo vai em `--log-opts=` com `=`, então não vira flag do Gitleaks.
- Valor do segredo: `--redact` sempre (`secret-scan.ts:265`); `parseGitleaksReport` (`:213`) lê só `File`, `StartLine`, `RuleID`, `Commit` e `Fingerprint`, tira crase e caractere de controle e limita o tamanho. A nota do card passa por `maskSecrets` (`:535`). Nem o motivo para o agente nem a nota do card leem `Secret`, `Match`, `Author` ou `Email`.
- Falha aberta só onde deve: `leaks` exige relatório com achado; saída diferente de 0 sem achado, saída 0 com stderr, timeout e relatório ilegível viram `error`, deixam passar e avisam o card.
- Arquivos temporários: `mkdtemp` próprio por varredura, índice copiado e relatório dentro dele, `rm` no `finally` (`:392`). O `git add` reproduzido grava num `GIT_INDEX_FILE` dentro desse diretório e não toca o índice real.
- Push com `--not --remotes` cobre branch sem upstream (o handoff mediu com o Gitleaks real).
- Contrato: `secretScanConfigSchema` segue o formato do `sandboxConfigSchema`; `RunnerJob.secretScan` é novo e o runner trata ausência como ligado (`secretScanOf`); `isSafeSecretScan` recusa formato inválido. `apps/app` e `apps/api` passaram no typecheck com o tipo novo.
- Recusa de branch protegida continua antes da varredura (`protected-branch-hook.ts:148`). `findProtectedWrite` passou a usar `findGitWrites` sem mudar o comportamento.
- Comentários seguem `code-comments.md`; nenhum cita artefato do fluxo. Sem `error.code` novo e sem i18n.

## Correções aplicadas

| Arquivo | O que mudou |
|---------|-------------|
| `apps/runner/src/secret-scan.ts` | Tipo `ScanScope`, `isCardRepository` e `scanCardRepository` (só varre o clone do card e só reproduz `git add` feito nele). |
| `apps/runner/src/protected-branch-hook.ts` | `HookConfig.secretScan` passa a ser `ScanScope \| null`; `HookDeps.scan` recebe o escopo; o processo do hook chama `scanCardRepository`. |
| `apps/runner/src/session.ts` | `protectedBranchHookConfig` recebe o escopo pronto em vez do caminho do Gitleaks. |
| `apps/runner/src/run-job.ts` | Monta `{ gitleaks, gitCommonDir }` com o `.git` do clone, o mesmo do sandbox. |
| `apps/runner/__tests__/protectedBranchHook.test.ts`, `secretScanHook.test.ts`, `session.test.ts`, `runJob.test.ts` | Só alinhamento ao formato novo da configuração (`gitCommonDir`). Nenhum cenário novo. |
| `docs/board/CONTRACT.md` | Frase sobre a varredura limitada ao clone do card e o motivo. |
| `docs/SETUP.md` | Estouro dos 60 s do hook libera sem aviso; repositório fora do clone passa direto. |

Antes, no processo do hook: `scan: (target, gitleaks) => scanTarget(target, gitleaks, deps)`. Depois: `scan: (target, scope) => scanCardRepository(target, scope, deps)`, que devolve `{ status: "clean" }` sem rodar `git add` nem Gitleaks quando o `git-common-dir` do alvo não é o do clone.

## Raio de impacto

- `@repo/kanban-contract`: `BoardConfig.secretScan` e `RunnerJob.secretScan`. Consumidores: `apps/api` (`toRunnerJob`), `apps/runner` (`job.ts`, `session.ts`, `run-job.ts`). `apps/app` importa o pacote e passou no typecheck sem ajuste.
- `HookConfig` é lido só pelo hook, e o arquivo `protected-branch.json` é escrito pelo mesmo runner a cada execução, então o formato novo não convive com um antigo.
- `HOOK_TIMEOUT_SECONDS` de 10 para 60 vale para toda chamada do `Bash` com o hook; só pesa quando a varredura demora.

## Verificar no `/test`

1. Rodar a suíte do runner (`pnpm --filter runner test`) depois das correções desta etapa. As edições nos quatro testes foram só de formato, mas não rodei a suíte.
2. Repositório aninhado não é varrido: com o hook de verdade e o Gitleaks falso, `git init x` dentro do repositório de teste, `x/.git/config` com `[core] fsmonitor = <script que grava um arquivo marcador>`, depois `git -C x add f && git -C x commit -m y` pelo hook. Esperado: saída vazia e o marcador não existe.
3. Gitleaks real numa sessão do `claude` (item 1 do handoff): uma etapa grava uma chave montada em tempo de execução em `test/report.md` e commita. Registrar o `tool_result` da recusa, o `post_update` com arquivo e linha, e `git log -p | grep -c <prefixo>` igual a 0.
4. Tempo de cada varredura no repositório real (o handoff mediu 0,43 s num repositório de 2 commits) e, a partir disso, se uma linha com commit e push chega perto dos 60 s.
5. Estouro do timeout do hook: com um Gitleaks falso que dorme 70 s, confirmar que o Claude Code libera o comando, como o `docs/SETUP.md` agora afirma.
6. Sem Gitleaks no `PATH` de verdade: nota de início com "Varredura de segredo desligada nesta etapa".
7. `git push --all` e o caminho `--branches` (o handoff só testou o Gitleaks isolado; a regra de branch protegida recusa antes no hook).
8. `gitleaks:allow` e `.gitleaksignore` num repositório com `.gitleaks.toml` próprio.
9. Com `sandbox.enabled: true`, o hook (fora do sandbox) consegue rodar o `git add` no índice temporário e o Gitleaks, e a checagem do `git-common-dir` aceita o worktree do card.
10. Saída 0 com stderr vira `error`: conferir que um repositório com aviso de CRLF ou similar não gera aviso de falha no card a cada commit.

## Lacunas de teste

- Nenhum teste da suíte roda o Gitleaks real: continua aberta (o CI não tem o binário).
- `runQuietly` coberto só pelo teste de processo e pelo smoke manual: continua aberta.
- Nova: `scanCardRepository` e `isCardRepository` não têm teste de unidade (alvo fora do clone devolve `clean` sem rodar Gitleaks; `git add` de outro repositório é descartado da reprodução; `realpath` dos dois lados). O item 2 acima é o teste de processo correspondente.

## Decisões tomadas sem você

| Decisão | Regra |
|---------|-------|
| Corrigir na revisão a varredura em repositório fora do clone, limitando-a ao `git-common-dir` do card, em vez de devolver a etapa ao `/develop` | `least_impact` |
| Repositório fora do clone passa sem varredura e sem aviso no card (não é a branch do card) | `least_impact` |
| Manter o orçamento de 40 s por alvo e só corrigir a documentação do estouro dos 60 s | `repo_pattern` (falha aberta do plano) |

Nenhuma decisão de produto.

## Gates

- `pnpm --filter runner typecheck`: sem erro.
- `pnpm --filter api typecheck`: sem erro.
- `pnpm --filter @repo/kanban-contract typecheck`: sem erro.
- `pnpm --filter app typecheck`: sem erro.
- `pnpm check`: 1363 arquivos, sem erro.
- `pnpm --filter api test apiErrorCodes`: não rodado, porque não há `error.code` novo.
- Suíte de testes: não faz parte desta etapa. O orquestrador rodou `pnpm --filter runner test` depois das correções, antes de commitar: 28 arquivos, 391 testes, todos passaram. O `/test` continua dono da verificação completa.

## Plano de commits

1. `fix(runner): scan secrets only in the card's clone`: `apps/runner/src/secret-scan.ts`, `apps/runner/src/protected-branch-hook.ts`, `apps/runner/src/session.ts`, `apps/runner/src/run-job.ts`, `apps/runner/__tests__/protectedBranchHook.test.ts`, `apps/runner/__tests__/secretScanHook.test.ts`, `apps/runner/__tests__/session.test.ts`, `apps/runner/__tests__/runJob.test.ts`
2. `docs: note secret scan limits to the card clone and hook timeout`: `docs/board/CONTRACT.md`, `docs/SETUP.md`
3. `docs(features): runner-secret-scan`: `docs/features/runner-secret-scan/review/review.md`, `docs/features/runner-secret-scan/STATE.md`

## Commits realizados

- `b8618bfb` fix(runner): scan secrets only in the card's clone
- `31cab7b5` docs: note secret scan limits to the card clone and hook timeout
- `docs(features): runner-secret-scan`, com este arquivo e o `STATE.md`

Os três foram enviados para `origin/feat/runner-secret-scan` no fim da etapa, como o modo board prevê.
