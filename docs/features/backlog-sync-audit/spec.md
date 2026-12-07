---
id: backlog-sync-audit
title: Sincronizar o backlog com auditoria das specs entregues
status: done
value: médio
effort: G
audience: time
phase: 3
area: [packages/kanban-contract, packages/sdk, apps/api, apps/runner, apps/app, packages/internationalization, kit]
depends_on: []
contends_on: ["apps/api/app/(routes)/boards/[id]/cards/sync/route.ts", "apps/api/(shared)/lib/card-sync.ts", .claude/commands/spec.md]
feature: backlog-sync-audit
updated: 2026-12-07
---

# Sincronizar o backlog com auditoria das specs entregues

> **Resumo**
> - **O quê:** o "Sincronizar backlog" passa a avisar quais specs parecem entregues e não foram arquivadas, e a oferecer uma auditoria (`/spec --sync` no modo board) que roda num runner, arquiva o que foi entregue numa branch própria e devolve uma PR aberta pelo board.
> - **Por quê:** o board resolve `depends_on` pelo status da spec no repositório. Uma spec entregue e mergeada sem fechamento continua `in-progress` e bloqueia quem depende dela até alguém rodar `/spec --sync` à mão.
> - **Status:** `done` · valor médio · esforço G · time
> - **Próximo passo:** entregue; arquivada em `docs/features/backlog-sync-audit/spec.md`

## Problema

Em 2026-12-04 a `runner-parallel-slots` foi entregue pelo board (PR #49 mergeada), mas a spec não foi arquivada nem
entrou em "Entregues" do `specs/BACKLOG.md`. A `stage-executor-choice` depende dela, então ficou bloqueada em "Não
prontas" até o arquivamento manual (commit `94ec35a6`). O mesmo backlog ainda registra quatro specs `in-progress` que
chegaram pelas PRs #39 a #47 sem auditoria: `board-dispatch-pause`, `melhorar-os-elementos-visuais-no`,
`melhorias-na-ui-1-melhorias` e `preciso-que-voce-faca-melhorias`.

A causa principal já foi corrigida: no modo board, o `/test` com `success` agora fecha a spec na branch do card
(`.claude/commands/test.md`, `kit/commands/test.md`, `.claude/rules/board-mode.md` §3, ainda não commitados na data
desta spec). Sobram três caminhos em que a spec escapa do fechamento: card mergeado fora do board, repositório
importado com o kit anterior a essa correção e entregas antigas. Hoje o único conserto é alguém abrir um terminal e
rodar `/spec --sync`. Para a fase 3, que mede se o backlog anda uma semana sem intervenção, uma dependência presa por
falta de arquivamento é justamente uma trava.

## O que já existe no repo

- `apps/api/app/(routes)/boards/[id]/cards/sync/route.ts:15` — o `POST` da sincronização, com guard
  `requireBoardApi("prioritize")`. Lê o backlog (`:20`), grava os cards (`:34`) e registra a sincronização (`:36`).
  É síncrono e só lê o repositório: não grava nada nele.
- `apps/api/(shared)/lib/card-sync.ts:122` — `readBacklog` lê o índice na branch base e cada `.md` que ele linka.
  O status de cada spec vem do frontmatter do arquivo linkado.
- `packages/kanban-contract/src/backlogApproval.ts:29` — `backlogBlockers`: uma dependência só libera quando o status
  dela é o `doneStatus` do `board.yml`. Por isso a spec arquivada precisa de linha com link em "Entregues"; uma spec
  `in-progress` esquecida em `specs/features/` vira `dependency_pending`.
- `apps/api/(shared)/lib/pull-request/pull-request-closure.ts:13` — `recordPullRequestClosed` move o card para
  Concluído quando a PR é mergeada. O board sabe que o card foi entregue; o repositório não fica sabendo.
- `apps/api/(shared)/lib/discovery/discovery-start.ts:20` — a descoberta já é uma execução sem card, com os ajustes de
  `specAuthoring` (comando, modelo, executores). O comentário em `:15` registra o limite: o runner trabalha numa cópia
  destacada da base e nunca faz push. `apps/runner/src/session.ts:53` confirma: a descoberta só recebe
  `mcp__kanban` (e as ferramentas web), sem `git commit` nem `git push`.
- `apps/api/(shared)/lib/pull-request/pull-request-open.ts:97` — o board abre a PR (ou adota a que já existe para a
  branch) e cai para PR comum quando o plano do GitHub recusa rascunho. Hoje só é chamado para card, na entrada da
  etapa de PR (`orchestrator.ts:298`).
- `docs/board/ARCHITECTURE.md:128` — "uma descoberta por vez por board", garantido na transação de criação. É o
  precedente para impedir duas auditorias simultâneas.
- `.claude/skills/spec-audit/SKILL.md:14` — os dois modos: fechamento (`--sync <slug>`, §9) e auditoria completa
  (`--sync`, §1 a §8). É o procedimento que a execução seguiria.
- `.claude/commands/spec.md:16` — a seção de modo board do `/spec` cobre spec dirigida, descoberta e rascunho vindo de
  proposta. Não cobre `--sync`.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardCardCrud.tsx:86` e
  `packages/internationalization/translations/apps/app/pages/common/boards.ts:191` — o botão
  "Sincronizar backlog" e o resumo "criados, atualizados, órfãos".
- `kit/apply.mjs:53` — `insertSection` não faz nada quando a seção de modo board já existe. Repositório importado antes
  de uma mudança no kit não recebe a mudança sem reaplicar à mão. A [`kit-updates`](../../../specs/features/kit-updates.md) trata disso.
- **Lacuna:** o board não detecta spec entregue e não arquivada, e não tem execução sem card que grave no repositório
  e termine numa PR.

## Referências

- Decisão de 2026-12-04 do dono: o botão de sincronizar também deve reconciliar o backlog, para que spec entregue e
  mergeada não fique presa como dependência.
- GitHub REST, "Create a pull request" (https://docs.github.com/en/rest/pulls/pulls#create-a-pull-request, coletado
  em 2026-12-04): aceita `draft`; rascunho só existe em repositório público nos planos Free e Pro, ou em qualquer
  repositório nos planos Team e Enterprise Cloud. O board já trata a recusa (`pull-request-open.ts:97`).
- Renovate, Dependency Dashboard (https://docs.renovatebot.com/key-concepts/dashboard/, coletado em 2026-12-04): uma
  issue única lista o que está pendente e o que foi fechado, e um bot abre a PR de cada item. É a referência para "o
  board aponta o que está desatualizado e a correção chega como PR", não para o procedimento. Uma referência só; não
  há levantamento de prevalência.
- [`docs/board/ROADMAP.md`](../../board/ROADMAP.md) (G4) e
  [`docs/board/ARCHITECTURE.md`](../../board/ARCHITECTURE.md) (descoberta, uma por vez por board).

## Proposta — corte de MVP

- [ ] **Detecção na sincronização, sem custo de execução.** Depois de sincronizar, o board lista as specs suspeitas:
  card em Concluído por PR mergeada cuja spec ainda está em `specs/features/` com status diferente do `doneStatus`, e
  dependências presas por spec nessa situação. O resumo do sync mostra quantas são e quais cards elas bloqueiam.
- [ ] **Auditoria disparada pelo board.** Com suspeitas (ou a pedido), quem pode dispara a auditoria: uma execução
  sem card, com os ajustes de `specAuthoring`, que roda `/spec --sync` no modo board num runner local, numa branch
  própria criada a partir da base.
- [ ] **A auditoria grava e devolve uma PR.** A execução segue a `spec-audit`, faz commit e push na branch dela e
  termina com um relatório (arquivadas, mudanças de status, o que precisa de decisão). O board abre a PR dessa branch
  e mostra o link junto do relatório.
- [ ] **Uma por vez.** Enquanto há auditoria na fila, rodando ou com PR aberta, o board não aceita outra e mostra a
  que existe.
- [ ] **O comando sabe o que fazer.** A seção de modo board do `/spec`, aqui e no kit, ganha o caso da auditoria:
  sem perguntas (o que precisa de decisão vai no relatório, como manda a `spec-audit`), commit e push só na branch da
  execução, nada de mover spec para `approved` ou `rejected`.
- [ ] **Sem executor, o sync continua.** Sem runner disponível, a sincronização de cards funciona como hoje e o aviso
  de suspeitas aparece com a ação desabilitada e o motivo.

### Fora do corte

- **Auditoria na nuvem.** A descoberta também não tem caminho de nuvem hoje; a escolha do executor por disparo é da
  [`stage-executor-choice`](../../../specs/features/stage-executor-choice.md). Entra quando ela entrar.
- **Merge automático da PR da auditoria.** O merge continua manual, pela regra de `DECISIONS.md`.
- **Sincronizar os cards de novo quando a PR da auditoria for mergeada.** Seria o fecho natural, mas o webhook de
  merge hoje só sabe de PR de card. Até lá, um clique em "Sincronizar backlog" depois do merge resolve.
- **Liberar a dependência pelo estado do card** (card em Concluído conta como entregue, sem esperar o arquivamento).
  É barato, mas faz o board divergir do repositório, que é a fonte do backlog. Fica como pergunta.
- **Atualizar o kit dos repositórios já importados.** É escopo da [`kit-updates`](../../../specs/features/kit-updates.md). Até ela existir,
  quem importou antes precisa reaplicar o kit para ter o fechamento no `/test` e a auditoria no `/spec`.
- **Auditoria agendada.** Pode virar um passo da [`cycle-schedule`](../../../specs/features/cycle-schedule.md) depois.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Um novo gatilho de execução sem card que grava no repositório, a regra de "spec suspeita de entregue" e o formato do relatório da auditoria |
| `packages/sdk` | Disparar e consultar a auditoria; o resultado do sync ganha a lista de suspeitas |
| `apps/api` | Detecção no sync, criação da auditoria com trava de uma por board, conclusão da execução e abertura da PR fora do fluxo de card |
| `apps/runner` | A execução da auditoria precisa de branch própria e de commit e push nela, coisa que a descoberta não tem |
| `apps/app` | Aviso de suspeitas perto do botão de sincronizar, ação de auditar, estado da auditoria em curso e link da PR |
| `packages/internationalization` | Textos do aviso, da ação, dos estados e dos códigos de erro novos |
| `kit` | Caso da auditoria na seção de modo board do `/spec` |
| Infra/env | Nenhuma variável nova. A GitHub App já tem `Contents` e `Pull requests` com escrita |

## Riscos e trade-offs

- **Custo em tokens por clique.** A auditoria completa lê todas as specs e confere cada corte no código. Com 15 arquivos
  em `specs/features/` hoje, contando esta, é uma sessão de agente inteira, consumida da credencial de quem dispara. Não há medição
  do custo de um `/spec --sync`; a primeira execução real deve registrar o número no `AUDIT.md`. É o motivo para a
  detecção ser determinística e a auditoria, uma ação explícita.
- **PR da auditoria conflitando com PRs de card.** A auditoria regrava o `BACKLOG.md`, que toda PR de card com
  fechamento também altera. Conflito nesse arquivo é provável; a regra do modo board já trata conflito em
  `specs/BACKLOG.md` como trivial.
- **Auditoria contra base antiga.** Se uma PR de card for mergeada enquanto a auditoria roda, a PR da auditoria pode
  arquivar a mesma spec de novo. A trava de uma por vez não resolve isso; o fechamento e a auditoria precisam ser
  idempotentes quanto ao arquivamento.
- **Permissão de escrita numa execução sem card.** Hoje a única execução sem card não grava nada. Liberar commit e
  push precisa manter a proteção de branch protegida do runner e restringir o push à branch da auditoria.
- **Repositórios com kit antigo.** Sem a seção nova, o `/spec` no modo board trata tudo como spec dirigida e a
  auditoria falha ou escreve no lugar errado. O board precisa recusar com motivo claro em vez de rodar às cegas.

## Sinais de pronto

- Com uma spec entregue por PR mergeada e não arquivada, "Sincronizar backlog" mostra o aviso com a spec e o card que
  ela bloqueia.
- A auditoria disparada do board termina com uma PR aberta pelo board, com a spec movida para
  `docs/features/<slug>/spec.md` e a linha em "Entregues". Depois do merge e de um novo sync, o card dependente sai de
  "Não prontas".
- Um segundo disparo com a primeira auditoria em curso é recusado e aponta para a que existe.
- Sem runner online, o sync de cards funciona e a ação de auditar aparece desabilitada com o motivo.

## Perguntas em aberto

- **Um botão ou dois?** O sync de hoje leva segundos e não custa nada; a auditoria leva minutos e consome tokens. —
  **recomendação:** manter "Sincronizar backlog" como está e mostrar, quando houver suspeitas, a ação separada
  "Auditar backlog" no aviso. Rodar a auditoria a cada sync gastaria uma sessão inteira para nada na maioria dos
  cliques.
- **Sem runner ou nuvem disponível.** — **recomendação:** sincronizar os cards normalmente e mostrar o aviso de
  suspeitas com a ação desabilitada e o motivo, sem enfileirar à espera de runner.
- **Concorrência e PR duplicada.** — **recomendação:** uma auditoria por board, contando como ativa da fila até a PR
  ser mergeada ou fechada; a branch leva a data (ex.: `specs/backlog-sync-<data>`) e, se já houver PR aberta para
  ela, o board adota em vez de abrir outra, como já faz com card.
- **Quem pode disparar.** O sync exige `prioritize`, mas a auditoria gasta a credencial de quem dispara, como uma
  etapa. — **recomendação:** `trigger`, o mesmo papel que dispara etapa e descoberta; o aviso de suspeitas aparece
  para quem tem `prioritize`.
- **PR pronta ou rascunho.** — **recomendação:** PR pronta para revisão, sem merge automático. A auditoria não tem
  etapa seguinte que tire o rascunho, e o merge já exige uma pessoa.
- **Liberar a dependência pelo card em Concluído.** — **recomendação:** não. O repositório continua sendo a fonte do
  backlog; a detecção desta spec mostra o problema e a auditoria corrige na fonte.
