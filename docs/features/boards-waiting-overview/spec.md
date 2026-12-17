---
id: boards-waiting-overview
title: Meus boards mostra o que espera você em cada board
status: done
value: médio
effort: P
audience: time
phase: 3
area: [packages/sdk, apps/api, apps/app, packages/internationalization]
depends_on: []
contends_on: ["apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCard.tsx"]
feature: boards-waiting-overview
updated: 2026-12-14
---

# Meus boards mostra o que espera você em cada board

> **Resumo**
> - **O quê:** cada board na tela Meus boards mostra quantos cards esperam resposta, quantos falharam e quantos estão em Aguardando PR, contados no momento em que a página abre.
> - **Por quê:** depois de um ciclo noturno, ou com mais de um board, a pessoa precisa entrar em cada board para descobrir o que travou. O sino de notificações conta o que aconteceu, não o que continua parado.
> - **Status:** `done` · valor médio · esforço P · time
> - **Próximo passo:** entregue; arquivada com a feature.

## Problema

O gate G4 pede uma semana em que nada trava. Para conferir isso de manhã, a pessoa abre o board, rola as colunas
e procura os selos "Sua vez" e "Aguardando você". Com dois ou três repositórios importados, repete isso em cada
um. O sino de notificações ajuda, mas é um histórico: uma pergunta já respondida continua lá como lida, e uma
falha que virou nova tentativa e passou aparece do mesmo jeito que uma que segue vermelha. A tela Meus boards,
que é a entrada do app, mostra nome, repositório, papel e número de etapas de cada board, e nada sobre o estado do
trabalho.

## O que já existe no repo

- `apps/app/.../boards/(components)/BoardCard.tsx:25-54`: o cartão de cada board mostra nome, repositório, cadeado de
  privado, papel, número de etapas e "lido de {ref} em {sha}".
- `apps/app/.../boards/(pages)/(home)/BoardsListClient.tsx:65-77`: a grade de cartões, sem contagem.
- `packages/kanban-contract/src/cardState.ts:7-13`: os estados do card incluem `waiting_input` e `failed`, os dois
  que significam "parado esperando alguém".
- `apps/app/shared/components/ui/Navbar.tsx:44` e `apps/api/app/(routes)/notifications/route.ts:8`: o sino lê o
  feed de notificações da pessoa, com lida e não lida. É uma lista de avisos, não uma consulta ao estado atual
  dos cards.
- Os selos "Sua vez" e "Aguardando você" existem só no card, dentro do board.
- **Lacuna:** nenhuma rota devolve, por board, quantos cards estão parados agora, e nenhuma tela mostra isso fora
  do board.

## Referências

- [Claude Code Projects](https://code.claude.com/docs/en/claude-projects) (coletado em 2026-12-09): o painel
  Overview agrupa as threads por estado, com "Waiting on you: Threads that need your reply or approval, or that
  failed" e "Ready for review: Threads whose pull request is open and awaiting review".
- [Track Copilot sessions](https://docs.github.com/en/copilot/how-tos/use-copilot-agents/coding-agent/track-copilot-sessions)
  (2026-12-09): a página de agentes do GitHub mostra as sessões de vários repositórios num só lugar.
- [Linear Inbox](https://linear.app/docs/inbox) (2026-12-09): a aba Priority separa o que precisa de atenção do resto
  das notificações; continua sendo um feed.
- Prevalência: 2 das 3 ferramentas consultadas mostram uma visão por estado que cruza projetos ou repositórios
  (Claude Code Projects, GitHub). O Linear resolve com um feed priorizado.
- [Aggregation queries](https://firebase.google.com/docs/firestore/query-data/aggregation-queries) (2026-12-09): "You
  are charged one read operation for each batch of up to 1000 index entries read."

## Proposta — corte de MVP

- [x] No cartão de cada board em Meus boards, até três contagens: esperando resposta (`waiting_input`), com falha
  (`failed`) e em Aguardando PR. Contagem zero não aparece; um board sem nada parado fica como hoje.
- [x] Clicar no cartão ou numa contagem abre o board.
- [x] A API devolve as contagens de todos os boards da pessoa numa chamada, sob `requireSessionApi`, só para boards
  em que ela é membro, com contagem agregada do Firestore em vez de ler os cards.
- [x] As contagens são lidas ao abrir a página e ao voltar para a aba. Não há polling.
- [x] Texto acessível em cada contagem ("2 cards esperando resposta"), vindo do dicionário.

### Fora do corte

- Uma página "Esperando você" com a lista de todos os cards parados de todos os boards: próxima fatia, se as
  contagens mostrarem que a pessoa ainda precisa caçar o card dentro do board.
- Abrir o board já filtrado pela contagem clicada: o quadro não tem filtros hoje.
- Contar só o que a própria pessoa disparou: o MVP conta por board.
- Specs `proposed` esperando aprovação e decisões de ciclo para revisar.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum; os estados já estão lá |
| `packages/sdk` | Ação para ler as contagens dos boards da pessoa |
| `apps/api` | Rota sob `requireSessionApi`; contagem agregada por board e estado |
| `apps/app` | Contagens no cartão do board, com estado carregando |
| `packages/internationalization` | Rótulos e textos acessíveis das contagens |
| Infra/env | Talvez um índice composto do Firestore (board e estado); o `/analyze` confirma |

## Riscos e trade-offs

- Custo de leitura: três contagens por board a cada abertura da página. Pela regra do Firestore, cada contagem
  abaixo de 1000 cards custa uma leitura, então dez boards dão 30 leituras por visita. O `/analyze` confere esse
  número com o orçamento da `firestore-read-budget`.
- Card em Aguardando PR com estado `failed` (CI vermelho) não pode ser contado duas vezes; a regra de qual
  contagem vence vai para o `/analyze`.
- Papel limitado pelo GitHub: a contagem respeita o mesmo papel efetivo que o board usa. Quem perdeu acesso ao
  repositório não vê o número.

## Sinais de pronto

- Com um card esperando resposta num board e uma falha em outro, Meus boards mostra "1" em cada um, sem abrir os
  boards.
- Depois de responder a pergunta e voltar para a aba, a contagem some.
- Board sem nada parado aparece igual a hoje.

## Decisões tomadas

- Cards em Aguardando PR entram na contagem: o merge é sempre de uma pessoa e é o que mais fica esquecido.
- O total somado no título da página fica fora do MVP.

## Entrega

Entregue na branch `feat/boards-waiting-overview`. `GET /boards/waiting` (sob `requireSessionApi`) devolve, por board
em que a pessoa é membro ativo com acesso de leitura, três contagens agregadas: esperando resposta, com falha e em
Aguardando PR. Cada contagem usa só igualdade, então não pede índice composto. O cartão de Meus boards mostra os
selos, com texto acessível em singular e plural, e o hook relê ao abrir a página e ao voltar para a aba, sem polling.
Um card em Aguardando PR com `failed` conta só em falha.

Divergência registrada: board legado sem membro gravado não ganha contagem até a primeira checagem de acesso.
Sem medição: o índice em produção, que o emulador não cobra.
