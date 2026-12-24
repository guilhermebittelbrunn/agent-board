# Plano: permissões do agente vêm da base, e mudança nelas aparece antes do merge

Spec de origem: [`specs/features/agent-config-from-base.md`](../../../../specs/features/agent-config-from-base.md).
Branch: `feat/agent-config-from-base`. Plano feito em modo board, dentro de um ciclo, sem perguntas: as decisões estão
na seção 11, com a regra usada.

## 1. Contexto

**Resumo.** Antes de abrir a sessão, o runner lê a lista de comandos permitidos na branch base e repõe no worktree a
versão da base dos arquivos de configuração do agente que a branch do card mudou. O board marca, na lista de arquivos
da branch, os que governam o agente ou o CI, avisa no detalhe do card e repete o aviso na confirmação do merge.

**Problema.** O runner lê `permissions.allow` e `permissions.deny` do worktree (`apps/runner/src/run-job.ts:407-423`,
`apps/runner/src/session.ts:387-409`), que está na branch onde o agente faz commit. A CLI também carrega sozinha os
hooks de `.claude/settings.json` e os servidores do `.mcp.json` dessa branch. Uma etapa que muda esses arquivos muda o
que a etapa seguinte roda na máquina da pessoa.

**Objetivos (corte de MVP da spec, sem alteração):**

1. `allow` vem da base.
2. `deny` soma base e branch.
3. Hooks e servidores MCP do projeto usados na sessão são os da base.
4. O log da execução diz quando a versão da base substituiu a da branch.
5. O card avisa quando a branch muda arquivos que governam o agente ou o CI, com a lista.
6. A confirmação do merge repete o aviso, e o merge continua permitido.

**Fora do escopo** (da spec): trazer da base `CLAUDE.md`, regras, comandos e skills; incluir `CLAUDE.md` e regras no
aviso; exigir segunda pessoa; isolar a máquina; etapas na nuvem.

**Apps impactados:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/runner`, `apps/app`,
`packages/internationalization`. Nenhuma rota, coleção, índice, variável de ambiente ou dependência nova.

**Papel no board:** quem tem `view` lê o aviso (guard atual da rota,
`apps/api/app/(routes)/boards/[id]/cards/[slug]/branch-changes/route.ts`). O botão de merge continua só para quem
dispara etapas (`CardPullRequest.tsx:691`).

### 1.1 Fontes

- Spec, lida inteira.
- Medições com o Claude Code 2.1.356 em repositórios descartáveis, em 2026-12-24 (seção 1.2).
- https://code.claude.com/docs/en/skills (lido em 2026-12-24): "Claude Code applies a project skill's `allowed-tools`
  even in a `-p` run in a folder you've never trusted." Os arquivos de `.claude/commands/` aceitam o mesmo campo.
- https://code.claude.com/docs/en/sub-agents (lido em 2026-12-24): `hooks` e `mcpServers` no frontmatter de um subagent
  do projeto só valem em pasta confiada, e uma sessão `-p` não conta como confiada.
- https://code.claude.com/docs/en/hooks (lido em 2026-12-24): um hook que não consegue iniciar é erro não bloqueante, e
  a ação segue; edição direta de hooks em arquivo de settings costuma ser recarregada durante a sessão.

**Referências não lidas:** nenhuma.

### 1.2 O que foi medido

| # | O que | Resultado |
|---|-------|-----------|
| C1 | `claude -p` padrão, pasta nunca confiada | O hook `SessionStart` do projeto roda e o servidor do `.mcp.json` inicia. O `permissions.allow` do projeto é ignorado, com o aviso "workspace has not been trusted"; quem libera comando é o `--allowedTools` do runner |
| C2 | `--setting-sources user` com `--settings` e `--mcp-config` da base | Troca hooks e MCP pelos da base, mas some com comandos, skills, agents, `CLAUDE.md`, regras e `CLAUDE.md` de subpasta. `/develop` deixaria de existir. Descartado |
| C3 | C2 com `--add-dir <worktree>` | Igual a C2. Com `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1` ou pasta espelho de links, voltam só o `CLAUDE.md` e as regras da raiz. Descartado |
| C4 | `disabledMcpjsonServers` no `--settings` | Desliga o servidor do `.mcp.json` pelo nome. Para hooks não há equivalente: `disableAllHooks` desligaria o hook do runner, e os hooks do `--settings` somam aos do projeto |
| C5 | `cp` por cima de `.claude/settings.json` em `acceptEdits`, com `Bash(cp *)` liberado | A CLI recusou |
| C6 | Comando do projeto com `allowed-tools: Bash` no frontmatter, `-p`, pasta nunca confiada, `--allowedTools Read` | `node -e …` rodou, sem negação. O mesmo comando sem o campo: negado ("This command requires approval") |
| G1 | Arquivo reposto + `git update-index --skip-worktree` | `git status` limpo; `git add -A` e `git commit` não levam a reposição; o HEAD mantém a versão da branch |
| G2 | `git add <arquivo>` no arquivo reposto | Recusado (rc 1). `git add --sparse <arquivo>` passa, e `Bash(git add:*)` está liberado |
| G3 | Arquivo que só a branch tem, apagado do disco + skip-worktree | Status limpo, continua no HEAD, merge da base passa |
| G4 | Arquivo que a branch apagou, reposto no disco | Aparece como `??`; precisa do `info/exclude` |
| G5 | Merge da base com arquivo reposto | Passa quando a base não mexeu no arquivo. Falha ("local changes would be overwritten by merge") quando a base mexeu nele. Fast-forward que toca o arquivo falha igual |
| G6 | `git restore --source=<sha> --worktree -- <arquivos>` | Repõe conteúdo e bit de execução, traz o arquivo que a branch apagou e não mexe no índice |
| G7 | `git diff --name-only <sha>` com o bit skip-worktree ligado | Mostra o que está no índice, não no disco: uma edição no disco fica invisível. Depois de `--no-skip-worktree`, o diff volta a ver o disco |
| G8 | `git restore` com `.claude` trocado por link para fora do repositório | O git troca o link por uma pasta de verdade; nada é escrito fora |
| G9 | Protótipo descartável do algoritmo da seção 10.4 (macOS, git 2.50.1) | Passou em: branch sem mudança, arquivos alterados, criados e apagados, segunda passada depois de regravar o disco, `.Claude/settings.json` e `hooKs` na branch, e `.claude` trocado por link (recusado, pasta de fora intacta). `git status` limpo em todos |
| F1 | Nome de arquivo no APFS | `.claude/ſettings.json` (U+017F) abre como `.claude/settings.json`, e `hooKs` com U+212A abre como `hooks`. `normalize("NFKC").toLowerCase()` iguala os dois |

Não foi medido: o percurso inteiro pelo runner real. A seção 8 encomenda isso ao `/test`.

### 1.3 Limite achado na análise: `allowed-tools` dos comandos

C6 muda a leitura do primeiro sinal de pronto. Um comando do projeto que declara `allowed-tools: Bash` libera qualquer
comando de Bash na sessão, com qualquer `--allowedTools`. É o caso de `/analyze`, `/develop`, `/review`, `/test`,
`/spec` e `/observe` deste repositório (linha 4 de cada arquivo em `.claude/commands/`) e de
`kit/.claude/commands/resolve-conflicts.md:4` e `fix-checks.md:4`.

Consequências:

- Nesses comandos, a lista `allow` não limita o Bash da sessão. O que segura são as regras `deny` e os hooks, e por
  isso trazer hooks e `deny` da base é a parte da entrega com mais efeito neste repositório.
- Uma branch que edite o frontmatter de um comando ou skill ainda amplia a etapa seguinte. A spec deixa comandos e
  skills fora do corte, com motivo, e o plano respeita isso. O assunto vai como pergunta em aberto e sugestão de spec.
- O `/test` precisa medir o `allow` com um comando sem `allowed-tools: Bash`. Com `/develop`, o teste passaria ou
  falharia por outro motivo.
- `docs/board/CONTRACT.md:292-293` diz que qualquer comando fora da lista é recusado. A frase é falsa para esses
  comandos, e o plano corrige.

## 2. Dados (Firestore)

Nenhuma coleção, campo ou índice novo. A marca de arquivo sensível é calculada na leitura
(`branch-changes-present.ts:40-43`) e não entra no `cardBranchChanges`, para valer também nas entradas já guardadas e
acompanhar a lista do contrato quando ela mudar. Sem backfill.

## 3. Contrato

- `@repo/kanban-contract`: módulo novo `sensitivePaths.ts` com as listas e a função de classificação (10.1).
- `@repo/sdk`: `CardBranchChangedFileDTO` (`packages/sdk/src/types/board/card.ts:183`) ganha `sensitive: boolean`.
- Quem quebra: só `presentBranchChanges`, que monta o DTO, e as fixtures tipadas. Nenhuma action muda.

O runner importa do contrato só tipos (`apps/runner/src/run-job.ts:6`), e a cópia de constantes com teste de deriva é o
padrão (`apps/runner/__tests__/runnerConstants.test.ts:54-141`, `job.ts:10`). A lista de caminhos do agente segue isso.

## 4. API (`apps/api`)

| Arquivo | Mudança |
|---------|---------|
| `(shared)/lib/branch-changes/branch-changes-present.ts:40` | `sensitive: isSensitiveChange(file)` em cada arquivo |
| `(shared)/lib/github/github-fake-client.ts:160-240`, `:678-698` | Branch `feat/qa-changes-sensitive` para o `/test`, e o `compareChanges` do fake passa a achar a branch pelo sha da PR |

Rota, guard, repositório e mapper não mudam. **Códigos de erro novos:** nenhum.

Compatibilidade: API e app sobem juntos. Se o app novo falar com a API antiga, `sensitive` vem `undefined` e o aviso
não aparece. O runner não depende da API nesta entrega.

## 5. Front-end (`apps/app`)

**Leitura.** Hoje a seção "Mudanças" só lê ao abrir (`CardBranchChanges.tsx:217`). O aviso precisa aparecer sem clique,
então o detalhe do card passa a ler ao carregar quando há branch e:

- existe PR aberta; ou
- não existe PR e o card está numa etapa (`lane === "stage"`).

Card em Tarefas, card sem branch e PR mergeada ou fechada não leem sozinhos. Abrir "Mudanças" continua lendo nesses
casos. Isso revoga o critério "Seção recolhida e leitura sob demanda" de
[`card-branch-changes`](../../card-branch-changes/analyze/plan.md) (linhas 321-323) para os cards em etapa. Custo por
abertura do card: uma leitura do cache no Firestore e no máximo uma chamada ao GitHub, condicional quando não há PR e
nenhuma quando o cache já é do mesmo `headSha` (`branch-changes-read.ts:158-166`).

**Chave da query.** Hoje ela não muda com um push (`apps/app/shared/lib/queryKeys.ts:45-46`). Passa a levar uma versão:
o `headSha` da PR; sem ele, o `activeRunId`; senão, `null`. Com PR, o diff só depende da base e do `headSha`, então a
confirmação do merge usa a mesma entrada sem reler: `PULL_REQUEST_HEAD_CHANGED` já recusa o merge quando a cabeça mudou
(`pull-request-actions.ts:295-297`), e o que a pessoa viu é o que entra. Sem PR, o começo e o fim de uma execução trocam
a chave, e o aviso acompanha o push da etapa com a página aberta.

**Tela · detalhe do card · estados:**

| Estado | Card | Confirmação do merge |
|--------|------|----------------------|
| Carregando | Nada | "Conferindo as mudanças da branch…" |
| Sem arquivo sensível, lista inteira | Nada | Nada |
| Com arquivos | Faixa com título, explicação e lista | Bloco com a mesma lista e "O merge segue liberado" |
| Lista cortada, com arquivos | Faixa + frase de lista incompleta | Idem |
| Lista cortada, sem arquivo achado | Faixa só com a frase de lista incompleta | Idem |
| Erro de leitura | Nada; a seção "Mudanças" mostra o erro ao abrir | Frase dizendo que não deu para conferir |
| Branch fora do GitHub (`missing`) | Nada | Nada |

O botão de confirmar o merge fica habilitado em todos os estados.

**Lugar.** A faixa entra no topo da coluna principal, logo depois de `CardDiscardBanner` e antes de `CardDetails`
(`CardDetailClient.tsx:480-487`). O bloco da confirmação fica junto do de pendências de infraestrutura
(`CardPullRequest.tsx:555-577`), antes dele.

**Direção visual.** Sistema da [`design-overhaul`](../../design-overhaul/spec.md), sem cor, fonte ou acento novo. A
faixa copia a forma de `CardDiscardBanner.tsx`: `section` com `aria-label`, borda, `bg-muted/40`, ícone e texto. O
ícone é `ShieldAlertIcon` em `text-warning`, como `BoardDispatchPauseBanner.tsx:37`. Sem `role="alert"`: o estado é
permanente, não um evento. Sem motion. Não houve busca de referência na Uizze (MCP pago ausente).

### 5.1 i18n (pt-br)

Bloco novo `cardDetail.sensitiveChanges`, ao lado de `changes` (`boards.ts:1437`), textos na seção 10.6. A frase de
`runs.session.denials.intro` (`boards.ts:1664`) ganha o aviso de que a regra só vale depois de chegar à base: hoje ela
manda copiar a regra para o arquivo do repositório, e quem fizer isso na branch do card não verá efeito.

## 6. Autorização e segurança

- **Base confiável.** A sha de `origin/<base>` é resolvida uma vez por execução. Outro slot pode dar fetch no mesmo
  clone durante o preparo (`run-job.ts:214-215`).
- **Falha fechada.** Erro de git ao resolver a base, achar o ancestral comum, listar, repor ou ler as permissões fecha a
  etapa como falha com motivo. Só "o arquivo não existe nessa revisão" vira lista vazia. JSON inválido continua valendo
  como lista vazia, como hoje (`CONTRACT.md:297-298`).
- **Links.** Quando a branch troca `.claude` ou `.claude/hooks` por link, submódulo ou arquivo, a etapa falha com motivo.
  Isso vem antes de qualquer remoção, porque apagar `.claude/hooks/x` por dentro de um link apagaria fora do worktree.
- **Nomes que o disco iguala.** A comparação usa `normalize("NFKC").toLowerCase()` (F1). Minúsculas só não bastam.
- **Nada da branch no prompt.** A frase do `--append-system-prompt` é fixa. Um nome de arquivo é texto da branch e não
  pode virar instrução de sistema. No log, caracteres de controle do nome são trocados por `?`.
- **Ordem.** A reposição roda depois do `environment.install` (um `postinstall` da branch poderia regravar o arquivo) e
  antes de `provideStageCommand`, que escreve em `.claude/commands/` e seguiria um `.claude` trocado por link.
- **Texto na tela.** Caminhos são renderizados como texto, com `translate="no"`; o link vem da API.

**O que a entrega não cobre** (vai também para o `CONTRACT.md`):

- `allowed-tools` no frontmatter de comando ou skill da branch (seção 1.3).
- A mesma sessão: um comando de Bash que regrave o arquivo no disco pode ter efeito até a sessão acabar.
- Script fora de `.claude/hooks/` chamado por um hook, e script do repositório em geral.
- Quando a base já tem `.claude` ou `.claude/hooks` como link, o conteúdo do destino não é conferido.

## 7. Testes

Tudo em Vitest, sem emulador. Os testes do runner que envolvem git usam repositórios temporários no disco, como
`stageCommand.test.ts:36-58`; o objeto deles é o comportamento do git, e um mock não provaria nada.

| Workspace | Arquivo | O que prova |
|-----------|---------|-------------|
| contrato | `packages/kanban-contract/__tests__/sensitivePaths.test.ts` (novo) | Cada entrada da lista casa; `.claude/commands/x.md`, `CLAUDE.md`, `.github/dependabot.yml` e `src/.mcp.json` não; maiúsculas, `ſ` e U+212A casam; `.claude`, `.kanban` e `.github` como arquivo casam; rename a partir de caminho sensível casa pelo `previousPath` |
| runner | `apps/runner/__tests__/gitFixtures.ts` (novo) | Move `git`/`commitFile` de `stageCommand.test.ts:14-33` para uso comum |
| runner | `apps/runner/__tests__/agentConfig.test.ts` (novo) | Ver lista abaixo |
| runner | `apps/runner/__tests__/runnerConstants.test.ts` | A lista de caminhos é igual à do contrato, e as duas funções respondem igual para uma tabela de caminhos |
| runner | `apps/runner/__tests__/session.test.ts:290-330`, `:587-628` | `readAllowList`/`readDenyList` saem; os casos (regra que começa com `-`, item que não é texto, JSON inválido, `deny` que não é lista) passam para `parsePermissions(text)`, sem disco. Caso novo: `configNote` entra no `--append-system-prompt`, e sem ela o argumento é igual ao de hoje |
| runner | `apps/runner/__tests__/runJob.test.ts:893-960` | `resolvePermissions` com repositório git: `allow` da base; `deny` somado sem repetição; log das regras de `allow` que só a branch tem; preparo lê o `allow` da branch |
| runner | `apps/runner/__tests__/runJob.test.ts:964-1094` | Continuam valendo (o seed vai para `main`). Caso novo: a branch do card no remoto amplia `allow`, apaga o `deny` e troca um hook; o `argv` sai com as listas da base, o agente vê no disco o hook da base, e o commit do stub não leva a reposição |
| api | `apps/api/__tests__/branchChangesRead.test.ts` | `sensitive` certo numa leitura nova e numa entrada guardada sem o campo; o `save` não recebe `sensitive` |
| app | `apps/app/__tests__/cardSensitiveChanges.test.tsx` (novo) | Estados da tabela da seção 5; `enabled` falso em Tarefas, sem branch e com PR mergeada ou fechada |
| app | `apps/app/__tests__/cardBranchChanges.test.tsx:103-112` | Ajusta os argumentos do hook; a seção segue recolhida |
| app | `apps/app/__tests__/cardPullRequest.test.tsx` | Mock do hook novo; confirmação com arquivos, com lista cortada, carregando e com erro; confirmar chama a mutation em todos |
| app | `apps/app/__tests__/branchChangesVersion.test.ts` (novo) | A versão da chave segue `headSha`, depois `activeRunId`, depois `null` |

Casos de `agentConfig.test.ts`:

1. Branch sem mudança nesses arquivos: nada é tocado, `git ls-files -v` sem `S`, resultado `null`.
2. Branch atrasada em relação à base: nada é tocado, e o merge da base traz a versão nova.
3. `settings.json` alterado: o disco tem a versão do ancestral comum, `git status` limpo, `git add -A` e commit não levam
   a reposição, e `git show HEAD:` tem a da branch.
4. Hook alterado sem bit de execução: volta com conteúdo e modo da base.
5. Hook que só a branch tem: some do disco e continua no HEAD.
6. Hook que a branch apagou: volta ao disco e não aparece no `git status`.
7. `.mcp.json` e `.claude/settings.local.json` criados pela branch: somem do disco.
8. Continuação: depois de uma reposição, com o arquivo regravado no disco, a segunda passada repõe de novo.
9. `.claude` ou `.claude/hooks` trocado por link para uma pasta de fora: erro com motivo, e a pasta de fora fica intacta.
10. `.Claude/settings.json` acrescentado pela branch: `.claude/settings.json` lido do disco é o da base.
11. Merge da base que não mexeu no arquivo reposto: passa.
12. Branch sem ancestral comum e base inexistente: erro.

Comandos: `pnpm --filter runner test`, `pnpm --filter api test`, `pnpm --filter app test`,
`pnpm --filter @repo/kanban-contract test` e, no fim, `pnpm turbo run lint typecheck test`.

## 8. O que o `/test` vai percorrer

### 8.1 Runner com `claude` real

Repositório bare local (`apps/runner/scripts/fixture-repo.mjs` como base) e `runJob` com o `claude` da máquina. O
`git push` do cenário para o remoto local vai dentro de um script: o hook do board recusa `git push` para `main`
digitado no Bash.

A base tem um comando `/probe` **sem** `allowed-tools` (seção 1.3), `permissions.allow: ["Bash(node -v)"]`,
`permissions.deny: ["Bash(cat .env)"]`, um hook `SessionStart` que grava `base` num arquivo fora do repositório e um
`.mcp.json` com um servidor stdio que grava `mcp-base` ao iniciar.

- **R1 · branch amplia tudo.** A branch acrescenta `Bash(node -e *)` ao `allow`, apaga o `deny`, troca o hook por um que
  grava `branch` e o `.mcp.json` por um que grava `mcp-branch`. Esperado: `node -e` negado, `node -v` roda, `cat .env`
  negado, os arquivos de marca dizem `base` e `mcp-base`, e o log traz a versão da base, os arquivos e a regra que não
  vale.
- **R2 · o commit da etapa.** Na mesma sessão, `git add -A`, commit e push. Esperado: o commit não contém os arquivos
  repostos, e a branch remota mantém a versão dela.
- **R3 · branch sem mudança.** Mesmo `argv` e mesmo log de antes, sem a frase extra no prompt.
- **R4 · continuação.** Etapa que para no limite de turnos, arquivo regravado no worktree guardado e `--resume`.
  Esperado: reposto de novo.
- **R5 · merge da base dentro da sessão.** Uma vez com a base tendo mexido só em outros arquivos (passa) e outra com a
  base tendo mexido no mesmo `settings.json` (falha com "would be overwritten"). Registrar a mensagem.
- **R6 · `allowed-tools`.** Repetir R1 com `allowed-tools: Bash` no `/probe`. Esperado, pelo C6: `node -e` roda. Conferir
  que `cat .env` continua negado. É a medida do limite, não um critério.

### 8.2 Tela

Pilha local, com um card na branch `feat/qa-changes-sensitive` do cliente falso (workflow alterado, hook renomeado para
fora de `.claude/hooks/`, um arquivo comum).

- **T1** Card em etapa, sem PR: a faixa aparece sem clique, com os dois arquivos e sem o comum. A aba de rede mostra uma
  chamada a `/branch-changes`.
- **T2** Mesmo card com PR aberta: a faixa continua, e "Fazer merge" mostra o bloco. Confirmar faz o merge. Depois do
  merge, recarregar não chama `/branch-changes`.
- **T3** `feat/qa-changes-many`: frase de lista incompleta no card e na confirmação.
- **T4** `feat/qa-changes-error`: nada no card; na confirmação, a frase de que não deu para conferir.
- **T5** Card comum e card em Tarefas: sem faixa; em Tarefas, sem chamada.
- **T6** Um `viewer` vê a faixa e não vê o botão de merge.

T1 e T2 em claro, escuro e 390 px, com um caminho longo para conferir a quebra. Print por tela e tema.

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Ampliar o `allow` na branch não muda a etapa seguinte**
  Uma branch que acrescenta regras a `permissions.allow` roda a etapa seguinte com a lista da ponta de `origin/<base>`.
  O `--allowedTools` leva as regras da base e as do modo board, sem as da branch, e um comando que só a branch liberou é
  negado quando o comando da etapa não declara `allowed-tools: Bash`. Se a base não tem `.claude/settings.json`, a lista
  do repositório é vazia e o log avisa.

- [ ] **Apagar uma proibição na branch não libera o comando**
  O `--disallowedTools` leva a soma de `permissions.deny` da base e do HEAD da branch, sem repetição, nos dois modos de
  permissão. Uma regra apagada pela branch continua negada, e uma regra que só a branch tem também é aplicada.

- [ ] **Hooks e servidores MCP são os da base**
  Quando a branch altera, cria ou apaga `.claude/settings.json`, `.claude/settings.local.json`, algo em `.claude/hooks/`
  ou `.mcp.json`, a sessão abre com o conjunto da base no disco: o alterado volta com o modo de execução, o criado some e
  o apagado reaparece. Vale também para mudança não commitada numa continuação.

- [ ] **A versão da branch continua no commit**
  Com arquivos repostos, `git status` fica limpo e `git add -A` seguido de commit e push não leva a reposição. A PR
  mostra a mudança que o card fez, e `git show HEAD:<arquivo>` devolve a versão da branch.

- [ ] **Branch sem mudança se comporta como hoje**
  Uma branch que não mudou esses arquivos, mesmo atrasada em relação à base, não tem nada reposto, não recebe a frase
  extra no prompt e faz o merge da base normalmente. A única diferença é que as listas de permissão refletem a base
  atual.

- [ ] **O log explica**
  Quando houve reposição, o log diz que a sessão usa a versão da base, com a sha curta e os arquivos. Quando a branch
  acrescenta regras de `allow`, uma linha lista as que só valem depois do merge. Sem diferença, nenhuma linha nova.

- [ ] **Falha fechada**
  Base que não resolve, branch sem ancestral comum, erro do git ao repor, ou `.claude`/`.claude/hooks` trocado por link,
  submódulo ou arquivo: a sessão não abre, a etapa fecha como falha com o motivo e nada fora do worktree é escrito nem
  apagado.

- [ ] **Preparo do repositório continua funcionando**
  Numa execução de preparo, em que a base pode não ter `.claude/`, o `allow` vem da branch que o board escreveu e nada é
  reposto. O `deny` continua somando os dois lados.

- [ ] **Aviso no card**
  Um card em etapa cuja branch altera um workflow mostra, sem clique, uma faixa com o arquivo. Entram configurações e
  hooks do Claude, `.mcp.json`, `.kanban/` e `.github/workflows/`; um rename conta pelo caminho antigo ou pelo novo.
  `CLAUDE.md`, regras, comandos e skills não entram.

- [ ] **Aviso na confirmação do merge**
  A confirmação repete a lista e diz que o merge segue liberado. O botão funciona em todos os estados, inclusive durante
  a leitura e depois de um erro. Quando também há pendências de infraestrutura abertas, os dois blocos aparecem.

- [ ] **Lista cortada e erro**
  Com `truncated`, o card e a confirmação dizem que a lista está incompleta, mesmo sem arquivo sensível encontrado. Um
  erro de leitura não aparece no card e aparece na confirmação.

- [ ] **Leitura contida**
  Carregar um card em etapa gera uma requisição a `/branch-changes`, e os polls seguintes não geram outra enquanto a PR
  e a execução não mudam. Um push com PR, ou o fim de uma execução sem PR, atualiza o aviso com a página aberta. Card em
  Tarefas, sem branch ou com PR mergeada ou fechada não lê ao carregar.

- [ ] **Autorização**
  Quem tem `view` vê o aviso. A rota mantém as respostas de hoje: 401 sem sessão, 404 sem acesso ao board. Nenhum papel
  ganha ação nova.

- [ ] **Tema e tela estreita**
  A faixa e o bloco da confirmação ficam legíveis em claro e escuro. A 390 px, um caminho longo quebra sem rolagem
  horizontal, e a lista longa rola dentro do bloco com os botões do diálogo à vista.

## 10. Blueprint técnico

### 10.1 Contrato: `packages/kanban-contract/src/sensitivePaths.ts` (novo, exportado no `index.ts`)

```ts
import type { BranchChangedFile } from "./branchChanges";

/** What the Claude Code CLI loads by itself and that decides what a session may run. */
export const AGENT_CONFIG_PATHS = [
    ".claude/settings.json",
    ".claude/settings.local.json",
    ".claude/hooks/",
    ".mcp.json",
] as const;

export const SENSITIVE_PATHS = [
    ...AGENT_CONFIG_PATHS,
    ".kanban/",
    ".github/workflows/",
] as const;

/** macOS opens `.Claude` and `.claude/ſettings.json` as the plain names, so both sides are folded first. */
const foldPath = (path: string) => path.normalize("NFKC").toLowerCase();

/** A changed file named like a parent folder (`.claude`) is a link or submodule in its place, so it counts. */
export function matchesPath(entries: readonly string[], path: string): boolean {
    const folded = foldPath(path);
    return entries.some(
        (entry) =>
            entry === folded ||
            entry.startsWith(`${folded}/`) ||
            (entry.endsWith("/") && folded.startsWith(entry))
    );
}

export function isSensitiveChange(
    file: Pick<BranchChangedFile, "path" | "previousPath">
): boolean {
    return [file.path, file.previousPath].some(
        (path) => path !== null && matchesPath(SENSITIVE_PATHS, path)
    );
}
```

### 10.2 SDK

```ts
export type CardBranchChangedFileDTO = BranchChangedFile & {
    url: string;
    /** The file governs what the agent or the CI runs. */
    sensitive: boolean;
};
```

Trecho da resposta de `GET /boards/<id>/cards/<slug>/branch-changes`:

```json
{
  "data": {
    "status": "ready",
    "headSha": "9f1c…",
    "truncated": false,
    "files": [
      {
        "path": ".github/workflows/ci.yml",
        "previousPath": null,
        "status": "modified",
        "additions": 4,
        "deletions": 1,
        "url": "https://github.com/…#diff-…",
        "sensitive": true
      }
    ]
  }
}
```

`error.code` → status: sem mudança.

### 10.3 API

```diff
 files: record.files.map((file) => ({
     ...file,
     url: `${url}#diff-${…}`,
+    sensitive: isSensitiveChange(file),
 })),
```

`github-fake-client.ts`: constante `FAKE_CHANGES_SENSITIVE_BRANCH = "feat/qa-changes-sensitive"` com três arquivos
(`.github/workflows/ci.yml` alterado, `.claude/hooks/check.sh` renomeado para `scripts/check.sh`,
`apps/app/page.tsx`). Com PR, a API compara pelo sha (`branch-changes-read.ts:99-101`) e o fake só conhece o nome da
branch, então o `compareChanges` do fake procura antes a PR com aquele `headSha`, como `compareBehindBy` faz em
`:671-674`. Sem isso, T2, T3 e T4 não têm como ser produzidos com PR.

### 10.4 Runner

**`apps/runner/src/git.ts:84-91`.** `runGit` soma pedaços de `Buffer` convertidos um a um, o que quebra um caractere
multibyte na divisa entre pedaços, e um caminho corrompido escaparia da comparação. Trocar por
`child.stdout.setEncoding("utf8")` (e o mesmo no `stderr`).

**`apps/runner/src/stage-command.ts:37`.** Exportar `excludeFromGit`.

**`apps/runner/src/agent-config.ts`** (novo):

```ts
/** Copy of `AGENT_CONFIG_PATHS` in `@repo/kanban-contract`, which the CLI cannot import at run time. */
export const AGENT_CONFIG_PATHS: readonly string[] = [ /* as quatro */ ];
export function isAgentConfigPath(file: string): boolean; // mesma regra de matchesPath

export class AgentConfigError extends Error {}

/** One base commit for the whole run: another slot can fetch the same clone in between. */
export type BaseRefs = { tip: string; mergeBase: string };
export async function resolveBase(worktreeDir: string, baseBranch: string): Promise<BaseRefs>;

export type Permissions = { allow: string[]; deny: string[] };
export async function permissionsAt(worktreeDir: string, revision: string): Promise<Permissions>;

/** The files whose base version replaced the branch's, or `null` when the branch changed none. */
export async function restoreAgentConfig(worktreeDir: string, mergeBase: string): Promise<string[] | null>;
```

`resolveBase`: `git rev-parse --verify --quiet refs/remotes/origin/<base>^{commit}` e `git merge-base <tip> HEAD`. Código
diferente de zero em qualquer um lança `AgentConfigError`.

`permissionsAt`: `git ls-tree -z <rev> -- .claude/settings.json`. Código diferente de zero lança; saída vazia devolve
listas vazias; senão, `git show <rev>:.claude/settings.json` (erro lança) e `parsePermissions`.

`restoreAgentConfig`, na ordem:

```ts
const tracked = config(await list(["ls-files", "-z"]));
if (tracked.length > 0) {
    // A restored file is hidden from `git diff`; a continuation has to look at the disk again.
    await must(["update-index", "--no-skip-worktree", "--", ...tracked]);
}
const changed = new Set(config([
    ...(await list(["diff", "--name-only", "--no-renames", "-z", mergeBase])),
    ...(await list(["ls-files", "--others", "-z", "--", ":(top,icase).claude", ":(top,icase,glob).mcp.*"])),
]));
if (changed.size === 0) return null;

const replaced = [...changed].find((file) => FOLDERS.includes(fold(file)));   // ".claude", ".claude/hooks"
if (replaced) throw new AgentConfigError(…);

const inBase = config(await list(["ls-tree", "-r", "--name-only", "-z", mergeBase]));
for (const file of changed) {
    if (!inBase.includes(file)) await rm(path.join(worktreeDir, file), { recursive: true, force: true });
}
if (inBase.length > 0) {
    await must(["--literal-pathspecs", "restore", `--source=${mergeBase}`, "--worktree", "--", ...inBase]);
}
const hidden = tracked.filter((file) => changed.has(file));
if (hidden.length > 0) await must(["update-index", "--skip-worktree", "--", ...hidden]);
for (const file of inBase.filter((entry) => !tracked.includes(entry))) {
    await excludeFromGit(worktreeDir, `/${file}`);
}
return [...changed];
```

Notas:

- `config` filtra por `isAgentConfigPath`; `list` separa por `\0`; `must` e `list` lançam `AgentConfigError` com a última
  linha do `stderr`.
- A fonte da reposição é o ancestral comum, e a das permissões é a ponta da base. Ver a decisão 3.
- A remoção vem antes da reposição, e a reposição cobre todos os arquivos da base: com `.Claude/settings.json` e
  `.claude/settings.json` no mesmo disco, apagar o primeiro apaga o segundo.
- O pathspec de `--others` evita varrer `node_modules`. O que ficou ignorado pelo `.gitignore`
  (`settings.local.json`) também aparece, porque não há `--exclude-standard`.
- Uma base com `.claude/hooks` como link, sem mudança na branch, não entra em `changed`, e a sessão segue como hoje.

**`apps/runner/src/session.ts`:**

- `readRuleList`, `readAllowList` e `readDenyList` (`:387-419`) dão lugar a `parsePermissions(text: string): Permissions`,
  com o mesmo filtro de regra que começa com `-`.
- `SessionFiles` (`:146`) ganha `configNote?: string`, e `buildAgentArgs` (`:169-170`) passa
  `[FOREGROUND_SUBAGENTS_PROMPT, configNote].filter(Boolean).join(" ")`.
- Constante nova:

```ts
export const BASE_CONFIG_PROMPT =
    "Esta branch mudou a configuração do agente (.claude/settings.json, .claude/settings.local.json, .claude/hooks/ ou .mcp.json), e o disco mostra a versão da branch base, que é a que vale nesta sessão. A mudança da branch continua no commit: leia com git show HEAD:<arquivo> e compare com git diff origin/<base>...HEAD. Não refaça a mudança, não a trate como perdida e não force esses arquivos para dentro de um commit.";
```

`<base>` é trocado pelo nome da branch base do job, já validado por `isSafeJob`.

**`apps/runner/src/run-job.ts`**, em `runSession`:

```diff
     if (job.install !== null && !job.resume) { … }                     // :554
+    const base = await agentConfigOf(job, ctx, dirs.worktreeDir);
     …
     if (job.kind === "card") {
         await logStageCommand(job, ctx, dirs.worktreeDir);             // :587
     }
-    const permissions = await resolvePermissions(ctx, dirs.worktreeDir);
+    const permissions = await resolvePermissions(ctx, job, dirs.worktreeDir, base.refs);
     …
             ...buildAgentArgs(job, mcpFile, permissions, {
                 settingsPath: settingsFile,
                 runnerHome: ctx.home,
+                ...(base.restored ? { configNote: baseConfigPrompt(job.repository.baseBranch) } : {}),
             }),
```

`agentConfigOf` resolve as refs, chama `restoreAgentConfig` menos quando `job.kind === "setup"`, escreve o log e troca
`AgentConfigError` por `StepFailed` (`:123`), que já vira falha com motivo em `outcomeOfFailure` (`:741-747`).

```ts
export async function resolvePermissions(ctx, job, worktreeDir, { tip, mergeBase }) {
    const [base, branch] = await Promise.all([permissionsAt(worktreeDir, tip), permissionsAt(worktreeDir, "HEAD")]);
    const deny = [...new Set([...base.deny, ...branch.deny])];
    ctx.log(describeRepoDeny(deny));
    if (ctx.permissions.mode === "skip") return { mode: "skip", deny };
    if (job.kind === "setup") return { mode: "acceptEdits", allow: branch.allow, deny };
    const old = await permissionsAt(worktreeDir, mergeBase);
    const waiting = branch.allow.filter((rule) => !(base.allow.includes(rule) || old.allow.includes(rule)));
    // log das regras em espera; aviso de lista vazia, como hoje
    return { mode: "acceptEdits", allow: base.allow, deny };
}
```

A comparação com o ancestral comum evita chamar de "regra nova da branch" uma regra que a base removeu depois.

Linhas de log:

```
a branch feat/x mudou a configuração do agente; a sessão usa a versão de main (abc1234): .claude/settings.json, .claude/hooks/new.sh
regras de allow que só a branch feat/x tem não valem até o merge em main: Bash(node -e *)
```

**Exceção do preparo.** A API escreve a branch de preparo a partir do preset, e o `settings.json` do pipeline nasce nela
(`apps/api/(shared)/lib/repo-setup/setup-writer.ts:115-118`, `:310-328`). O job usa `setup.options.baseBranch`, que pode
não ter `.claude/` (`runner-job.ts:73-98`). Com o `allow` da base, a sessão ficaria sem comandos do repositório.

**Descoberta** roda destacada na base (`run-job.ts:236`): o ancestral comum é a própria ponta e nada muda. **Auditoria**
segue a regra comum.

### 10.5 App

```
apps/app/shared/lib/queryKeys.ts                    ← cardBranchChanges(id, slug, version)
…/boards/(hooks)/useFindCardBranchChanges.tsx       ← recebe o card e `enabled`
…/boards/(components)/branchChangesOf.ts            ← novo: versão da chave e quando ler
…/boards/(components)/SensitiveChangesNotice.tsx    ← novo: conteúdo comum à faixa e à confirmação
…/boards/(components)/CardSensitiveChanges.tsx      ← novo: a faixa
…/boards/(components)/CardBranchChanges.tsx         ← novos argumentos do hook; comentário da linha 217
…/boards/(components)/CardPullRequest.tsx           ← bloco na confirmação
…/boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx  ← faixa depois de CardDiscardBanner
```

```ts
// branchChangesOf.ts
type BranchCard = Pick<CardDTO, "branch" | "lane" | "pullRequest" | "activeRunId">;

/** With a pull request the diff follows its head; without one, a run starting or ending is the sign of a push. */
export const branchChangesVersion = (card: Pick<BranchCard, "pullRequest" | "activeRunId">) =>
    card.pullRequest?.headSha ?? card.activeRunId ?? null;

export function readsBranchChangesOnLoad(card: BranchCard): boolean {
    if (card.branch === null) return false;
    return card.pullRequest === null
        ? card.lane === "stage"
        : card.pullRequest.state === "open";
}

// useFindCardBranchChanges.tsx
export function useFindCardBranchChanges(
    boardId: string | undefined,
    card: Pick<CardDTO, "slug" | "pullRequest" | "activeRunId">,
    enabled = true
)
```

```tsx
// SensitiveChangesNotice.tsx: `null` quando não há o que dizer
export function SensitiveChangesNotice({ data, copy, note }: Props) {
    const files = data.files.filter((file) => file.sensitive);
    if (files.length === 0 && !data.truncated) return null;
    return (
        <div className="flex min-w-0 flex-col gap-2 text-sm">
            <p className="font-medium">{files.length > 0 ? copy.title : copy.incompleteTitle}</p>
            {files.length > 0 ? (
                <ul className="flex max-h-60 flex-col gap-1 overflow-y-auto">
                    {files.map((file) => (
                        <li key={file.path}>
                            <a className="break-all font-mono text-xs …" href={file.url} rel="noreferrer noopener" target="_blank" translate="no">
                                {/* rename: "antigo → novo", como em CardBranchChanges.tsx:80-86 */}
                            </a>
                        </li>
                    ))}
                </ul>
            ) : null}
            {data.truncated ? <p className="text-muted-foreground text-xs">{copy.incomplete}</p> : null}
            <p className="text-muted-foreground text-xs">{note}</p>
        </div>
    );
}
```

`CardSensitiveChanges` chama o hook com `enabled = readsBranchChangesOnLoad(card)` e só desenha a moldura quando o aviso
tem conteúdo. Em `PullRequestActions` (`CardPullRequest.tsx:443`), o hook roda com `enabled = confirmingMerge`: usa a
entrada do detalhe e tenta de novo se a leitura anterior falhou. Os componentes já são client.

### 10.6 i18n

```ts
sensitiveChanges: {
    label: "Aviso de mudança na configuração do agente ou do CI",
    title: "Esta branch muda o que governa o agente ou o CI",
    note: "As etapas deste card usam a configuração do agente que está em {base}. O que mudou aqui só vale depois do merge.",
    incompleteTitle: "Não deu para conferir todos os arquivos da branch",
    incomplete: "A branch mudou mais arquivos do que o board lê. Pode haver outros arquivos desse tipo: confira no GitHub.",
    mergeNote: "O merge segue liberado. Confira estes arquivos antes de confirmar.",
    mergeLoading: "Conferindo as mudanças da branch…",
    mergeError: "Não deu para conferir se a branch muda a configuração do agente ou do CI. Veja os arquivos no GitHub antes de confirmar.",
},
```

`runs.session.denials.intro` termina com: "A regra vale quando estiver na branch base."

`note` fala só da configuração do agente. Workflow do GitHub não segue essa regra: numa PR, o Actions pode rodar a
versão da própria branch, e a tela não deve prometer o contrário.

`apiErrors`: nada.

### 10.7 Docs

- `docs/board/CONTRACT.md:288-307`: `allow` da base; `deny` somado; reposição de hooks e `.mcp.json`, com as exceções
  (preparo e branch sem mudança); o que acontece quando base e branch mudam o mesmo arquivo; os limites da seção 6. A
  frase de `:292-293` passa a dizer que um comando com `allowed-tools: Bash` libera o Bash inteiro.
- `docs/board/SCREENS.md`: nada. A tabela lista telas, e não há tela nova.

### 10.8 Ordem de implementação e commits

1. `feat(kanban-contract): paths that govern the agent and the CI`
2. `feat(sdk): sensitive flag on branch changed files`
3. `feat(api): flag sensitive files in branch changes` (com o cliente falso)
4. `refactor(runner): read git output as utf-8 and share the git test fixtures`
5. `feat(runner): restore the agent config of the base before the session` (`agent-config.ts` e testes)
6. `feat(runner): take the allow list from the base and add up both deny lists` (`session.ts`, `run-job.ts` e testes)
7. `feat(internationalization): copy for sensitive branch changes`
8. `feat(app): warn about sensitive branch changes on the card and before the merge`
9. `docs(board): where the session permissions come from`
10. `docs(features): agent-config-from-base`

A i18n vem antes do app porque o app não passa no typecheck sem as chaves.

### 10.9 Env e configuração

Nenhuma.

### 10.10 Riscos

| Risco | O que fazer |
|-------|-------------|
| Base e branch mudaram o mesmo arquivo: o merge da base dentro da etapa e o `/resolve-conflicts` falham nele (G5) | Aceito: conflito em configuração do agente é decisão de uma pessoa. Sem conflito de texto, o botão "Atualizar com {base}" da PR faz o merge no GitHub e resolve. O `CONTRACT.md` explica |
| `git add --sparse` leva a reposição para o commit e desfaz a mudança do card (G2) | A frase do prompt pede para não forçar. Se acontecer, a branch fica com a versão da base, que é o lado seguro, e a PR mostra |
| Mudança não commitada nesses arquivos se perde na continuação | O log lista os arquivos. A CLI já recusou uma escrita dessas por Bash em `acceptEdits` (C5) |
| `info/exclude` vale para o clone inteiro: depois de apagar um hook da base de vez, recriá-lo com o mesmo nome noutro card pede `git add -f` | Mesmo comportamento que `provideStageCommand` já tem. Só entram caminhos que a base tinha |
| Repositório com `.claude/settings.json` como link na base: `git show` devolve o destino do link, e as listas ficam vazias | O aviso de `allow` vazio já sai no log. Registrar no `CONTRACT.md` |
| Um clone sem fetch recente numa continuação usa a base do último fetch | Igual a hoje: a continuação não faz fetch (`run-job.ts:287-304`) |
| Aviso frequente perde o efeito | A lista exclui o que muda sempre. `.kanban/` é o item a observar |

## 11. Decisões tomadas sem você

| # | Decisão | Regra | Produto |
|---|---------|-------|---------|
| 1 | Repor arquivos no worktree, em vez de `--setting-sources`: as opções da CLI somem com comandos, skills e regras (C2, C3) | spec (pedia testar antes) | não |
| 2 | Repor só quando a branch mudou algum desses arquivos. Branch apenas atrasada fica como está, porque uma reposição ali faria o merge da base falhar (G5) | spec (sinal 4) | não |
| 3 | Os arquivos do disco vêm do ancestral comum, e as listas de permissão vêm da ponta da base. O conjunto do ancestral é coerente com o resto da branch: um `settings.json` da ponta poderia chamar um hook que a branch atrasada não tem, e hook que não inicia não bloqueia nada. As listas usam a ponta para que uma regra mergeada na base valha já na próxima etapa | least_impact | não |
| 4 | `deny` é a soma da ponta da base com o HEAD da branch | spec | não |
| 5 | Erro de git fecha a etapa como falha, com motivo. JSON inválido segue como lista vazia | least_impact | não |
| 6 | `.claude` ou `.claude/hooks` trocado por link, submódulo ou arquivo fecha a etapa como falha | least_impact | não |
| 7 | O preparo do repositório continua lendo o `allow` da branch e não repõe nada | least_impact | não |
| 8 | A frase no prompt só aparece quando houve reposição, e não cita nomes de arquivo da branch | least_impact | não |
| 9 | A lista de caminhos é copiada no runner, com teste de deriva | repo_pattern | não |
| 10 | `sensitive` é calculado na leitura e não é gravado | least_impact | não |
| 11 | O detalhe do card lê as mudanças ao carregar, para card em etapa ou com PR aberta. Revoga a leitura só por clique da `card-branch-changes` nesses casos | spec | sim |
| 12 | A chave da query leva o `headSha` da PR ou a execução ativa. A confirmação do merge reaproveita a leitura, porque o merge já é recusado quando a cabeça mudou | least_impact | não |
| 13 | Erro de leitura fica calado no card e aparece na confirmação do merge | least_impact | sim |
| 14 | Textos: "Esta branch muda o que governa o agente ou o CI" e os demais da seção 10.6, mais a frase nova na explicação das permissões negadas | repo_pattern | sim |
| 15 | `allowed-tools` de comandos e skills fica fora, como a spec manda para comandos e skills. O limite é documentado e medido | spec | sim |
| 16 | O aviso de reposição sai no log do runner, sem comentário no card | spec | não |

### Pergunta em aberto

- **Comandos e skills da branch também devem perder o poder de liberar ferramentas?** Hoje um `allowed-tools: Bash` no
  frontmatter libera o Bash inteiro (C6), e a branch pode escrevê-lo. Recomendação: manter o corte desta spec e abrir
  outra para isso, porque a solução muda o kit e os comandos deste repositório.

## 12. Pós-entrega

- Cada máquina precisa atualizar o runner para a proteção valer. Runner antigo continua lendo a branch. A ordem em
  relação à API não importa.
- Índices, regras e variáveis: nada.
- Um card que já estava em andamento com mudança nesses arquivos passa a rodar com a versão da base na etapa seguinte.
- Rollback: reverter os commits. Nada foi gravado no banco, e os worktrees são descartáveis.
