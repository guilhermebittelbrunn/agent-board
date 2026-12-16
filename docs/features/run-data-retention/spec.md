---
id: run-data-retention
title: Prints de cards fora do fluxo expiram sozinhos
status: done
value: médio
effort: M
audience: confianca
phase: 3
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app]
depends_on: []
contends_on: [apps/api/vercel.json, packages/kanban-contract/src/boardConfig.ts]
feature: run-data-retention
updated: 2026-12-16
---

# Prints de cards fora do fluxo expiram sozinhos

> **Resumo**
> - **O quê:** os prints que o `/test` sobe para o Storage são apagados depois de um prazo contado a partir da saída do card do fluxo (concluído ou descartado). O padrão é 90 dias, configurável no `board.yml`.
> - **Por quê:** os prints se acumulam a cada etapa visual, podem mostrar dado de tela e caminho de máquina, e ninguém os abre depois do merge. O log de sessão já expira; os prints não.
> - **Status:** `done` · valor médio · esforço M · confianca
> - **Próximo passo:** entregue; arquivada na branch `feat/run-data-retention`

## Problema

Cada `/test` visual pode subir até 12 prints por etapa para o Storage, num caminho por board, card e evento. Nenhum deles é apagado: nem quando o card é concluído, nem quando é descartado. Num board com uso diário isso vira centenas de imagens que ninguém abre depois do merge e que continuam ocupando o bucket. Um print também pode mostrar dado que aparecia na tela testada. Hoje a única forma de limpar é apagar à mão no console do Firebase.

O pedido original incluía o log de sessão. Esse lado já está resolvido no código (ver abaixo), então a spec cobre só os prints.

## O que já existe no repo

- `packages/kanban-contract/src/sessionLog.ts:4` — `RUN_SESSION_RETENTION_DAYS = 30`; `runSessionExpiresAt` (linha 84) calcula a expiração a partir da criação.
- `apps/api/(shared)/repositories/run-session.repository.ts:90` — o documento de sessão nasce com `expiresAt`.
- `firestore.indexes.json` (`fieldOverrides`) — política TTL em `runSession.expiresAt`, além de `notification`, `webhookDelivery`, `boardActivity` e `cardEvent`.
- `packages/internationalization/translations/apps/app/pages/common/boards.ts:1365` — o detalhe do card já mostra "O registro desta execução expirou: ele fica guardado por 30 dias."
- `docs/PRE-PRODUCTION.md:231` — a pendência de ativar o TTL de `runSession` já está registrada.
- `packages/kanban-contract/src/artifactImage.ts:30` — `ARTIFACT_IMAGES_PER_STAGE = 12`.
- `apps/api/(shared)/lib/card-artifact-image.ts:24` — `artifactImagePath` monta o caminho `boards/<board>/cards/<card>/artifacts/<evento>.<ext>`. A capa do card (`coverImage`) e os eventos de print assinam URL a partir desse caminho.
- `apps/api/(shared)/lib/storage.ts:139` e `:158` — `deleteObjectQuietly` e `deleteObjectsByPrefix` já existem; hoje só os testes de emulador chamam o segundo.
- `apps/app/.../boards/(components)/ArtifactImageGallery.tsx:43` — print que falha ao carregar mostra "O link do print expirou. Recarregue a página." (`boards.ts:1517`). Com o objeto apagado, a mensagem mandaria recarregar uma página que nunca vai mostrar o print.
- `packages/kanban-contract/src/cardDiscard.ts:16` — o descarte guarda a data (`at`).
- `apps/api/vercel.json:10` — o único cron é o `cycle-schedules`.
- **Lacuna:** nenhum prazo para os prints no Storage, nenhum estado "print expirado" no evento ou na capa, e nenhuma chave de retenção no `board.yml`.

## Referências

- Firestore TTL: um campo de data por grupo de coleção vira a data de expiração; os documentos vencidos somem em geral em até 24 h, sem apagar subcoleções. [Firebase](https://firebase.google.com/docs/firestore/ttl), consultado em 2026-12-15. Serve de comparação: o Storage não tem equivalente por documento.
- Cloud Storage tem regra de ciclo de vida por idade do objeto, mas ela conta a partir do upload, não da saída do card do fluxo, e não avisa o Firestore. Por isso a limpeza precisa de rotina própria. [Google Cloud](https://cloud.google.com/storage/docs/lifecycle), consultado em 2026-12-15.

## Proposta — corte de MVP

- [ ] Uma rotina diária apaga do Storage os prints de cards concluídos ou descartados há mais que o prazo e marca cada evento de print como expirado. A capa do card que apontava para um print apagado deixa de existir.
- [ ] O detalhe do card mostra "print expirado" no lugar da imagem, sem quebrar a linha do tempo nem pedir para recarregar. A visão Lista mostra o card sem capa.
- [ ] O prazo vem do `board.yml` (chave de retenção, padrão 90 dias); `0` desliga a limpeza naquele board.
- [ ] Card ainda no fluxo não perde nenhum print, qualquer que seja a idade.

### Fora do corte

- Mudar o prazo do log de sessão: ele já expira em 30 dias pela criação, por TTL, e continua assim.
- Apagar eventos da linha do tempo e relatórios das etapas: são o histórico do card e ocupam pouco.
- Retenção para cards ainda no fluxo.
- Exportar os prints antes de expirar.
- Apagar anexos do pedido do card (`request.attachments`): seguem outro caminho e outra regra.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | chave de retenção no schema do `board.yml` (padrão 90, `0` desliga); estado "expirado" no artefato de print |
| `packages/sdk` | campo de expiração no DTO do evento de print |
| `apps/api` | rota de cron que varre os cards fora do fluxo, apaga os objetos e marca os eventos; a capa do card some junto; a assinatura de URL pula o print expirado |
| `apps/app` | estado "print expirado" na galeria e no item da linha do tempo; card sem capa na Lista |
| Infra/env | cron novo no `vercel.json`, protegido como o `cycle-schedules` |

## Riscos e trade-offs

- Card reaberto depois de expirado perde os prints antigos. É aceitável: o `/test` seguinte gera outros.
- A varredura percorre cards concluídos de todos os boards. Com o volume de uso próprio cabe num cron diário; se crescer, a rotina precisa processar em lotes e continuar no dia seguinte.
- Apagar o objeto e marcar o evento não são atômicos. Se a marcação falhar depois da exclusão, a próxima rodada precisa marcar de novo sem erro (operação idempotente).

## Sinais de pronto

- Num board com prazo curto de teste, um card concluído perde os prints depois do prazo; o detalhe mostra "print expirado" e a Lista mostra o card sem capa.
- Card ainda em andamento não perde nada.
- Board com prazo `0` não perde nada.

## Perguntas em aberto

Nenhuma. A proposta veio de uma descoberta aceita sem refinamento, e as decisões tomadas ao gravar a spec estão abaixo.

- O log de sessão saiu do corte porque já expira em 30 dias (TTL em `runSession.expiresAt`). Unificar os dois prazos fica para outra spec, se fizer falta.
- Prazo padrão dos prints: 90 dias, como na proposta. Cobre uma reabertura de PR e uma investigação de regressão.
- O prazo conta a partir da saída do card do fluxo, não do upload do print. Por isso a limpeza é uma rotina própria e não a regra de ciclo de vida do bucket.
