---
id: card-live-activity
title: Card no quadro mostra a última ação do agente
status: in-progress
value: médio
effort: M
audience: time
phase: 3
area: [apps/api, apps/app, packages/kanban-contract, packages/sdk]
depends_on: []
contends_on: ["apps/api/(shared)/repositories/run-session.repository.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCardItem.tsx"]
feature: card-live-activity
updated: 2026-12-19
---

# Card no quadro mostra a última ação do agente

> **Resumo**
> - **O quê:** o card de uma etapa em execução mostra no quadro uma linha com a última ação da sessão (por exemplo, "Bash · pnpm --filter api test") e há quanto tempo aconteceu.
> - **Por quê:** com várias etapas rodando ao mesmo tempo (vagas paralelas, ciclos com concorrência 2), saber o que cada uma está fazendo exige abrir os cards um por um.
> - **Status:** `in-progress` · valor médio · esforço M · time
> - **Próximo passo:** `/develop` (plano em `docs/features/card-live-activity/analyze/plan.md`)

## Problema

O registro da sessão mostra o que o agente está fazendo, mas fica dentro do card, na lista de execuções. No
quadro, um card em execução diz só que está rodando e de quem é a vez. Para distinguir uma etapa que avança de
uma parada há dez minutos no mesmo comando, a pessoa abre cada card. No celular, onde o quadro é a tela principal,
isso custa ainda mais.

## O que já existe no repo

- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardRuns.tsx:143`: o
  `RunSessionLog` vive no detalhe do card, dentro do acordeão de cada execução.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCardItem.tsx:199`: o card do
  quadro mostra o `CardTurnBadge` e o estado.
- `apps/api/(shared)/repositories/run-session.repository.ts:41-61`: cada heartbeat junta um lote de eventos à
  sessão da execução, na mesma transação que confere o dono da execução. O `maskEvent` (linha 35) aplica
  `maskSessionSecrets` ao `detail` das ferramentas e ao `text` antes de gravar.
- `docs/features/firestore-read-budget/`: o quadro tem orçamento de leituras. Um campo novo não pode custar uma
  leitura a mais por card.
- **Lacuna:** a última ação da sessão não chega ao quadro.

## Referências

- Cline Kanban: o card mostra a última mensagem ou chamada de ferramenta do agente, via hooks.
  https://github.com/cline/kanban (coletado em 2026-12-18)
- GitHub Copilot coding agent: registro da sessão no painel de agentes.
  https://docs.github.com/en/copilot/how-tos/use-copilot-agents/coding-agent/track-copilot-sessions (2026-12-18)

## Proposta — corte de MVP

- [ ] Quando um lote da sessão chega, a API guarda um resumo curto da última ação (ferramenta, trecho e horário)
      onde o quadro já lê, sem leitura extra por card.
- [ ] O card em execução mostra essa linha, truncada, e o tempo desde a ação. Ao fim da execução, a linha some.
- [ ] A linha aparece no Quadro e na Lista; no Quadro, truncada em uma linha.
- [ ] Ação de subagente aparece marcada como de subagente, como no registro da sessão.
- [ ] A linha tem nome acessível e não quebra o layout do card no celular.

### Fora do corte

- Nuvem: só o runner local envia registro de sessão.
- Texto do modelo (eventos `text`) na linha: ferramenta e trecho bastam para saber se avança.
- Alerta de execução parada: o `stageTimeoutMinutes` e o lease do heartbeat já tratam disso.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Tipo do resumo da última ação |
| `packages/sdk` | Campo novo no DTO do card do quadro |
| `apps/api` | Atualiza o resumo ao receber o lote; inclui na visão do quadro |
| `apps/app` | Linha no card em execução, no Quadro e na Lista |
| Infra/env | Nenhuma |

## Riscos e trade-offs

- Gravar no documento do card a cada heartbeat aumenta as escritas e pode disparar releituras do quadro. O
  `/analyze` precisa escolher onde guardar (card ou execução já carregada) e com que frequência gravar, medindo
  contra o orçamento da `firestore-read-budget`.
- Trecho de comando pode carregar segredo. O resumo sai do evento depois do `maskEvent`, nunca do lote cru que o
  runner enviou.
- Espaço: no celular, a linha compete com título e selos. Se não couber no Quadro, o `/analyze` pode limitar ao
  ícone da ferramenta com o trecho no nome acessível.

## Sinais de pronto

- Com duas etapas rodando, o quadro mostra a ação atual de cada uma, e a linha muda sem recarregar a página.
- O número de leituras do quadro por poll não aumenta.

## Perguntas em aberto

Nenhuma. A dúvida sobre onde a linha aparece (Quadro e Lista, ou só Lista) foi fechada pela recomendação da
proposta aceita: nos dois, truncada no Quadro.
