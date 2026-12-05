# Handoff do develop: runner-sandbox

Rodada `/cycle`, sem ninguém no teclado. Nada foi commitado e nenhuma branch foi criada; tudo está no working tree
de `feat/ui-ux-polish`.

## Blueprint → arquivos

| Item do plano | Arquivos |
|---------------|----------|
| 10.1 Contrato | `packages/kanban-contract/src/boardConfig.ts` (`MAX_SANDBOX_DOMAINS`, `SANDBOX_DOMAIN`, `SANDBOX_BASE_DOMAINS`, `sandboxConfigSchema`, chave `sandbox`, `sandboxAllowedDomains`), `src/runner.ts` (`sandbox_unavailable` em `RUNNER_EXITS`, `sandboxed` opcional no `runnerFinishSchema`, `RunnerJob.sandbox`, `endReasonOfRunnerExit`), `src/run.ts` (`sandbox_unavailable` em `RUN_END_REASONS`, fora de `RETRYABLE_END_REASONS`) |
| SDK | `packages/sdk/src/types/board/run.ts` (`RunDTO.sandboxed: boolean \| null`) |
| 10.3 Persistência | `apps/api/(shared)/mappers/run.mapper.ts` (`RunRecord.sandboxed`, `newRunDocument` com `null`, `toDTO` aceita só booleano, `toRunDTO`), `apps/api/(shared)/repositories/runner.repository.ts` (`RunnerFinishWrite.sandboxed`, gravado na mesma transação de `turns`) |
| 4 / 10.4 API | `apps/api/(shared)/lib/runner/runner-job.ts` (`sandbox` no job), `apps/api/(shared)/lib/runner/runner-finish.ts` (`EXIT_NOTE.sandbox_unavailable`, linha de sandbox na nota), `apps/api/app/(routes)/runner/runs/[runId]/finish/route.ts` (repassa `sandboxed ?? null`; lê o board só no ramo `recorded` + `card`) |
| 5 / 10.5 Runner | `apps/runner/src/sandbox.ts` (novo: `sandboxSupport`, `onPath`, `sandboxOf`, `isSafeSandbox`, `deniedReadPaths`, `readDenyRules`, `sandboxSettings`), `src/session.ts` (`deniedTools(job, home)`, `sessionSettings`, tipo `SessionFiles`), `src/run-job.ts` (`SandboxUnavailable`, `assertSandboxReady`, `writeSessionSettings`, `sandboxed` no `finish`), `src/job.ts` (`isSafeSandbox` no `isSafeJob`), `src/report.ts` (`REASON.sandbox_unavailable`, sufixo "com sandbox" no `startNote`) |
| 6 / 10.6 App | `boards/(components)/BoardSandboxSummary.tsx` (novo), `boards/(components)/BoardRulesSummary.tsx` (item "Sandbox das sessões"), `boards/(components)/cardRunReason.ts` (`sandbox_unavailable`), `boards/(pages)/[id]/settings/BoardSettingsClient.tsx` (seção nova depois de "Etapas") |
| 7 i18n | `packages/internationalization/translations/apps/app/pages/common/boards.ts`: `wizard.rules.sandbox*`, `board.card.runReason.sandboxUnavailable`, `discoveries.detail.failed.sandbox_unavailable`, `settings.sandbox.*`, `settings.help.sandbox` |
| 10.7 Kit e docs | `kit/.kanban/board.yml` (bloco comentado), `docs/board/CONTRACT.md`, `docs/board/DECISIONS.md`, `docs/PRE-PRODUCTION.md`, `docs/board/ARCHITECTURE.md` |

Testes: `packages/kanban-contract/__tests__/{boardConfig,runner,run}.test.ts`;
`apps/api/__tests__/{runnerJob,runnerRoutes,runMapper}.test.ts` mais `sandboxed: null` nas fixtures
`runnerFixtures.ts` e `orchestratorDecide.test.ts`; `apps/runner/__tests__/sandbox.test.ts` (novo),
`session.test.ts`, `runJob.test.ts`, `fixtures.ts`; `apps/runner/scripts/stub-agent.mjs` (copia o `--settings`
quando `STUB_SETTINGS_COPY` está definido); `apps/app/__tests__/{cardRunActions,boardFlowSettingsForm}.test.tsx`.

## Contrato e raio de impacto

- `RunnerJob` ganhou `sandbox` obrigatório no tipo. Quem monta: `toRunnerJob` (API). Quem consome: o runner, que
  aceita a ausência (API antiga) como sandbox desligado.
- `RunnerExit` e `RunEndReason` ganharam `sandbox_unavailable`. Consumidores exaustivos atualizados: `EXIT_NOTE`
  (API), `REASON` (runner), `discoveries.detail.failed` (i18n, usado em `DiscoveryNotices.tsx`). `cardRunReason`
  não é exaustivo e ganhou o ramo.
- `runnerFinishSchema.sandboxed` é opcional; runner antigo continua passando na validação.
- `RunDTO.sandboxed` é campo novo; nenhum consumidor no app lê ele ainda (a linha do tempo vem pronta na nota).
- `BoardConfig.sandbox` sempre existe depois do parse (`prefault`), então boards salvos ganham o valor desligado na
  leitura.

## Códigos de erro novos

Nenhum. `apiErrors` não mudou. A recusa chega pelo `complete_stage` como `runnerExit`.

## Desvios em relação ao plano

1. **A recusa por sandbox acontece em `runJob`, antes de clonar, e não dentro de `runSession`.** O plano pôs a
   checagem antes de escrever `mcp.json`, o que deixaria o runner clonar, criar worktree, postar a nota de início e
   rodar o `environment.install` de uma etapa que ele vai recusar de qualquer forma. A checagem fica logo depois do
   `blockedReason`. O teste "refuses it when the runner skips permission checks" confere que `<home>/repos` não existe
   e que nenhum `post_update` saiu.
2. **`buildAgentArgs(job, mcpConfigPath, permissions, { settingsPath, runnerHome })`.** O plano somava um 5º
   parâmetro; o Biome (`useMaxParams`, limite 4) recusou, então `settingsPath` e a home viraram o objeto
   `SessionFiles`.
3. **`--disallowedTools` passa a ir em toda sessão**, card incluído, porque as regras de leitura valem sempre. O
   teste antigo "adds no denial to a card session" virou "denies a card session only the reads of the runner's
   secrets".
4. **`BoardSandboxSummary` usa uma `dl` sem borda própria**, não a grade com borda do `BoardRulesSummary`. A seção já
   é um cartão (`SettingsSection` com borda e fundo), e a grade com borda viraria caixa dentro de caixa.
5. **`JobContext.checkSandbox` opcional**, só para os testes responderem sem olhar a máquina (o CI Linux não tem
   `bwrap`). Sem ele, o runner usa `sandboxSupport(process.platform, onPath)`.
6. **O sandbox vale também para descobertas.** O plano não separou; `toRunnerJob` manda o bloco para todo `kind` e o
   runner aplica igual. A descoberta não tem script de upload, e o `allowRead` do `bin` fica sem efeito.
7. **`docs/board/ARCHITECTURE.md` atualizado** (lista de motivos de fim, motivos que não repetem, campo `sandboxed`
   do `run`). O plano não listava esse arquivo, mas ele enumera `RUN_END_REASONS` e passaria a mentir.

Nenhuma decisão do plano pareceu errada a ponto de ser corrigida. Ver o ponto sobre prefixo de caminho em
"A verificar no `/test`".

## Caminho degradado (sem o pré-requisito)

| Situação | Comportamento | Instrumento |
|----------|---------------|-------------|
| API antiga, sem `sandbox` no job | runner trata como desligado; `isSafeJob` aceita | `sandbox.test.ts` "reads a job from an API without the block as sandbox off" |
| Board sem o bloco | nenhuma chave `sandbox` no `settings.json`; `finish` com `sandboxed: false` | `runJob.test.ts` "reports a session without sandbox for a board that does not ask" (lê a cópia do `--settings` feita pelo stub) |
| Runner com `--dangerously-skip-permissions` e board com sandbox | `complete_stage` com `runnerExit: "sandbox_unavailable"`, sem clone, sem `post_update`, `finish` sem `sandboxed` | `runJob.test.ts` "refuses it when the runner skips permission checks…" |
| Mesmo runner, board sem sandbox | roda normal, `sandboxed: false` | `runJob.test.ts` "runs a board without sandbox normally…" |
| Máquina sem `bwrap`/`socat` | `sandbox_unavailable` com o texto do que instalar | `runJob.test.ts` "refuses it on a machine without the sandbox…" (com `checkSandbox` injetado) e `sandbox.test.ts` (`sandboxSupport` com `platform`/`has` injetados) |
| Runner antigo, board com sandbox | `sandboxed` gravado `null`; nota "O board pede sandbox, mas este runner não informou se usou: atualize o runner." | `runnerRoutes.test.ts` "records null and asks for an update…" |
| `sandbox_unavailable` não repete | `isRetryableFailure("failed", "sandbox_unavailable") === false` | `run.test.ts` |

## Validação

Todos os comandos sem `--force`.

- `pnpm turbo run typecheck test --filter=@repo/kanban-contract --filter=@repo/sdk --filter=api --filter=runner --filter=app --filter=@repo/internationalization`:
  18 tarefas ok. Testes: kanban-contract 464, sdk 16, api 1942 (148 arquivos, inclui `apiErrorCodesTranslated`),
  runner 296 (25 arquivos), app 1291 (151 arquivos), internationalization 33.
- Depois da última correção de lint: `pnpm turbo run test typecheck --filter=runner --filter=app`, 13 tarefas ok,
  mesmos números de runner e app.
- `pnpm check`: limpo ("Checked 1275 files", sem erro), depois de `pnpm fix` e de três correções manuais
  (`noShadow` num teste do app, `noMagicNumbers` num teste do runner, `useMaxParams` em `buildAgentArgs`).
- `kit/.kanban/board.yml`: um teste descartável com `parseBoardConfigYaml` deu `ok: true` e
  `sandbox: { enabled: false, allowedDomains: [] }` com o bloco comentado, e `ok: true` com
  `{ enabled: true, allowedDomains: ["pypi.org"] }` com o bloco descomentado. O arquivo do teste foi apagado.
- Nenhum app foi subido. Não houve smoke de browser nem sessão real do `claude`.

## Skills de design

Configuração, seção "Sandbox das sessões": não invoquei `hallmark`, `anti-ui-slop` nem as outras skills de design.
A mudança é uma seção só de leitura que reaproveita `SettingsSection` e `SettingsHelp`, sem direção visual nova
(o plano já previa isso). Estados: carregando e erro são os da página (`Container`); a seção cobre ligado,
desligado e sem domínios extras ("—"). Domínio longo usa `break-all`.

## A verificar no `/test`

1. **Prefixo de caminho no bloco `sandbox.filesystem`.** O runner escreve caminhos absolutos com uma barra
   (`/Users/…/runners`), seguindo o plano ("`/x` é absoluto nesse bloco"). Nas regras de permissão (`Read(...)`) ele
   usa `//`. Se o Claude Code ler `/x` no bloco do sandbox como relativo ao arquivo de settings, o `denyRead`, o
   `allowRead` e o `allowWrite` não valem. Repro: roteiro 1 e 2 da seção 10 do plano, com o `settings.json` gerado
   por `sessionSettings` + `sandboxSettings`.
2. `cat <home>/runners/probe.json` e `curl https://example.com` recusados dentro do sandbox (`claude -p --model haiku
   --settings <arquivo>`).
3. `git commit` e `git push` para remoto `file://` dentro do sandbox (prova o `allowWrite` do `.git` do clone).
   Push para o GitHub com o `gh` como helper só numa etapa real.
4. Ferramenta Read negada em `<home>/runners/probe.json` com sandbox desligado e com `--dangerously-skip-permissions`.
5. `.claude/settings.json` do repositório com `"sandbox": { "enabled": false }` não desliga o bloco do `--settings`.
6. No macOS, home do runner atrás de link simbólico (`/tmp` → `/private/tmp`): se o Seatbelt compara o caminho
   real, o `denyRead` com o caminho do link pode não valer. O padrão `~/.agent-board-runner` não tem link.
7. Host da API `localhost:3002`: o runner põe só o `hostname` (`localhost`) na lista de rede. Conferir que o
   `agent-board-upload` alcança a API com a porta.
8. Browser (claro, escuro, 390 px): Configuração de um board com o bloco ligado e dois domínios, de outro sem o
   bloco, e o resumo do assistente de novo board. Nenhum seed com sandbox foi criado.
9. Card com `endReason: "sandbox_unavailable"` mostrando "Esta máquina não roda o sandbox que o board pede…".
   Só medido em teste de função (`cardRunActions.test.tsx`), não na tela.

## Lacunas de teste conhecidas

- Nenhum teste roda o Claude Code de verdade: todo o comportamento do sandbox (rede, leitura, escrita do git,
  precedência do `--settings`) é do CLI e fica para o `/test` ou para o `PRE-PRODUCTION.md`.
- `onPath` foi testado com `sh` em `/bin`; não há teste de `sandboxSupport` contra a máquina real.
- Não há teste da página `BoardSettingsClient` com a seção nova; só do componente `BoardSandboxSummary`.

## Riscos registrados (sem mitigação neste corte)

- O `environment.install` roda pelo runner antes da sessão, fora do sandbox.
- Hooks e servidores MCP do repositório rodam fora do sandbox.
- `~/.config/gh`, `~/.aws` e `~/.npmrc` continuam legíveis.
- Bash sem sandbox lê a pasta do runner se o comando estiver na lista `allow` do repositório (documentado no
  `CONTRACT.md`).

## Decisões em aberto

Nenhuma nova. As nove do plano (P1 a P9) continuam como estão.

## Deploy

A API vai antes de qualquer runner atualizado; entrada nova em `docs/PRE-PRODUCTION.md`, "Sandbox das sessões do
runner".
