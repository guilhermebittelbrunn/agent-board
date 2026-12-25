# Handoff: a etapa só fecha como concluída com o trabalho na branch do remoto

Implementado sobre o plano de `analyze/plan.md`, sem commit.

## Blueprint para arquivos

| Item | Arquivos |
|------|----------|
| Contrato (10.1) | `packages/kanban-contract/src/agentContract.ts` (`unpushedWorkSchema`, `UnpushedWork`, limites), `__tests__/agentContract.test.ts` |
| SDK (3.2) | `packages/sdk/src/types/board/cardEvent.ts` |
| API (10.6) | `apps/api/(shared)/lib/card-events.ts` (`cleanUnpushedWork`), `(shared)/mappers/card-event.mapper.ts` (`asUnpushedWork`), testes `cardEvents`, `cardEventMapper`, `agentToolsRoutes` |
| Conferência (10.2) | `apps/runner/src/unpushed-work.ts`, `secret-scan.ts` (exporta `isCardRepository`), `__tests__/unpushedWork.test.ts`, `runnerConstants.test.ts` |
| Hook e sessão (10.3) | `protected-branch-hook.ts`, `session.ts`, `session-log.ts`, testes `protectedBranchHook`, `session`, `sandbox`, `sessionLog` |
| `run-job.ts` (10.4) | `unpushedWorkScope` e `unpushedWorkAtClose` |
| Agente de teste (10.5) | `apps/runner/scripts/stub-agent.mjs` (`STUB_UNPUSHED`), `__tests__/runJob.test.ts` |
| App (10.7) | `UnpushedWorkNotice.tsx` (novo), `CardEventItem.tsx`, `__tests__/cardEventItem.test.tsx` |
| i18n (5.1) | `translations/apps/app/pages/common/boards.ts`, `cardDetail.unpushedWork` |
| Docs (10.8) | `docs/board/CONTRACT.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `docs/SETUP.md` |

## Contrato

`complete_stage` ganha `unpushedWork?` e o evento `report` ganha `unpushedWork: UnpushedWork | null`. Quem consome é o
`ReportEventBody` no app. O evento é gravado pela API e o valor é medido pelo runner.

Nenhum `error.code` novo, então `apiErrors` não mudou.

## Medição do F6

Feita com um `claude -p` real (Claude Code 2.1.358, modelo haiku), em pasta temporária fora do repositório: servidor
MCP `kanban` mínimo por **stdio**, com `complete_stage` anunciado com `additionalProperties: false` e sem
`unpushedWork`, e um hook `PreToolUse` no `--settings` que recusava a primeira chamada e reescrevia a segunda.

```
claude -p '<pede complete_stage duas vezes>' --model haiku --strict-mcp-config --mcp-config mcp.json \
  --settings settings.json --setting-sources project \
  (--permission-mode acceptEdits --allowedTools mcp__kanban | --dangerously-skip-permissions)
```

Nos dois modos:

- o servidor recebeu `{"outcome":"success","summary":"done","unpushedWork":{"state":"pending",...}}`;
- o hook disparou nas duas chamadas;
- a recusa apareceu em `result.permission_denials` com `tool_name: "mcp__kanban__complete_stage"`.

O transporte HTTP, que o runner usa, não foi medido.

## Desvios do plano

| Desvio | Por quê | Regra | Produto |
|--------|---------|-------|---------|
| O ramo `annotated` saiu, junto com a linha de números sem a chave. O contador guarda só `{ refusals }`, e toda passagem leva `unpushedWork` | A seção 10.3 previa a remoção se a chave fosse sempre aceita. O F6 mostrou que o Claude Code a envia; a API nova nunca a recusa (`.catch`) e a antiga a descarta. Com o ramo, uma recusa legítima da API faria a segunda tentativa perder o aviso | plano | não |
| `status` roda com `--ignore-submodules=dirty` | Sem isso o git entra no submódulo e usa a configuração dele, que o agente pode escrever, num processo fora do sandbox. Mudança não commitada dentro de submódulo deixa de contar | menor impacto | não |
| A nota de ciclo sem as três recusas diz só "N commits e M arquivos não estavam na branch do remoto" (plural e singular conforme a contagem) | O plano pede que "depois de três avisos" só apareça quando houve três | plano | sim |
| Mensagem de recusa com HEAD solto: "O HEAD está solto, fora da branch do card." | O plano só dava o caso de HEAD em outra branch | menor impacto | não |
| `docs/SETUP.md` descreve `STUB_UNPUSHED` | A seção das variáveis do agente de teste fica lá | padrão do repo | não |

## O que se comporta diferente do que o plano sugere

O runner envia o próprio `complete_stage` depois de toda sessão que termina com `exited`, mesmo quando o agente já
fechou a etapa. A conferência roda de novo nesse momento e a API ignora a segunda chamada. Por isso os testes de
`runJob` veem duas chamadas (a do agente e a do runner), e o "um só `complete_stage`" do F4 vale para o agente.

## Validação

| Comando | Resultado |
|---------|-----------|
| `pnpm turbo run typecheck test` | 26 de 26 tasks, sem cache. api 2764 testes, app 2175, kanban-contract 967, runner 489, internationalization 33, sdk 16 |
| `pnpm --filter api test apiErrorCodes` | 2 passaram |
| `pnpm check` | limpo, 1731 arquivos |

Depois do turbo, o Biome reformatou o arquivo de i18n. Rodei de novo o typecheck de `@repo/internationalization` e o
teste `cardEventItem` (36 passaram). `test:emulator` e `pnpm e2e` não rodaram.

Comportamento medido pelos testes:

- fórmula de commits e arquivos com git real: antes e depois do push, merge da base, HEAD solto, renomeado, acento,
  ignorado, outro clone e índice quebrado (`unpushedWork.test.ts`);
- três recusas e a quarta passando, `failed` em ciclo, outros resultados sem recusa, `unchecked` sem recusa
  (`protectedBranchHook.test.ts`);
- o hook de verdade, executado pelo agente de teste num repositório bare local: corrige, insiste, insiste em ciclo,
  etapa limpa sem aviso e etapa fechada pelo runner (`runJob.test.ts`, com a API falsa do teste);
- o aviso no jsdom: contagem, lista, "e mais 1 arquivo", `unchecked`, ausência e nome com markdown ou HTML como texto
  (`cardEventItem.test.tsx`).

## Tela

Relatório da etapa: estados sem aviso, pendente e sem resposta. Reaproveita a caixa de aviso do
`TriggerStageDialog` e o tratamento de caminho do `RunPermissionDenials`. Sem animação, sem token novo, sem ícone; o
título carrega o sentido sem depender da cor. O app não foi aberto no navegador.

## A verificar no `/test`

- F1 a F5 com emuladores, `api`, `app` e o runner com `stub-agent.mjs`. Falta a ponta que os testes simulam: a API
  real gravando e o card mostrando.
- F2, F3 e F5 em claro, escuro e 390 px, com um caminho longo (quebra de linha).
- F6 por HTTP, contra o `/mcp` da `api` local.
- Sessão real com o sandbox ligado: conferir que o Claude Code não deixa no worktree arquivo novo que o repositório
  não ignora, o que viraria recusa em toda etapa. Repro: etapa em um board com `sandbox.enabled: true` e olhar a
  recusa, ou `git status` no worktree mantido com `--keep-worktrees`.
- Repositório cujo `environment.install` altera lockfile: a etapa vai recusar até o agente commitar ou desfazer.

## Lacunas de teste conhecidas

- `writeRefusals` falhando no meio de uma sessão real só está coberto com `deps` falsos.
- Nenhum teste cobre submódulo.

## Pendências

- Publicar a API antes de atualizar os runners.
- Rodar `pnpm --filter runner install-bin` em cada máquina com runner.
- Limites conhecidos: commit feito com HEAD solto e abandonado não é visto; mudança dentro de submódulo não conta.

Nenhuma decisão em aberto.

## Fora do escopo

- Toda recusa de hook (branch protegida, segredo) entra em "Permissões negadas" com uma regra de allow que não resolve
  nada (`apps/runner/src/session-log.ts`, `pushDenial`). Só `complete_stage` saiu dessa lista.
