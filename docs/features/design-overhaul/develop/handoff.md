# Handoff do develop: refazer o visual e a experiência do board

Sem `analyze/plan.md`: a spec `specs/features/design-overhaul.md` é a referência de intenção. Tudo está no working
tree da branch `guilhermebittelbrunn/chore-claude-design-skills`, sem commit.

## Fases → arquivos

| Fase | Arquivos |
|------|----------|
| Skills | `.claude/skills/design-taste-frontend/` (sem `assets/photos`, `objects`, `icons`, `layout`, `scenes`, `moments`, `effects`, `backgrounds`, `diagrams`), `emil-design-eng/`, `review-animations/`, `improve-animations/`, `animation-vocabulary/`, `anti-ui-slop/`, `ui-design/`, `founder-brand/`, `web-design-guidelines/` (1.0.0 → 1.1.0, regras em `references/command.md`) |
| Fundação | `packages/design-system/styles/globals.css` (tokens claro/escuro, `--signal`, curvas e `shadow-float` no `@theme`, camada base, movimento reduzido; saem as regras `.ant-*`) |
| Design system | `button`, `badge` (variantes `neutral`/`info`/`success`/`warning`/`destructive`, props `dot` e `pulse`), `card`, `input`, `textarea`, `select`, `native-select`, `dialog`, `alert-dialog`, `sheet`, `popover`, `tooltip`, `dropdown-menu`, demais overlays (timing e deslocamento), `skeleton`, `empty`, `label`, `mode-toggle`, `radio-group-input`, `sonner`, `table` (reescrita), `action-menu` (reescrita), `github-icon` (novo), `index.tsx` (sem `AntdAppProvider`), `hooks/useAlert.ts` (sonner) |
| Bibliotecas | saem `antd`, `@ant-design/cssinjs`, `react-toastify`, `@radix-ui/react-icons` (design system) e `react-icons`, `react-toastify` (app); `pnpm-lock.yaml` |
| Casca do app | `apps/app/shared/components/ui/*` (inclui `BrandMark.tsx` novo), layouts, login, landing, 404, conta, `app/layout.tsx` (`theme-color`, sem `ToastContainer`) |
| Quadro | `BoardClient` e 18 componentes de `boards/(components)/` do quadro, `CardStateBadge`, `CycleStatusBadge`, `draftCardStatus.ts`, `app/styles.css` (tons `--spec-*`, sem `@layer antd`) |
| Detalhe do card | `CardDetailClient`, `CardDetailSkeleton.tsx` (novo), linha do tempo, perguntas, PR, artefatos, markdown da spec, rascunho |
| Telas de board | lista de boards, novo board, membros, credenciais/runner/tarefas agendadas, configuração, ciclos (lista, novo, detalhe) |
| Textos | `packages/internationalization/translations/...` (ver abaixo) |

## Textos alterados

- Novos: `components.table.empty`, `components.table.loading`, `navbar.skipToContent`, `landing.headline`,
  `signIn.promise`, `notFound.code`, `cardDetail.details`, `cardDetail.inColumn`, `cardDetail.artifacts.title`,
  `settings.sourceTitle`, `settings.stagesTitle`.
- Removido: `signIn.enterWithYourAccount` (a promessa ocupa o lugar).
- Alterados: confirmação de exclusão do `ActionsMenu` ("Sim"/"Não" viram "Excluir"/"Cancelar", descrição curta),
  `notFound.description`, `account.profile.save` ("Salvar perfil"), `drafts.card.read` ("Ler spec"),
  `stop.confirm` ("Parar execução"; o diálogo de parar ciclo lê `cycles.detail.stop.confirm`, que não mudou),
  `questions.submit` ("Enviar respostas"), `timeline.commentSubmit` ("Publicar comentário"),
  `cycles.detail.progress.reworkLoop` ("volta {loop}").

## Testes alterados

- Removidos: `packages/design-system/__tests__/antdLocale.test.tsx`, `antdTheme.test.tsx`.
- Reescritos: `actionMenu.test.tsx` (Radix: abre no pointerdown, confirma e cancela a exclusão), `themeContrast.test.ts`
  (sem o espelho de cores do antd; novos pares AA para `signal`, `success`, `warning` e `muted-foreground` sobre
  `card`/`popover`), `apps/app/__tests__/alertTheme.test.ts` (sonner), `stylesLayerOrder.test.ts` (sem a camada
  `antd`).
- Ajustados: `button.test.tsx` (classe do conteúdo), `boardColumnsMove` e `boardListView` (abrir menu por
  pointerdown; destino do arrasto por `data-drop-target`), `draftCardControls` ("Ler spec"), `pageShell` (altura
  comparada com o `Header`), `settingsSection` (título em `h2`).

## Decisões tomadas

- **`SettingsSection` ganhou `headingLevel`** (padrão 2). A conta passa 3, porque as seções ficam sob o `h2` da
  aba; nas outras telas o título da seção vem logo depois do `h1`.
- **`Container` sem painel cinza.** O conteúdo fica no fundo da página, alinhado ao título, para a tabela com
  borda não virar caixa dentro de caixa. Medidas: navbar 56 px, barra do breadcrumb 48 px, margem lateral
  16/24 px.
- **`theme-color` segue o esquema do sistema** (`media`), não o tema escolhido no app.
- **Sem tempo relativo na linha do tempo:** a página hidrata a partir do servidor e "há N min" divergiria.
- **Sem barra de filtros no quadro:** a referência visual mostra uma, o código não tem, e a spec
  `melhorar-a-organizacao-de-status` deixa filtro de fora.

## Verificação (instrumento de cada afirmação)

- `pnpm turbo run lint typecheck test`: 27/27 tarefas. Design system 122 testes, app 786 (100 arquivos).
- `pnpm check`: 958 arquivos, sem erro.
- Contraste AA dos tokens: `themeContrast.test.ts` mais um cálculo OKLCH → WCAG feito antes de gravar os valores.
- `pnpm --filter @repo/kanban-contract exec vitest run specFrontmatter`: a spec nova abre no parser do board.
- `test:emulator` não rodou (não houve mudança na API).
- **Validação visual não feita.** Ninguém subiu o app nem abriu browser nesta etapa; claro, escuro e 390 px
  ficam para o `/test`.

## Pendências para o `/test`

- Percorrer quadro, detalhe do card, rascunho, lista de boards, novo board, membros, credenciais, configuração,
  ciclos, conta, login e 404 em claro, escuro e 390 px.
- Arrastar card entre colunas (contorno tracejado no destino) e mover pelo menu (foco volta ao gatilho).
- Menu de ações: abrir, excluir com confirmação, cancelar.
- Toasts do sonner nos dois temas.
- Quadro no celular: colunas com rolagem lateral e snap, sem rolagem lateral da página.
- `prefers-reduced-motion`: popovers e diálogos sem deslocamento, só opacidade.
