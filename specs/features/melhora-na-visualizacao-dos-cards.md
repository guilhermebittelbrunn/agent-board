---
id: melhora-na-visualizacao-dos-cards
title: Melhora na visualização dos cards
status: in-progress
value: médio
effort: M
audience: time
phase: 1
area: [apps/app, apps/api, packages/sdk, packages/internationalization]
depends_on: []
contends_on: ["apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCardItem.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardListView.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DetailModeSwitch.tsx"]
feature: melhora-na-visualizacao-dos-cards
updated: 2026-12-16
---

# Melhora na visualização dos cards

> **Resumo**
> - **O quê:** capa de imagem nos cards do Kanban (e não mais na Lista), botões de subir/descer entre os cards da mesma coluna, detalhe sempre em página no celular e correção do seletor de modo de abertura.
> - **Por quê:** a Lista serve para ver muitas tarefas juntas e a miniatura atrapalha; o Kanban é onde a imagem ajuda a reconhecer o card; navegar entre cards hoje exige voltar ao board; o seletor de modo não reflete a escolha na tela aberta.
> - **Status:** `in-progress` · valor médio · esforço M · time · feature `melhora-na-visualizacao-dos-cards`
> - **Próximo passo:** `/develop melhora-na-visualizacao-dos-cards`

## Problema

Quatro pontos do pedido, todos na visualização dos cards:

1. A miniatura do card aparece só na Lista, onde o objetivo é comparar várias tarefas de uma vez; com imagem, a linha fica mais difícil de ler. No Kanban, onde caberia uma capa, ela não existe.
2. Para ver o card vizinho na mesma coluna é preciso fechar o detalhe e abrir outro.
3. No celular, modal e painel lateral não cabem bem, e o seletor de modo ocupa espaço sem oferecer escolha útil.
4. Em modo página, trocar para modal no seletor não muda a tela aberta: só o próximo card abre no modo novo. Quem testa não vê a diferença entre os modos sem navegar mais uma vez.

## O que já existe no repo

- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardListView.tsx:241` — renderiza `CardCoverThumbnail` na Lista.
- `.../(components)/CardCoverThumbnail.tsx` — miniatura de 48×32, com tratamento de link quebrado.
- `apps/api/(shared)/repositories/card-event.repository.ts:339` — `coverImage` do card é gravado a cada upload, então guarda a imagem **mais recente**, não a primeira. `apps/api/(shared)/lib/card-artifact-image.ts:50` assina a URL.
- `.../(components)/BoardCardItem.tsx` — card do Kanban, sem imagem.
- `apps/app/shared/lib/detailOpenPreference.ts` — modo `page | modal | panel` em `localStorage`, lido por `useDetailOpenMode`.
- `.../(components)/DetailModeSwitch.tsx` — seletor; só grava o modo e chama `onChange` opcional.
- `.../(components)/DetailOverlay.tsx:115-124` — o overlay só abre quando `overlay` existe; a página de detalhe (`.../[slug]/CardDetailClient.tsx:702`) renderiza o seletor sem passar `onChange`, por isso a tela aberta não muda.
- `.../(components)/BoardDetailOverlayProvider.tsx` — `open`, `close` e histórico do overlay.
- `packages/design-system/hooks/useMobile.ts` — `useIsMobile`.
- **Lacuna:** não há capa no Kanban, regra de "primeira imagem elegível", navegação entre cards da coluna, regra de modo por tamanho de tela, nem reação da tela aberta à troca de modo.

## Proposta — corte de MVP

- [ ] **Lista sem imagem:** remover a miniatura da Lista.
- [ ] **Capa no Kanban:** cada card do Kanban mostra uma capa com altura fixa e igual para todos (proposta: proporção 16:9 limitada a cerca de 120 px), largura do card, `object-fit: cover`. Card sem imagem elegível não reserva espaço. Imagem que falha ao carregar some sem quebrar o card.
- [ ] **Qual imagem:** a primeira imagem elegível entre os artefatos do card, em ordem cronológica. Elegível = artefato do tipo imagem (PNG, JPEG, WebP) com URL de prévia disponível. A API passa a expor essa imagem em `coverImage`; a regra de seleção fica numa função pura, testável.
- [ ] **Navegação na coluna:** no detalhe do card, dois botões (seta para cima e seta para baixo) no topo levam ao card anterior e ao seguinte **da mesma coluna**, na ordem em que o Kanban a mostra. Desabilitados no primeiro e no último. Cards ocultos ou filtrados na coluna ficam de fora. Respeitam o modo atual (página, modal ou painel).
- [ ] **Celular:** o detalhe abre sempre em página, em tela cheia; o seletor de modo some; os botões de subir/descer aparecem também ali. A preferência salva no desktop não é alterada.
- [ ] **Correção do seletor:** trocar o modo com um detalhe aberto reabre o mesmo card no modo escolhido (página → modal ou painel, e o inverso), sem navegação extra, mantendo o histórico coerente com o que `BoardDetailOverlayProvider` já faz.
- [ ] Textos novos no dicionário (`aria-label` dos botões, alt da capa); sem texto solto.

### Fora do corte

- Escolher manualmente qual imagem é a capa do card.
- Navegar entre colunas ou na Lista com os mesmos botões.
- Atalhos de teclado para os botões.
- Capa em ciclos e descobertas.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum. |
| `packages/sdk` | Semântica de `CardDTO.coverImage` (primeira, não mais a mais recente); sem campo novo. |
| `apps/api` | Gravar `coverImage` só no primeiro upload elegível do card; cards já existentes mantêm a capa antiga ou passam por um preenchimento (ver perguntas). |
| `apps/app` | `BoardCardItem` com capa; `BoardListView` sem miniatura; botões de navegação no detalhe; `useIsMobile` decide página e esconde o seletor; `DetailModeSwitch` reabre o card no modo novo. |
| `packages/internationalization` | Chaves dos botões e da capa. |
| Infra/env | Nenhuma. |

## Riscos e trade-offs

- Trocar "mais recente" por "primeira" muda a capa de cards que já têm vários prints; o card pode passar a mostrar uma imagem mais antiga.
- A ordem da coluna precisa vir de uma única fonte (a mesma do Kanban), senão "próximo" e o que se vê na tela divergem quando o board atualiza durante a navegação.
- A página de detalhe abre fora do board; ela precisa dos cards da coluna carregados para navegar, o que pode custar uma consulta extra em reload direto.
- Reabrir o card ao trocar o modo mexe no histórico do navegador (`pushState` / `replaceState`); o botão Voltar não pode ficar preso.

## Sinais de pronto

- No Kanban, todos os cards com imagem mostram capa do mesmo tamanho; na Lista nenhum mostra.
- Com um card aberto em modo página, escolher modal abre o modal na mesma hora, sobre o board, e o inverso também.
- As setas percorrem os cards da coluna na ordem do Kanban e param nas pontas.
- Em tela estreita o detalhe abre em página e o seletor não aparece.
- `pnpm turbo run lint typecheck test` verde; `/test` percorre Kanban e Lista em tema claro, escuro e celular.

## Perguntas em aberto

- **Capa dos cards já existentes:** manter a que está gravada (mais recente) ou recalcular para a primeira? — **recomendação:** manter e aplicar a regra nova só a partir dos próximos uploads, sem migração.
- **Altura da capa:** 16:9 com teto de cerca de 120 px. — **recomendação:** aceitar; ajustar no `/test` com o `agent-browser`.
- **Navegação entre cards:** pelos botões do detalhe apenas, ou também no card do Kanban? — **recomendação:** só no detalhe, como o pedido descreve ("no canto superior dos cartões" aberto).
