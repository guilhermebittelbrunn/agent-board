---
id: ui-ux-polish
title: Pente fino de UI/UX e performance de renderização do board
status: done
value: alto
effort: G
audience: time
phase: 1
area: [apps/app, packages/design-system, packages/internationalization]
depends_on: []
contends_on: [packages/design-system/styles/globals.css, apps/app/package.json]
feature: ui-ux-polish
updated: 2026-12-03
---

# Pente fino de UI/UX e performance de renderização do board

> **Resumo**
> - **O quê:** um pente fino no app inteiro com as skills de design, de planejamento e a `vercel-react-best-practices`, a correção dos achados de UI/UX e de renderização, e a adoção do Zustand para o estado de interface compartilhado no cliente, sem trocar a direção visual entregue pela `design-overhaul`.
> - **Por quê:** a `design-overhaul` montou o sistema visual em 2026-11-29. Depois dela entraram seis features com tela nova (atividade, ciclos, descobertas, health check do runner, checks da PR, barra de pesquisa), cada uma desenhada sozinha. Ninguém olhou o app inteiro de uma vez desde então.
> - **Status:** `done` em 2026-12-03 · valor alto · esforço G · time. Corte entregue na branch `feat/ui-ux-polish`; a página de 404 responde HTTP 200, e o usuário aceitou (ver "Entrega").
> - **Próximo passo:** nenhum nesta spec. Os achados baixos, o R8 e os defeitos de foco vistos no `/test` viraram as tarefas diretas 12 a 18 do [`BACKLOG.md`](../../../specs/BACKLOG.md#tarefas-diretas) e o A42 a A48 do [`AUDIT.md`](../../../specs/reference/AUDIT.md#achados-e-pendências).

## Problema

O sistema visual existe (tokens, `--signal`, `Table` nativo, `ActionMenu`, `sonner`), mas as telas novas
foram feitas uma a uma, cada `/develop` olhando só a sua. O risco é o de sempre num app que cresce por
fatia: estados de vazio e erro que uma tela tem e a vizinha não, espaçamento que muda de tela para tela,
selos de status com variantes diferentes para o mesmo estado, foco de teclado sem anel em componente novo.
Quem passa o dia no board sente isso como atrito, e cada feature nova copia o padrão da tela mais próxima,
inclusive o defeito.

Escopo ampliado em 2026-12-02. O primeiro levantamento usou só as skills de design na passada de browser.
Agora o pente fino inclui as skills que não estavam atribuídas a nenhuma etapa (`ui-design`,
`improve-animations`, `vercel-react-best-practices` como auditoria) e a performance de renderização do
cliente. Hoje o estado de interface compartilhado vive em Context (`BoardSearchProvider`,
`DisplayTimeZoneProvider`): cada mudança de valor re-renderiza todos os consumidores, e no quadro, com
dezenas de cards, isso pesa a cada tecla digitada na busca.

## O que já existe no repo

- `docs/features/design-overhaul/spec.md` — a direção visual vigente e o que ela entregou; esta spec não a reabre.
- `packages/design-system/styles/globals.css` — tokens claro/escuro e o acento `--signal`.
- `packages/design-system/components/ui/` — 68 componentes compartilhados.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/` — quadro, card, atividade, ciclos, descobertas, credenciais, membros e configuração.
- `docs/design/screens/` e `docs/board/SCREENS.md` — o desenho de referência por tela (o canvas está desatualizado desde a `design-overhaul`).
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSearchProvider.tsx` e `apps/app/shared/providers/DisplayTimeZoneProvider.tsx` — estado de UI em Context; o repo não tem biblioteca de estado de cliente.
- `docs/features/ui-ux-polish/analyze/visual-baseline.md` — o primeiro levantamento: 25 achados (3 altos, 9 médios, 13 baixos).
- **Lacuna:** nenhum levantamento transversal das telas depois da `design-overhaul`, e nenhuma etapa do pipeline aciona hoje as skills de design.

## Referências

- Hallmark, escopo "app screens": `.claude/skills/hallmark/references/flow.md`.
- Impeccable, `critique` e `audit`: `.claude/skills/impeccable/reference/`.
- Vercel Web Interface Guidelines: `.claude/skills/web-design-guidelines/`.
- Direção visual: `docs/features/design-overhaul/spec.md`.

## Proposta — corte de MVP

- [x] Levantamento de todas as telas com sessão e da tela de entrada, em claro, escuro e celular, registrado em `docs/features/ui-ux-polish/analyze/` com achado, tela, `arquivo:linha` e severidade. Feito em `visual-baseline.md`.
- [x] Auditoria de código do `apps/app` e do `packages/design-system` com a `vercel-react-best-practices` (waterfall, bundle, RSC, re-render), a `improve-animations` (motion) e a `web-design-guidelines` (acessibilidade), somada ao levantamento visual.
- [x] Achados agrupados por padrão (estado vazio, erro, carregamento, foco, contraste, densidade, selo de status, copy, motion, re-render, bundle) em vez de tela a tela, para a correção cair no componente compartilhado quando der.
- [x] Zustand adotado para o estado de interface compartilhado no cliente: busca e filtros do quadro primeiro, depois o que a auditoria apontar (seleção, painéis, preferências de exibição). Dado do servidor continua no React Query. Cada store com seletores, para o componente só re-renderizar quando a fatia que ele lê muda.
- [x] A convenção nova (quando usar store, onde mora, como testar) registrada em `apps/app/CLAUDE.md` e no `review-checklist.md`.
- [x] Correção dos achados altos e médios de UI/UX, motion e renderização que cabem em componente compartilhado ou em ajuste local, sem tela nova e sem mudar fluxo.
- [x] Toda copy nova ou alterada passa pelo dicionário pt-br.
- [x] Os achados baixos e os que mudam fluxo ficam listados como próximas specs ou tarefas diretas.

### Fora do corte

- Trocar paleta, tipografia ou acento: a direção da `design-overhaul` continua valendo.
- Redesenhar o quadro ou criar tela nova.
- Mover dado do servidor para o Zustand: cache, revalidação e otimismo continuam no React Query.
- Atualizar o canvas de `docs/design/`.
- Landing pública: fica para uma spec própria se o levantamento achar algo que valha.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | nenhum |
| `packages/sdk` | nenhum |
| `apps/api` | nenhum |
| `apps/app` | ajustes locais nas telas com achado; dependência `zustand` e stores de UI |
| `packages/design-system` | estados e variantes dos componentes compartilhados |
| `packages/internationalization` | copy de vazio, erro e rótulos acessíveis |
| Infra/env | nenhum |

## Riscos e trade-offs

- Mudança em componente do design system atinge todas as telas. Cada ajuste compartilhado lista os consumidores no `review.md`.
- Skill de design puxa para "mais personalidade". Aqui a régua é o modo Operate do Impeccable e o escopo "app screens" do Hallmark: densidade, consistência e estados, não ornamento.
- Um levantamento amplo gera mais achado do que cabe numa fatia. O corte fecha nos altos e médios; o resto vira fila.

- Zustand mal usado vira um segundo cache do servidor. A regra é estado de interface no store, dado do servidor no React Query, e o `/review` cobra isso.
- Ganho de renderização sem número é afirmação. O `/test` mede com o React Profiler (ou contagem de render) antes e depois na busca do quadro.

## Sinais de pronto

- `docs/features/ui-ux-polish/analyze/plan.md` com o levantamento por padrão e a lista de correções da fatia.
- O `/test` percorre as telas tocadas em claro, escuro e celular e não encontra achado alto aberto.
- Digitar na busca do quadro re-renderiza só os componentes que dependem do termo, medido antes e depois.
- Nenhuma string de UI fora do dicionário no diff.

## Perguntas em aberto

- Incluir a landing pública no levantamento? — **recomendação:** só registrar, sem corrigir nesta fatia.

## Entrega

Fechada em 2026-12-03 pelo `/spec --sync ui-ux-polish`, na branch `feat/ui-ux-polish`, antes da PR. O plano dividiu
o trabalho em quatro fatias (Zustand e busca, levantamento visual, renderização e bundle, motion e acessibilidade), e
as quatro estão nesta branch. Os oito itens do corte estão no código ou nos artefatos:

- Levantamento visual com 25 achados em `docs/features/ui-ux-polish/analyze/visual-baseline.md`.
- Auditoria de código com `vercel-react-best-practices`, `improve-animations` e `web-design-guidelines` nas seções
  1.4 a 1.6 do `analyze/plan.md`, agrupada por padrão, e a fila no 1.7.
- `zustand` `^5.1.0` em `apps/app/package.json:37` e quatro stores em `boards/(stores)/`: `boardDragStore.ts:23`,
  `boardAnnouncerStore.ts:9`, `stageRunDialogStore.ts:38` e `boardSearchStore.tsx:15` (`createStore` num provider,
  porque recebe valor do servidor). Os cards do quadro usam `memo` (`BoardColumns.tsx:173`) e as colunas leem a
  store por seletor (`BoardColumn.tsx:98`).
- A convenção está em `apps/app/CLAUDE.md:28-34` e em três itens do `docs/review-checklist.md:117-122`.
- Altos e médios do levantamento corrigidos: V1 a V9 e V12 sumiram na passada do `/test`, e o V11 entrou em parte,
  como o plano previa. O foco do "Nova spec" volta a quem abriu o diálogo (`NewSpecDialogHost.tsx:28-29`,
  `NewSpecDialog.tsx:224`).
- Copy nova no dicionário: quatro arquivos de `packages/internationalization` no diff.
- Achados baixos e os que mudam fluxo listados no 1.7 do plano e na "Fila" do `review/review.md`.

O `/test` mediu a renderização antes e depois com o mesmo teste rodado em `origin/main`: no `dragstart`, os renders
de card caíram de 50 para 1; no `dragover` em três colunas, de 150 para 0; e a busca, que refazia os itens a cada
tecla (5 chamadas em cinco valores), passou a montá-los uma vez (0). O `react-day-picker` (49.758 B) saiu do chunk do
quadro. Dos 25 critérios de aceite, 24 passaram e um ficou 🔒 (trocar de board no meio do arraste, sem segundo board
no emulador). No reteste de 2026-12-03, a suíte do app passou com 1286 testes.

Desvios em relação ao que a spec e o plano diziam:

- As URLs de board, card, ciclo e descoberta inexistentes respondem HTTP 200 com `noindex`, não 404. A página certa
  aparece; o status vem do `loading.tsx` que começa o streaming antes do `notFound()`. O usuário aceitou o 200 e o
  critério foi ajustado.
- O R8 (`useMemo` no valor do `AuthProvider`) não entrou: o valor carrega o resultado de `useMutation`, que muda a
  cada render, e resolver exige mudar a forma do `useAuth`. O plano previa uma linha em `packages/auth`, que ficou
  intocado.
- O fade do card movido toca só no quadro, não na Lista.
- O `/test` achou um médio fora do levantamento: ciclo e descoberta inexistentes mostram o texto e a saída do 404 do
  board. O usuário deixou para a fila.

