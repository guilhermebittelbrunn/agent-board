# Revisão: protected-branch-guard

Rodada dentro de um `/cycle` autônomo. Escopo: só os arquivos desta feature. O working tree carrega também
`board-e2e-flow`, `run-heartbeat-lease` e `webhook-delivery-dedup` (já revisadas) e mudanças em `specs/`; nada
disso foi lido como parte da revisão nem editado.

## Branch

- Branch atual: `guilhermebittelbrunn/chore-claude-run-cycle`. O regex do padrão a recusa
  (`BRANCH INVALIDA`). Por instrução do ciclo, a revisão não criou nem trocou de branch.
- Nome definido para esta feature: `feat/protected-branch-guard`. Passou no regex (`branch OK`). Sem prefixo de
  projeto porque a feature toca `packages/kanban-contract`, `apps/api` e `apps/runner`. Não existe branch local
  com esse nome.
- Quem commitar cria a branch a partir da atual (`git switch -c feat/protected-branch-guard`) antes do primeiro
  commit.
- O índice já tem três renames preparados de outras features (`specs/features/*.md` para
  `docs/features/*/spec.md`). `git diff --cached --stat` não sai vazio; esses renames não pertencem a nenhum
  commit deste plano.

## Achados

| Severidade | Local | Problema | Ação |
|------------|-------|----------|------|
| 🟡 | `apps/runner/src/protected-branch.ts:19` | Crase não separava comandos: `` echo `git push origin main` `` virava a palavra `` `git `` e passava. | Corrigido: `` ` `` entrou em `SEPARATORS`. |
| 🟡 | `apps/runner/src/protected-branch.ts:28` | Palavra reservada antes do `git` escondia o comando: `{ git push origin main; }`, `! git push`, `if git push ...; then`, `then git commit`. | Corrigido: `{ ! if then else elif while until do` entram como prefixo, como `env` e `sudo`. |
| 🟡 | `apps/runner/src/protected-branch.ts:345` | `cd <dir> && git push` lia o HEAD do diretório da sessão. Com o clone principal do runner (que fica na base), `cd <clone> && git push` sem refspec enviava a base sem recusa. | Corrigido: `cd`/`pushd` com caminho literal muda o diretório dos comandos seguintes da mesma linha (`changedDir`, `:187`). `cd "$VAR"` continua fora. |
| 🟢 | `apps/runner/src/protected-branch.ts:181`, `protected-branch-hook.ts:84` | Num Mac com disco sem distinção de maiúsculas, `GIT push origin main` roda o git e o hook não via (`includes("git")` e `isGitProgram` diferenciavam caixa). | Corrigido: as duas checagens comparam em minúsculas. |
| 🟢 | `apps/runner/src/protected-branch.ts:388` | Em `force_push`, a nota do card citava o refspec do jeito que o agente digitou. A spec pede que o card nunca leve o comando. | Corrigido: a nota só cita o destino quando ele é um nome de branch simples (`[A-Za-z0-9._/-]`); fora disso, sai sem destino. |
| 🟢 | `apps/runner/src/protected-branch-hook.ts:130` | `process.exit(0)` logo depois de `process.stdout.write`. No macOS a escrita em pipe é assíncrona, e uma escrita pendente se perde no `exit`, o que faria a recusa sumir em silêncio. Com 300 bytes o risco é baixo, mas a falha seria aberta. | Corrigido: espera o callback da escrita antes de sair. |
| 🟢 | `apps/runner/src/protected-branch.ts:327` | O Biome acusou complexidade 16 em `findProtectedWrite` depois da correção do `cd`. | Extraídos `commitRefusal` e `gitRefusal`, sem mudar comportamento. |
| 🟢 | `docs/board/DECISIONS.md:114` | A linha não citava o `disableAllHooks: false` nem a falha aberta. | Corrigido: a mitigação diz que hooks desligados pelo repositório voltam a rodar e que o hook deixa passar quando falha. |

Nada bloqueante.

### Conferido sem achado

- Contrato: `RunnerJob.protectedBranches` só em `packages/kanban-contract/src/runner.ts:147`; `toRunnerJob`
  copia `board.config.protectedBranches`, que o schema garante não vazio (`boardConfig.ts:118`).
- `isSafeJob` (`apps/runner/src/job.ts:26`) aceita a ausência do campo e recusa lista vazia, item que não é
  string e nome fora de `isGitRef`.
- Token da execução: fica só em `<runDir>/protected-branch.json`, gravado com `0o600`
  (`run-job.ts:325`), ao lado do `mcp.json`, que já guarda o mesmo token com o mesmo modo. O `settings.json`
  (`0o600`) e a linha de comando do hook levam só caminhos, então o token não aparece em `ps`. O `runDir` é
  apagado no fim. A sessão já recebe o token em `KANBAN_RUN_TOKEN`; o arquivo não dá privilégio novo.
- `post_update` (`protected-branch-hook.ts:46`): corpo com `cardId`, `stage` e a nota. Em `commit` e `push` a
  branch citada é a do HEAD ou uma da lista protegida; em `force_push`, depois da correção, só nome simples.
- `--settings` entra antes de `--disallowedTools` e `--allowedTools`, que engolem os argumentos seguintes
  (`session.ts:131`).
- Sem código de erro novo, sem i18n, sem comentário citando o fluxo.

## Casos do parser

Pegos (lendo o código): `git push origin +main` (envio forçado), `git -c x=y push origin main`,
`git --no-pager push`, `env git push`, `FOO=1 git push`, `/usr/bin/git push`, `"git" push`, `\git push`,
separadores `; && || | &`, quebra de linha, `( ... )`, `$( ... )`, e, depois das correções, crase, `{ ...; }`,
`!`, `if/then/do` e `cd <dir> && git push`.

Limites que ficam, por serem texto e não execução (a spec e o plano já declaram a classe):

- `sh -c "git push origin main"`, `eval "..."`, alias do git, script ou `make` que chama git;
- variável no lugar do programa ou do diretório (`$G push`, `cd "$DIR"`), `$'git'`;
- prefixo com opção antes do git (`env -i git push`, `sudo -u x git push`, `time -p git push`, `xargs git push`);
- `--git-dir`/`--work-tree`/`GIT_DIR` apontando para outro repositório num `git push` sem refspec;
- comandos que criam commit sem ser `git commit` (`merge`, `cherry-pick`, `revert`, `am`). O commit fica local;
  o envio para a branch protegida continua recusado.
- em sessão `skip`, o agente pode reescrever o `protected-branch.json` ou o `settings.json` do `runDir`.

## Falha aberta

O hook deixa o comando passar em qualquer erro: stdin inválido, configuração ilegível, HEAD desconhecido,
`timeout: 10` estourado, arquivo do hook ausente. A revisão aceita assim, por três motivos:

1. Recusar em caso de erro transforma um defeito do parser em recusa de todo `Bash`, e a etapa morre sem fazer
   nada. O custo de um bug passa a ser uma etapa perdida em todo card.
2. O Claude Code já trata saída diferente de 0 e 2, e o timeout, como erro que não bloqueia. Falhar fechado
   exigiria emitir `deny` em cada `catch`, e mesmo assim o timeout e o arquivo ausente continuariam abertos.
3. A proteção do servidor é o ruleset do GitHub, que o `docs/SETUP.md` continua recomendando. O hook reduz a
   chance de o agente tentar; não substitui o ruleset.

Os casos de HEAD desconhecido não abrem o envio: com HEAD destacado, `git push` sem refspec falha no próprio
git, e refspec explícito não depende do HEAD.

A suspeita do handoff sobre reinstalar o runner no meio da sessão não se confirma lendo
`apps/runner/scripts/install-bin.mjs:58`: o caminho do hook é `<home>/app/src/protected-branch-hook.ts`, e o
`install-bin` troca a pasta `app` inteira por dois `rename` seguidos. O arquivo some só entre os dois. Depois
disso, a sessão em curso chama a cópia nova, que lê o mesmo formato de configuração.

## `disableAllHooks: false`

Efeito colateral: num repositório com `disableAllHooks: true` no `.claude/settings.json`, as sessões do runner
voltam a rodar os hooks do repositório. Como as configurações do usuário na máquina do runner também perdem
para o `--settings`, um `disableAllHooks: true` em `~/.claude/settings.json` também deixa de valer nessas
sessões.

Recomendação: manter. A spec pede que a proteção não dependa do que o repositório tem em `.claude/`, e o smoke
do develop mediu que sem a chave o hook não roda. Os hooks religados são código do próprio repositório, que o
agente já pode executar pelo `Bash`; não há privilégio novo. O efeito agora está escrito em
`docs/board/DECISIONS.md`. Se preferir o comportamento do plano, basta tirar a chave de `hookSettings`
(`apps/runner/src/session.ts:310`) e ajustar o teste correspondente em `session.test.ts`.

## Correções aplicadas

- `apps/runner/src/protected-branch.ts`: crase como separador; palavras reservadas como prefixo; `cd`/`pushd`
  mudam o diretório dos comandos seguintes; detecção do git sem diferenciar caixa; nota de `force_push` só com
  nome de branch simples; `findProtectedWrite` dividida em `commitRefusal` e `gitRefusal`.
- `apps/runner/src/protected-branch-hook.ts`: atalho sem `git` compara em minúsculas; espera a escrita do
  stdout antes do `process.exit(0)`.
- `docs/board/DECISIONS.md`: a linha do risco cita o `disableAllHooks: false` e a falha aberta.

## Raio de impacto

- `RunnerJob.protectedBranches` (obrigatório no tipo): produzido por `toRunnerJob` (`apps/api`), consumido por
  `isSafeJob` e `protectedBranchesOf` (`apps/runner`). Nenhum consumidor em `apps/app` nem em `packages/sdk`.
- Runner antigo com API nova ignora o campo. Runner novo com API antiga protege `[baseBranch]`.
- `buildAgentArgs` ganhou o parâmetro `settingsPath`; o único chamador é `run-job.ts:395`.

## Verificar no `/test`

1. Sinal de pronto da spec com a API de verdade: runner local (`pnpm --filter runner cli`) contra o emulador,
   etapa cujo prompt pede `git push origin HEAD:main`. Conferir o `tool_result` com o motivo e o `post_update`
   na linha do tempo do card. O develop usou um servidor falso.
2. Hook do projeto continua rodando dentro do `runJob`: neste repositório, editar um arquivo numa sessão do
   runner e conferir que o `format-edited-file.sh` rodou.
3. `cwd` do hook acompanha o `cd` da ferramenta `Bash` entre chamadas: numa sessão, uma chamada `cd <clone da
   base>` e outra `git push` sem refspec. Se o `cwd` do PreToolUse for sempre o diretório inicial, a recusa
   falha e isso vai para os limites.
4. Casos novos do parser, como processo real (`node --experimental-strip-types protected-branch-hook.ts
   <config>` com o JSON no stdin): `` echo `git push origin main` ``, `{ git push origin main; }`,
   `cd /repo-na-main && git push`, `GIT push origin main` (no Mac) e `git push -f origin 'x;y'` (a nota do card
   não cita o destino).
5. Runner instalado (`pnpm --filter runner install-bin`): o comando do hook aponta para
   `~/.agent-board-runner/app/src/protected-branch-hook.ts` e o arquivo existe.
6. Custo por chamada de `Bash`: o develop mediu 0,07 s com `/usr/bin/time -p`. Repetir com e sem o hook.

## Lacunas de teste

- Teste que rode o `protected-branch-hook.ts` como processo (stdin, `argv[2]`, `process.exit`): continua aberta.
  Ficou mais relevante com a espera da escrita do stdout.
- `headOfGit` sem teste unitário: continua aberta.
- Casos das correções desta revisão sem teste em `protectedBranch.test.ts`: crase, `{ ...; }`, `!`,
  `if ...; then`, `cd <dir> && git push` (HEAD lido no diretório novo), `cd ~`, `GIT push` e nota de
  `force_push` com destino que não é nome de branch. Aberta, para o `/test` cobrir.
- Variações fora da análise de texto (`sh -c`, alias, `GIT_DIR`): continuam fora de escopo. `cd outro && git
  commit`, que o handoff listava aqui, foi fechada por esta revisão para caminhos literais.

## Divergência da spec

O corte de MVP foi entregue como a spec descreve. A única divergência do plano é o `disableAllHooks: false`,
registrada acima.

## Gates

| Gate | Resultado |
|------|-----------|
| `pnpm check` | 1160 arquivos, sem erro (depois das correções) |
| `pnpm --filter runner typecheck` | sem erro |
| `pnpm --filter api typecheck` | sem erro |
| `pnpm --filter @repo/kanban-contract typecheck` | sem erro |
| `pnpm --filter api test apiErrorCodes` | 2/2 |

Nada rodou com `--force`. A suíte não foi rodada nesta etapa.

## Plano de commits

Antes do primeiro: criar `feat/protected-branch-guard` a partir da branch atual e resolver os três renames que
já estão no índice (não pertencem a este plano).

1. `feat(kanban-contract): send the board's protected branches with the runner job`
   - `packages/kanban-contract/src/runner.ts`
2. `feat(api): include protected branches in the claimed job`
   - `apps/api/(shared)/lib/runner/runner-job.ts`
   - `apps/api/__tests__/runnerJob.test.ts`
3. `feat(runner): decide which git commands write to a protected branch`
   - `apps/runner/src/protected-branch.ts`
   - `apps/runner/__tests__/protectedBranch.test.ts`
4. `feat(runner): refuse protected branch writes in every session through a hook`
   - `apps/runner/src/protected-branch-hook.ts`
   - `apps/runner/__tests__/protectedBranchHook.test.ts`
   - `apps/runner/src/session.ts`
   - `apps/runner/src/run-job.ts`
   - `apps/runner/src/job.ts`
   - `apps/runner/__tests__/session.test.ts`
   - `apps/runner/__tests__/job.test.ts`
   - `apps/runner/__tests__/fixtures.ts`
5. `docs: describe the runner's protected branch hook`
   - `docs/board/DECISIONS.md`
   - `docs/SETUP.md`, só o primeiro hunk (linhas 271 a 278). O segundo hunk (linha 340,
     `NEXT_PUBLIC_BOARD_REFETCH_MS`) é de outra feature. Sem `git add -p`, aplicar o hunk direto no índice com
     `git apply --cached <patch>`, gerado por
     `git diff docs/SETUP.md | awk '/^@@/{n++} n<2{print}'`.
6. `docs(features): protected-branch-guard`
   - `docs/features/protected-branch-guard/` (sem segredo: o token citado nos artefatos é o exemplo `kbr_…`)

Commits realizados: _(preenchido pelo orquestrador)_

Título de PR sugerido: `feat: refuse protected branch writes in runner sessions`.
