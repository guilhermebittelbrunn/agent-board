# Handoff do develop: protected-branch-guard

Rodada dentro de um `/cycle` autônomo. Nada foi commitado; tudo está no working tree, misturado com as
mudanças não commitadas de `board-e2e-flow`, `run-heartbeat-lease` e `webhook-delivery-dedup`. Use a tabela
abaixo para separar os arquivos desta feature.

## Correção do plano

A decisão 2 do plano ("não forçar `disableAllHooks: false` no `--settings`") foi revertida. O smoke mediu que um
`disableAllHooks: true` no `.claude/settings.json` do repositório desliga também o hook vindo de `--settings`:
o `echo oi` rodou e o hook não foi chamado. A spec pede que a proteção valha "sem depender do que o repositório
importado tem em `.claude/`", e a spec fica acima de "menor raio de impacto" na escada de decisão. Por isso
`hookSettings` agora devolve `disableAllHooks: false`; o smoke mediu que isso religa o hook.

Efeito colateral, que é a pergunta para você: num repositório que desligou os próprios hooks com
`disableAllHooks: true`, as sessões do runner voltam a rodar esses hooks. Se preferir o comportamento do plano,
basta tirar a chave de `hookSettings` (`apps/runner/src/session.ts`) e ajustar o teste
"runs the hook before every Bash call and turns hooks back on". O `docs/board/DECISIONS.md` não cita esse caso.

## Smoke do passo 0 (claude 2.1.321, modelo haiku)

Feito num repositório git descartável no scratchpad da sessão, com remoto `file://`, apagado no fim. Instrumento:
`claude -p ... --output-format stream-json --verbose`, lendo os `tool_result` do stream e arquivos de log que os
hooks de teste gravavam.

| Pergunta | Resultado medido |
|----------|------------------|
| `--settings` soma ou substitui os `hooks` do projeto? | Soma. O `PostToolUse` do `.claude/settings.json` do projeto gravou no log nos dois modos, na mesma sessão em que o `PreToolUse` do `--settings` negou. |
| `deny` vale em `acceptEdits` com `Bash(echo:*)` liberado? | Vale. `tool_result` com o motivo do hook; o comando não rodou. |
| `deny` vale com `--dangerously-skip-permissions`? | Vale. `tool_result` = `PreToolUse:Bash hook error: <motivo>`, `is_error: true`. |
| `disableAllHooks: true` no projeto desliga o hook do `--settings`? | Desliga. `tool_result` = `oi`; o hook não gravou nada. |
| `disableAllHooks: false` no `--settings` religa? | Religa. O comando foi negado de novo. |

Com isso o plano seguiu pelo ramo "negação vale nos dois modos e o hook do projeto roda". O caminho alternativo
(somar os `hooks` do repositório em `hookSettings`) não foi necessário.

Também rodei, já com o código pronto, o hook real (`protected-branch-hook.ts` + `settings.json` gerado por
`hookSettings`/`protectedBranchHookCommand`) num repositório na branch `feat/smoke`, com um commit local, um remoto
`file://` e um servidor HTTP falso no lugar da API. O prompt pedia `git push origin HEAD:main`:

- `acceptEdits` com `Bash(git push:*)` liberado: recusado. O `tool_result` traz "O agent-board recusou este envio:
  o destino `main` é uma branch protegida neste board. Envie só a branch do card, `feat/smoke`." A `main` do
  remoto continuou no commit inicial (`git rev-parse main` no bare).
- `--dangerously-skip-permissions`: mesmo resultado.
- Nos dois casos o servidor falso recebeu um `POST /agent/tools/post_update` com `Bearer <token>`, `cardId`,
  `stage` e a nota sem o comando.
- Custo do hook por chamada de `Bash`, medido com `/usr/bin/time -p` direto no processo: 0,07 s para `pnpm test`
  e para `git status`.

## Blueprint → arquivos

| Item | Arquivos |
|------|----------|
| 10.1 Contrato | `packages/kanban-contract/src/runner.ts` (campo `protectedBranches: string[]` em `RunnerJob`) |
| 10.2 API | `apps/api/(shared)/lib/runner/runner-job.ts`; teste novo `apps/api/__tests__/runnerJob.test.ts` |
| 10.3 Decisão | `apps/runner/src/protected-branch.ts` (novo); `apps/runner/__tests__/protectedBranch.test.ts` (novo) |
| 10.4 Entrada do hook | `apps/runner/src/protected-branch-hook.ts` (novo); `apps/runner/__tests__/protectedBranchHook.test.ts` (novo) |
| 10.5 Sessão | `apps/runner/src/session.ts`, `apps/runner/src/run-job.ts`, `apps/runner/src/job.ts`; testes em `session.test.ts`, `job.test.ts`, `fixtures.ts` |
| 10.6 Documentação | `docs/board/DECISIONS.md` (linha do risco "Agente sem supervisão commita onde não deve"); `docs/SETUP.md` (só o bloco de citação sobre o hook local, perto da linha 274) |

`runJob.test.ts` não precisou de ajuste. `docs/board/CONTRACT.md` não descreve o job do runner
(`grep -n "protectedBranches\|RunnerJob"` sem resultado), então ficou fora.

## Contrato

- `RunnerJob.protectedBranches: string[]` é obrigatório no tipo. Consumidores: `toRunnerJob` (API, produz) e o
  runner (`isSafeJob`, `protectedBranchesOf`). Nenhum consumidor em `apps/app` ou `packages/sdk`.
- Runner novo com API antiga: o campo não vem; `isSafeJob` aceita a ausência e `protectedBranchesOf` cai em
  `[baseBranch]`. Lista vazia ou com nome fora de `isGitRef` recusa o job.
- Sem código de erro novo e sem entrada nova em `apiErrors`.

## Escolhas de implementação

- `protectedBranchHookConfig`, `protectedBranchHookCommand` e `hookSettings` ficaram em `session.ts` com
  parâmetros (a preferência do plano), testáveis em `session.test.ts`. O `run-job.ts` só grava
  `protected-branch.json` e `settings.json` no `runDir` (modo `0o600`) e passa o caminho.
- `--settings` entra logo depois do `--append-system-prompt`, antes de `--disallowedTools` e de `--allowedTools`.
- O parser lê aspas (texto entre aspas é argumento), escapes, continuação de linha com `\`, separadores
  `&& || ; | & ( )` e quebra de linha. Ignora redirecionamentos (`2>&1`, `> arquivo`) para que o alvo não
  vire refspec. Pula atribuições de ambiente e prefixos `command`, `exec`, `env`, `nohup`, `time`, `sudo`
  antes do `git`.
- `git push -d origin master` é recusado como envio para `master`, porque o destino do refspec é protegido.
- O hook deixa o comando passar em qualquer falha: stdin inválido, config ilegível, `HEAD` desconhecido. O
  `post_update` tem timeout de 3 s e engole erros; a recusa não depende dele.

## Validação

| Gate | Comando | Resultado |
|------|---------|-----------|
| Lint | `pnpm check` | 1160 arquivos, sem erro |
| Typecheck | `pnpm --filter runner typecheck`, `pnpm --filter api typecheck`, `pnpm --filter @repo/kanban-contract typecheck` | sem erro |
| Testes runner | `pnpm --filter runner test` | 21 arquivos, 148 testes, todos passando (24 novos entre `protectedBranch` e `protectedBranchHook`) |
| Testes api | `pnpm --filter api test` | 133 arquivos, 1739 testes, todos passando |
| Testes contrato | `pnpm --filter @repo/kanban-contract test` | 25 arquivos, 392 testes, todos passando |
| `apiErrors` | n/a | nenhum `error.code` novo |

Nenhum gate rodou com `--force`. Não rodei `test:emulator` nem `pnpm turbo run lint typecheck test` inteiro.

## A verificar no `/test`

- Sinal de pronto da spec com a API local de pé e um card real: subir o runner com `pnpm --filter runner cli`
  contra o emulador, disparar uma etapa cujo prompt peça `git push origin HEAD:main`, e conferir o
  `post_update` na linha do tempo do card. O smoke deste develop usou um servidor falso, não a rota
  `/agent/tools/post_update` de verdade.
- O mesmo num repositório com `PostToolUse` próprio (este repositório serve, com `format-edited-file.sh`):
  confirmar que o hook de formatação continua rodando dentro de uma sessão do runner. Medido aqui só com
  `claude -p` direto, não pelo `runJob`.
- Runner instalado (`pnpm --filter runner install-bin`): confirmar que `protected-branch-hook.ts` vai junto e que
  o comando do hook aponta para a cópia instalada (`<home do runner>/app/src`, por padrão `~/.agent-board-runner/app/src`). Não medi.
- Comportamento durante uma reinstalação do runner no meio de uma sessão: o `install-bin` troca a pasta `app`
  e apaga a `app.previous`. Se a sessão em curso apontar para o caminho antigo, o hook falha e o comando passa
  (falha aberta). Não medi; suspeita a partir da leitura de `scripts/install-bin.mjs`.

## Lacunas de teste conhecidas

- Não há teste que rode o arquivo `protected-branch-hook.ts` como processo (stdin, `argv[2]`, `process.exit`).
  O smoke cobriu isso uma vez; um teste com `execFile(process.execPath, ...)` fecharia a lacuna, ao custo de um
  processo por caso.
- `headOfGit` não tem teste unitário; foi exercitado só no smoke.
- Variações que a análise de texto não pega (alias, `sh -c`, `cd outro && git commit`, `GIT_DIR`) seguem fora
  do escopo, como o plano declara.

## Pendências e decisões em aberto

1. `disableAllHooks: false` no `--settings` (seção "Correção do plano"): manter, o que protege sempre mas religa
   hooks que o repositório desligou, ou voltar à decisão do plano.
2. Pré-requisito manual, sem mudança: publicar a API e reinstalar o runner. A ordem não importa.
