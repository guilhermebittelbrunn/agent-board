# Revisão: a etapa só fecha como concluída com o trabalho na branch do remoto

Revisão em modo board, dentro de um ciclo. Escopo: `git diff origin/main...HEAD` (34 arquivos, 13 commits) mais as
correções desta etapa. Além dos gates estáticos, só rodou o arquivo de teste que mudou de expectativa.

**Veredito: sem bloqueante.** O corte de MVP da spec está no código.

## Branch

- `feat/stage-push-check`, reutilizada. No modo board quem nomeia a branch é o board.
- `origin/main` já está contida nela, e a branch local é igual à remota.
- Regex do `git-commits.md`: passou.

## Corte de MVP, item a item

| Item da spec | Onde | Situação |
|--------------|------|----------|
| `success` negado com commit fora do remoto ou arquivo versionado mudado | `protected-branch-hook.ts:213-241`, `unpushed-work.ts:87-115` | Atendido |
| A negativa diz quantos commits e quais arquivos | `protected-branch-hook.ts:151-183` | Atendido. O texto lista até 10 arquivos e conta o resto |
| Arquivo novo fora do `.gitignore` bloqueia, com as duas saídas na mensagem | `unpushed-work.ts:101`, `protected-branch-hook.ts:180` | Atendido |
| Outros resultados passam, e o relatório ganha a linha | `protected-branch-hook.ts:223-225` | Atendido, `discarded` incluído |
| Fora de ciclo, depois de três negativas fecha com aviso e lista | `protected-branch-hook.ts:242-245`, `UnpushedWorkNotice.tsx` | Atendido |
| Em ciclo, depois de três negativas vira `failed` com a lista | `protected-branch-hook.ts:186-207` | Atendido. O board repete a etapa até `maxStageRetries` antes de tirar a spec do ciclo; a etapa seguinte não começa em nenhum dos casos (`decide.ts:831-949`) |
| Descoberta, auditoria e preparo de fora | `run-job.ts:470-485`, `session.ts:390` | Atendido: sem escopo e sem `matcher` |

Um desvio da spec, já registrado no plano: o aviso viaja no `complete_stage`, e não no fim da execução. O card anda
quando o `complete_stage` chega, então o `finish` seria tarde.

## Achados

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

| Onde | Problema | Ação |
|------|----------|------|
| `UnpushedWorkNotice.tsx:21` | Com `state: "unchecked"`, o título dizia "Parte do trabalho não subiu para a branch" e o texto logo abaixo dizia que o runner não conseguiu conferir. O título afirmava uma perda que ninguém mediu. | Corrigido: título próprio, "Envio do trabalho não conferido" |
| `docs/board/CONTRACT.md:403` | Os limites da conferência citavam só o contador, o `HEAD` solto e o submódulo. Trabalho em outra branch local ou guardado com `git stash` também passa sem aviso, e um agente pode mexer nas referências locais ou chamar a API direto com o token da execução. | Corrigido no texto. O comportamento não mudou |
| `protected-branch-hook.ts:180`, `session.ts:90-100` | Se o `environment.install` altera um arquivo versionado (lockfile), a mensagem manda commitar ou apagar. Desfazer com `git checkout --` ou `git restore` não está em `boardModeTools`, então a saída que sobra pode ser commitar o arquivo ou reescrevê-lo. Em ciclo, quem não resolver em três tentativas perde a etapa. | Não alterado: a spec aceita esse custo. Medir no `/test` |
| `git push -u` com sandbox ligado | O sandbox deixa o `config` do clone só para leitura (`sandbox.ts:164-167`), e o `-u` escreve nele. Se o git não atualizar `refs/remotes/origin/<branch>` nesse caso, toda etapa seria recusada depois de um push feito. Lendo o código não dá para saber. | Medir no `/test` (item 2) |

### 🟢 Sugestão

- `packages/sdk/src/types/board/cardEvent.ts:105` e `docs/board/ARCHITECTURE.md:135` diziam que `null` significa "tudo
  subiu". Também é `null` quando ninguém conferiu: etapa na nuvem, runner antigo, relatório anterior a esta mudança.
  Corrigido.
- `session-log.ts:151`: a recusa de `complete_stage` sai de "Permissões negadas" mesmo quando vem de um
  `permissions.deny` do repositório. Um repositório que nega essa ferramenta não consegue fechar nenhuma etapa, então o
  caso é teórico. Não alterado.
- `protected-branch-hook.ts:59`: `MAX_SUMMARY` copia `MAX_MARKDOWN` do contrato, e o `runnerConstants.test.ts` não
  confere essa cópia. Lacuna de teste.

### ✅ OK

- **Nome da ferramenta.** O `matcher` e o `handleHookInput` usam a mesma constante, e o servidor MCP do runner se chama
  `kanban` (`session.ts:302`). O caminho de `Bash` não mudou.
- **Contador.** Fica em `runs/<runId>/unpushed-work.json`, fora das pastas graváveis do sandbox, e some com a pasta da
  execução. Ausente vale zero. Ilegível ou não gravável deixa passar com aviso (em ciclo, `failed`), sem recusar para
  sempre.
- **Tempo.** O pior caso soma 5 + 15 + 5 + 10 + 2 = 37 s, abaixo dos 60 s do hook. Estouro ou erro do git vira
  `unchecked`. Não há chamada de rede.
- **Branch sem remoto e sem commit.** A base entra na exclusão, o resultado é 0 e a etapa fecha normalmente. `HEAD` solto
  entra na contagem.
- **Nomes de arquivo.** `-z` evita aspas e escapes do git, `--no-renames` garante um caminho por registro, e os nomes
  perdem controle, bidi e crase antes da máscara e do corte em 200. No app saem como texto do React.
- **Limites.** 20 arquivos de 200 caracteres nos dois lados, com teste de igualdade. Se a API ainda receber algo
  malformado, o `.catch(undefined)` descarta o campo e a etapa fecha.
- **Campo forjado.** O hook troca ou remove o `unpushedWork` do agente. Numa chamada direta à API o valor forjado só
  alcança o relatório do próprio card, porque o token vale para aquela execução.
- **Versões misturadas.** O schema de entrada não é `.strict()`: API antiga com runner novo descarta a chave, e a
  recusa e o `failed` em ciclo continuam valendo. Runner antigo com API nova grava `null`. O JSON Schema gerado para o
  MCP mantém o campo opcional (conferi com `z.toJSONSchema` e a versão do Zod instalada).
- **Outras execuções de card.** `/resolve-conflicts`, `/fix-checks`, `/mediate`, escrita da spec e registro de descarte
  são `kind: "card"` e dão push na branch do card, então a conferência vale para elas. O comando que o runner copia da
  base entra em `info/exclude` e não suja o `status`.
- **PR.** A nota que vai para o corpo da PR tem só números. Os nomes de arquivo ficam no campo estruturado.
- **Comentários, i18n e camadas.** Nenhum comentário cita o fluxo, nenhum texto de tela fora do dicionário, nenhum
  `error.code` novo.
- **UI por leitura** (`web-design-guidelines`): `h3` como os blocos vizinhos, lista semântica, quebra de linha em
  caminho longo, aviso que não depende da cor. Sem animação no diff, então `review-animations` não se aplica.
- **Segurança** (`security-audit`, modo guidance): nenhum achado confirmado. O hook roda fora do sandbox, mas só chama o
  git depois de confirmar que o diretório é o clone do card, com `fsmonitor` desligado e sem entrar em submódulo. O
  `allow` que ele devolve não libera nada novo, porque `mcp__kanban` já estava liberado. Sobra uma hipótese sem
  reprodução, em "Fora do escopo".

## Correções aplicadas

| Arquivo | O que mudou |
|---------|-------------|
| `packages/internationalization/translations/apps/app/pages/common/boards.ts` | Chave `cardDetail.unpushedWork.uncheckedTitle` |
| `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/UnpushedWorkNotice.tsx` | Título conforme o estado |
| `apps/app/__tests__/cardEventItem.test.tsx` | O caso `unchecked` esperava o título antigo; agora espera o novo e a ausência do outro. O arquivo passou, 14 de 14; o resto da suíte não rodou nesta etapa |
| `packages/sdk/src/types/board/cardEvent.ts` | Comentário do campo |
| `docs/board/ARCHITECTURE.md`, `docs/board/CONTRACT.md` | Significado de `null` e limites da conferência |

## Raio de impacto

- `@repo/kanban-contract` e `@repo/sdk`: campo novo opcional na entrada, obrigatório e anulável no evento `report`.
  Consomem o evento o `CardEventItem`, a tela do ciclo e o painel da PR; o typecheck passou nos dois apps.
- `sessionSettings` e `protectedBranchHookConfig` ganharam um parâmetro obrigatório. Só `run-job.ts` e os testes chamam.
- Quem roda o runner passa a ver recusa em etapa que antes fechava com sobra no worktree.

## Decisões tomadas

| Decisão | Regra | Produto |
|---------|-------|---------|
| Título próprio para a conferência sem resposta: "Envio do trabalho não conferido" | `least_impact` | sim |
| `git stash` e commit em outra branch local viram limite documentado, sem detecção. A pilha de stash é do clone inteiro, dividida entre cards, e a conferência não saberia de quem é | `least_impact` | não |
| A troca do `.git` durante a conferência não é tratada aqui: a varredura de segredo já tem o mesmo desenho | `policy` (mudança mínima) | não |

Nenhuma decisão em aberto.

## Verificar no `/test`

1. **`updatedInput` por HTTP** (maior risco: o aviso e o `failed` em ciclo dependem dele). O handoff só mediu por stdio.
   Repro: `claude -p` com o `--settings` e o `mcp.json` do runner contra o `/mcp` da `api` local, commit sem push e quatro
   chamadas de `complete_stage`. Conferir o `unpushedWork` gravado no evento e, com ciclo, o `outcome: "failed"`. Repetir
   com `--dangerously-skip-permissions`.
2. **Push com sandbox ligado.** Repro: board com `sandbox.enabled: true`, um commit e `git push -u origin <branch>`.
   Conferir se `refs/remotes/origin/<branch>` anda mesmo com o `config` do clone só para leitura, e se o
   `complete_stage` seguinte passa.
3. **Arquivos deixados pelo sandbox no worktree.** Repro: etapa com sandbox, `git status` no worktree mantido com
   `--keep-worktrees`. Arquivo novo criado pelo próprio Claude Code viraria recusa em toda etapa. Vale testar em Linux,
   onde o sandbox é outro.
4. **F1 a F5 ponta a ponta**, com emuladores, `api`, `app` e `stub-agent.mjs`: `STUB_UNPUSHED=once`, `always` fora e
   dentro de um ciclo, etapa limpa e `unchecked` gravado no emulador. No ciclo, conferir que a etapa seguinte não ganha
   execução e que a repetição respeita `maxStageRetries`.
5. **O aviso na tela** em claro, escuro e 390 px, com caminho longo e com o título novo de `unchecked`.
6. **Instalação que muda o lockfile.** Repro: `environment.install` que altera um arquivo versionado. Ver se o agente
   consegue desfazer a mudança com as permissões do modo board ou se só resta commitar.
7. **Recusa fora de "Permissões negadas"** com o CLI real: a contagem do `finish` não pode incluir `complete_stage`.

## Lacunas de teste

| Lacuna | Situação |
|--------|----------|
| `writeRefusals` falhando numa sessão real (handoff) | Aberta. O caminho com `deps` falsos basta |
| Submódulo (handoff) | Aberta. Um caso com git local prova que `--ignore-submodules=dirty` ignora sujeira interna |
| `MAX_SUMMARY` igual a `MAX_MARKDOWN` em `runnerConstants.test.ts` | Aberta, nova |
| Nota de ciclo sem as três recusas (contador ilegível): `failed` sem "depois de três avisos" | Aberta, nova. O teste atual do contador ilegível roda fora de ciclo |
| `HEAD` solto na mensagem de recusa; só outra branch está coberta | Aberta, nova |
| Título de `unchecked` | Fechada aqui, no teste que já existia |

## Fora do escopo

- **Corrida na checagem do clone** (`secret-scan.ts:404-448`, `unpushed-work.ts:51-54`). O hook confere o repositório e
  só depois chama o git. Um processo da sessão, dentro do sandbox, poderia trocar o arquivo `.git` do worktree entre as
  duas chamadas e fazer o git ler uma configuração escrita pelo agente, com filtros que rodam fora do sandbox. É
  hipótese de leitura, sem reprodução, e já existia na varredura de segredo. Fixar `GIT_DIR` e `GIT_COMMON_DIR` nas
  chamadas fecharia a janela.
- **Recusa de hook em "Permissões negadas"** (`session-log.ts`, `pushDenial`). Branch protegida e segredo ainda sugerem
  uma regra de allow que não resolve nada.
- **Runner morto no meio da etapa** (`run-job.ts:369-398`). A limpeza apaga o worktree e fecha a etapa como falha sem
  dizer se havia trabalho fora do remoto.

## Pendências de infraestrutura

- Publicar a API antes de atualizar os runners.
- Rodar `pnpm --filter runner install-bin` em cada máquina com runner.

## Gates estáticos

| Comando | Resultado |
|---------|-----------|
| `pnpm turbo run typecheck` | 13 de 13 tasks |
| `pnpm check` | Limpo, 1731 arquivos |
| `vitest run __tests__/cardEventItem.test.tsx` (`apps/app`) | 14 de 14 |
| `pnpm --filter api test apiErrorCodes` | Não rodou: nenhum `error.code` novo. O handoff mediu 2 de 2 |

## Plano de commits

1. `docs(sdk): clarify when unpushed work is null`: `packages/sdk/src/types/board/cardEvent.ts`
2. `fix(internationalization): add title for an unchecked push`:
   `packages/internationalization/translations/apps/app/pages/common/boards.ts`
3. `fix(app): stop claiming lost work when the push was not checked`:
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/UnpushedWorkNotice.tsx`,
   `apps/app/__tests__/cardEventItem.test.tsx`
4. `docs(board): list what the unpushed work check misses`: `docs/board/ARCHITECTURE.md`, `docs/board/CONTRACT.md`
5. `docs(features): stage-push-check review`: `docs/features/stage-push-check/review/review.md`,
   `docs/features/stage-push-check/STATE.md`

## Commits realizados

- `fbdf3ecc` docs(sdk): clarify when unpushed work is null
- `82f956de` fix(internationalization): add title for an unchecked push
- `b800db04` fix(app): stop claiming lost work when the push was not checked
- `5b2ca573` docs(board): list what the unpushed work check misses

O commit deste arquivo vem logo depois, e os cinco vão para `origin/feat/stage-push-check` no mesmo push.
