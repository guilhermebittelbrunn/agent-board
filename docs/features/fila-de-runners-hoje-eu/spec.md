---
id: fila-de-runners-hoje-eu
title: "Fila de runners e ajustes de navegação"
status: done
value: alto
effort: G
audience: time
phase: 3
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization, packages/design-system]
depends_on: []
contends_on: ["apps/api/(shared)/repositories/runner.repository.ts", "apps/app/shared/components/ui/Navbar.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx"]
feature: fila-de-runners-hoje-eu
updated: 2026-12-18
---

# Fila de runners e ajustes de navegação

> **Resumo**
> - **O quê:** uma fila única das tarefas que esperam runner, de todos os boards da pessoa, com nome, etapa, board, status e link, que ela reordena arrastando; a ordem decide o que o próximo runner livre pega. Junto vêm sete ajustes de interface: Runners e Tarefas agendadas dentro da Configuração, Configuração como engrenagem na barra superior, notificação abrindo no modo de detalhe escolhido, capa do card clicável, fim do botão "Abrir em página inteira", "Mudanças" acima de "Atividade", animação na troca de tema e um ícone de notificação que diz origem e nível.
> - **Por quê:** com oito tarefas em movimento e dois ou três runners, o que sobra espera numa ordem que a pessoa não vê nem controla; e a navegação espalha a configuração em dois lugares e abre o detalhe de formas diferentes conforme a porta de entrada.
> - **Status:** `done` · valor alto · esforço G · time
> - **Próximo passo:** entregue; o título do card e o nome da coluna na fila ficam para um card próprio.

## Problema

A pessoa move umas oito tarefas, em boards diferentes, e roda dois ou três runners. As que não cabem nas vagas ficam com o selo "Esperando runner" no próprio card, e o runner livre pega a mais antiga. Não há lugar que mostre essas tarefas juntas, nem como dizer "esta antes daquela": para saber o que vem a seguir, a pessoa abre cada board e compara horários que a tela não mostra. Se uma correção urgente entra atrás de três etapas longas, espera as três.

Os outros sete itens são atrito de navegação que o mesmo uso diário expõe. A configuração do board está em duas telas (Configuração e Minhas credenciais), ambas na barra de seções. Uma notificação sempre abre a página inteira, mesmo para quem escolheu abrir o detalhe em janela ou painel. A capa do card ocupa a maior área clicável do cartão e não faz nada. O modal tem um botão que repete o modo Página do seletor. "Mudanças" fica longe de "Atividade" e o botão de recolher só esconde uma delas. A troca de tema pisca. E cada notificação mostra só o nível, sem dizer se veio de uma tarefa, de uma descoberta, de um ciclo ou de um runner.

## O que já existe no repo

**Fila de runners**

- `apps/api/(shared)/mappers/run.mapper.ts:28` — coleção global `run`. Toda execução nasce com `status: "queued"`, `executor: null` e `runnerId: null` (`run.mapper.ts:132-160`).
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:116-154` — `triggerStage` enfileira pelo `runRepository.enqueueOnCard` e chama `pumpBoard`.
- `apps/api/(shared)/lib/orchestrator/decide.ts:1042-1044` — `byQueueOrder` ordena por `queuedAt` e `id`. `pickPromotions` (`decide.ts:1055-1098`) usa essa ordem para liberar as execuções de cada etapa até o limite de WIP da coluna; com o board pausado, não libera nada (`decide.ts:1073`).
- `apps/api/(shared)/lib/orchestrator/decide.ts:1125-1132` — `promotedPhase`: uma execução local liberada fica `running`, sem runner, e o card mostra `waiting_runner`.
- `apps/api/(shared)/repositories/run.repository.ts:1149-1150` — ao liberar, o prazo da etapa (`deadlineAt`) começa a contar, com o runner ainda por vir.
- `apps/api/(shared)/repositories/runner.repository.ts:351-465` — `claimNext`, numa transação, consulta por igualdade (`executor == local`, `active == true`, `runnerId == null`, `triggeredBy.userId == dono`, linhas 395-398), sem `orderBy`.
- `apps/api/(shared)/lib/runner/runner-claim.ts:76-101` — `pickClaimable` filtra em memória (tipo do runner, continuação presa a um runner, hora de retentativa, prazo) e ordena por `startedAt ?? queuedAt`; o runner pega a primeira. O runner é da pessoa, atende todos os boards dela e só roda o que ela disparou.
- `packages/kanban-contract/src/run.ts:40` — `RUN_KINDS` (`card`, `discovery`, `audit`): descobertas e auditorias entram na mesma coleção e no mesmo claim.
- `apps/api/(shared)/repositories/runner.repository.ts:508-535` — `holdForUsage` segura os runners da pessoa até o fim do limite do Claude; `deferForUsageHold` (`runner-claim.ts:47-68`) empurra `notBefore` e prazo das execuções.
- `packages/kanban-contract/src/run.ts:12`, `:213` e `:318` — `RUN_STATUSES`, `CARD_RUN_PHASES` (`queued`, `waiting_runner`, `running`) e `CARD_TURNS`. Não há campo de prioridade nem de posição.
- `firestore.indexes.json:74-84` — o único índice composto de `run` é `boardId` + `finishedAt`.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cardTurnStatus.ts:17` — o estado de cada card; os textos ("Na fila", "Esperando runner", "Nova tentativa", "Limite do Claude", "Board pausado") estão em `packages/internationalization/translations/apps/app/pages/common/boards.ts:530-543`.
- `apps/app/shared/components/runners/RunnersStatus.tsx:271` — o popover do contador de runners lista runners e o que cada um roda, com dados de `GET /runners` (`apps/api/app/(routes)/runners/route.ts:7`, guard `requireSessionApi`). O link do rodapé leva a Minhas credenciais (`RunnersStatus.tsx:315-326`).
- `apps/api/(shared)/lib/board-waiting.ts` — a contagem de Meus boards não inclui execuções esperando runner.
- **Lacuna:** nenhuma tela junta as execuções que esperam runner, e a ordem de pegada é a hora de liberação, sem como mudá-la.

**Navegação e detalhe**

- `apps/app/shared/components/ui/Navbar.tsx:40-47` — barra superior: seções do board ao centro, e à direita `RunnersStatus`, `NotificationsBell`, `ModeToggle` e `ProfileDropdown`. Não há menu lateral global; no celular, `MobileNavMenu.tsx:23`.
- `apps/app/shared/components/ui/BoardSectionNav.tsx:17-24` — seções Quadro, Ciclos, Descobertas, Números, Configuração e Minhas credenciais.
- `.../boards/(pages)/[id]/settings/BoardSettingsClient.tsx:326-371` — menu lateral da Configuração (origem, etapas, fluxo, ciclo, descoberta, membros, atividade), montado com `SectionMenuLayout`, que já aceita `?section=` (`apps/app/shared/components/ui/SectionMenuLayout.tsx:28-36`).
- `.../boards/(pages)/[id]/credentials/BoardCredentialsClient.tsx:113-179` — Minhas credenciais tem as seções Runners (por pessoa) e Tarefas agendadas (por pessoa e board).
- `apps/app/shared/components/ui/ProfileDropdown.tsx:81-134` — itens Perfil, Preferências, Ajuda, Cookies e Sair.
- `apps/app/shared/components/notifications/NotificationItem.tsx:30-40` — um ícone por nível (`InfoIcon`, `TriangleAlertIcon`, `CircleAlertIcon`); o nível info usa `text-muted-foreground`, não azul. O item abre por `Link` direto (`NotificationItem.tsx:92-99`).
- `apps/app/shared/lib/notifications.ts:24-38` e `:47-68` — nível e destino derivados do `type` no cliente; os destinos são rotas de página inteira, e `cycle_schedule_failed` leva a `/settings`. Os tipos estão em `packages/sdk/src/types/notification/notification.ts:3-17`; não há campo de origem.
- `apps/app/shared/lib/detailOpenPreference.ts:5-15` — modo de abrir o detalhe (`page`, `modal`, `panel`) guardado no navegador, padrão `page`. `useOpenDetail.ts:18-22` só abre em sobreposição quando existe `DetailOverlayContext`, montado por `BoardDetailOverlayProvider` em `.../boards/(pages)/[id]/layout.tsx:18`, isto é, só dentro de um board.
- `.../boards/(components)/DetailOverlay.tsx:98-107` — botão "Abrir em página inteira" (texto em `boards.ts:170`).
- `.../boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx:492` — `CardBranchChanges` ("Mudanças") na coluna principal; `CardActivityPanel` (`:432`) vai para a lateral na página, para `DetailHistoryAside` no modal (`:521`) e para baixo no painel (`:417-423`).
- `.../boards/(components)/DetailHistoryAside.tsx:29-45` — botão de recolher, só no modal, que esconde a Atividade.
- `.../boards/(components)/BoardCardItem.tsx:320-325` — capa do card (`CardCover`, só imagem, sem clique); quem abre o card é o título (`BoardCardItem.tsx:335-347`).
- `packages/design-system/providers/theme.tsx:8-14` — `next-themes` com `disableTransitionOnChange`; o botão `packages/design-system/components/ui/mode-toggle.tsx:29-30` troca o tema na hora. O repo não usa `startViewTransition`.
- **Lacuna:** configuração em duas telas, detalhe aberto em modos diferentes conforme a entrada, capa sem ação, botão redundante no modal, "Mudanças" separada da "Atividade", troca de tema sem transição e ícone de notificação que só diz o nível.

## Referências

- Pedido do card, de 2026-12-17.
- Decisões de executor e runner local: [`docs/board/DECISIONS.md`](../../board/DECISIONS.md).
- Specs entregues que esta estende: [`runner-parallel-slots`](../../features/runner-parallel-slots/spec.md) (vagas por runner), [`boards-waiting-overview`](../../features/boards-waiting-overview/spec.md) (o que espera a pessoa em cada board), [`web-push-notifications`](../../features/web-push-notifications/spec.md) (notificações) e [`theme-toggle`](../../features/theme-toggle/spec.md) (tema claro e escuro).
- View Transition API, MDN: https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API (coletado em 2026-12-17). A página descreve `document.startViewTransition()` para transições no mesmo documento. A tabela de compatibilidade não carregou na coleta, então o suporte por navegador fica **não confirmado** aqui; a proposta já prevê troca instantânea onde a API não existir.

## Proposta — corte de MVP

**1. Fila de runners**

- [ ] A pessoa abre a fila por uma página própria, "Fila", fora dos boards, a partir do contador de runners da barra superior e do menu do celular. O link para a fila aparece no contador em qualquer tela, dentro ou fora de um board.
- [ ] A fila lista as execuções locais que a pessoa disparou e que esperam runner, de todos os boards dela, incluindo descobertas e auditorias. Cada linha mostra a posição, o nome da tarefa, a etapa, o board, o status ("Esperando runner", "Nova tentativa em…", "Limite do Claude · volta às…") e um link para o card, a descoberta ou a auditoria.
- [ ] Num grupo separado e só leitura, aparecem as tarefas retidas pelo limite de WIP da coluna ("Na fila"), sem arrastar. Elas não têm posição na fila: entram no fim quando a coluna as libera e passam a esperar runner.
- [ ] A pessoa arrasta uma linha para outra posição. Ao soltar, a ordem fica gravada na API, e o próximo runner livre pega a primeira tarefa da fila que ele pode rodar.
- [ ] O arraste tem alternativa por teclado (mover para cima e para baixo) e anuncia a nova posição para leitor de tela.
- [ ] Uma tarefa nova entra no fim da fila.
- [ ] Retentativa com hora futura e tarefa parada pelo limite do Claude mantêm a posição, mostram o status e só são pegas quando a hora chega. Uma continuação presa a um runner só vai para aquele runner; a fila diz isso na linha.
- [ ] A API recusa reordenar sem sessão, e recusa quando qualquer execução da lista não é da pessoa ou já não espera runner, com um `error.code` traduzido no app.
- [ ] A fila se atualiza por polling, no mesmo ritmo do contador de runners. A ordem gravada vale para todas as abas e dispositivos da pessoa.
- [ ] Sem nada esperando, a fila mostra um estado vazio que explica quando uma tarefa aparece ali.

**2. Configuração unificada**

- [ ] A Configuração do board ganha as seções Runners e Tarefas agendadas no menu lateral, com o conteúdo que hoje está em Minhas credenciais.
- [ ] "Minhas credenciais" e "Configuração" saem da barra de seções do board, no desktop e no celular.
- [ ] Dentro de um board, uma engrenagem ao lado do sino de notificações e um item "Configuração" no menu do usuário levam à Configuração daquele board. Fora de um board (Meus boards, Perfil, Fila), os dois não aparecem.
- [ ] Dentro de um board, o popover do contador de runners ganha um link para a seção Runners da Configuração daquele board (`?section=runners`), no lugar do link para Minhas credenciais. Fora de um board, esse link não aparece; o link para a Fila continua.
- [ ] Os endereços antigos de Minhas credenciais levam à seção equivalente da Configuração, para links e favoritos continuarem funcionando.

**3. Notificação abre no modo escolhido**

- [ ] Uma notificação de tarefa, descoberta ou ciclo do board aberto abre o detalhe sobre a tela atual, no modo que a pessoa escolheu (janela ou painel). Com o modo Página, abre a página inteira como hoje.
- [ ] Uma notificação de outro board, ou clicada fora de qualquer board, abre a página inteira, como hoje, qualquer que seja o modo escolhido.
- [ ] Clique com modificador (Ctrl, Cmd, botão do meio) continua abrindo em nova aba, e no celular continua abrindo a página.

**4. Capa do card clicável**

- [ ] Clicar na capa abre o card do mesmo jeito que clicar no título, no mesmo modo de abertura. A capa não vira um segundo alvo de foco para teclado: o título continua sendo o link.
- [ ] Arrastar o card pela capa continua funcionando.

**5. Sem "Abrir em página inteira"**

- [ ] O botão sai do cabeçalho da janela e do painel. Quem quiser a página inteira escolhe o modo Página no seletor.

**6. "Mudanças" acima de "Atividade"**

- [ ] Em todos os modos (página, janela e painel), "Mudanças" aparece imediatamente acima de "Atividade", na mesma coluna.
- [ ] Na janela, o botão de recolher esconde as duas.

**7. Animação na troca de tema**

- [ ] Trocar entre claro e escuro faz uma transição curta (dissolução, ou revelação a partir do botão) com a View Transition API.
- [ ] Com `prefers-reduced-motion: reduce`, ou num navegador sem a API, a troca é instantânea como hoje.

**8. Ícone de notificação**

- [ ] Cada notificação tem um ícone só. A forma diz a origem: tarefa (`stage_*`, `waiting_input`, `card_moved`, `retry_scheduled`, `pr_*`, `base_checks_failed`), descoberta (`discovery_finished`), ciclo (`cycle_finished`, `cycle_schedule_failed`), operacional (`runner_offline`) e um ícone genérico para qualquer tipo novo ainda não mapeado.
- [ ] A cor diz o nível que já existe: azul para info, amarelo para alerta, vermelho para crítico, com contraste legível nos dois temas.
- [ ] O nome acessível do ícone diz a origem e o nível (por exemplo, "Tarefa, alerta").

### Fora do corte

- Execuções na nuvem na fila: não esperam runner; seguem a ordem de liberação do board.
- Fila como painel lateral do contador de runners ou como seção da Configuração (opções b e c de P1).
- Arrastar para mudar a ordem de liberação dentro do limite de WIP de uma coluna (opção c de P2): mexe no orquestrador de cada board e não só no claim.
- Engrenagem e item "Configuração" fora de um board, apontando para o último board aberto (opção a de P3).
- Abrir em sobreposição a notificação de outro board, trocando o board da tela (opção a de P4).
- Fila em tempo real (listener no Firestore): o polling atual basta para um uso pessoal.
- Fila compartilhada entre pessoas: o runner só roda o que a própria pessoa disparou.
- Contar as tarefas que esperam runner em Meus boards.
- Abrir a capa em tamanho grande (lightbox).
- Origem como campo novo no modelo de notificação: a origem vem do `type`, no cliente.
- Configuração da conta fora do board (opção c de P3).

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | A posição de uma execução na fila da pessoa e a regra de ordem do claim (posição, e no empate a ordem de hoje); o schema da reordenação. |
| `packages/sdk` | Um recurso da fila: ler a fila da pessoa e gravar a nova ordem. |
| `apps/api` | Rota de leitura da fila e rota de reordenação, as duas com `requireSessionApi` e conferência de que cada execução é da pessoa; posição gravada na execução quando ela passa a esperar runner; `pickClaimable` ordenando pela posição. Nenhuma mudança no modelo de notificação. |
| `apps/app` | Tela da fila com arraste e teclado; contador de runners com link para a fila e para Configuração > Runners; seções novas na Configuração e redirecionamento de Minhas credenciais; engrenagem na barra e item no menu do usuário; notificação abrindo pelo modo escolhido; capa clicável; botão removido do cabeçalho do detalhe; "Mudanças" junto da "Atividade"; ícone de notificação por origem e nível. |
| `packages/design-system` | Troca de tema com transição em `mode-toggle` e no provider (hoje com `disableTransitionOnChange`). |
| `packages/internationalization` | Textos da fila (título, colunas, grupo de retidas, estado vazio, anúncios do teclado, erros), da engrenagem e do item do menu, do link do contador, dos rótulos acessíveis de origem × nível; sai `openFullPage`. |
| Infra/env | Nenhuma, se a ordem continuar calculada em memória depois da consulta por igualdade do claim, como hoje. Se o `/analyze` mover a ordem para a consulta (`orderBy`), entra um índice composto novo em `run`. |

## Riscos e trade-offs

- A spec junta oito itens porque o pedido chegou junto, no padrão de [`melhoras-gerais-em-ui-ux`](../../features/melhoras-gerais-em-ui-ux/spec.md). A fila sozinha já é esforço G. O `/analyze` pode fatiar em entregas (fila; configuração e navegação; ajustes do detalhe e da notificação; tema), cada uma testável sozinha.
- O prazo da etapa começa a contar quando a execução passa a esperar runner (`run.repository.ts:1149-1150`). Empurrar uma tarefa para o fim da fila aumenta a chance de ela expirar antes de algum runner pegá-la. O `/analyze` precisa decidir se o prazo passa a contar a partir do claim ou se a fila avisa quando o tempo está acabando.
- Duas abas reordenando ao mesmo tempo: a última gravação vence. A rota precisa recusar uma ordem baseada numa fila que já mudou (execução que saiu ou entrou), em vez de gravar posições para execuções que já não esperam.
- O claim roda a cada poll de cada runner. Ler a posição precisa caber na mesma transação e na mesma consulta de hoje, sem leitura extra por execução.
- Uma descoberta ou auditoria só aparece para um runner que declara esse tipo. A primeira da fila pode não ser a próxima pega por um runner que não sabe rodá-la; a fila precisa mostrar isso para a ordem não parecer quebrada.
- Tirar Minhas credenciais da barra muda um caminho conhecido. O redirecionamento dos endereços antigos e o link do contador de runners cobrem quem chega por eles.
- Fora de um board não há atalho para a Configuração nem para a seção Runners: a pessoa entra num board primeiro. Quem está na Fila ou em Meus boards e quer mexer num runner faz um clique a mais.
- A mesma notificação abre de dois jeitos conforme a tela: em sobreposição no board dela, em página inteira em qualquer outro lugar. O app decide comparando o board da notificação com o board aberto.
- A transição de tema captura a tela inteira. Em telas pesadas (kanban com muitos cards) a captura pode atrasar a troca; o `/test` mede.

## Sinais de pronto

- Com dois runners ocupados e cinco tarefas esperando em três boards, a fila mostra as cinco com nome, etapa, board, status e link. Arrastar a última para o topo faz ela ser a próxima pega quando uma vaga abre.
- Uma tarefa disparada depois aparece no fim da fila.
- Uma retentativa agendada para daqui a dez minutos aparece com "Nova tentativa em 10 min", fica na posição em que estava e não é pega antes da hora.
- Reordenar com uma execução de outra pessoa na lista, ou sem sessão, volta erro traduzido e a ordem não muda.
- Na barra de seções do board não há "Configuração" nem "Minhas credenciais". A engrenagem ao lado do sino abre a Configuração do board atual, que tem as seções Runners e Tarefas agendadas. Um link antigo para Minhas credenciais cai na seção certa da Configuração.
- Em Meus boards não há engrenagem nem item "Configuração" no menu do usuário, e o popover de runners mostra o link para a Fila, sem o link para a seção Runners.
- Dentro de um board, o link do popover de runners abre a Configuração daquele board na seção Runners.
- Com o modo Janela escolhido, clicar numa notificação de um card do board aberto abre a janela sobre o kanban, sem trocar de página.
- Com o modo Janela escolhido, clicar numa notificação de um card de outro board abre a página inteira do card.
- Clicar na capa de um card abre o card como o título abre.
- A janela e o painel de detalhe não têm "Abrir em página inteira".
- Na janela, "Mudanças" está logo acima de "Atividade", e recolher esconde as duas.
- Trocar o tema anima; com redução de movimento ligada no sistema, troca sem animação.
- Uma notificação `runner_offline` mostra o ícone operacional em amarelo; uma `stage_failed`, o ícone de tarefa em vermelho; uma `discovery_finished`, o ícone de descoberta em azul.

## Decisões tomadas sem você

- **Uma spec só, com a fila como item principal.** Os outros sete itens são ajustes de interface do mesmo pedido.
- **A fila é da pessoa e só do executor local**, com o mesmo escopo do claim: execuções que ela disparou, em todos os boards. Execuções na nuvem ficam de fora.
- **Reordenar muda só a ordem entre as tarefas que esperam runner.** Tarefa nova entra no fim. Retentativa com hora futura e limite do Claude continuam fora de alcance até a hora, sem perder a posição. Continuação presa a um runner só vai para aquele runner. A reordenação tem guard de sessão na API e confere que cada execução é da pessoa. A ordem chega às outras abas por polling, sem tempo real.
- **A capa abre o card como o título**, no mesmo modo de abertura, sem lightbox.
- **"Mudanças" fica acima de "Atividade" em todos os modos**, e o botão de recolher da janela esconde as duas.
- **A troca de tema usa a View Transition API**, respeita `prefers-reduced-motion` e troca na hora onde a API não existe.
- **A origem da notificação vem do `type`, no cliente**, e a cor vem do nível que já existe. O modelo de notificação não muda.
- **"Minhas credenciais" sai da barra do board**; Runners e Tarefas agendadas viram seções da Configuração, e a Configuração sai da barra de seções para virar engrenagem na barra superior e item no menu do usuário.
- **Leitura do pedido sobre a capa:** o card diz "hoje ele apenas abre se eu clicar na imagem". O código mostra o contrário (só o título abre), então a spec trata a frase como troca de palavras.

## Decisões de produto

Respondidas no card em 2026-12-17.

- **P1 — Onde fica a fila:** página própria "Fila", fora dos boards, aberta pelo contador de runners e pelo menu do celular. Descartadas: (b) painel lateral do contador de runners e (c) seção dentro de Configuração > Runners.
- **P2 — O que entra na fila:** as tarefas que esperam runner, arrastáveis, e num grupo separado e só leitura as retidas pelo limite de WIP da coluna. Descartadas: (b) só as que esperam runner e (c) todas, com o arraste mudando também a ordem de liberação dentro do board.
- **P3 — Engrenagem e item "Configuração" fora de um board:** só aparecem dentro de um board, e o mesmo vale para o link do contador de runners para a seção Runners. Descartadas: (a) levar à Configuração do último board aberto e (c) uma Configuração da conta para os Runners.
- **P4 — Notificação de outro board ou fora de board:** abre a página inteira, como hoje; só a notificação do board aberto abre em sobreposição. Descartada: (a) abrir o board da notificação com o detalhe já aberto no modo escolhido.

## Perguntas em aberto

Nenhuma.
