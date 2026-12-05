# Handoff do /develop: runner-secret-scan

Plano: `analyze/plan.md`. Nada foi commitado; tudo está no working tree da branch `feat/runner-secret-scan`.

## Passo 0: smoke do Gitleaks 8.30.1

Baixei o `gitleaks_8.30.1_darwin_arm64.tar.gz` do release oficial para `/tmp/gitleaks-smoke` (fora do repositório) e conferi o SHA-256 com `shasum -a 256` contra o `gitleaks_8.30.1_checksums.txt` do mesmo release: `b40ab0ae...b6a5`, igual nos dois. O SHA fixado no `ci.yml` vale só para `linux_x64`, então a conferência desta máquina usou o arquivo de checksums do release, não o do workflow. Nada foi instalado globalmente.

Resultados, cada um medido com o binário real num repositório temporário:

- `gitleaks git --staged --redact --no-banner --log-level error --report-format json --report-path r.json .` com uma chave AWS montada em tempo de execução no índice: saída 1, relatório com `File`, `StartLine`, `RuleID`, `Fingerprint`; `Secret` e `Match` vêm como `REDACTED`.
- Sem achado: saída 0 e relatório `[]`.
- `GIT_INDEX_FILE` apontando para uma cópia do índice que recebeu o `git add`: achado presente (1 `File` no relatório) e `git diff --cached --name-only | wc -l` do índice real igual a 0.
- `gitleaks:allow` na linha e `.gitleaksignore` com a fingerprint, com `cwd` na raiz e fonte `.`: saída 0 nos dois.
- `--log-opts "<branch> --not --remotes"`: com a branch nova e o remoto sem ela, acha o commit local; depois do push real, saída 0 e `[]`. Sem remoto nenhum, `HEAD --not --remotes` acha o commit.
- Flag inexistente (`--nope`): saída 126, sem relatório.
- Achado novo, diferente do plano: quando o `git log` interno falha (revisão que não existe), o Gitleaks sai com 0, escreve `[]` e deixa a mensagem no stderr. Por isso `scanTarget` trata "saída 0 com stderr não vazio" como `error`, não como `clean`. Com `--log-level error` o stderr fica vazio nos casos normais (conferido nos casos acima).
- Mudança de forma: o intervalo vai como `--log-opts=<origens> --not --remotes`, com `=`. Sem o `=`, `--branches` no início seria lido como flag do próprio Gitleaks. Testei `--log-opts=--branches --not --remotes` direto: saída 0 e `[]` num repositório sem commit novo.
- No modo log a fingerprint traz o SHA completo do commit como prefixo (`<sha>:arquivo:regra:linha`).

Também rodei o hook de verdade (`protected-branch-hook.ts`, entrada JSON no stdin) contra o Gitleaks real, num repositório com remoto `file://`: `git add s.txt && git commit` recusado com `s.txt:1` e `aws-access-token` (0,43 s de processo por chamada, `time` do shell); o índice real continuou sem o arquivo; `git commit -am` com a chave num arquivo rastreado recusado; mesma linha com `gitleaks:allow` passou; commit sem nada passou; `git push -u origin feat/x` com commit local vazado recusado, com a branch ainda inexistente no remoto; depois do push real, `git push` passou. `git push --all` foi recusado antes pela regra de branch protegida, então o caminho `--branches` do hook ficou sem teste de ponta a ponta.

## Blueprint para arquivos

Contrato (`packages/kanban-contract`)
- `src/boardConfig.ts`: `secretScanConfigSchema` (`enabled` padrão `true`, `prefault({})`) e o campo `secretScan` no `boardConfigSchema`.
- `src/runner.ts`: `secretScan: { enabled: boolean }` em `RunnerJob`.
- `__tests__/boardConfig.test.ts`: três casos (ausente é ligado, `false` aceito, `"no"` recusado).

API (`apps/api`)
- `(shared)/lib/runner/runner-job.ts`: `toRunnerJob` envia `secretScan.enabled`.
- `__tests__/runnerJob.test.ts`: caso novo para `true` por padrão e `false` quando o board desliga.

Runner (`apps/runner`)
- `src/protected-branch.ts`: exporta `findGitWrites` (add, commit e push da linha, na ordem, com `cd` e `-C`), `GitInvocation`, `PushArgs`, `readPushArgs`; `findProtectedWrite` passou a usar `findGitWrites`, sem mudar de comportamento.
- `src/secret-scan.ts` (novo): `secretScanTargets`, `scanTarget`, `parseGitleaksReport`, `secretRefusalReason`, `secretRefusalNote`, `scanFailureNote`, `gitleaksSupport` e `runQuietly` (o `run` real, com `execFile`).
- `src/protected-branch-hook.ts`: `HookConfig.secretScan`, `HookDeps.scan`, `secretScanAnswer`; a recusa de branch protegida continua antes da varredura.
- `src/session.ts`: `HOOK_TIMEOUT_SECONDS` de 10 para 60, `secretScanOf`, `protectedBranchHookConfig(job, apiUrl, gitleaks)`.
- `src/run-job.ts`: `JobContext.checkGitleaks`, `secretScanSession` (só cartão com varredura ligada consulta o Gitleaks; aviso no terminal e motivo na nota de início quando não há), `writeSessionSettings` recebe `{ sandbox, gitleaks }`.
- `src/report.ts`: `SecretScanState` e os três estados na `startNote`.
- `src/job.ts`: `isSafeSecretScan` dentro de `isSafeJob`.
- `src/sandbox.ts`: `findOnPath`; `onPath` passou a chamá-lo.
- `scripts/stub-agent.mjs`: com `STUB_SETTINGS_COPY`, copia também o `protected-branch.json` da execução (para o teste do `runJob` ler a configuração do hook).
- Testes: `__tests__/secretScan.test.ts` e `__tests__/secretScanHook.test.ts` (novos), `__tests__/fakeGitleaks.mjs` (apoio do teste de processo), e edições em `protectedBranch.test.ts`, `protectedBranchHook.test.ts`, `session.test.ts`, `job.test.ts`, `runJob.test.ts`, `fixtures.ts`.

Documentação e kit
- `docs/SETUP.md` (subseção "Nas sessões do runner"), `docs/board/CONTRACT.md`, `docs/board/DECISIONS.md` (linha de risco), `docs/board/IMPORT.md` (campo `secretScan.enabled`), `docs/PRE-PRODUCTION.md` (entrada nova), `kit/.kanban/board.yml` (bloco comentado).

Sem `apps/app`, SDK nem i18n, como o plano previa.

## Contrato

`BoardConfig.secretScan` e `RunnerJob.secretScan` são campos novos. Quem consome: `apps/api` (`toRunnerJob`) e `apps/runner` (`job.ts`, `session.ts`, `run-job.ts`). Runner antigo ignora o campo; runner novo com API antiga trata como ligado (`secretScanOf`). O typecheck não pediu nenhum ajuste em fixtures de outros workspaces.

## Códigos de erro

Nenhum `error.code` novo, nenhuma entrada nova em `apiErrors`; por isso não rodei `pnpm --filter api test apiErrorCodes`.

## Desvios do plano

- `GitleaksSupport` não tem o campo `version`: o plano o listava, mas nada o usa.
- `ScanDeps.run` devolve também `timedOut: boolean` (o plano tinha `code`, `stdout`, `stderr`), para separar estouro de tempo de erro sem inventar um código de saída.
- `scanTarget` trata saída 0 com stderr não vazio como erro (ver passo 0).
- Intervalo do push com `--log-opts=` colado (ver passo 0).
- `startNote` tem o padrão `{ state: "on" }` (sem aviso), porque o plano deixou o padrão para o `/develop` e é o que mantém a nota atual dos chamadores que não passam o estado. O estado `on` não leva mais o caminho do Gitleaks; o caminho vai direto para a configuração do hook.
- Replay de `git add` ignora `-n`/`--dry-run` além de `-p`, `-i`, `-e`: um `add` de simulação não põe nada no índice, e reproduzi-lo recusaria commit por arquivo que não entra.
- `findGitWrites` devolve só `add`, `commit` e `push`, como o plano descreve.

## Decisões tomadas sem você

| Decisão | Regra |
|---------|-------|
| Padrão de `startNote` sem varredura informada é "ligada, sem aviso" | `least_impact` |
| `-n`/`--dry-run` do `git add` não é reproduzido no índice temporário | `least_impact` |
| Saída 0 com stderr não vazio vira erro (falha aberta com aviso no card) | `repo_pattern` (mesma falha aberta do plano, decisão 8) |
| `--log-opts=` com `=` | `least_impact` |
| `fakeGitleaks.mjs` como arquivo, não texto dentro do teste | `repo_pattern` |

Nenhuma é decisão de produto.

## Pendências e riscos conhecidos

- O orçamento de 40 s vale por alvo. Uma linha com `git commit` e `git push` pode somar mais que o `timeout` de 60 s do hook; nesse caso o Claude Code libera o comando. Não medi nenhuma varredura perto do limite.
- O hook de teste usa um Gitleaks falso; o Gitleaks real só foi exercitado à mão, como descrito no passo 0, não pela suíte.

## Validação

- `pnpm --filter runner typecheck`: sem erro.
- `pnpm --filter runner test`: 28 arquivos, 391 testes, todos passando (rodado depois dos testes novos e antes dos últimos ajustes de lint).
- `pnpm check`: sem erro (última rodada, depois dos ajustes).
- `pnpm turbo run lint typecheck test`: 27 tarefas, 27 com sucesso (26 vieram do cache, depois da última edição de código). `test:emulator` não rodei.

## A verificar no /test

1. Gitleaks real dentro de uma sessão do `claude`: o plano pede uma etapa que grave uma senha montada em tempo de execução num `test/report.md` e commite; registrar o `tool_result` da recusa, o `post_update` com arquivo e linha, e `git log -p | grep -c <prefixo>` igual a 0. Não consegui isso aqui (sem sessão real do `claude`).
2. Tempo de cada varredura no repositório real (só medi 0,43 s num repositório de 2 commits).
3. Falha aberta sem Gitleaks no `PATH`: nota de início com "Varredura de segredo desligada nesta etapa". Coberto por `runJob.test.ts` com `checkGitleaks` falso; falta o caso com o `PATH` de verdade.
4. `git push --all` e o caminho `--branches` pelo hook (a regra de branch protegida recusa antes; só o Gitleaks isolado foi testado).
5. Regra `gitleaks:allow` e `.gitleaksignore` num repositório importado com configuração própria (`.gitleaks.toml`).
6. Com `sandbox.enabled: true`, confirmar que o hook (fora do sandbox) consegue rodar `git add` no índice temporário e o Gitleaks. Não testado.

## Lacunas de teste conhecidas

- Nenhum teste da suíte roda o Gitleaks real (o `verify` do CI não tem o binário).
- `runQuietly` (o `execFile` real) só é coberto pelo teste de processo do hook e pelo smoke manual.
