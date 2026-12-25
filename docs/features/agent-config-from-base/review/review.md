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

---

# Rodada 2

Diff revisado: `git diff origin/main...HEAD` (39 arquivos), com prioridade para `git diff 5cb54102..HEAD`. Nada exige
reimplementar. A altura do diálogo foi resolvida como o `/test` sugeriu. Esta rodada corrigiu dois contornos no runner e
dois pontos de tela.

A branch continua `feat/agent-config-from-base`, criada pelo board, e o nome passa no regex do padrão.

## Achados da rodada 2

"Provado" quer dizer reproduzido com git em repositório temporário, chamando `agent-config.ts` antes e depois da correção.
As linhas são as do commit `a5bbad77`.

| # | Severidade | Onde | Problema | Como soube | Ação |
|---|------------|------|----------|------------|------|
| 11 | 🟡 | `apps/runner/src/agent-config.ts:234` | Só um `.gitattributes` com diferença para a base ligava a conferência dos bytes. Se a sessão anterior deixou um sem commit (raiz ou `.claude/`) e gravou o hook em CRLF, o git não via mudança e a continuação abria com o hook alterado no disco | Provado: devolvia `null` com `base hook\r\n` no disco | Corrigido |
| 12 | 🟡 | `apps/runner/src/agent-config.ts:22` | Quando a base não tem `.claude` e a pasta aparece como repositório git próprio, o `ls-files --others` devolve só `.claude/`. O caminho não casava com a lista, e a sessão carregava o `settings.json` dali. A branch não consegue commitar isso; dá para chegar pelo `environment.install` ou por uma sessão anterior | Provado | Corrigido: a etapa fecha como falha |
| 13 | 🟡 | `B/(components)/CardSensitiveChanges.tsx:30` | A query desabilitada ainda devolve o que está no cache. Depois do merge sem recarregar, ou ao abrir "Mudanças" num card já mergeado, a faixa dizia que a versão da branch "só vale depois do merge" | Lido | Corrigido |
| 14 | 🟢 | `B/(components)/CardPullRequest.tsx:609` | O diálogo agora rola, e `overflow-y-auto` também liga a rolagem horizontal. Uma pendência com um nome longo sem espaço, como o de uma variável de ambiente, pode alargar a grade além dos 320 px, porque `break-words` não reduz a largura mínima do texto | Lido; a largura não foi medida | Corrigido com `[overflow-wrap:anywhere]`, já usado em `RunSessionLog.tsx` |
| 15 | 🟢 | `apps/runner/src/agent-config.ts:185` | Se o git da máquina ou do clone converte fim de linha (`core.autocrlf=input` ou `.git/info/attributes`), uma sessão anterior ainda pode deixar o hook em CRLF sem o git ver | Provado | Documentado no `CONTRACT.md` como limite |
| 16 | 🟢 | `apps/runner/src/run-job.ts:330` | Se o fetch de uma continuação falha, a etapa fecha e a marca da pasta já foi tirada. Rodar a etapa de novo apaga essa pasta, com o que estava sem commit. A decisão da rodada 1 não registrou esse custo | Lido | Aberto, virou sugestão |
| 17 | 🟢 | `B/(components)/CardPullRequest.tsx:466` | "Conferindo as mudanças da branch…" é uma região anunciada, mas a lista que entra no lugar não é. Quem usa leitor de tela com o diálogo aberto não ouve o resultado | Lido | Aberto. Anunciar 18 caminhos seguidos também atrapalha |

## O que resistiu na rodada 2

- `placeholderData` só reaproveita a resposta com o mesmo board e slug. A comparação usa a chave sem a versão, e a query
  desabilitada não reaproveita nada. Numa releitura que falha, o dado anterior sai: a confirmação mostra o erro e a faixa
  some, como o plano pede.
- A confirmação do merge não apresenta dado anterior como conferido.
- A classe do diálogo é a mesma do `TriggerStageDialog.tsx:471`. O Radix instalado foca "Cancelar" com `preventScroll`.
- `.gitattributes` commitado e escondido com `skip-worktree`: a comparação com o índice ainda o acha.
- Repositório aninhado dentro de `.claude/hooks/`: a pasta sai do disco e o hook da base fica.
- Mudança comum e segunda reposição: mesmo resultado de antes das correções desta rodada.
- Submódulo `.claude` com `ignore = all` no `.gitmodules`: lido. O worktree não inicializa submódulo, então não há
  arquivo a carregar.
- Duas etapas em paralelo escrevem o mesmo `info/exclude` sem trava. A janela é curta e o efeito possível é um arquivo
  da base voltar para uma branch que o apagou, visível na PR. Lido, sem ação.

## Raio de impacto da rodada 2

- `queryKeys.boards.cardBranchChanges` tem um só leitor, `useFindCardBranchChanges`, usado em `CardSensitiveChanges`,
  `CardPullRequest` e `CardBranchChanges`. Ninguém invalida nem grava nessa chave.
- `CardBranchChanges` agora mostra o diff anterior durante a releitura. O resumo cita a sha desse diff.
- `packages/sdk` e `packages/kanban-contract` não mudaram desde a rodada 1. As correções não tocam contrato.
- No runner, um repositório cujo `environment.install` clona um repositório para dentro de `.claude` passa a falhar com
  motivo. Antes, a sessão carregava essa configuração.

A revisão de motion não achou animação nova. A duração do diálogo é a do design system.

## Decisões da rodada 2

| Decisão | Regra | Produto |
|---------|-------|---------|
| `.claude` como repositório próprio fecha a etapa, como já acontece com submódulo, em vez de apagar a pasta inteira | repo_pattern | não |
| A faixa só aparece quando o card lê as mudanças sozinho: card em etapa ou PR aberta | spec | não |
| `core.autocrlf` e `.git/info/attributes` ficam documentados, sem código novo | least_impact | não |
| Os botões rolam com o conteúdo do diálogo, sem rodapé fixo | repo_pattern | não |

## Verificar no `/test` (rodada 2)

1. Diálogo de merge em 390x667, claro e escuro, com 18 arquivos sensíveis e 6 pendências: altura de até 635 px, abertura
   no topo, e "Cancelar" e "Fazer merge" alcançáveis por toque, roda e Tab. Repita em 390x844 e com 2 arquivos.
2. No mesmo diálogo, uma pendência com `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`: `scrollWidth` igual a `clientWidth`.
3. Merge sem recarregar a página: a faixa some quando o card passa a mergeado. Depois, abrir "Mudanças" nesse card: a
   lista aparece e a faixa não volta.
4. Começo e fim de uma execução, e abertura da PR: a faixa não pisca. O repro da rodada 1 media de 70 a 100 ms sem ela.
5. Altura dos links da lista: 24 px ou mais. Contorno de foco inteiro no primeiro e no último item.
6. Runner, continuação: a primeira sessão cria `.gitattributes` sem commit com `.claude/hooks/* text` e regrava o hook em
   CRLF. Na continuação, o hook volta a ter os bytes da base e o log cita o arquivo.
7. Runner, base sem `.claude`: `environment.install` roda `git init .claude` e grava um `settings.json`. A etapa fecha
   como falha, sem abrir a sessão.
8. Suítes do runner e do app inteiras. Esta rodada mudou `agent-config.ts` depois da última execução delas.

## Lacunas de teste da rodada 2

| Lacuna | Veredito |
|--------|----------|
| As cinco lacunas listadas na rodada 1 | Fechadas pelos commits `ea1a247f` e `c786cfdb` |
| `.gitattributes` sem commit, na raiz e em `.claude/`, em `agentConfig.test.ts` | Aberta |
| `.claude` como repositório aninhado, em `agentConfig.test.ts` | Aberta |
| `CardSensitiveChanges` com dado no cache e PR mergeada: não desenha nada | Aberta |
| Classe de altura máxima no diálogo de merge, como `DIALOG_CAP` em `triggerStageDialog.test.tsx` | Aberta |
| Comparação por sha com PR no GitHub falso | Aberta, vinda do `/test` |
| git anterior a 2.41 com `.gitattributes` | Aberta, vinda do `/test` |

## Verificação da rodada 2

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter <w> typecheck` em runner, app, api, `@repo/kanban-contract`, `@repo/sdk`, `@repo/internationalization` | sem erro |
| `pnpm check` | 1738 arquivos, sem erro |
| `pnpm --filter api test apiErrorCodes` | 2 passam |

Nenhuma suíte de runner ou app rodou aqui, e a tela não foi aberta.

## Plano de commits da rodada 2

1. `fix(runner): catch uncommitted attributes and nested repositories in the agent config`:
   `apps/runner/src/agent-config.ts`
2. `fix(app): hide the sensitive changes notice once the pull request is closed`:
   `B/(components)/CardSensitiveChanges.tsx`
3. `fix(app): wrap long words in the merge confirmation`: `B/(components)/CardPullRequest.tsx`
4. `docs(board): document the remaining limits of the agent config restore`: `docs/board/CONTRACT.md`
5. `docs(features): agent-config-from-base`: `docs/features/agent-config-from-base/STATE.md`,
   `docs/features/agent-config-from-base/review/review.md`

Commits realizados, enviados para `origin/feat/agent-config-from-base`:

- `a4362e3d` fix(runner): catch uncommitted attributes and nested repositories in the agent config
- `0c1a97e3` fix(app): hide the sensitive changes notice once the pull request is closed
- `6675e785` fix(app): wrap long words in the merge confirmation
- `9cc9e681` docs(board): document the remaining limits of the agent config restore
- `docs(features): agent-config-from-base`, o commit que traz este arquivo
