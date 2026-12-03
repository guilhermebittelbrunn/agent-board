# Revisão: runner-sandbox

Rodada `/cycle`, sem ninguém no teclado. Nada foi commitado; as correções estão no working tree.

## Branch

`feat/ui-ux-polish`, reutilizada. O usuário aprovou essa branch para receber todas as specs desta rodada numa PR
só, então ela não foi renomeada nem trocada. O nome não segue `<project>/<type>/<title>` com `project`, mas
`feat/<title>` é a forma sem prefixo que o regex aceita; a validação fica registrada como "aprovada pelo
usuário".

## Achados

| Sev. | Onde | Problema | Ação |
|------|------|----------|------|
| 🔴 | `apps/runner/src/sandbox.ts:147` | `allowWrite` no `.git` inteiro do clone deixava a sessão gravar `.git/hooks/*` e `.git/config` (`core.fsmonitor`, `core.hooksPath`). O runner roda `git fetch`, `git worktree add` e `git worktree remove` nesse clone fora do sandbox, então o que a sessão plantasse ali rodaria com o acesso do runner na etapa seguinte, inclusive de outro card do mesmo repositório. É uma saída do sandbox. A lista de caminhos protegidos do Claude Code cobre `hooks` e `config` só do `.git` do diretório de trabalho, e o do worktree é um arquivo. | Corrigido: `denyWrite` com `<.git>/config` e `<.git>/hooks`. Efeito colateral: o `git push -u` dentro da sessão não grava o upstream (ver "Verificar no `/test`", item 3). |
| 🟡 | `apps/runner/src/sandbox.ts:141` | Sem `strictAllowlist`, um host fora da lista é decidido pelo modo de permissão. Em `acceptEdits` a doc diz que ele pergunta; numa sessão `-p` sem ninguém, o resultado não está documentado (pode recusar ou esperar até o prazo). | Corrigido: `network.strictAllowlist: true`, que recusa em qualquer modo. A doc aceita a chave no `--settings` (Claude Code 2.1.219+). |
| 🟡 | `apps/api/(shared)/lib/runner/runner-finish.ts:26` | O runner novo omite `sandboxed` sempre que a sessão não abre, inclusive na própria recusa `sandbox_unavailable` e em falha de clone. A nota lia isso como runner antigo e mandava "atualize o runner" para quem já está atualizado. | Corrigido: a nota de atualização só sai quando houve sessão (`sessionId` presente ou `turns > 0`). |
| 🟢 | `apps/api/app/(routes)/runner/runs/[runId]/finish/route.ts:58` | Todo `finish` de card lia o board no Firestore, mesmo quando o runner já mandou `sandboxed`. A cota de leitura do plano gratuito já foi gargalo em produção. | Corrigido: a leitura só acontece quando `sandboxed` não veio (helper `asksForSandbox`). |
| 🟡 | `apps/api/(shared)/lib/runner/runner-job.ts:39` | Runner antigo pega job de board com sandbox e roda sem ele; o aviso só aparece depois, na nota. | Mantido: decisão P4 do plano (menor raio de impacto). Registrado em "Decisões em aberto". |
| 🟡 | `docs/PRE-PRODUCTION.md` | A regra "o `--settings` com `allowUnsandboxedCommands: false` torna o sandbox exigido e ignora o que o repositório afrouxa" vale a partir do Claude Code 2.1.285. Antes disso, um `.claude/settings.json` do repositório soma `excludedCommands`, `allowWrite` e `allowedDomains`. O runner não confere a versão. | Documentado no `PRE-PRODUCTION.md`. Checar a versão no runner fica como decisão em aberto. |
| 🟢 | `apps/runner/src/sandbox.ts:96` | `repos/` e `worktrees/` de outros boards continuam legíveis para a sessão. | Fora do corte (P6). |
| 🟢 | `apps/runner/src/sandbox.ts:101` | `~/.ssh` negado quebra git por SSH (remoto `git@`, `url.insteadOf`) num board com sandbox; o proxy também não passa SSH. | Sem mudança; o `repoBase` padrão é https. Vai para o `/test` como observação. |
| 🟢 | `apps/runner/src/sandbox.ts:6` | `SANDBOX_DOMAIN` é cópia do regex do contrato. Hoje são idênticos. | Mantido: o runner não importa o contrato em tempo de execução (mesmo padrão de `RUN_KINDS`). Lacuna de teste abaixo. |
| 🟢 | `packages/kanban-contract/src/boardConfig.ts:29` | `SANDBOX_DOMAIN` aceita IP, inclusive `169.254.169.254`, e curinga como `*.com`. | Mantido: é escolha de quem escreve o `board.yml` na base. |
| ❌ | `packages/kanban-contract/src/boardConfig.ts:29` | O `/code-review` apontou que `host:porta` não casaria no proxy. | Não procede: a doc de sandbox usa `"myapp.test:3000"` em `allowedDomains`. |

Superfície de segurança coberta em modo guidance: leitura de segredos do runner, token em `runs/<id>/mcp.json`,
rede, `--dangerously-skip-permissions`, `--disallowedTools` e `--settings` contra as configurações do repositório.
Fonte: `code.claude.com/docs/en/sandboxing.md` e `settings-reference.md`, lidas nesta revisão.

UI (`web-design-guidelines` e as regras de `review-animations`): `BoardSandboxSummary` é uma `dl` com `dt`/`dd`,
`translate="no"` nos domínios, `break-all` para domínio longo e nenhuma animação. Nada a corrigir.

## Correções aplicadas

- `apps/runner/src/sandbox.ts`: `network.strictAllowlist: true` e `filesystem.denyWrite` com `config` e `hooks` do
  `.git` do clone; comentário da função explica o porquê.
- `apps/api/(shared)/lib/runner/runner-finish.ts`: `sandboxNote` recebe o `input` inteiro e só pede atualização do
  runner quando a sessão abriu.
- `apps/api/app/(routes)/runner/runs/[runId]/finish/route.ts`: `asksForSandbox(boardId)`, chamado só quando o
  runner não mandou `sandboxed`.
- `docs/board/CONTRACT.md`: `strictAllowlist`, o `denyWrite` do `.git` e a consequência para o `git push -u`.
- `docs/PRE-PRODUCTION.md`: Claude Code 2.1.285 ou mais novo, e o que acontece numa versão anterior.

## Raio de impacto

- `@repo/kanban-contract`: `RunnerJob.sandbox` (montado em `toRunnerJob`, lido pelo runner, que aceita ausência),
  `RUNNER_EXITS`/`RUN_END_REASONS` com `sandbox_unavailable` (consumidores exaustivos `EXIT_NOTE`, `REASON` e
  `discoveries.detail.failed` atualizados), `runnerFinishSchema.sandboxed` opcional, `BoardConfig.sandbox` com
  `prefault`.
- `@repo/sdk`: `RunDTO.sandboxed`, sem leitor no app.
- Typecheck de api, runner, app, kanban-contract e sdk passa.

## Verificar no `/test`

Veredito por item do handoff:

1. **Prefixo `/x` no bloco `sandbox.filesystem`**: fechado por leitura. A doc diz que `/tmp/build` é absoluto
   nesse bloco e que `/path` relativo ao projeto vale só para regras `Read`/`Edit`, que usam `//`. O código segue
   isso nos dois lugares. Nada a medir.
2. **`cat <home>/runners/probe.json` e `curl https://example.com` recusados**: continua aberto. Repro: roteiro 1
   da seção 10 do plano, agora com `strictAllowlist`; o `curl` tem de falhar na hora, sem esperar.
3. **`git commit` e `git push` para remoto `file://`**: continua aberto e passou a ser o de maior risco. Medir
   também `git push -u origin <branch>`: com `.git/config` em `denyWrite`, o push deve subir e o upstream não deve
   ser gravado. Anotar o código de saída do `git push -u` (se for diferente de zero, o agente lê como falha) e se
   um `git push origin <branch>` explícito resolve. Conferir ainda que `echo x > <clone>/.git/hooks/post-checkout`
   e `git config core.fsmonitor x` são recusados dentro do sandbox.
4. **Read negado com sandbox desligado e com `--dangerously-skip-permissions`**: continua aberto (é regra de
   permissão do CLI).
5. **`.claude/settings.json` do repositório com `sandbox.enabled: false`**: parcialmente fechado por leitura. A doc
   diz que `allowUnsandboxedCommands: false` no `--settings` torna o sandbox exigido e que o repositório não
   desliga nem afrouxa, a partir da 2.1.285. Medir com a versão instalada (`claude --version`), mais um
   `excludedCommands: ["*"]` no repositório.
6. **Home do runner atrás de link simbólico no macOS**: fechado por leitura. A doc diz que, no macOS, um caminho
   negado que passa por link também nega o caminho real.
7. **`agent-board-upload` contra `localhost:3002`**: a doc indica que vai falhar. No Linux o `localhost` do
   comando é privado; no macOS a conexão direta ao localhost precisa de `allowLocalBinding`, que o runner não
   liga (e não deve: abre todas as portas locais). Só afeta API em localhost (desenvolvimento). Medir e, se
   confirmado, registrar como limitação conhecida, não como defeito.
8. **Browser (claro, escuro, 390 px)**: continua aberto, sem mudança de UI nesta revisão.
9. **Card com `endReason: "sandbox_unavailable"` na tela**: continua aberto.
10. **Novo: nota do `finish` na recusa.** Board com sandbox, runner com `--dangerously-skip-permissions`: a linha do
    tempo deve ter "Recusada pelo runner: a máquina não roda o sandbox que o board pede." e não deve ter
    "atualize o runner".

## Lacunas de teste

- Comportamento real do CLI (rede, leitura, escrita do git, precedência do `--settings`): continua aberta, coberta
  pelos itens 2 a 5.
- `sandboxSupport` contra a máquina real: continua aberta.
- Teste da página `BoardSettingsClient` com a seção nova: continua aberta.
- Novas, das correções desta revisão:
  - `sandbox.test.ts`: `strictAllowlist: true` e `denyWrite` com `<.git>/config` e `<.git>/hooks`. Os testes atuais
    usam `toMatchObject` e não falham sem essas chaves.
  - `runnerRoutes.test.ts`: `finish` com `exit: "sandbox_unavailable"`, `turns: 0` e sem `sessionId` em board com
    sandbox não traz "atualize o runner"; `finish` com `sandboxed: true` não chama `findBoardMock`.
  - Um teste que compare `SANDBOX_DOMAIN` do runner com o do contrato.

## Decisões em aberto

1. **Runner antigo em board com sandbox (P4).** Ele roda sem sandbox e o aviso vem depois. Recomendação: manter
   neste corte; bloquear no claim vira spec própria.
2. **Conferir a versão do Claude Code no runner** (2.1.285+ para o repositório não afrouxar o sandbox).
   Recomendação: spec própria; por ora fica no `PRE-PRODUCTION.md`.
3. **"Sessão sem sandbox." em todo board sem sandbox.** O critério de aceite pede a linha, mas ela vira ruído na
   linha do tempo de quem nunca ligou o sandbox. Recomendação: manter agora (é o critério) e reavaliar depois do
   `/test`.
4. **`~/.claude/.credentials.json` legível dentro do sandbox no Linux** (a credencial da assinatura, que o CLI lê
   fora do sandbox). Com `github.com` liberado dá para exfiltrar. Recomendação: avaliar junto com `~/.config/gh`
   e `~/.aws`, que já estão nos riscos do plano.

## Gates

- `pnpm turbo run typecheck --filter=api --filter=runner --filter=app --filter=@repo/kanban-contract --filter=@repo/sdk`:
  5 tarefas ok.
- `pnpm check`: 1275 arquivos, sem erro.
- `pnpm --filter api test apiErrorCodes`: 2 testes ok (nenhum código novo).
- Suíte de testes não rodada aqui; os números do handoff são do código antes das correções.

## Plano de commits

1. `feat(kanban-contract): add sandbox block to board config and sandbox_unavailable exit`:
   `packages/kanban-contract/src/boardConfig.ts`, `packages/kanban-contract/src/run.ts`,
   `packages/kanban-contract/src/runner.ts`, `packages/kanban-contract/__tests__/boardConfig.test.ts`,
   `packages/kanban-contract/__tests__/run.test.ts`, `packages/kanban-contract/__tests__/runner.test.ts`
2. `feat(sdk): expose whether a run was sandboxed`: `packages/sdk/src/types/board/run.ts`
3. `feat(api): send the sandbox block to runners and record sandboxed runs`:
   `apps/api/(shared)/lib/runner/runner-finish.ts`, `apps/api/(shared)/lib/runner/runner-job.ts`,
   `apps/api/(shared)/mappers/run.mapper.ts`, `apps/api/(shared)/repositories/runner.repository.ts`,
   `apps/api/app/(routes)/runner/runs/[runId]/finish/route.ts`, `apps/api/__tests__/orchestratorDecide.test.ts`,
   `apps/api/__tests__/runMapper.test.ts`, `apps/api/__tests__/runnerFixtures.ts`,
   `apps/api/__tests__/runnerJob.test.ts`, `apps/api/__tests__/runnerRoutes.test.ts`
4. `feat(runner): run sessions in the Claude Code sandbox and deny reads of runner secrets`:
   `apps/runner/src/sandbox.ts`, `apps/runner/src/session.ts`, `apps/runner/src/run-job.ts`,
   `apps/runner/src/job.ts`, `apps/runner/src/report.ts`, `apps/runner/scripts/stub-agent.mjs`,
   `apps/runner/__tests__/sandbox.test.ts`, `apps/runner/__tests__/session.test.ts`,
   `apps/runner/__tests__/runJob.test.ts`, `apps/runner/__tests__/fixtures.ts`
5. `feat(app): show the board sandbox in settings and the new failure reason`:
   `boards/(components)/BoardSandboxSummary.tsx`, `boards/(components)/BoardRulesSummary.tsx`,
   `boards/(components)/cardRunReason.ts`, `boards/(pages)/[id]/settings/BoardSettingsClient.tsx` (todos sob
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/`), `apps/app/__tests__/boardFlowSettingsForm.test.tsx`,
   `apps/app/__tests__/cardRunActions.test.tsx`
6. `feat(internationalization): add sandbox copy for board settings and run reasons`:
   `packages/internationalization/translations/apps/app/pages/common/boards.ts`
7. `docs: document the runner sandbox`: `kit/.kanban/board.yml`, `docs/board/CONTRACT.md`,
   `docs/board/DECISIONS.md`, `docs/board/ARCHITECTURE.md`, `docs/PRE-PRODUCTION.md`
8. `docs(features): runner-sandbox`: `docs/features/runner-sandbox/`

Commits realizados: _(o orquestrador preenche)_
