# Revisão: agent-config-from-base

Diff revisado: `git diff origin/main...HEAD` (35 arquivos). A revisão achou três formas de a proteção falhar ou de o
card perder trabalho numa continuação, e corrigiu as três no runner. Nada exige reimplementar.

## Branch

`feat/agent-config-from-base`, criada pelo board a partir de `main` e reutilizada. O nome passa no regex do padrão (forma
sem projeto, porque a entrega toca vários apps).

## Achados

"Provado" quer dizer reproduzido com git de verdade em repositório temporário, chamando `agent-config.ts` direto. "Lido"
quer dizer visto só no código. `B` = `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`. As linhas dos
achados são as do commit `26f08243`, antes da correção.

| # | Severidade | Onde | Problema | Como soube | Ação |
|---|------------|------|----------|------------|------|
| 1 | 🔴 | `apps/runner/src/agent-config.ts:120-149` | Numa continuação, o disco já tem a versão da base, então `git diff <base>` sai vazio. A função limpava o `skip-worktree`, devolvia `null` e saía. O próximo `git add -A` com commit desfazia a mudança do card, sem aviso no log nem no prompt | Provado: o commit removeu o hook novo e voltou o `settings.json` | Corrigido |
| 2 | 🔴 | `apps/runner/src/agent-config.ts:130-149` | Uma branch que só muda o `.gitattributes` (`eol=crlf` nos hooks, `working-tree-encoding=UTF-16` no `settings.json`) muda os bytes no disco sem mudar o blob. O git não mostra diferença, nada era reposto, e o `settings.json` da base ficava ilegível como UTF-8 | Provado nos bytes; o efeito na CLI não foi medido | Corrigido |
| 3 | 🔴 | `apps/runner/src/agent-config.ts:165-184` | Mudança sem commit em `.claude/hooks/` ou `settings.json`, deixada por uma sessão que parou no limite de turnos, era apagada na continuação. O prompt dizia que ela estava no commit | Provado | Corrigido |
| 4 | 🟡 | `apps/runner/src/agent-config.ts:193-195` | O `info/exclude` é do clone inteiro. Depois que um card apagava um hook e isso chegava à base, outro card que recriasse o arquivo perdia a mudança no `git add -A`, sem erro | Provado | Corrigido |
| 5 | 🟡 | `apps/runner/src/run-job.ts:293-310` | A continuação não dava fetch. A lista `allow` vinha de uma `origin/<base>` velha, que a sessão anterior ainda podia mover com `git update-ref` | Ref movida e desfeita pelo fetch: provado. Percurso no `runJob`: lido | Corrigido |
| 6 | 🟢 | `apps/runner/src/agent-config.ts:121-129` | `git update-index --assume-unchanged` numa sessão escondia o arquivo regravado da continuação | Provado | Corrigido |
| 7 | 🟡 | `packages/internationalization/translations/apps/app/pages/common/boards.ts:1463` | A faixa dizia que as etapas usam a configuração da base e que "o que mudou aqui só vale depois do merge". É falso para etapa na nuvem, que o runner não monta, e para workflow, que o Actions pode rodar pela versão da PR | Lido | Corrigido |
| 8 | 🟢 | `B/(components)/CardPullRequest.tsx:587` | O bloco dependia de `confirmingMerge` e saía do diálogo no começo da animação de fechar, o que encolhia o conteúdo durante os 150 ms de saída. O Radix já desmonta o conteúdo com o diálogo fechado | Lido | Corrigido |
| 9 | 🟢 | `B/(components)/SensitiveChangesNotice.tsx:41` | `overflow-y-auto` corta o contorno de foco dos links nas bordas da lista | Lido | Corrigido |
| 10 | 🟢 | `docs/board/CONTRACT.md:316` | Os limites não citavam `hooks` e `mcpServers` no frontmatter de agents e skills. A [documentação de subagents](https://code.claude.com/docs/en/sub-agents) e a de [skills](https://code.claude.com/docs/en/skills), lidas em 2026-12-24, descrevem esses campos | Lido na documentação | Documentado |

### O que resistiu

Provado com git no macOS:

- `settings.json` trocado por link: o arquivo da base volta e o destino do link fica intacto.
- `settings.json` trocado por pasta: a base volta. O arquivo que a branch pôs dentro da pasta aparece como apagado no
  `git status`, e um `git add -A` o remove da branch.
- `.claude` trocado por arquivo: a etapa falha com motivo. Link novo dentro de `.claude/hooks/`: some do disco, e a pasta
  de fora continua lá.
- Hook renomeado para fora de `.claude/hooks/`: volta ao lugar, e o `git status` fica limpo.
- Nomes que o APFS iguala: a varredura de um caractere por vez até U+2FFFF, nas letras dos caminhos protegidos, não achou
  nome que o disco abra e `normalize("NFKC").toLowerCase()` deixe passar. Também não achou caractere ignorado pelo disco.
- Branch só atrasada: nada muda, o merge da base passa, e a continuação depois do merge usa a versão nova.
- `git pull --ff-only` com arquivo reposto: "Already up to date".

Lido:

- Base que não resolve, sem ancestral comum, ou erro em `ls-tree`, `show`, `diff` e `restore`: a sessão não abre. O fetch
  que falha também fecha a etapa.
- JSON inválido na base vira lista vazia, para `allow` e para `deny`. No `deny` isso é falha aberta. Já era assim, está no
  `CONTRACT.md`, e o log diz "nenhuma regra".
- `.claude` aninhado (`apps/x/.claude/settings.json`) não entra na lista. A sessão abre na raiz do worktree, e as
  configurações de projeto são as de lá.
- O runner não usa `git status` para fechar a etapa, e remove o worktree com `--force`.

## Correções aplicadas

- `apps/runner/src/agent-config.ts`
  - `configChanges` compara a base com o disco e com o índice (achado 1).
  - Quando algum `.gitattributes` mudou, `reencodedConfig` compara os bytes do disco com os blobs da base. A reposição
    passa a ler os atributos da base com `--attr-source`, e só nesse caso (achado 2).
  - `stageUncommittedConfig` põe no índice o que a sessão anterior deixou sem commit. Arquivo ignorado pelo `.gitignore`
    fica de fora. Um conflito de merge aberto nesses arquivos fecha a etapa com motivo (achado 3).
  - `forgetStaleExcludes` tira do `info/exclude` o caminho que a ponta da base não tem mais (achado 4).
  - As duas marcas do índice são limpas, `skip-worktree` e `assume-unchanged` (achado 6).
- `apps/runner/src/stage-command.ts`: `dropFromExclude`.
- `apps/runner/src/run-job.ts`: a continuação dá fetch com a trava do clone (achado 5), e `agentConfigOf` chama as funções
  novas.
- `apps/runner/src/session.ts`: a frase do prompt diz onde está o trabalho sem commit, que um teste que lê esses arquivos
  mede a versão da base, e que uma nova mudança neles vai para as pendências do relatório.
- `B/(components)/CardPullRequest.tsx`, `B/(components)/SensitiveChangesNotice.tsx` e `boards.ts`: achados 7, 8 e 9.
- `docs/board/CONTRACT.md`: `.gitattributes`, continuação, limite de mudar o arquivo duas vezes e frontmatter.

## Raio de impacto

- `@repo/kanban-contract`: `isSensitiveChange`, `matchesPath` e as listas são novos. Só a API usa em produção; o runner
  tem cópia, com teste de deriva.
- `@repo/sdk`: `CardBranchChangedFileDTO.sensitive` é obrigatório. Só `presentBranchChanges` monta o DTO, e o typecheck
  de app e API passa.
- `queryKeys.boards.cardBranchChanges` e `useFindCardBranchChanges` mudaram de assinatura. Os três usos foram atualizados.
- Com git anterior a 2.41, uma branch que muda `.gitattributes` e tem arquivo a repor fecha como falha, porque
  `--attr-source` não existe lá. Nos outros casos a versão não importa.

## Segurança e tela

A fronteira é entre o que a branch escreve e o que a sessão carrega na máquina da pessoa. Continuam abertos os limites do
`CONTRACT.md`: frontmatter de comandos, skills e agents, Bash na mesma sessão e scripts fora de `.claude/hooks/`. O
`environment.install` também roda código da branch, sem sandbox, antes da reposição. Quem controla esse script já executa
o que quiser na máquina.

A entrega não acrescenta animação. A tela não foi aberta nesta etapa.

## Decisões tomadas

| Decisão | Regra | Produto |
|---------|-------|---------|
| Trabalho sem commit vai para o índice, no lugar de se perder. O plano aceitava a perda | least_impact | não |
| A continuação passa a dar fetch e falha se ele falhar, como uma etapa nova. O plano mantinha sem fetch | repo_pattern | não |
| Limpar o `info/exclude` só quando a ponta da base não tem mais o arquivo. O plano aceitava o vazamento entre cards | least_impact | não |
| `.gitattributes` não entra na lista do aviso da tela. A spec fecha essa lista, e o log do runner mostra os arquivos repostos | spec | não |
| Texto da faixa: "No runner local, as etapas deste card usam a configuração do agente que está em {base}; a versão da branch só vale depois do merge." | spec | sim |
| Depois que a branch muda um desses arquivos, a etapa seguinte não o muda de novo e registra a pendência | spec | não |

Nenhuma decisão em aberto impede o avanço. A pergunta do plano sobre `allowed-tools` continua para outra spec.

## Verificar no `/test`

1. Continuação com arquivo reposto (achado 1). Branch no remoto muda `settings.json` e cria um hook; a etapa para no limite
   de turnos e é retomada sem ninguém mexer no disco. O commit da continuação não pode conter esses arquivos.
2. Trabalho sem commit (achado 3). A primeira sessão edita `.claude/hooks/check.sh` sem commit e para no limite. Na
   continuação o disco tem a base, `git diff --cached` tem a edição, e o próximo commit a leva.
3. Fetch na continuação (achado 5). Entre as duas sessões, mude `permissions` no `main` do remoto. O `argv` da
   continuação traz a lista nova.
4. `.gitattributes` com o `claude` real (achado 2). O `settings.json` da base em UTF-16 no checkout: o hook da base tem de
   rodar.
5. R1 a R6 da seção 8.1 do plano, com o `claude` real. O handoff não mediu nenhum.
6. T1 a T6 da seção 8.2, em claro, escuro e 390 px, com `feat/qa-changes-sensitive`.
7. Uma requisição a `/branch-changes` ao carregar o card, e nenhuma nos polls. No começo e no fim de uma execução sem PR a
   chave troca: veja se a faixa some enquanto a leitura nova não volta.
8. Diálogo de merge a 390 px com arquivos sensíveis e pendências de infraestrutura juntos. Cada lista vai até 240 px, e o
   diálogo não tem altura máxima.
9. Foco por teclado nos links da lista, com o contorno inteiro, e fechamento do diálogo sem encolher.
10. A suíte inteira do app. Depois das correções, a do runner passou inteira e a do app só nos três arquivos afetados.

## Lacunas de teste

Do handoff:

- `useFindCardBranchChanges` com o React Query real: continua aberta.
- Link mais fundo que `.claude/hooks`: continua aberta. O link novo dentro da pasta foi provado à mão, sem teste no repo.

Das correções, em `agentConfig.test.ts`:

- Segunda reposição sem tocar no disco: devolve os arquivos, `git status` limpo, e `git add -A` com commit não os leva.
- Só o `.gitattributes` muda (`eol=crlf` e `working-tree-encoding`): bytes da base no disco. Uma mudança sem efeito nesses
  arquivos devolve `null`.
- `stageUncommittedConfig`: edição, arquivo novo, remoção, arquivo ignorado e conflito aberto.
- `forgetStaleExcludes`: mantém a linha enquanto a base tem o arquivo e tira depois.

Em `runJob.test.ts`: fetch e índice numa continuação. O caso "resumes in the kept folder" não muda a configuração.

## Verificação

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter <w> typecheck` em runner, app, api, `@repo/kanban-contract`, `@repo/sdk`, `@repo/internationalization` | sem erro |
| `pnpm check` | 1737 arquivos, sem erro |
| `pnpm --filter api test apiErrorCodes` | 2 passam |
| `pnpm --filter runner test`, depois das correções | 480 passam |
| `pnpm --filter app test cardPullRequest cardSensitiveChanges cardBranchChanges` | 80 passam |
| Scripts de git em pasta temporária, com as funções corrigidas | todos os cenários acima com o resultado esperado |

## Plano de commits

1. `fix(runner): keep the card's agent config changes across continuations`: `apps/runner/src/agent-config.ts`,
   `apps/runner/src/run-job.ts`, `apps/runner/src/session.ts`, `apps/runner/src/stage-command.ts`
2. `fix(internationalization): say the base config applies to the local runner`:
   `packages/internationalization/translations/apps/app/pages/common/boards.ts`
3. `fix(app): keep the sensitive changes notice while the merge dialog closes`: `B/(components)/CardPullRequest.tsx`,
   `B/(components)/SensitiveChangesNotice.tsx`
4. `docs(board): document continuations and attributes in the agent config restore`: `docs/board/CONTRACT.md`
5. `docs(features): agent-config-from-base`: `docs/features/agent-config-from-base/STATE.md`,
   `docs/features/agent-config-from-base/review/review.md`

Commits realizados:

- `f34658d9` fix(runner): keep the card's agent config changes across continuations
- `da8898ba` fix(internationalization): say the base config applies to the local runner
- `23a697c0` fix(app): keep the sensitive changes notice while the merge dialog closes
- `3496b78a` docs(board): document continuations and attributes in the agent config restore

O commit com este arquivo vem por último. Todos vão para o remoto no fim da etapa.
