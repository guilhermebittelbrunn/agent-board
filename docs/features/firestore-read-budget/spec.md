---
id: firestore-read-budget
title: Menos leituras no Firestore e página de serviço indisponível
status: done
value: alto
effort: M
audience: time
phase: 2
area: [packages/kanban-contract, apps/api, apps/app, apps/runner, packages/internationalization]
depends_on: []
contends_on: ["apps/api/(shared)/lib/runner/runner-guard.ts", "apps/api/(shared)/repositories/runner.repository.ts", "apps/app/shared/providers/QueryProvider.tsx"]
feature: firestore-read-budget
updated: 2026-11-29
---

# Menos leituras no Firestore e página de serviço indisponível

> **Resumo**
> - **O quê:** o runner e as telas do board passam a ler o Firestore só quando há chance de algo ter mudado, e o app mostra uma página que explica o problema quando a cota do Firestore acaba.
> - **Por quê:** em 2026-11-29 a cota gratuita de 50 mil leituras por dia acabou às 19:17. A API passou a responder HTTP 500 sem corpo, os dois cards em execução não fecharam e o app ficou inacessível sem dizer o motivo.
> - **Status:** `done` · valor alto · esforço M · time · entregue pela feature `firestore-read-budget` na branch `feat/firestore-read-budget` (fechada em 2026-11-29, antes dos commits e da PR)
> - **Próximo passo:** executar o plano de commits do `/review`, abrir a PR e, depois do deploy, publicar o índice composto `card` (`boardId`, `updatedAt`) em produção

## Problema

O projeto de produção (`agent-board-prod-uluz`) usa a cota gratuita do Firestore: 50 mil leituras por dia, zerada à meia-noite do Pacífico (08:00 UTC, 05:00 em Brasília). No dia 29, com dois runners ligados e 22 etapas rodadas, a cota acabou às 19:17. O consumo estimado, calculado com os logs dos runners e com o custo de cada rota lido no código:

| Origem | Cálculo | Leituras |
|---|---|---|
| Runners parados | 25,6 h × 360 polls/h × 3 leituras | ~27,6 mil |
| Heartbeat durante as etapas | 3 h × 240/h × 2 | ~1,4 mil |
| MCP dos agentes, claim e finish | ~22 etapas, ~60 chamadas de ferramenta | ~0,6 mil |
| Board aberto enquanto alguma etapa rodava | 1,7 h × 720 polls/h × (5 + N cards) | ~20 mil com N ≈ 12 |

Quando a cota acaba, toda rota que lê o Firestore demora de 8 a 11 s e responde 500 com corpo vazio. `/health` continua respondendo 200, porque não lê o banco. O agente não consegue chamar `complete_stage`, o runner fica tentando a cada 60 s e quem abre o app não vê nada que explique o que aconteceu. Para descobrir a causa foi preciso testar rotas uma a uma e ler o Firestore pelo MCP do Firebase.

## O que já existe no repo

- `apps/runner/src/cli.ts:68` — `DEFAULT_POLL_SECONDS = 10`; em erro, `apps/runner/src/poll.ts` recua até 60 s.
- `apps/runner/src/supervisor.ts:37` — heartbeat a cada 15 s durante a etapa.
- `apps/api/(shared)/lib/runner/runner-guard.ts` — lê o runner para validar o token; `runnerRepository.claimNext` lê o mesmo documento de novo dentro da transação e faz a busca de run livre (mínimo de 1 leitura mesmo vazia). São 3 leituras por poll sem trabalho.
- `packages/kanban-contract/src/runner.ts:12` — `RUNNER_ONLINE_WINDOW_MS = 60_000`; `:16` — `RUNNER_SEEN_WRITE_INTERVAL_MS = 30_000`.
- `apps/app/.../boards/(components)/hasActiveRun.ts:4` e `cycleRefetch.ts:4` — polling de 5 s enquanto há card ou ciclo vivo; `useListRunners.tsx:6` — 5 s na tela de credenciais.
- Todo polling da tela já usa `refetchIntervalInBackground: false`, então para quando a aba fica oculta ou a janela é minimizada. Não para quando a janela perde o foco nem quando a pessoa para de interagir.
- `apps/api/app/(routes)/boards/[id]/cards/route.ts` — cada GET custa 5 + N leituras: guard de sessão (sessão + usuário), board, membro, `tick` do orquestrador (`listActiveByBoard`, mínimo 1) e todos os cards.
- `apps/api/app/(guards)/session.ts` e `apps/api/(shared)/lib/board-access.ts` — sessão, usuário e membro são lidos a cada requisição; o papel no GitHub já tem cache de 5 min por instância (`lib/github/github-permission-cache.ts`).
- `CardDetailClient.tsx:312-324` — a linha do tempo só é relida quando `card.updatedAt` muda; `post_update` e `attach_artifact` não alteram o card, então a linha do tempo não atualiza durante a etapa.
- `apps/app/app/global-error.tsx` — página genérica de erro; não diferencia cota esgotada de outro erro.
- **Lacuna:** não há como responder "nada mudou" sem ler todos os cards, o runner não recua quando está ocioso, a tela continua consultando com a janela fora de foco e a API não traduz o erro de cota num `error.code`.

## Referências

- Cotas e preços do Firestore: https://firebase.google.com/docs/firestore/quotas e https://firebase.google.com/docs/firestore/pricing (consulta vazia cobra 1 leitura; a cota gratuita zera à meia-noite do Pacífico).
- Erro do Admin SDK quando a cota acaba: código gRPC `RESOURCE_EXHAUSTED` (8).
- React Query, `refetchInterval` como função e `focusManager`: https://tanstack.com/query/latest/docs/framework/react/reference/focusManager

## Proposta — corte de MVP

### Parte A — menos leituras

- [x] **Revisão do board.** O documento do board ganha um contador de revisão que sobe a cada escrita em card ou ciclo daquele board, e também em `post_update` e `attach_artifact` (assim a linha do tempo do card volta a atualizar durante a etapa). Heartbeat e escrita só no documento da run **não** sobem a revisão.
- [x] **Resposta "sem mudança".** A lista de cards (e o card por slug) aceita a última revisão que o app conhece. Se for igual à atual, a API responde sem ler nenhum card.
- [x] **Só os cards alterados.** Quando a revisão mudou, a API devolve só os cards alterados desde a última leitura, e o app junta com o que já tem. Card apagado precisa chegar ao app como removido.
- [x] **`tick` só com run ativa.** O board guarda quantas runs ativas tem; o `tick` só consulta as runs quando esse número é maior que zero. A detecção de timeout de etapa continua funcionando.
- [x] **Cache curto do guard por instância.** Sessão, usuário e membro ficam em memória por até 60 s. Revogar sessão, remover membro ou trocar papel invalida a entrada na instância que fez a mudança; nas outras, vale em até 60 s.
- [x] **Runner.** Poll de 30 s; sem trabalho por 5 min, recua até 120 s; ao pegar trabalho, volta para 30 s. O token é validado dentro da transação do `claimNext`, sem ler o runner duas vezes. Heartbeat de 15 s para 30 s. `RUNNER_ONLINE_WINDOW_MS` passa a ser maior que o maior intervalo de poll, para o runner ocioso não aparecer offline.
- [x] **Tela.** Polling de 5 s para 15 s em cards, card, ciclos e runners. O polling para quando a janela perde o foco, quando a aba fica oculta e depois de 5 min sem interação; volta com uma leitura imediata quando a pessoa retorna. Só a tela montada consulta.

### Parte B — página de serviço indisponível

- [x] A API reconhece o erro de cota do Firestore (`RESOURCE_EXHAUSTED`) em qualquer rota e responde **503** com `{ error: { code: "FIRESTORE_QUOTA_EXCEEDED" } }` em vez de 500 sem corpo.
- [x] O app, ao receber esse código em qualquer chamada (inclusive no carregamento da página), leva a pessoa para uma página de serviço indisponível. A página é para uso interno e pode ser técnica. Ela mostra:
  - o que aconteceu: a cota diária de leituras do Firestore do projeto acabou;
  - quando volta sozinho: o horário em que a cota zera (08:00 UTC), convertido para o horário local de quem vê;
  - o efeito em quem está usando: cards em execução podem não fechar e os runners ficam tentando até a cota voltar;
  - o que fazer: esperar a cota zerar ou ativar o plano Blaze no console do Firebase.
- [x] Outros 5xx continuam na página de erro genérica; a página nova não aparece por engano.
- [x] O runner, ao receber o código, registra no log "cota do Firestore esgotada" em vez de "board fora do ar (HTTP 500)".

### Fora do corte

- Acordar o runner na hora em que alguém dispara uma etapa (exige leitura extra ou canal de push; o pior caso de 2 min de espera é aceitável).
- `onSnapshot` direto do Firestore no app: economizaria mais, mas fura a regra de que o SDK é a única porta para a API e exige regras de segurança no cliente.
- Painel de consumo de leituras e alerta antes de a cota acabar.
- Mudar o projeto para o plano Blaze (decisão de infra, fora do código).

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Intervalos do runner, janela de online e o código `FIRESTORE_QUOTA_EXCEEDED` |
| `packages/sdk` | Parâmetro de revisão nas leituras de cards e o formato da resposta "sem mudança" / alterados |
| `apps/api` | Revisão e contador de runs ativas no board, leitura por diferença, cache do guard, claim sem leitura dupla, tradução do erro de cota para 503 |
| `apps/runner` | Poll com recuo por ociosidade, heartbeat de 30 s, log do erro de cota |
| `apps/app` | Polling com foco e ociosidade, junção dos cards alterados, página de serviço indisponível |
| `packages/internationalization` | Textos da página e o `apiErrors` do código novo |
| Infra/env | Índice composto para "cards do board alterados desde"; documentos de board existentes sem revisão precisam funcionar (revisão ausente = sempre lê tudo) |

## Riscos e trade-offs

- Se alguma escrita em card esquecer de subir a revisão, o app deixa de ver a mudança até um recarregamento. Toda escrita em card precisa passar por um ponto único.
- Se a revisão subir em escritas que não mudam o que a tela mostra (heartbeat), o ganho do board some.
- O cache do guard atrasa a revogação de acesso em até 60 s nas outras instâncias.
- O runner ocioso leva até 2 min para pegar uma etapa nova.

## Sinais de pronto

- Com o board aberto e uma etapa rodando, uma checagem sem mudança custa no máximo 2 leituras (sem contar o cache frio).
- Runner ocioso faz no máximo 2 leituras por poll e no máximo 30 polls por hora depois de 5 min parado, e continua aparecendo online.
- A janela fora de foco ou a aba oculta não gera nenhuma requisição de polling.
- `post_update` de um agente aparece na linha do tempo do card aberto sem recarregar a página.
- Com o Firestore respondendo `RESOURCE_EXHAUSTED` (simulado em teste), a API responde 503 com `FIRESTORE_QUOTA_EXCEEDED` e o app mostra a página de serviço indisponível com o horário de retorno.
- No cenário de 2026-11-29, o consumo estimado cai de ~50 mil para algo entre 4 e 6 mil leituras.

## Perguntas em aberto

- Valores dos intervalos — **recomendação:** os desta spec (runner 30 s → 120 s após 5 min ocioso; heartbeat 30 s; tela 15 s; pausa após 5 min sem interação).
- Rota da página de serviço indisponível — **recomendação:** fora do grupo autenticado, para abrir mesmo sem conseguir validar a sessão.

As duas perguntas foram decididas pela recomendação dentro do `/cycle`: intervalos desta spec (D1 do plano) e página fora do grupo autenticado, em `/{locale}/unavailable` (D2).

## Nota de entrega (2026-11-29)

Entregue pela feature `firestore-read-budget` na branch `feat/firestore-read-budget`. O fechamento rodou no working tree da branch, depois do `/test` e antes de o plano de commits do `/review` ser executado; até o merge, nada disso está em `main`. Itens do corte conferidos no código:

**Parte A**

- Revisão do board: `revision` e `activeRunCount` gravados com `FieldValue.increment` em `apps/api/(shared)/repositories/board-revision.ts:25-35`, chamados pelas escritas de card, ciclo e run (`card-event.repository.ts:175`, `cycle.repository.ts:164`, `run.repository.ts:250`, entre outras). `appendAgentEvent` grava `updatedAt` no card em todo evento (`card-event.repository.ts:163-177`), então `post_update` e `attach_artifact` sobem a revisão. Heartbeat (`runner.repository.ts:374`) e fim de run do runner (`:402`) não sobem.
- Resposta sem mudança: `apps/api/app/(routes)/boards/[id]/cards/route.ts:35-37` e `cards/[slug]/route.ts:18-22`.
- Só os cards alterados: `cardRepository.listChangedSince` com os apagados em `removedSlugs` (`card.repository.ts:113-140`), rota em `cards/route.ts:38-52`, junção no app em `boards/(components)/mergeCardChanges.ts:12-19`. Índice composto em `firestore.indexes.json:22-26`.
- `tick` só com run ativa: `orchestrator.ts:492-496`, com acerto do contador quando ele diverge (`run.repository.ts:159-169`).
- Cache do guard: `apps/api/(shared)/lib/guard-cache.ts:9`, `:62-80`, usado em `board-access.ts:179` e `session-tracker.ts:92`, invalidado em `board-member.repository.ts:201`, `session.repository.ts:163` e `user.repository.ts:17`.
- Runner: `packages/kanban-contract/src/runner.ts:11-22` e as cópias em `apps/runner/src/poll.ts:14-38` e `supervisor.ts:38`; token validado dentro da transação do `claimNext` (`runner.repository.ts:284-300`, `runner-guard.ts:82-97`).
- Tela: 15 s em `hasActiveRun.ts:4`, `cycleRefetch.ts:4` e `useListRunners.tsx:6`; pausa por foco, aba oculta e 5 min sem interação em `apps/app/shared/lib/activityFocus.ts:2`, `:30-31`, `:67-68`, ligada ao `focusManager` em `QueryProvider.tsx:41`.

**Parte B**

- 503 com `FIRESTORE_QUOTA_EXCEEDED`: `apps/api/(shared)/infra/firestore-errors.ts:3-16` e `lib/firestore-quota.ts:6-17`, aplicado nos guards de sessão, runner e agente.
- Página de serviço indisponível: `apps/app/app/[locale]/(service)/unavailable/`, aberta no proxy por `OPEN_PATHS` (`apps/app/proxy.ts:97`). O redirecionamento sai do gancho `onErrorCode` do SDK (`packages/sdk/src/client/base.ts:49`, `ServiceUnavailableRedirect.tsx:28-32`) e, no carregamento da página, de `apps/app/lib/server/authSession.ts:27`, `:49`. Textos em `packages/internationalization/translations/apps/app/pages/common/serviceUnavailable.ts`.
- Outros 5xx não redirecionam: o gancho só reage ao código.
- Log do runner: `apps/runner/src/poll.ts:46`.

O `/test` verificou 20 critérios sem defeito de produção (suíte com api 1312 e app 824 testes, emulador 150 de 150, F1 a F9 no navegador). Fica 🔒 o erro `RESOURCE_EXHAUSTED` real do Firestore, que o emulador não produz; a rota foi provada com o erro simulado.

Divergências registradas:

- A espera de uma run que nenhum runner pegou (`RUNNER_CLAIM_GRACE_MS`) subiu de 2 para 4 min e a janela de online foi a 180 s (D6). A spec não viu que a espera antiga era igual ao novo poll máximo de 120 s; sem a mudança, um runner ocioso perderia a etapa.
- O horário de retorno da cota é a próxima meia-noite de `America/Los_Angeles` (D9), e não 08:00 UTC fixo. No horário de verão americano a cota volta às 07:00 UTC.
- O plano corrigiu erros factuais desta spec antes de implementar. Os que ele aponta: o horário fixo de 08:00 UTC; `useListRunners.tsx` não passava `refetchIntervalInBackground: false`, ao contrário do que a seção "O que já existe" afirma (o padrão do React Query já era `false`, então o comportamento era o mesmo); a janela de 2 min do claim, que a spec não considerou. A tabela de custo por chamada conferida contra o código está na seção 1.2 do plano.
- Ficaram fora por decisão do plano: leituras do MCP e do `/auth/me` (D17) e a resposta sem mudança na lista de ciclos, que só ganhou o intervalo de 15 s e a pausa por foco (D18).

Pré-requisito de infra: publicar o índice composto em produção (`docs/PRE-PRODUCTION.md`). Sem ele a lista funciona, mas lê todos os cards a cada mudança.
