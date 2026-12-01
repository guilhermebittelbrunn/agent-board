# Revisão: descobrir specs pelo board

Revisão do diff `origin/main...HEAD` da branch `feat/spec-discovery` (136 arquivos), feita em modo board dentro de um ciclo, sem ninguém no teclado. Li o código e rodei só os gates estáticos; não subi app, emulador nem runner.

## Branch

- `feat/spec-discovery`, definida pelo board (`branchPattern`) e reutilizada. No modo board quem nomeia a branch é o board, então não renomeei nem criei outra.
- Regex de validação do nome: passa (`feat/<title>`, a forma sem projeto aceita para mudança em vários apps).
- Base: `origin/main`.

## Achados

| Sev. | Onde | Problema | Ação |
|------|------|----------|------|
| 🔴 | `apps/runner/src/session.ts:47-54` | Numa descoberta com a fonte `web`, `boardModeTools` liberava só `mcp__kanban`. No modo `acceptEdits` o `claude -p` não tem a quem pedir permissão, e `WebSearch`/`WebFetch` pedem permissão. A não ser que o `permissions.allow` do repositório já listasse as duas, o agente teria a busca recusada e a descoberta "com web" sairia sem evidência web, sem erro visível. | Corrigido: com `job.discovery.webSearch`, a lista passa a incluir `WebSearch` e `WebFetch`. Sem a fonte `web`, segue só `mcp__kanban` e a negação em `deniedTools` continua valendo. Teste existente em `apps/runner/__tests__/session.test.ts` ajustado ao novo comportamento. |
| 🟢 | `apps/runner/src/report.ts:1-7` | O `type Labeled` estava declarado entre dois `import`. | Movido para depois dos imports. |
| ✅ | rotas `boards/[id]/discoveries/**`, `discovery-settings` | Todas passam por `requireBoardApi` com papel efetivo: `view` para ler, `trigger` para criar e aceitar, `prioritize` para descartar (o mesmo do descarte de spec em `cards/[slug]/spec/discard`), `configure` para a configuração. Toda leitura e escrita por id confere `boardId` (`findInBoard`, `updateProposal`). | Nada a fazer. |
| ✅ | `agent-guard.ts:35-78`, `discovery-tools.ts:38-52` | O token de uma descoberta só alcança a própria descoberta (`AGENT_DISCOVERY_MISMATCH`); `complete_stage` exige `cardId` igual ao id da descoberta e o `stage` da execução. Token de card chamando `get_discovery`/`propose_spec` recebe `AGENT_TOOL_NOT_AVAILABLE`. | Nada a fazer. |
| ✅ | `kanban-contract/src/agentContract.ts:115-131`, `discovery.ts:87-118` | Proposta sem evidência é recusada no schema (`evidence.min(1)`); evidência `web` exige URL `http`/`https`, as outras não aceitam URL. O schema vem do contrato; a API só o aplica (`validation/discovery.schema.ts`), sem schema paralelo. | Nada a fazer. |
| ✅ | `discovery-proposals.ts:23-71`, `discovery.repository.ts:143-185` | Limite, evidência `web` sem a fonte `web` e repetição (slug ou título normalizado, contra esta descoberta e contra as decididas das outras) são checados dentro da mesma transação que grava. | Nada a fazer. |
| ✅ | `apps/runner/src/git.ts:29-47`, `session.ts` (`deniedTools`) | A descoberta roda num worktree `--detach` da base, sem `releaseBranchWorktrees`, e o `claude` recebe `--disallowedTools "Bash(git commit:*)" "Bash(git push:*)"` nos dois modos de permissão. | Nada a fazer. |
| ✅ | `discovery-settings` | A "chave" de pesquisa na web é um booleano no board (`discoverySettings.webSearch`), não um segredo. Não há credencial nova saindo da API. | Nada a fazer. |
| ✅ | `ProposalEvidence.tsx:52-63` | URL externa vira link com `rel="noopener noreferrer nofollow"`; o texto da proposta é renderizado como texto puro. | Nada a fazer. |
| 👁 | `session.ts` (`deniedTools`) | A negação por prefixo cobre `git commit ...` e `git push ...`, mas não uma forma como `git -C . push`. O worktree destacado e a ausência de branch própria reduzem o estrago, mas a garantia de "não escreve no repositório" depende também de o agente seguir o `/spec`. | Registrado. Não mexi: endurecer exigiria listar variantes ou trocar por um hook, fora do corte. |
| 👁 | `discovery-proposals.ts:24-36` | Proposta `pending` de outra descoberta não bloqueia repetição. Duas descobertas podem trazer a mesma ideia pendente; aceitar as duas cria dois rascunhos (o segundo com sufixo no slug). | Mantido: é o que o plano descreve (bloqueia a mesma descoberta e as decididas). Ver decisões. |

## Correções aplicadas

- `apps/runner/src/session.ts`: `boardModeTools` recebe `discovery` e libera `WebSearch`/`WebFetch` quando a descoberta pesquisa a web; as constantes `GIT_WRITE_TOOLS` e `WEB_TOOLS` subiram para antes da função.
- `apps/runner/__tests__/session.test.ts`: o caso "allows the kanban tools..." passa a esperar `WebSearch`/`WebFetch` no `--allowedTools` da descoberta com web e só `mcp__kanban` sem web.
- `apps/runner/src/report.ts`: `type Labeled` depois dos imports.

## Raio de impacto

- `@repo/kanban-contract`: `StageDispatch.kind`, `RunnerJob.kind` e `RunnerJob.discovery` são obrigatórios. API e runner foram atualizados juntos; um runner antigo recebe um job com campo a mais e, para `kind: "discovery"`, mandaria um prompt com slug vazio. O `kit/README.md` pede para atualizar o runner antes de usar a feature.
- `@repo/sdk`: `BoardDTO.discoverySettings`, `CardRequestDTO.proposal` e `RunnerCurrentRunDTO.kind` são novos e obrigatórios. Consumidores são `apps/app` (fixtures ajustadas) e `apps/api` (mappers). O typecheck dos cinco workspaces passa.
- `apps/api`: `completeRun` só é chamado com execução de card. Os caminhos que fecham execução sem o agente (`tick`, `pumpBoard`) passaram para `endRun`, que separa descoberta de card. `claim` atualiza a descoberta e pula o card.

## Verificar no `/test`

1. Runner com descoberta `web` no modo `acceptEdits` e um `.claude/settings.json` sem `WebSearch` no allow: o agente consegue pesquisar e a proposta chega com evidência `web`. Repro: runner local, descoberta com código e web, olhar o log de ferramentas.
2. Descoberta sem `web`: `WebSearch` recusado. Repro: mesma descoberta só com `code`.
3. Teste do runner ajustado: `pnpm --filter runner test session` passa.
4. Firestore real: a transação de `addProposal` faz uma consulta (`where boardId ==`) dentro da transação; só o Firestore falso exercitou isso. Repro: `pnpm emulators`, `pnpm seed`, executor de teste, duas descobertas seguidas.
5. Descartada não volta: descartar uma proposta e rodar outra descoberta no executor de teste; o título descartado não aparece.
6. Aceite em clique duplo: dois `POST .../accept` simultâneos geram um único rascunho e o segundo recebe `DISCOVERY_PROPOSAL_ALREADY_DECIDED`.
7. Uma por vez: segundo `POST /discoveries` com uma ao vivo responde `DISCOVERY_ALREADY_RUNNING` (409) e o botão fica desabilitado.
8. `viewer` não vê formulário nem botões de aceitar/descartar; a API recusa os `POST` dele. Switch de pesquisa web desabilitado para quem não é owner.
9. Os itens 1 a 7 da lista do handoff (menu, layout contra `Discover.png`/`DiscoverResults.png`, light/dark/390 px, foco do diálogo, toast) continuam sem medição.

## Lacunas de teste

- Sem teste de componente para `NewDiscoveryForm`, `DiscoveryHistory` e as páginas: continua aberta.
- Sem teste de emulador para a coleção `discovery` (consulta em transação, regras, `Timestamp`): continua aberta. As regras do Firestore negam tudo por padrão, então a coleção nova já fica fechada ao cliente.
- `boardModeTools` com e sem web: fechada aqui (teste existente ajustado).

## Decisões tomadas sem você

- Liberar `WebSearch`/`WebFetch` no `--allowedTools` da descoberta com web. Regra: spec (a descoberta com fonte web precisa pesquisar). Não é de produto.
- Não bloquear proposta repetida de outra descoberta ainda pendente. Regra: spec/plano (a recusa cobre a mesma descoberta e as decididas do board). É de produto.
- Não endurecer a negação de `git push` além do prefixo. Regra: least_impact. Não é de produto.

## Gates

- `pnpm turbo run typecheck` em `api`, `app`, `runner`, `@repo/sdk` e `@repo/kanban-contract`: 5 de 5.
- `pnpm check`: 1063 arquivos, sem erro.
- `pnpm --filter api test apiErrorCodes`: 2 de 2. Os nove códigos novos têm cópia em `apiErrors`.
- Suítes não rodadas aqui (são do `/test`), inclusive a do runner que tem o caso ajustado.

## Veredito

Aprovado com uma correção aplicada. Nenhum defeito bloqueante ficou aberto.

## Plano de commits

1. `fix(runner): allow web search tools in discovery runs that search the web`: `apps/runner/src/session.ts`, `apps/runner/__tests__/session.test.ts`
2. `style(runner): move the report label type below the imports`: `apps/runner/src/report.ts`
3. `docs(features): spec-discovery review`: `docs/features/spec-discovery/review/review.md`, `docs/features/spec-discovery/STATE.md`

## Commits realizados

- `62a9cff` fix(runner): allow web search tools in discovery runs that search the web
- `41098cb` style(runner): move the report label type below the imports
- `docs(features): spec-discovery review`, com este arquivo e o `STATE.md`

Os commits foram enviados para `origin/feat/spec-discovery` no fim da etapa, disparada pelo board.

---

# Re-revisão depois do retrabalho

O `/test` bloqueou a etapa porque o CLI do runner não subia, e o card voltou para o develop. Esta seção cobre o que entrou depois da revisão anterior (`git diff 60c6ace..HEAD`, 9 arquivos): a correção do runner, o teste que compara a cópia com o contrato, os testes que o `/test` criou na API e no app e os artefatos do test e do develop. Dei também uma passada no diff total contra `origin/main` (143 arquivos). Fora do runner, a API e o app só ganharam arquivos de teste desde a revisão anterior; nada de código de produção mudou. Li o código e rodei só os gates estáticos.

## Branch

- `feat/spec-discovery`, definida pelo board e reutilizada, sem renomear nem criar outra. Base `origin/main`; a branch acompanha `origin/feat/spec-discovery`.
- Regex de validação do nome: passa.

## O defeito e a correção

O `/test` mediu que `cli start` terminava com `ERR_MODULE_NOT_FOUND` em três versões do Node. A causa era `apps/runner/src/job.ts`, que importava `RUN_KINDS` do `@repo/kanban-contract` como valor. O CLI roda com `node --experimental-strip-types`, e os módulos do contrato se importam sem a extensão `.ts`, que o Node não resolve.

Conferi lendo o código:

- `apps/runner/src/job.ts:1` agora importa só o tipo `RunnerJob`, e `job.ts:10` guarda a cópia `["card", "discovery"]`, igual a `packages/kanban-contract/src/run.ts:26`. O `isSafeJob` (`job.ts:36`) usa a cópia.
- Nenhum outro arquivo de `apps/runner/src` importa valor do contrato. Os sete imports restantes (`api.ts`, `report.ts`, `session.ts`, `supervisor.ts`, `run-job.ts`, `leftovers.ts`, `job.ts`) são `import type`, e o `tsconfig` do runner liga `verbatimModuleSyntax`, que garante que o import de tipo some na remoção de tipos do Node.
- `apps/runner/__tests__/runnerConstants.test.ts:30-32` compara a cópia com o `RUN_KINDS` do contrato, na ordem. Se o contrato ganhar um `kind` novo e o runner não, o teste falha. É o mesmo padrão das cópias de `POLL_MS`, `DEFAULT_HEARTBEAT_MS` e `FIRESTORE_QUOTA_EXCEEDED`.
- O caminho que quebrou já tinha rede: `cli.ts` importa `run-job.ts`, que importa `job.ts`, e `cli.test.ts` roda o `cli.ts` com o `node` de verdade, numa cópia sem `node_modules`. Um import de valor do contrato em qualquer ponto desse grafo volta a derrubar `cli.test.ts`. A falha só passou porque o handoff atribuiu esses sete testes vermelhos ao Node local e a revisão anterior aceitou a explicação sem medir.

## Achados

| Sev. | Onde | Problema | Ação |
|------|------|----------|------|
| ✅ | `apps/runner/src/job.ts:1,10,36` | Cópia local de `RUN_KINDS` e import só de tipo. Resolve o `ERR_MODULE_NOT_FOUND` medido pelo `/test`. | Nada a fazer. |
| ✅ | `apps/runner/__tests__/runnerConstants.test.ts:30-32` | O teste segura a divergência entre a cópia e o contrato. | Nada a fazer. |
| ✅ | `apps/api/__tests__/discoveryRepository.test.ts`, `apps/app/__tests__/newDiscoveryForm.test.tsx`, `apps/app/__tests__/discoveryHistory.test.tsx` | Testes novos usam o Firestore falso, o dicionário real e mocks do `apiClient`. Não têm comentário que cite o fluxo nem dado pessoal. | Nada a fazer. |
| 🟡 | `docs/features/spec-discovery/STATE.md` (linha `develop`) | O resumo ainda dizia que os sete testes de CLI falhavam por depender do Node local. O `/test` mostrou que a causa era o import do runner. | Corrigido o resumo. A linha 61 do `develop/handoff.md` mantém a explicação antiga, mas a seção "Correção após o `/test`" logo abaixo a corrige; deixei o handoff como está. |
| 👁 | revisão anterior | Os sete testes vermelhos de `cli.test.ts` e `installBin.test.ts` eram o sintoma desse defeito. A revisão anterior aceitou a explicação do handoff ("depende do Node local") sem medir. | Registrado. Teste vermelho atribuído ao ambiente precisa de medição própria antes de ser aceito. |
| 🟢 | `apps/runner/src/*` | Nada impede, no lint, um import de valor do contrato no runner; quem pega é o `cli.test.ts`, já na suíte. | Não mexi. Uma regra `noRestrictedImports` no Biome daria o aviso mais cedo, mas o teste existente já cobre o caso. |

## Correções aplicadas

- `docs/features/spec-discovery/STATE.md`: resumo da linha `develop` corrigido; linha `review` em `in-progress`; linha `test` continua `pending`.

Nenhuma mudança de código nesta re-revisão.

## Raio de impacto

Nenhum contrato público mudou no delta. `RUN_KINDS` exportado de `apps/runner/src/job.ts` só é usado pelo próprio `job.ts` e pelo `runnerConstants.test.ts`. O raio de impacto da revisão anterior continua valendo.

## Verificar no `/test`

1. A suíte do runner fecha sem falha, incluindo `cli.test.ts` e `installBin.test.ts`. O handoff diz 105 de 105 e o relatório do `/test` mediu 104 de 104 com a correção aplicada à mão; os números diferem porque o teste novo de `RUN_KINDS` entrou depois. Repro: `pnpm --filter runner test`.
2. O CLI sobe com o `node` de verdade. Repro: `pnpm --filter runner cli version` e `pnpm --filter runner cli list`, depois `pnpm --filter runner install-bin` e `agent-board-runner version` a partir da cópia instalada; por fim `agent-board-runner start` registrado num board de emulador. Nenhum deve terminar em `ERR_MODULE_NOT_FOUND`. Os imports do `cli.ts` são estáticos, então `version` já carrega o grafo inteiro, `job.ts` incluído.
3. O runner aceita um job `kind: "discovery"` e um `kind: "card"` (`isSafeJob` com a cópia local). Repro: runner local registrado num board de emulador, disparar uma descoberta e uma etapa de card, e conferir que nenhuma é recusada como job inseguro.
4. Os itens marcados como 🔒 no relatório anterior continuam sem medição: descoberta real com `claude -p`, `WebSearch` liberado com a fonte `web` e recusado sem ela, layout contra `Discover.png` e `DiscoverResults.png`.
5. `pnpm test` na raiz fecha sem a falha de `runner#test`.

## Lacunas de teste

| Lacuna | Veredito |
|---|---|
| Teste de componente de `NewDiscoveryForm` e `DiscoveryHistory` | Fechada pelo `/test` (testes novos no app). |
| Teste de emulador para dois aceites concorrentes na coleção `discovery` | Continua aberta. |
| `boardModeTools` com e sem web | Fechada na revisão anterior. |
| Divergência entre a cópia de `RUN_KINDS` e o contrato | Fechada pelo develop (`runnerConstants.test.ts`). |
| Descoberta real com `claude -p` | Continua aberta; exige `claude` instalado. |
| Layout contra os mockups | Continua aberta. |
| Impersonação | Continua aberta. |

## Decisões tomadas sem você

- Manter a cópia local de `RUN_KINDS` em vez de fazer o runner importar o contrato. Regra: `repo_pattern`, o mesmo que `config.ts`, `poll.ts`, `supervisor.ts` e `api.ts` já fazem. Não é de produto.
- Não acrescentar regra de lint contra import de valor do contrato no runner. Regra: `least_impact`, porque o `cli.test.ts` já falha nesse caso. Não é de produto.
- Corrigir no `STATE.md` o resumo do develop que atribuía a falha ao Node. Regra: `least_impact`, só texto. Não é de produto.

## Gates

- `pnpm turbo run typecheck --filter=runner --filter=api --filter=app`: 3 de 3.
- `pnpm check`: 1066 arquivos, sem erro.
- `pnpm --filter api test apiErrorCodes`: não rodado. O delta não toca i18n; o relatório do `/test` mediu 2 de 2.
- Suítes de teste não rodadas aqui (são do `/test`).

## Veredito

Aprovado. A correção resolve o defeito que bloqueou o `/test` e o teste novo segura a divergência entre cópia e contrato. Nenhum achado bloqueante.

## Plano de commits

1. `docs(features): spec-discovery review`: `docs/features/spec-discovery/review/review.md`, `docs/features/spec-discovery/STATE.md`

## Commits realizados

A re-revisão não mudou código. Entrou um commit só, `docs(features): spec-discovery review`, com este arquivo e o `STATE.md`. Ele foi enviado para `origin/feat/spec-discovery` no fim da etapa, disparada pelo board.
