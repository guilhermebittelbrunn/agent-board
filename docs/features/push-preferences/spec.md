---
id: push-preferences
title: Escolher o que chega no celular e em que horário
status: done
value: médio
effort: M
audience: time
phase: 3
area: [packages/sdk, packages/kanban-contract, apps/api, apps/app, packages/internationalization]
depends_on: []
contends_on: [packages/sdk/src/types/notification/notification.ts, "apps/api/(shared)/lib/push-notifications.ts", "apps/api/(shared)/lib/board-notifications.ts"]
feature: push-preferences
updated: 2026-12-24
---

# Escolher o que chega no celular e em que horário

> **Resumo**
> - **O quê:** nas preferências da conta, cada tipo de aviso tem uma chave para o app e outra para o push, e a pessoa define um horário de silêncio para o push.
> - **Por quê:** o push é fixo em três tipos, a qualquer hora. O fim do ciclo noturno não chega ao celular, e a falha da madrugada acorda.
> - **Status:** `done` · valor médio · esforço M · time
> - **Próximo passo:** nenhum; entregue na branch `feat/push-preferences`

## Problema

Com a agenda de ciclos, o board trabalha à noite. Se uma etapa falha às 3h, o celular toca. Para evitar isso
pelo board, a pessoa desliga o aviso de falha inteiro, inclusive no sino, ou remove o aparelho e perde todos os
outros. Já o aviso que interessa de manhã, "o ciclo terminou com 5 de 6", só aparece para quem abre o board. A
preferência de hoje é uma chave por tipo, que vale para o sino e para o push ao mesmo tempo.

## O que já existe no repo

- `packages/sdk/src/types/notification/push.ts:4`: lista fixa de três tipos com push (`waiting_input`,
  `stage_failed`, `pr_conflict`), dos 13 que existem.
- `apps/api/(shared)/lib/push-notifications.ts:58`: o envio compara o tipo com essa lista e não olha o horário.
- `packages/sdk/src/types/notification/notification.ts:94`: uma chave por tipo, mais `browser` para o aviso do
  navegador com o painel aberto. Na linha 121, chave nunca gravada vale o padrão.
- `apps/api/(shared)/lib/board-notifications.ts:144`: a API já resolve as preferências de cada pessoa antes de
  gravar o aviso, e só manda push do que gravou (`:168`).
- `apps/api/app/(routes)/account/route.ts:71`: salvar a conta junta as chaves enviadas com as gravadas, num nível só.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/AccountNotificationsForm.tsx:95`: a
  lista de chaves por tipo. `AccountPushDevices.tsx:44` esconde a seção de aparelhos quando o servidor não tem push.
- `packages/internationalization/translations/apps/app/shared/notifications.ts`: título e corpo dos 13 tipos já
  existem. Ciclo e descoberta têm um texto para falha, e a agenda de ciclos tem um para quando o dono perde o papel.
- `apps/app/shared/lib/notifications.ts:52` e `:165`: o sino escolhe esse texto e o link certo de cada tipo. O push
  tem uma versão menor (`push-notifications.ts:82`), que usa sempre o corpo normal e só conhece link de card e de board.
- `packages/kanban-contract/src/cycleSchedule.ts:41`: a agenda de ciclos já valida horário e fuso pelo nome, e
  `BoardCycleScheduleForm.tsx:175` preenche o fuso com o do navegador.
- [`web-push-notifications`](../web-push-notifications/spec.md): deixou os outros tipos para uma
  preferência futura.
- **Lacuna:** não dá para ter um aviso no app sem o push, nem o push de um tipo fora da lista, nem silêncio por
  horário.

## Referências

- [GitHub: configurar notificações](https://docs.github.com/en/subscriptions-and-notifications/get-started/configuring-notifications)
  (consultado em 2026-12-23, na descoberta que propôs esta spec; a página não foi relida na escrita da spec): o app
  de celular liga o push por evento, entre quatro tipos, e tem horário de trabalho personalizado.

## Proposta — corte de MVP

- [x] A tela de avisos da conta mostra duas chaves por tipo: "No app" e "No celular ou navegador" (push). A
  segunda só fica ativa com a primeira ligada. Desligar e religar a primeira não apaga a escolha da segunda.
- [x] Sem mexer em nada, os três tipos de hoje continuam com push, e o fim de ciclo passa a vir ligado. Isso vale
  também para quem já usa o board, menos para quem desligou esse aviso no app.
- [x] Todos os 13 tipos podem ter push. O push diz o mesmo que o sino diria, inclusive quando o ciclo ou a
  descoberta falha, e o toque abre o mesmo lugar: card, ciclo, descoberta ou configuração.
- [x] A pessoa liga um horário de silêncio e define início, fim e fuso, este preenchido com o do navegador. O
  silêncio vem desligado, e o intervalo pode virar a noite. Início igual ao fim é recusado.
- [x] Durante o silêncio, do minuto de início até o minuto antes do fim, o push não sai. O aviso continua no sino
  do app, como hoje, e o push não é enviado depois.
- [x] A preferência vale para todos os aparelhos inscritos da pessoa e todos os boards.
- [x] Sem aparelho inscrito, a coluna de push explica como ativar, em vez de mostrar chaves sem efeito. Quando o
  servidor não tem push configurado, a coluna e o horário de silêncio não aparecem.

### Fora do corte

- Preferência por board.
- Resumo de manhã com o que chegou durante o silêncio.
- Exceção para aviso urgente: quem quiser ser acordado não liga o silêncio.
- Dias da semana diferentes.
- O "Aviso do navegador", mostrado com o painel aberto numa aba: continua com a chave própria e não segue o
  silêncio.
- O canal do Discord: a `chat-webhook-notifications` (PR #113, aberta) tem escolha de tipos própria.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum tipo novo: preferência é da pessoa, não do domínio do board. A validação de fuso da agenda de ciclos precisa ficar acessível para reuso |
| `packages/sdk` | Preferência de push por tipo e horário de silêncio, com valores padrão; a lista fixa de três tipos vira padrão |
| `apps/api` | Validar e guardar a preferência; filtrar o push por tipo e horário; texto e link do push iguais aos do sino |
| `apps/app` | Segunda chave por tipo e campos de horário na conta |
| `packages/internationalization` | Rótulos das duas chaves, do silêncio e do estado sem aparelho; a descrição da seção de push, que hoje cita só três tipos |
| Infra/env | Nenhum |

## Riscos e trade-offs

- Uma pergunta que chega no silêncio espera até a pessoa abrir o board. Dentro de um ciclo isso é raro: a API
  recusa a ferramenta de perguntas, e o card só para à espera da pessoa quando a etapa não tem como seguir.
- Quem salvou a aba de notificações tem todas as chaves do app gravadas. Os padrões novos de push precisam chegar
  a essa conta sem religar o que ela desligou.
- Salvar só uma parte das preferências não pode apagar a outra, porque a junção de hoje cobre um nível só.
- Horário de verão e viagem: guardar o fuso pelo nome, e não pela diferença em horas.
- A PR #113 passa para o `@repo/sdk` a escolha de texto e link que o sino usa, a mesma que o push precisa, e mexe
  em `board-notifications.ts`. Se ela entrar antes, esta spec reaproveita; se não, as duas conflitam.
- "No celular ou navegador" e a seção "Aviso do navegador" ficam na mesma tela. O texto de cada uma precisa dizer
  qual funciona com o painel fechado.
- São 13 tipos com duas chaves cada, e a lista precisa caber em 390 px de largura.

## Sinais de pronto

- Com silêncio das 22h às 7h, uma falha às 3h aparece no sino e não toca o celular. Às 7h, uma falha nova toca.
- O fim de um ciclo fora do silêncio chega ao celular com o número de tarefas feitas, e o toque abre o ciclo. Se o
  ciclo parou por falha, o texto diz isso.
- Com "PR aberta" ligada no app e desligada no push, a PR aparece no sino e não toca o celular.

## Perguntas em aberto

Nenhuma. O push do fim de ciclo para quem já usa o board foi decidido pela recomendação da proposta: vem ligado,
menos para quem desligou esse aviso no app.
