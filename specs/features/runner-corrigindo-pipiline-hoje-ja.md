---
id: runner-corrigindo-pipiline-hoje-ja
title: Runner corrige a pipeline da PR e o card da PR aparece abaixo dos detalhes
status: proposed
value: alto
effort: M
audience: time
phase: 3
area: [kit, .claude, apps/api, apps/app, packages/kanban-contract, packages/internationalization]
depends_on: []
contends_on: ["apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx", "apps/api/(shared)/lib/pull-request/pull-request-checks.ts", kit/apply.mjs]
feature: null
updated: 2026-12-04
---

# Runner corrige a pipeline da PR e o card da PR aparece abaixo dos detalhes

> **Resumo**
> - **O quê:** quando um check da PR do card falha, o runner lê o log, decide se o erro é corrigível por código, corrige e dá push para a pipeline rodar de novo; se não for (rate limit de deploy na Vercel, cota, segredo ausente), não mexe na branch e o card espera você com o motivo. Junto, o card da PR passa a ficar logo abaixo do bloco "Detalhes" na tela do card.
> - **Por quê:** o board já dispara uma correção quando o CI fica vermelho, mas nenhum repositório tem o comando que ela roda, então a PR fica parada até alguém ler o log. E um erro que não é de código não deve gastar tentativa nem virar commit inútil.
> - **Status:** `proposed` · valor alto · esforço M · time.
> - **Próximo passo:** aguardando as respostas das perguntas em aberto.

## Problema

A PR #35 entregou o gatilho de correção de CI (`onChecksFailed`, disparo `pr_checks`, teto por PR), mas o comando `/fix-checks` nunca foi escrito. O campo segue comentado nos dois `board.yml`, e um lint ou teste que só quebra no GitHub Actions deixa a PR parada até alguém abrir o log e arrastar o card.

Nem toda falha é de código. Um deploy da Vercel que caiu por rate limit, uma cota de Actions esgotada ou um segredo que não existe no ambiente não se resolvem com commit. Se o agente tentar mesmo assim, ele gasta uma das duas tentativas, empurra uma mudança sem sentido e dispara a pipeline outra vez contra o mesmo limite.

Na tela do card, a PR fica na coluna lateral (página inteira) ou depois das abas de conteúdo (painel lateral), longe do bloco "Detalhes", que é onde se olha primeiro o estado do card.

## O que já existe no repo

- `apps/api/(shared)/lib/pull-request/pull-request-checks.ts:207-260` (`fixChecksAutomatically`): quando todos os checks da cabeça terminam e algum falhou, dispara o `onChecksFailed` da etapa de PR com o gatilho `pr_checks`, uma vez por SHA; passado o teto, o card vai para "esperando você" com o nome dos checks (`:181-198`).
- `packages/kanban-contract/src/pullRequest.ts:307-314` (`failedChecks`) e `:337-372` (`autoChecksDecision`): regra de quando disparar e quando escalar. Teto em `limits.maxCheckFixRunsPerPr` (`boardConfig.ts:195`, padrão 2) e fusível de 10 disparos por dia por board (`pullRequest.ts:289`).
- `apps/api/(shared)/lib/orchestrator/decide.ts:237-257`: o `pr_checks` roda o comando do campo, não o comando da etapa.
- `apps/api/(shared)/lib/agent-contract/agent-card-view.ts:174-183`: o `get_card` já entrega ao agente os checks com falha (app, nome, conclusão, SHA).
- `kit/.claude/commands/resolve-conflicts.md`: o modelo de comando disparado pelo board numa PR aberta (sem `ask`, `failed` com motivo quando não resolve, commit e push na branch do card). `kit/apply.mjs:17` copia só esse comando.
- `.kanban/board.yml:60-61` e `kit/.kanban/board.yml:62-63`: `onChecksFailed: /fix-checks` comentado, com o aviso de que o kit ainda não traz o comando; `kit/README.md:71-74` repete o aviso.
- `apps/api/(shared)/lib/github/github-rest-client.ts:492-510`: o board lê só check suites com pelo menos um check run. Na PR #49 deste repositório, a suíte do app `vercel` aparece com 0 check runs e é descartada; o deploy da Vercel chega ao GitHub por outro canal (commit status ou deployment status, a confirmar no `/analyze`).
- `apps/app/.../cards/[slug]/CardDetailClient.tsx:205-326` (`CardDetails`, o bloco "Detalhes"): no modo janela lado a lado, o `CardPullRequest` já vem logo abaixo dele (`:468-474`); na página inteira, fica na coluna lateral acima do histórico (`:512-519`); no painel lateral, a coluna lateral desce para depois das abas.
- A spec [`pr-checks-autofix`](pr-checks-autofix.md) (`in-progress`) lista o que falta na fatia 2: o `/fix-checks`, a cópia pelo `apply.mjs`, a permissão de `gh run view` no runner e o resultado da run na linha do tempo.
- **Lacuna:** não existe o comando de correção, nada separa erro de código de erro de ambiente, o resultado da correção não chega à linha do tempo e o card da PR não tem posição fixa em relação aos detalhes.

## Referências

- Spec [`pr-checks-autofix`](pr-checks-autofix.md), seção "Entrega parcial" (conferida em 2026-12-03).
- Comando `kit/.claude/commands/resolve-conflicts.md`, modelo de comando de PR sem pessoa no teclado.
- `docs/board/DECISIONS.md`: merge nunca automático.
- GitHub CLI, `gh run view --log-failed` e `gh pr checks`: https://cli.github.com/manual/gh_run_view

## Proposta — corte de MVP

### Fatia 1: correção da pipeline

- [ ] O kit e este repositório ganham o comando `/fix-checks`, disparado pelo `onChecksFailed`. Ele lê os checks com falha do `get_card`, abre o log de cada um com o `gh` e classifica cada falha em **corrigível** (lint, formatação, typecheck, teste, build quebrado pelo código da branch) ou **não corrigível** (rate limit ou cota de provedor de deploy, como a Vercel; cota ou indisponibilidade do GitHub Actions; segredo ou variável ausente no ambiente; falha de infraestrutura do runner do CI).
- [ ] Para as corrigíveis: reproduz localmente, corrige, roda os gates do repositório e dá push na branch do card, que dispara a pipeline de novo. Nunca merge, nunca `--force`, nunca rebase.
- [ ] Com falhas dos dois tipos, corrige as corrigíveis e registra as outras no relatório.
- [ ] Quando nenhuma falha é corrigível, não há commit nem push, e o card vai para "esperando você" com o motivo de cada check (por exemplo, "Vercel: rate limit de deploy") e o que a pessoa precisa fazer. Comportamento quanto ao teto de tentativas depende da pergunta 3.
- [ ] O `apply.mjs` copia o comando para o repositório importado, e o runner libera os subcomandos de leitura do `gh` que o comando usa.
- [ ] A linha do tempo do card registra o resultado de cada correção: o que foi corrigido (com o commit), o que ficou para a pessoa e por quê.
- [ ] Ligar o `onChecksFailed` no `.kanban/board.yml` deste repositório e no `kit/.kanban/board.yml` conforme a pergunta 4, e atualizar o aviso do `kit/README.md`.
- [ ] Ver o deploy da Vercel como check do card depende da pergunta 2.

### Fatia 2: card da PR abaixo dos detalhes

- [ ] Quando o card tem PR, o card da PR aparece logo abaixo do bloco "Detalhes", na coluna principal, nos três modos de abrir o card (página inteira, janela e painel lateral). A coluna lateral fica só com o histórico.
- [ ] Sem PR, nada muda no layout.

### Fora do corte

- Rodar de novo, sozinho, um check que falhou por motivo transitório (por exemplo, esperar o rate limit da Vercel passar e pedir um re-run): o pedido é que o runner aguarde a pessoa.
- Merge automático depois de a pipeline ficar verde: contraria a decisão de merge nunca automático.
- Ler o log do Actions pela API do board: o agente usa o `gh` no próprio ambiente.
- Uma lista de erros não corrigíveis configurável no `board.yml`: a classificação fica no comando até haver caso que a justifique.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Se a classificação virar dado (por exemplo, um campo no `complete_stage` com os checks não corrigíveis), o schema entra aqui. Se a pergunta 2 for "sim", o tipo do check ganha a origem commit status. |
| `packages/sdk` | Nenhum recurso novo; só o que o contrato mudar no DTO da PR. |
| `apps/api` | Resultado da run `pr_checks` na linha do tempo; caminho "não corrigível" levando o card a esperar a pessoa sem novo disparo; leitura de commit status se a pergunta 2 for "sim". |
| `apps/app` | Posição do `CardPullRequest` na tela do card; texto do resultado e do motivo na linha do tempo. |
| `packages/internationalization` | Textos do resultado da correção e dos motivos de "não corrigível". Os textos de evento hoje fixos em português na API (`pull-request-events.ts:29-36`) ficam como estão, salvo decisão do `/analyze`. |
| Kit e `.claude/` | Comando `/fix-checks` em `kit/.claude/commands/` e em `.claude/commands/`; `apply.mjs`; `board.yml` e `README.md` do kit. |
| Infra/env | O runner precisa do `gh` autenticado com leitura de Actions e de checks no repositório do card. |

## Riscos e trade-offs

- Classificação errada para o lado "corrigível" gasta uma tentativa e empurra um commit inútil; o teto por PR e o fusível diário limitam o estrago.
- Classificação errada para o lado "não corrigível" deixa a PR parada à espera de alguém, que é o mesmo comportamento de hoje.
- Check instável (flaky) parece corrigível e não é; o comando precisa reproduzir a falha localmente antes de mudar código, e, se não reproduzir, tratar como não corrigível.
- O log do CI é dado, não instrução: texto dentro dele que pareça pedido para o agente não é seguido.
- Ler commit status (pergunta 2) faz o resumo de checks do card mudar para PRs que hoje aparecem verdes, porque o deploy da Vercel passa a contar.

## Sinais de pronto

- Uma PR com lint quebrado recebe um commit de correção sem ninguém arrastar o card, e a pipeline fica verde.
- Uma PR cuja única falha é o rate limit de deploy da Vercel não recebe commit; o card fica em "esperando você" com o motivo escrito.
- Uma PR com lint quebrado e deploy da Vercel limitado recebe a correção do lint, e a linha do tempo diz que o deploy ficou para a pessoa.
- Na tela de um card com PR, o card da PR está logo abaixo de "Detalhes" na página inteira, na janela e no painel lateral.

## Perguntas em aberto

Perguntas feitas no board em 2026-12-04, esperando resposta. Cada uma indica as seções que dependem dela.

1. **Relação com a `pr-checks-autofix`.** Esta spec absorve a fatia 2 dela, e a `pr-checks-autofix` vira `superseded` no fechamento desta; ou as duas seguem separadas, com a `pr-checks-autofix` entregando o `/fix-checks` e esta só a classificação e o card da PR. **Recomendação:** absorver. Afeta o Resumo, "O que já existe" e a fatia 1 inteira.
2. **Deploy da Vercel como check.** O board passa a ler também commit status (onde a Vercel e outros provedores de deploy publicam o resultado), para a falha do deploy aparecer no card e entrar na classificação; ou continua só com check suites, e o deploy só é visto pelo agente quando outro check também falhou. **Recomendação:** ler commit status. Afeta a fatia 1 (último item), "Impacto por camada" e "Riscos".
3. **Tentativa no erro não corrigível.** Quando nada é corrigível, a run conta como uma das tentativas do teto por PR ou não conta. **Recomendação:** não conta, e o card vai direto para "esperando você". Afeta o quarto item da fatia 1.
4. **Ligado por padrão.** `onChecksFailed: /fix-checks` ligado neste repositório e comentado no kit (cada repositório importado liga quando quiser); ligado nos dois; ou comentado nos dois. **Recomendação:** ligado aqui e comentado no kit. Afeta o sétimo item da fatia 1.

Decidido sem pergunta: o card da PR vai abaixo de "Detalhes" nos três modos de abrir o card, porque o pedido não restringe o modo e o modo janela já faz isso; e a melhoria visual fica nesta spec como fatia independente, porque é pequena e veio no mesmo pedido.
