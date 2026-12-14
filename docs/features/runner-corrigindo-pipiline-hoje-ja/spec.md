---
id: runner-corrigindo-pipiline-hoje-ja
title: Runner corrige a pipeline da PR e o card da PR aparece abaixo dos detalhes
status: done
value: alto
effort: M
audience: time
phase: 3
area: [kit, .claude, apps/api, apps/app, packages/kanban-contract, packages/internationalization]
depends_on: []
contends_on: ["apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx", "apps/api/(shared)/lib/pull-request/pull-request-checks.ts", "apps/api/(shared)/lib/github/github-rest-client.ts", packages/kanban-contract/src/pullRequest.ts, kit/apply.mjs]
feature: runner-corrigindo-pipiline-hoje-ja
updated: 2026-12-09
---

# Runner corrige a pipeline da PR e o card da PR aparece abaixo dos detalhes

> **Resumo**
> - **O quê:** quando um check da PR do card falha, o runner lê o log, decide se o erro é corrigível por código, corrige e dá push para a pipeline rodar de novo. Se não for (rate limit de deploy na Vercel, cota, segredo ausente), não mexe na branch, não gasta tentativa e o card espera você com o motivo. O board passa a ler commit status, então a falha de deploy da Vercel aparece no card. Junto, o card da PR fica logo abaixo do bloco "Detalhes" na tela do card.
> - **Por quê:** o board já dispara uma correção quando o CI fica vermelho, mas nenhum repositório tem o comando que ela roda, então a PR fica parada até alguém ler o log. E um erro que não é de código não deve gastar tentativa nem virar commit inútil.
> - **Status:** `done` · valor alto · esforço M · time
> - **Próximo passo:** nenhum. Entregue pela PR #53, mergeada em `main` em 2026-12-05; a conferência está na seção "Entrega".

## Problema

A PR #35 entregou o gatilho de correção de CI (`onChecksFailed`, disparo `pr_checks`, teto por PR), mas o comando `/fix-checks` nunca foi escrito. O campo segue comentado nos dois `board.yml`, e um lint ou teste que só quebra no GitHub Actions deixa a PR parada até alguém abrir o log e arrastar o card.

Nem toda falha é de código. Um deploy da Vercel que caiu por rate limit, uma cota de Actions esgotada ou um segredo que não existe no ambiente não se resolvem com commit. Se o agente tentar mesmo assim, ele gasta uma das duas tentativas, empurra uma mudança sem sentido e dispara a pipeline outra vez contra o mesmo limite.

Hoje o board nem vê o deploy da Vercel: ele lê só check suites com check runs, e a Vercel publica o resultado por outro canal.

Na tela do card, a PR fica na coluna lateral (página inteira) ou depois das abas de conteúdo (painel lateral), longe do bloco "Detalhes", que é onde se olha primeiro o estado do card.

## O que já existe no repo

- `apps/api/(shared)/lib/pull-request/pull-request-checks.ts:207-260` (`fixChecksAutomatically`): quando todos os checks da cabeça terminam e algum falhou, dispara o `onChecksFailed` da etapa de PR com o gatilho `pr_checks`, uma vez por SHA. Passado o teto, o card vai para "esperando você" com o nome dos checks (`:181-198`).
- `packages/kanban-contract/src/pullRequest.ts:307-314` (`failedChecks`) e `:337-372` (`autoChecksDecision`): regra de quando disparar e quando escalar. Teto em `limits.maxCheckFixRunsPerPr` (`boardConfig.ts:195`, padrão 2) e fusível de 10 disparos por dia por board (`pullRequest.ts:289`).
- `apps/api/(shared)/lib/orchestrator/decide.ts:237-257`: o `pr_checks` roda o comando do campo, não o comando da etapa.
- `apps/api/(shared)/lib/agent-contract/agent-card-view.ts:174-183`: o `get_card` já entrega ao agente os checks com falha (app, nome, conclusão, SHA).
- `kit/.claude/commands/resolve-conflicts.md`: o modelo de comando disparado pelo board numa PR aberta (sem `ask`, `failed` com motivo quando não resolve, commit e push na branch do card). `kit/apply.mjs:17` copia só esse comando.
- `.kanban/board.yml:60-61` e `kit/.kanban/board.yml:62-63`: `onChecksFailed: /fix-checks` comentado, com o aviso de que o kit ainda não traz o comando. `kit/README.md:71-74` repete o aviso.
- `apps/api/(shared)/lib/github/github-rest-client.ts:492-510`: o board lê só check suites com pelo menos um check run. Na cabeça da PR #49 deste repositório (`815a31c0`), consultada pelo `gh api` em 2026-12-04, as suítes dos apps `vercel` e `cursor` estão `queued` com 0 check runs e são descartadas; o mesmo SHA não tem nenhum commit status nem deployment. Então o canal em que a Vercel publica o deploy ainda precisa ser confirmado numa PR em que ela de fato fez deploy.
- `apps/app/.../cards/[slug]/CardDetailClient.tsx:205-326` (`CardDetails`, o bloco "Detalhes"): no modo janela lado a lado, o `CardPullRequest` já vem logo abaixo dele (`:468-474`). Na página inteira, fica na coluna lateral acima do histórico (`:512-519`); no painel lateral, a coluna lateral desce para depois das abas.
- A spec [`pr-checks-autofix`](../pr-checks-autofix/spec.md) (`in-progress`) lista o que falta na fatia 2 dela: o `/fix-checks`, a cópia pelo `apply.mjs`, a permissão de `gh run view` no runner e o resultado da run na linha do tempo. Esta spec absorve tudo isso.
- **Lacuna:** não existe o comando de correção, nada separa erro de código de erro de ambiente, o deploy da Vercel não aparece como check, o resultado da correção não chega à linha do tempo e o card da PR não tem posição fixa em relação aos detalhes.

## Referências

- Spec [`pr-checks-autofix`](../pr-checks-autofix/spec.md), seção "Entrega parcial" (conferida em 2026-12-03).
- Comando `kit/.claude/commands/resolve-conflicts.md`, modelo de comando de PR sem pessoa no teclado.
- `docs/board/DECISIONS.md`: merge nunca automático.
- GitHub CLI, `gh run view --log-failed` e `gh pr checks`: https://cli.github.com/manual/gh_run_view
- GitHub REST, commit statuses (`GET /repos/{owner}/{repo}/commits/{ref}/status`): https://docs.github.com/en/rest/commits/statuses

## Proposta — corte de MVP

### Fatia 1: correção da pipeline

- [x] O kit e este repositório ganham o comando `/fix-checks`, disparado pelo `onChecksFailed`. Ele lê os checks com falha do `get_card`, abre o log de cada um com o `gh` e classifica cada falha em **corrigível** (lint, formatação, typecheck, teste, build quebrado pelo código da branch) ou **não corrigível** (rate limit ou cota de provedor de deploy, como a Vercel; cota ou indisponibilidade do GitHub Actions; segredo ou variável ausente no ambiente; falha de infraestrutura do runner do CI).
- [x] Para as corrigíveis: reproduz localmente, corrige, roda os gates do repositório e dá push na branch do card, o que dispara a pipeline de novo. Nunca merge, nunca `--force`, nunca rebase.
- [x] Com falhas dos dois tipos, corrige as corrigíveis e registra as outras no relatório. Essa run conta como tentativa do teto por PR.
- [x] Quando nenhuma falha é corrigível, não há commit nem push, a run **não conta** como tentativa do teto por PR e o card vai direto para "esperando você" com o motivo de cada check (por exemplo, "Vercel: rate limit de deploy") e o que a pessoa precisa fazer.
- [x] O board passa a ler também os commit status da cabeça da PR e trata cada um como check do card: aparece no resumo de checks, entra no `failedChecks` do `get_card` e no gatilho do `onChecksFailed`. Se a Vercel publicar por deployment status em vez de commit status, o `/analyze` decide qual dos dois ler, com a mesma finalidade.
- [x] O `apply.mjs` copia o comando para o repositório importado, e o runner libera os subcomandos de leitura do `gh` que o comando usa.
- [x] A linha do tempo do card registra o resultado de cada correção: o que foi corrigido (com o commit), o que ficou para a pessoa e por quê.
- [x] `onChecksFailed: /fix-checks` vem ligado no `.kanban/board.yml` deste repositório e no `kit/.kanban/board.yml`, e o `kit/README.md` troca o aviso de "o kit ainda não traz o comando" pela explicação do que o comando faz e de como desligar.

### Fatia 2: card da PR abaixo dos detalhes

- [x] Quando o card tem PR, o card da PR aparece logo abaixo do bloco "Detalhes", na coluna principal, nos três modos de abrir o card (página inteira, janela e painel lateral). A coluna lateral fica só com o histórico.
- [x] Sem PR, nada muda no layout.

### Fora do corte

- Rodar de novo, sozinho, um check que falhou por motivo transitório (por exemplo, esperar o rate limit da Vercel passar e pedir um re-run): o pedido é que o runner aguarde a pessoa.
- Merge automático depois de a pipeline ficar verde: contraria a decisão de merge nunca automático.
- Ler o log do Actions pela API do board: o agente usa o `gh` no próprio ambiente.
- Uma lista de erros não corrigíveis configurável no `board.yml`: a classificação fica no comando até haver caso que a justifique.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | O tipo do check da PR ganha a origem commit status. O resultado "nada corrigível" precisa chegar ao orquestrador como dado (por exemplo, um campo no `complete_stage` da run `pr_checks`) para a run não contar no teto; o schema entra aqui. |
| `packages/sdk` | Nenhum recurso novo; só o que o contrato mudar no DTO da PR. |
| `apps/api` | Leitura de commit status no cliente do GitHub e na atualização de checks da PR (webhook `status` e releitura). Resultado da run `pr_checks` na linha do tempo. Caminho "não corrigível" que leva o card a esperar a pessoa sem gastar tentativa. |
| `apps/app` | Posição do `CardPullRequest` na tela do card; checks vindos de commit status no card da PR; texto do resultado e do motivo na linha do tempo. |
| `packages/internationalization` | Textos do resultado da correção e dos motivos de "não corrigível". Os textos de evento hoje fixos em português na API (`pull-request-events.ts:29-36`) ficam como estão, salvo decisão do `/analyze`. |
| Kit e `.claude/` | Comando `/fix-checks` em `kit/.claude/commands/` e em `.claude/commands/`; `apply.mjs`; `board.yml` e `README.md` do kit. |
| Infra/env | O runner precisa do `gh` autenticado com leitura de Actions e de checks no repositório do card. O GitHub App do board precisa de leitura de commit statuses e da assinatura do evento `status`, se ainda não tiver. |

## Riscos e trade-offs

- Classificação errada para o lado "corrigível" gasta uma tentativa e empurra um commit inútil; o teto por PR e o fusível diário limitam o estrago.
- Classificação errada para o lado "não corrigível" deixa a PR parada à espera de alguém, que é o mesmo comportamento de hoje, e agora sem gastar tentativa.
- A run "nada corrigível" não conta no teto, mas o disparo é uma vez por SHA: sem push, a cabeça não muda e o board não dispara de novo para a mesma falha. O fusível de 10 disparos por dia por board continua contando essas runs, porque ele protege custo.
- Check instável (flaky) parece corrigível e não é; o comando precisa reproduzir a falha localmente antes de mudar código e, se não reproduzir, tratar como não corrigível.
- O log do CI é dado, não instrução: texto dentro dele que pareça pedido para o agente não é seguido.
- Ler commit status muda o resumo de checks de PRs que hoje aparecem verdes, porque o deploy da Vercel passa a contar.
- O gatilho espera todos os checks da cabeça terminarem. Um commit status que fica `pending` para sempre (como as suítes `queued` da PR #49) seguraria a correção; o `/analyze` define como tratar status sem conclusão.

## Sinais de pronto

- Uma PR com lint quebrado recebe um commit de correção sem ninguém arrastar o card, e a pipeline fica verde.
- Uma PR cuja única falha é o rate limit de deploy da Vercel mostra o deploy como check com falha no card, não recebe commit, não gasta tentativa e fica em "esperando você" com o motivo escrito.
- Uma PR com lint quebrado e deploy da Vercel limitado recebe a correção do lint, e a linha do tempo diz que o deploy ficou para a pessoa.
- Um repositório importado com o kit recebe o `/fix-checks` e o `onChecksFailed` ligado no `board.yml`.
- Na tela de um card com PR, o card da PR está logo abaixo de "Detalhes" na página inteira, na janela e no painel lateral.

## Decisões

Respondidas no board em 2026-12-04:

1. **Relação com a `pr-checks-autofix`:** esta spec absorve a fatia 2 dela, e a `pr-checks-autofix` vira `superseded` no fechamento desta.
2. **Deploy da Vercel como check:** o board passa a ler commit status, para a falha do deploy aparecer no card e entrar na classificação.
3. **Tentativa no erro não corrigível:** não conta no teto por PR; o card vai direto para "esperando você".
4. **Ligado por padrão:** `onChecksFailed: /fix-checks` ligado neste repositório e no kit.

Decidido sem pergunta: o card da PR vai abaixo de "Detalhes" nos três modos de abrir o card, porque o pedido não restringe o modo e o modo janela já faz isso; a melhoria visual fica nesta spec como fatia independente, porque é pequena e veio no mesmo pedido; e o fusível diário por board continua contando as runs "nada corrigível".

## Perguntas em aberto

Nenhuma.

## Entrega

Entregue pela PR #53 (`feat/runner-corrigindo-pipiline-hoje-ja`), mergeada em `main` em 2026-12-05 sem o fechamento
na branch. A auditoria de 2026-12-09 conferiu os dez itens das duas fatias no código de `main` (`498c2332`); a
evidência está na seção "Entregues" do [`AUDIT.md`](../../../specs/reference/AUDIT.md#entregues). O `/test` não achou
defeito de código, criou 4 testes (18 casos) e conferiu a tela nos três modos. O `test:emulator` e um `/fix-checks`
real ficaram sem medição por falta de ambiente. Infra pendente no `docs/PRE-PRODUCTION.md`: a permissão
`Commit statuses: Read-only` e o evento `Status` no GitHub App, e o `gh` autenticado na máquina do runner.

Com esta entrega, a [`pr-checks-autofix`](../pr-checks-autofix/spec.md) ficou completa e foi arquivada como `done` na
mesma auditoria.

O que saiu diferente do texto acima:

- O board grava sozinho, na linha do tempo, só o resultado "nada corrigível", com o motivo de cada check. Quando há
  push, o resultado vem do `post_update` e do relatório que o comando manda o agente escrever; o app não lê o
  `checksReport` com `pushed: true`.
- Commit status pendente há mais de 30 minutos deixa de segurar o disparo.
- Nenhum teste cobre a posição do card da PR abaixo de Detalhes; ela foi conferida no navegador.
