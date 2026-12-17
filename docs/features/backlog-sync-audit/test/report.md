# Relatório de teste: auditoria do backlog

Branch `feat/backlog-sync-audit` (não protegida). O `review` está `done` no `STATE.md`.

## Resultado

Sem bloqueio. Todos os testes passam e o fluxo principal funciona no emulador. Um defeito médio de layout (título
do aviso cortado no plural a 390 px) e um quirk de ambiente ficam registrados. Três coisas seguem 🔒 porque
dependem de runner, Claude e GitHub reais.

## Cobertura

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 182 arquivos, 1535 testes passaram (antes dos testes novos) |
| `pnpm --filter api test` | 159 arquivos, 2100 testes passaram (antes dos testes novos) |
| `pnpm --filter runner test` | 26 arquivos, 355 testes passaram |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes passaram |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passaram |
| typecheck de `api`, `app`, `runner` | sem erro |
| `pnpm check` | 1392 arquivos, sem diagnóstico |
| `pnpm test` (raiz, 1.ª rodada) | 12 de 14 tarefas; falhou `api#test:emulator` por ambiente: emuladores de porta fixa meio de pé, de outro processo, que não foram tocados |
| `pnpm stack:run pnpm test` (raiz, pilha própria, JDK 21) | 14 de 14 tarefas; `test:emulator`: 14 arquivos, 189 testes; `api:test` 161 arquivos, 2106 testes |

O `test:emulator` só passou com `JAVA_HOME=/opt/homebrew/opt/openjdk@21`; o `java` do PATH era o 17. Sem `--force`;
o cache do turbo respondeu por 12 das 14 tarefas.

Testes novos, todos sem processo externo:

| Arquivo | O que prova | Lacuna que fecha |
|---|---|---|
| `apps/api/__tests__/fakeAuditTick.test.ts` (4) | O tick do executor falso só fecha a auditoria depois do atraso, com o relatório fixo, abrindo a PR antes de fechar a run; run `queued` não é tocada; run de auditoria não vai para o `collect` do executor de card | `collectFakeAudits` e o ramo `audit` do tick |
| `apps/api/__tests__/executorRefusal.test.ts` (2) | `stage_not_served` vira 409 `RUN_NO_CREDENTIAL_FOR_STAGE`; `runner_outdated` vira 503 `RUN_EXECUTOR_UNAVAILABLE` | `executorRefusalResponse` direta |
| `apps/app/__tests__/useFindBoardBacklogAudit.test.tsx` (5) | Sem id não chama a API, com id chama `findLatest`, grava na chave `queryKeys.boards.backlogAudit`, respeita `enabled` falso, aceita `null` | hook `useFindBoardBacklogAudit` |
| `apps/app/__tests__/useBoardCardCrud.test.tsx` (+2) | Toast do sync com 1 suspeita e com 3, e a invalidação da chave da auditoria | toast `syncSummaryWithSuspects` |
| `apps/app/__tests__/backlogAuditNotice.test.tsx` (+1) | Com `executor: "fake"` o botão "Auditar backlog" fica habilitado | botão com executor falso |
| `apps/app/__tests__/runnersStatus.test.tsx` (+1) | Run `audit` vira "Rodando a auditoria do backlog" com link para o quadro | `RunnersStatus` com auditoria |
| `apps/app/__tests__/runnerList.test.tsx` (+1) | Run `audit` vira "Ocupado com a auditoria do backlog" | `RunnerList` com auditoria |

## Decisões de custo de teste

Nenhum teste da faixa cara: tudo usa `vi.mock` do repositório, do orquestrador e do SDK. A trava de uma auditoria por
board e as regras do Firestore da coleção `backlogAudit` já têm cobertura em `runRepositoryBacklogAudit.test.ts` e no
`test:emulator`. Rotas e módulos tocados sem teste novo:

- `backlog-audit/route.ts`: `backlogAuditRoute.test.ts` cobre validação, os três `error.code`, guards e o DTO. O
  guard real foi medido no e2e (item 6).
- `cards/sync/route.ts`: `boardCardsRoutes.test.ts` cobre a gravação das suspeitas.
- `audit-tools.ts`, `agent-guard.ts`: `auditTools.test.ts`, `agentToolsRoutes.test.ts`, `mcpRoute.test.ts`.
- Runner (`session.ts`, `protected-branch-hook.ts`, `job.ts`): `session.test.ts`, `protectedBranchHook.test.ts`, `api.test.ts`.
- Contrato (`backlogAudit.ts`): `backlogAudit.test.ts`.

## Verificar no `/test`

1. **Aviso com suspeita: confirmado.** Amostra importada, `slack-alerts` levado a Concluído com PR `merged` (edição
   direta no Firestore do emulador) e novo sync. Toast: "Backlog sincronizado: 0 criados, 1 atualizados, 0 órfãos. 1
   spec parece entregue e não foi arquivada." Aviso com `slack-alerts · bloqueia cycle-alerts` (link) e botão
   "Auditar backlog". Light, dark e 390 px conferidos. **Parte derrubada:** o título do `Alert` (`line-clamp-1`) cabe
   no singular, mas o plural "3 specs parecem entregues e não foram arquivadas" é cortado a 390 px (`scrollHeight`
   40 contra `clientHeight` 20).
2. **Auditoria ponta a ponta com executor falso: confirmado.** Botão habilitado; diálogo "Auditar o backlog?";
   "Auditoria na fila."; "Auditoria rodando no seu runner."; "A auditoria abriu a PR #8244..." com "Abrir PR #8244" e
   "Ver relatório". O relatório diz "Execução de teste: nenhuma spec foi lida e nada foi alterado no repositório."
3. **Listas de runners: confirmado.** Runner de teste registrado por `curl` com `kinds` incluindo `audit`.
   `GET /runners` devolveu `currentRuns: [{ kind: "audit", cardId: "", slug: "", stageKey: "spec" }]`. Popover
   (após o poll de 15 s): "Rodando a auditoria do backlog" com link para o quadro. Credenciais: "Ocupado com a
   auditoria do backlog", dark e light a 390 px.
4. **409: confirmado.** Com a PR aberta, `POST /boards/<id>/backlog-audit` respondeu 409
   `BACKLOG_AUDIT_ALREADY_ACTIVE`.
5. **Kit antigo: confirmado por caminho adjacente.** `specAuthoring.command` trocado para um arquivo inexistente:
   422 `BACKLOG_AUDIT_KIT_OUTDATED` e o toast de kit desatualizado. Arquivo presente sem marcador: só unit. Comando
   restaurado.
6. **Papel: confirmado com guard real.** `qa-reader` sem aviso e sem "Sincronizar backlog"; `POST` 403
   `BOARD_ROLE_INSUFFICIENT`, `POST .../cards/sync` 403, sem token 401 `AUTH_INVALID_TOKEN`. O `GET` da auditoria
   responde 200 para esse papel (guard `view`, como o plano).
7. **Merge libera a trava: confirmado.** `GET` imediato: `pr_open`. `GET` 62 s depois: `finished`/`merged`. `POST`
   seguinte: 201. A frase "PR mergeada, sincronize o backlog" não foi vista em tela, porque os documentos tinham
   sido forçados à mão para o item 5 e a tela mostrou "fechada sem merge".
8. **Runner real: 🔒.** Worktree, push, sessão do `claude -p`, PR real e sumiço do aviso pedem runner, Claude e
   GitHub App reais. Medido só o payload do job: `kind: audit`, `slug` vazio, `command: /spec`, branch
   `specs/backlog-audit-2026-12-07-...`.

## Evidências e2e

Pilha própria via `pnpm stack:up`, contas do emulador. Prints `01` a `15` em
`docs/features/backlog-sync-audit/test/e2e/` (descartados pelo `.gitignore`; vale o texto). Sem e-mail ou nome de
pessoa real nos prints. O `agent-board-upload` não foi usado: o subagent não tinha o ambiente do disparo.

Medições: a 390 px o quadro mede 375 de largura de conteúdo contra 390 da janela. Contraste do aviso: 6,0:1 a
17,9:1 em light e 7,0:1 a 16,0:1 em dark. Foco por teclado no link `cycle-alerts`: anel de 2 px.

Quirks fora do diff:

- O `click` do `agent-browser` em botão de submit não enviou (login por senha, "Criar board"); `requestSubmit()` e
  `.click()` pelo DOM funcionaram. Não é defeito do app.
- O dev server gravou `apps/app/AGENTS.md` e `apps/api/AGENTS.md`; foram apagados.
- A API imprime no boot um erro de módulo (`node:crypto` no Edge em `web-push-config.ts`), sem efeito nas rotas.
- "Minhas credenciais" a 390 px tem rolagem horizontal (456 px): o botão "Primeira vez nesta máquina?..." do bloco
  "Registrar outro runner" passa da borda.

## Qualidade visual (Impeccable)

`critique` e `audit` (modo Operate) sobre o aviso, os diálogos e as listas de runners.

| Dimensão | Nota (0-4) | Base |
|---|---|---|
| Acessibilidade | 3 | Contraste ≥ 6:1, foco visível, nomes acessíveis. Desconta o título cortado |
| Tema | 4 | Tokens do design system nos dois temas |
| Responsivo | 3 | Sem rolagem horizontal a 390 px; título cortado no plural |
| Anti-padrões | 4 | Sem cartão dentro de cartão; segue o `BoardSyncSkipped` |
| Performance de UI | 4 | Sem animação nova |

Achados (nenhum alto):

- **Médio:** título do aviso cortado no plural a 390 px, light e dark. `packages/design-system/components/ui/alert.tsx:40`
  (`line-clamp-1`), usado em `BacklogAuditNotice.tsx:212`. A contagem some atrás de reticências e o parágrafo
  abaixo não a repete. Correção: `className="line-clamp-none"` no `AlertTitle` do aviso, ou texto mais curto.
- **Baixo:** o aviso de auditoria e o bloco "Arquivos do backlog que não viraram card" ficam empilhados com respiro
  grande e parecem faixas sem relação (desktop). Provável origem: o contêiner dos avisos em `BoardClient.tsx`.
- **Baixo:** com a PR aberta, o link da PR e "Ver relatório" ficam distantes do título por causa do parágrafo longo.

## Ambiente do e2e

`pnpm stack:up`: app `52871`, api `52872`, Auth `52873`, Firestore `52874`, Storage `52876`. `pnpm stack:down`:
portas 52871 a 52878 liberadas (saída 0), conferido com `lsof`.

## Lacunas herdadas

| Lacuna | Veredito |
|---|---|
| `collectFakeAudits` e ramo `audit` do tick | Fechada |
| `useFindBoardBacklogAudit` | Fechada |
| Toast `syncSummaryWithSuspects`, singular e plural | Fechada |
| `executorRefusalResponse` direta | Fechada |
| `BacklogAuditNotice` com `fake` | Fechada |
| `RunnersStatus` e `RunnerList` com run `audit` | Fechada |
| Guard real no 403 do `qa-reader` | Fechada (e2e) |
| Push restrito à branch da auditoria fora do modo `acceptEdits` | Aberta (decisão do review) |
| Kit sem a skill `spec-audit` | Aberta (card próprio, ligado à `kit-updates`) |
| Botão para reabrir a PR quando a abertura falha | Fora de escopo (decisão do plano) |
| Runner real, `claude -p`, PR real, arquivamento idempotente | Aberta, 🔒 infra externa |
| `runnerAvailability` só olha `discovery` | Aberta (nit do review) |

## O que falta testar

- Execução real: worktree, push, `claude -p`, PR no GitHub, arquivamento idempotente e o aviso sumindo depois do
  merge com novo sync.
- Clique duplo na interface e `runner_outdated` na tela: só unit e `curl`.
- Slug longo quebrando no aviso: `break-all` lido no código, não medido.

## Estado de dev alterado

Só no emulador, que morreu com o `stack:down`. Nenhum projeto Firebase real tocado; nada novo para o
`docs/PRE-PRODUCTION.md`. Sem senha, token ou e-mail de pessoa real neste arquivo.
