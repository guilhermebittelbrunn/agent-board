# Plano: navegação na barra superior, colunas com cor, detalhe com histórico lateral e guia de uso

- **Spec:** `specs/features/melhorias-na-ui-1-melhorias.md` (problema, evidência e corte de MVP já decididos; este plano trata do como).
- **Branch:** `feat/melhorias-na-ui-1-melhorias` (criada pelo board).
- **Modo:** board, dentro de um ciclo. Nenhuma pergunta foi feita; as decisões estão em "Decisões tomadas sem você".
- **Esforço:** G. Sete frentes numa PR, em fatias commitáveis (ordem no fim da Etapa 2).

## Etapa 1 — Análise

### 1. Contexto e objetivo

O board gasta três faixas antes da primeira coluna (barra global, `Header` com `BoardSectionNav`, `BoardSummaryLine`), a altura das colunas desconta um valor fixo da janela (`BoardColumn.tsx:16`, `calc(100dvh-18rem)`), o celular empilha controles em três linhas e o detalhe da tarefa espalha a informação mais consultada. A entrega junta sete frentes:

1. **Board:** seções na barra global, breadcrumb no lugar da linha de resumo, colunas até o rodapé da janela, menu flutuante no celular.
2. **Nova tarefa:** arrastar e soltar em qualquer ponto do diálogo, sem os avisos, botão "Criar".
3. **Detalhe:** sem dica no foco inicial, modal mais largo com histórico lateral recolhível, "Detalhes" primeiro, tentativa e Parar no canto superior direito, pedido em markdown.
4. **Cor por status:** paleta fixa, cor padrão por posição, escolha na Configuração, aplicada no kanban, na Lista, no detalhe e na busca.
5. **Membros e Atividade** dentro da Configuração.
6. **Configuração** mais compacta.
7. **Ajuda:** página própria com perguntas e respostas, aberta pelo menu do usuário.

### 2. Fora do corte (da spec, sem re-litigar)

- Cor livre (hex ou seletor) e cor por pessoa; cor declarada no `board.yml`.
- Histórico recolhível no modo painel e na página inteira (só no modal).
- Busca dentro do guia; guia gerado de `docs/board/`.
- Mudança nas rotas e guards de membros e atividade. A única mudança em `apps/api` é a da cor.

### 3. Apps impactados e autorização

| Camada | O que muda |
|--------|------------|
| `packages/kanban-contract` | Paleta `COLUMN_COLORS`, cor padrão por posição, schema do mapa de cores por coluna, variante `color` em `StageSettingChange` e `diffColumnColors`. |
| `packages/sdk` | `BoardDTO.columnColors` e `UpdateBoardStageSettingsRequest.colors?`. |
| `apps/api` | `PATCH /boards/[id]/stage-settings` aceita `colors`, valida pelo contrato (inclui `drafts`, `tasks`, `done`), grava no documento do board e registra a troca na Atividade. Guard igual: `requireBoardApi("configure")` (`stage-settings/route.ts:13`). |
| `packages/design-system` | Tokens `--lane-<cor>` e `--lane-<cor>-foreground` com par claro e escuro em `styles/globals.css`. |
| `apps/app` | Navbar, menu do celular, sete páginas do board, colunas, diálogo de nova tarefa, detalhe, Configuração, Credenciais, página Ajuda. |
| `packages/internationalization` | Chaves novas e removidas (seção 7). |
| `apps/e2e` | Conferir seletores; `boardFlow.spec.ts:201` usa `/members`, que passa a redirecionar. |

Autorização: quem edita cor é quem passa em `configure` no papel efetivo, como limite e aprovação. Ler a cor é ler o board (`BoardDTO` já vai para qualquer membro). Membros e Atividade continuam com os guards atuais; a UI da Atividade dentro da Configuração aparece só com `canManageMembers` (o mesmo critério de `activityLinkFor.ts:9`), e a API continua recusando os demais.

### 4. Dados (Firestore)

Documento do board (coleção dos boards, `board.repository.ts`), campo novo:

| Campo | Tipo | Default | Observação |
|-------|------|---------|------------|
| `columnColors` | `Record<string, ColumnColor>` | ausente (`{}`) | Chave é o id da coluna do contrato: `drafts`, `tasks`, `done` ou `stage:<key>` (`boardLanes.ts:30`, `stageColumnId`). Valor é um nome da paleta. |

Por que chave por id de coluna e não por `stageKey`: o regex de chave de etapa (`boardConfig.ts:4`, `/^[a-z][a-z0-9-]*$/`) aceita `done` e `tasks`, então guardar as raias fixas no mesmo mapa de `stageSettings` colidiria com uma etapa de mesmo nome. O id `stage:<key>` já existe e não colide.

Ausência de cor numa coluna significa "cor padrão pela posição". O mapper descarta, na leitura, chave que não é mais coluna do `board.yml` atual e valor fora da paleta, como `toStageSettings` faz hoje (`board.mapper.ts:161`). Sem consulta nova, sem índice, sem migração. Documento antigo lê `{}`.

### 5. Contrato `@repo/sdk`

- `BoardColumnColorsDTO = Partial<Record<string, ColumnColor>>` (o tipo `ColumnColor` vem de `@repo/kanban-contract`).
- `BoardDTO.columnColors: BoardColumnColorsDTO` (`packages/sdk/src/types/board/board.ts:41`, ao lado de `stageSettings`).
- `UpdateBoardStageSettingsRequest = { stages: BoardStageSettingsDTO; colors?: BoardColumnColorsDTO }` (`run.ts:51`). `colors` ausente mantém o que está gravado; presente substitui o mapa inteiro.
- A action `board.updateStageSettings` (`actions/board/action.ts:82`) não muda de assinatura.
- Quem quebra: fixtures de `BoardDTO` nos testes do app e da API precisam de `columnColors: {}`.

### 6. API

- Rota: `PATCH /boards/[id]/stage-settings`, guard `requireBoardApi("configure")`, sem mudança.
- Schema (`apps/api/(shared)/validation/run.schema.ts:23`): `colors: columnColorsSchema.optional()`, com o schema importado do contrato (regra de ouro 12).
- Validação de chave: além das etapas (linha 22 da rota), toda chave de `colors` precisa estar em `boardColumns(ctx.board.config).map((c) => c.id)`; senão `400 VALIDATION_FAILED`.
- Persistência: `boardRepository.updateStageSettings` passa a receber também `columnColors` (quando `colors` veio) e grava os dois no mesmo `update`.
- Atividade: `changes = [...diffStageSettings(...), ...diffColumnColors(before, after)]`, registrado como `stage_settings` (mesmo `kind`, sem `kind` novo).
- Erros novos: nenhum. `VALIDATION_FAILED` e `BOARD_NOT_FOUND` já têm entrada em `apiErrors`.

### 7. i18n (pt-br)

Em `packages/internationalization/translations/apps/app/pages/common/boards.ts`, salvo indicação:

- **Novas:**
  - `board.columnColors.names.{slate,blue,violet,teal,green,amber,orange,rose}` — "Ardósia", "Azul", "Violeta", "Petróleo", "Verde", "Âmbar", "Laranja", "Rosa".
  - `settings.columnColors.{title,help,label,laneRow}` — título e ajuda da escolha de cor na seção Etapas; `label` "Cor de {column}".
  - `settings.menu.{members,activity}` — "Membros", "Atividade".
  - `activity.fields.color` — "Cor de {column}: {before} → {after}" e `activity.fields.colorDefault` — "automática".
  - `board.syncedTooltip` — reaproveita o texto de `boardCopy.syncedAt` / `neverSynced` (já existem, só passam a ser usados no tooltip).
  - `board.viewToggleLabel`, `board.syncLabel` (nome acessível dos ícones no celular), se as chaves atuais não servirem de `aria-label`.
  - `drafts.newSpec.dropHint` — "Solte para anexar".
  - `detailMode.history.{collapse,expand}` — "Recolher histórico", "Mostrar histórico".
  - `nav.mobileMenu.{open,close,sections,you}` — botão flutuante e títulos do menu lateral.
  - `apps/app/shared/profileDropdown.help` — "Ajuda".
  - Arquivo novo `translations/apps/app/pages/common/help.ts` (registrado no `index.ts` ao lado de `boards`, `account`): `title`, `subtitle` e `faq[]` com `{ id, question, answer }` para: colunas, como a tarefa anda, quando o agente pergunta, runner, ciclo, descoberta, por que uma etapa não começou, quem pode fazer o quê, como as execuções rodam (texto atual de `credentials.howItRuns`) e onde ficam as credenciais (texto atual de `credentials.secrets`).
  - `routes.platform.help` — "Ajuda" (título da aba).
- **Alterada:** `drafts.newSpec.submit` passa de "Começar a tarefa" (linha 413) para "Criar"; `submitting` para "Criando…".
- **Removidas:** `drafts.newSpec.steps`, `runsOn`, `runsOnFake` (linhas 402-407); `credentials.menu.execution`, `credentials.howItRuns`, `credentials.secrets` (depois de copiados para `help`); `nav.members`, `nav.activity` se não houver outro uso; `board.summaryRuns` se `BoardSummaryLine` for apagado e não houver outro uso.

Use a skill `/i18n-sync` para conferir órfãs e faltantes.

### 8. Segurança

- A cor é validada no servidor contra a paleta do contrato; o cliente não consegue gravar classe CSS arbitrária, porque o app traduz o nome em classe por um mapa fechado.
- Nenhuma rota nova, nenhum segredo, nenhuma mudança em `firestore.rules`.
- Redirect de `/members` e `/activity` não abre nada novo: a Configuração já abre para qualquer membro, e a seção Atividade depende de `canManageMembers` na UI e do guard atual na API.

### 9. Testes (do mais barato que prova o comportamento)

| Nível | Arquivo | O que prova |
|-------|---------|-------------|
| Unitário (contrato) | `packages/kanban-contract/__tests__/columnColors.test.ts` | `defaultColumnColor` cicla a paleta pela posição; `resolveColumnColors` usa a gravada e cai no padrão; schema recusa nome fora da paleta e chave `stage:` inválida; `diffColumnColors` gera `before: null` para "automática" e ignora coluna sem mudança. |
| Unitário (contrato) | `packages/kanban-contract/__tests__/boardActivity.test.ts` (existente, estender) | `boardActivityDetailSchema` aceita a variante `field: "color"` com `columnId`. |
| Mapper (API) | `apps/api/__tests__/boardMapper.test.ts` (ou onde `toStageSettings` é testado) | `toColumnColors` descarta coluna que saiu do `board.yml` e valor fora da paleta. |
| Rota (API, `vi.mock` de repositório e guard) | `apps/api/__tests__/stageSettingsRoute.test.ts` | `colors` com chave desconhecida → 400 `VALIDATION_FAILED`; `colors` para `drafts` e `stage:<key>` grava e chama `recordBoardActivity` com a mudança `color`; sem `colors` mantém o mapa gravado. |
| Função pura (app) | `apps/app/__tests__/boardActivityText.test.ts` ou `boardActivityItem.test.tsx` (existente) | A linha da Atividade para cor mostra o nome da coluna (inclusive Rascunhos) e "automática" para `null`. |
| Componente (app) | `apps/app/__tests__/boardSectionNav.test.tsx` (existente, reescrever) | Seção ativa vem do `pathname`; Membros e Atividade não estão mais na lista. |
| Componente (app) | `apps/app/__tests__/boardSettingsClient.test.tsx` (existente, estender) | Itens Membros e Atividade no menu; Atividade some para papel sem `canManageMembers`; selects de cor desabilitados para quem não configura. |
| Componente (app) | `apps/app/__tests__/newSpecDialog.test.tsx` (novo ou existente) | `fireEvent.drop` com um PDF no conteúdo do diálogo adiciona à lista; tipo recusado mostra o mesmo erro do botão; textos de etapas e runner não aparecem; botão "Criar". |
| Hook (app) | `apps/app/__tests__/detailHistoryPreference.test.ts` | Preferência de histórico recolhido lida e gravada no `localStorage`, com fallback quando o storage está bloqueado. |
| Componente (app) | `apps/app/__tests__/detailOverlay.test.tsx` | Ao abrir o modal, nenhum `role="tooltip"` no DOM e o foco não está num item do `ToggleGroup`. |
| Componente (app) | `apps/app/__tests__/boardCredentialsClient.test.tsx` (se existir) | Sem o item "Como as execuções rodam". |
| E2E (existente) | `apps/e2e/tests/boardFlow.spec.ts` | Continua passando com `/members` redirecionando para `settings?section=members`. Ajustar só se o formulário de convite mudar de nome acessível. |

Nenhum teste novo exige emulador: a mudança de dados é um campo num documento já testado contra o emulador.

### 10. O que o `/test` percorre

`agent-browser`, temas claro e escuro, larguras 390 px, 1280 px e 2560×1440. Estados produzidos com o seed (`pnpm emulators` + `pnpm seed`).

1. **Board, desktop 2560×1440:** uma barra só no topo com as seções no centro; breadcrumb "Boards › <board>" acima da busca; colunas até o rodapé, sem faixa vazia; sem barra horizontal quando as colunas cabem; colunas com teto de largura num board de poucas etapas.
2. **Board, 1280 px com muitas etapas:** barra horizontal colada no rodapé da área do board.
3. **Celular 390 px:** barra com a marca só; botão flutuante no canto superior direito com margem; menu lateral com seções e itens do usuário; ponto de notificação no botão quando há não lida; busca, visualização e sincronizar numa linha só, com ícones.
4. **Tooltip do Sincronizar:** mostra o horário da última sincronização.
5. **Nova tarefa:** arrastar um PDF para o meio do diálogo anexa; destaque enquanto o arquivo está em cima; sem texto de etapas ou runner; botão "Criar".
6. **Detalhe em modal:** nenhuma dica ao abrir; modal largo; histórico à direita; recolher, fechar, abrir outra tarefa e continuar recolhido; "Detalhes" primeiro com "O que acontece agora"; tentativa e Parar no canto superior direito (card com execução ativa); aba "Pedido" com título e lista formatados.
7. **Detalhe no celular:** sem seletor de modo e sem tela cheia.
8. **Cor:** board recém-semeado já colorido; dono troca a cor de Rascunhos e de uma etapa; o kanban, a Lista, o detalhe e a busca mostram a nova cor nos dois temas; a Atividade registra a troca; papel `viewer` vê os selects desabilitados.
9. **Configuração:** Membros e Atividade no menu lateral; `/boards/<id>/members` e `/activity` abrem a seção certa; papel sem gestão não vê Atividade; layout compacto com menu fixo ao rolar.
10. **Ajuda:** item no menu do usuário abre `/help` dentro e fora de um board; as perguntas do item 7 da spec estão lá; Credenciais sem "Como as execuções rodam".

### 11. Critérios de aceite (por frente)

**Board**
- [ ] Nas páginas do board, no desktop, existe uma única barra no topo, com as seções (Board, Ciclos, Descobertas, Configuração, Credenciais) centralizadas e a seção atual marcada com `aria-current="page"`.
- [ ] Fora de um board (lista, novo board, conta, ajuda), a barra não mostra seções.
- [ ] O breadcrumb "Boards › <nome do board>" (mais a página atual quando não é o kanban) aparece onde ficava a linha de resumo, só a partir de `md`.
- [ ] O tooltip do botão Sincronizar mostra "Backlog sincronizado em <data>" ou "nunca sincronizado".
- [ ] A 2560×1440, a borda inferior das colunas fica a até 16 px do rodapé da janela, e não há rolagem horizontal quando a soma das larguras cabe.
- [ ] Nenhuma coluna passa de 24rem de largura.
- [ ] A 390 px, a barra mostra só a marca; o botão flutuante abre um menu com as seções (num board) e runners, notificações, tema e perfil; fora de um board, só os itens do usuário.
- [ ] O botão flutuante mostra um indicador quando há notificação não lida.
- [ ] A 390 px, visualização, sincronizar e nova tarefa mostram só o ícone, com nome acessível, na mesma linha da busca.

**Nova tarefa**
- [ ] Soltar um arquivo válido em qualquer ponto do diálogo o anexa; inválido mostra o mesmo erro do botão.
- [ ] Há destaque visual enquanto um arquivo é arrastado sobre o diálogo.
- [ ] O diálogo não mostra as etapas do agente nem o runner; o botão diz "Criar".

**Detalhe**
- [ ] Ao abrir o detalhe em modal ou painel, nenhuma dica aparece até ponteiro ou Tab chegarem ao seletor.
- [ ] A menos de `md`, seletor de modo e "abrir em página inteira" não aparecem.
- [ ] No modal, o histórico fica numa coluna à direita com botão de recolher na borda; a escolha persiste entre aberturas e recargas.
- [ ] "Detalhes" é o primeiro bloco e contém "O que acontece agora".
- [ ] "Tentativa N de M" e Parar ficam numa linha no canto superior direito.
- [ ] A aba "Pedido" renderiza markdown com `SpecMarkdown`.

**Cor**
- [ ] Toda coluna (inclusive Rascunhos, Tarefas e Concluído) tem fundo colorido no título, com contraste de texto ≥ 4.5:1 nos dois temas.
- [ ] Sem escolha gravada, a cor vem da posição na paleta.
- [ ] Quem tem `configure` escolhe a cor na seção Etapas; os demais veem os selects desabilitados.
- [ ] A troca aparece na Atividade com o nome da coluna.
- [ ] A cor marca o nome do status na Lista, no detalhe e na busca.
- [ ] A API recusa cor fora da paleta ou coluna inexistente com `400 VALIDATION_FAILED`.

**Configuração, Membros e Atividade**
- [ ] O menu lateral da Configuração tem Membros e, para quem pode, Atividade.
- [ ] `/boards/<id>/members` e `/boards/<id>/activity` redirecionam para `settings?section=members|activity`.
- [ ] O menu lateral fica fixo ao rolar e o conteúdo tem largura de leitura.

**Ajuda**
- [ ] O menu do usuário tem "Ajuda", que abre `/help` dentro e fora de um board.
- [ ] A página responde às perguntas listadas no item 7 da spec.
- [ ] "Minhas credenciais" não tem mais o item "Como as execuções rodam".

## Etapa 2 — Blueprint técnico

Raiz do app abreviada: `B = apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`.

### A. `packages/kanban-contract`

Arquivo novo `src/columnColors.ts`, exportado em `src/index.ts`:

```ts
import { z } from "zod";
import { type BoardColumn, boardColumns } from "./boardLanes";
import type { BoardConfig } from "./boardConfig";

export const COLUMN_COLORS = [
    "slate", "blue", "violet", "teal", "green", "amber", "orange", "rose",
] as const;
export type ColumnColor = (typeof COLUMN_COLORS)[number];
export type BoardColumnId = BoardColumn["id"];

const COLUMN_ID = /^(drafts|tasks|done|stage:[a-z][a-z0-9-]*)$/;
const MAX_COLUMNS = 53;

export const columnColorSchema = z.enum(COLUMN_COLORS);
export const columnColorsSchema = z
    .record(z.string().regex(COLUMN_ID), columnColorSchema)
    .refine((colors) => Object.keys(colors).length <= MAX_COLUMNS);

export type BoardColumnColors = Partial<Record<string, ColumnColor>>;

export function defaultColumnColor(position: number): ColumnColor {
    return COLUMN_COLORS[position % COLUMN_COLORS.length];
}

export function resolveColumnColors(
    config: BoardConfig,
    stored: BoardColumnColors
): Record<BoardColumnId, ColumnColor> { /* boardColumns(config) na ordem, stored[id] ?? defaultColumnColor(index) */ }

export function diffColumnColors(
    before: BoardColumnColors,
    after: BoardColumnColors
): ColumnColorChange[] { /* união das chaves; before/after = valor ?? null */ }
```

`MAX_COLUMNS` = 50 etapas (`MAX_STAGES`, `run.schema.ts:17`) mais as 3 raias.

`src/boardActivity.ts`:

```diff
 export type StageSettingChange =
     | { stageKey: string; field: "wipLimit"; before: number | null; after: number | null }
-    | { stageKey: string; field: "approvalGate"; before: boolean; after: boolean };
+    | { stageKey: string; field: "approvalGate"; before: boolean; after: boolean }
+    | { columnId: string; field: "color"; before: ColumnColor | null; after: ColumnColor | null };
```

E a variante correspondente em `stageSettingChangeSchema` (linha 91): `z.object({ columnId: text, field: z.literal("color"), before: columnColorSchema.nullable(), after: columnColorSchema.nullable() }).strict()`. `ColumnColorChange` é um alias da variante `color`. Atividade gravada antes continua válida, porque só se acrescenta uma variante.

### B. `packages/sdk`

```diff
 // src/types/board/run.ts
+import type { BoardColumnColors } from "@repo/kanban-contract";
+export type BoardColumnColorsDTO = BoardColumnColors;
-export type UpdateBoardStageSettingsRequest = { stages: BoardStageSettingsDTO };
+export type UpdateBoardStageSettingsRequest = {
+    stages: BoardStageSettingsDTO;
+    colors?: BoardColumnColorsDTO;
+};

 // src/types/board/board.ts (BoardDTO)
     stageSettings: BoardStageSettingsDTO;
+    columnColors: BoardColumnColorsDTO;
```

O SDK já depende de `@repo/kanban-contract` (`packages/sdk/package.json:8`; `types/board/card.ts` e `member.ts` importam de lá), então o tipo vem do contrato sem redefinição.

### C. `apps/api`

- `(shared)/validation/run.schema.ts`: `stageSettingsSchema` ganha `colors: columnColorsSchema.optional()`.
- `(shared)/mappers/board.mapper.ts`: `toColumnColors(value: unknown, config: BoardConfig | undefined): BoardColumnColorsDTO`, que mantém só ids de `boardColumns(config)` e valores que passam em `columnColorSchema`. Usado em `toBoard...` (linha 239, ao lado de `stageSettings`) e no `select` de campos (linha 33).
- `(shared)/repositories/board.repository.ts:183`: `updateStageSettings(id, stageSettings, columnColors?)` grava `columnColors` só quando vier.
- `app/(routes)/boards/[id]/stage-settings/route.ts`:

```diff
     const known = new Set(ctx.board.config.stages.map((stage) => stage.key));
-    if (Object.keys(parsed.value.stages).some((key) => !known.has(key))) {
+    const columnIds = new Set(boardColumns(ctx.board.config).map((c) => c.id));
+    const colors = parsed.value.colors;
+    if (
+        Object.keys(parsed.value.stages).some((key) => !known.has(key)) ||
+        (colors && Object.keys(colors).some((id) => !columnIds.has(id)))
+    ) {
         return Response.json({ error: { code: "VALIDATION_FAILED" } }, { status: 400 });
     }
     ...
-    const updated = await boardRepository.updateStageSettings(ctx.board.id, stageSettings);
+    const updated = await boardRepository.updateStageSettings(ctx.board.id, stageSettings, colors);
     ...
-    const changes = diffStageSettings(ctx.board.stageSettings, stageSettings);
+    const changes = [
+        ...diffStageSettings(ctx.board.stageSettings, stageSettings),
+        ...(colors ? diffColumnColors(ctx.board.columnColors, colors) : []),
+    ];
```

Payload de exemplo:

```json
PATCH /boards/b1/stage-settings
{ "stages": { "develop": { "wipLimit": 2, "approvalGate": false } },
  "colors": { "drafts": "amber", "stage:develop": "violet" } }

200 { "data": { "...": "...", "columnColors": { "drafts": "amber", "stage:develop": "violet" } } }
400 { "error": { "code": "VALIDATION_FAILED" } }   // "colors": { "stage:nope": "blue" } ou { "drafts": "red" }
```

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `VALIDATION_FAILED` | 400 | Corpo inválido, cor fora da paleta, coluna inexistente |
| `BOARD_NOT_FOUND` | 404 | Board some entre o guard e o update |
| (guard) | 401/403 | Sem sessão, ou papel efetivo sem `configure` |

### D. `packages/design-system`

`styles/globals.css`: para cada cor da paleta, `--lane-<cor>` (fundo, croma baixo) e `--lane-<cor>-foreground` (texto) em `:root` e `.dark`, registrados no `@theme` como `--color-lane-<cor>` e `--color-lane-<cor>-foreground`. Os valores ficam em OKLCH, no mesmo estilo dos tokens atuais (linha 29), com croma baixo no fundo para não competir com `--signal`, que continua o único acento (comentário da linha 10). Alvo de contraste: ≥ 4.5:1 entre `foreground` e fundo, nos dois temas. Nada muda em outros tokens.

### E. `apps/app`

#### E1. Barra superior ciente do board

- **Mover** `B/(components)/BoardSectionNav.tsx` para `apps/app/shared/components/ui/BoardSectionNav.tsx`. Recebe só `boardId`; a seção ativa sai de `usePathname()` por uma função pura `boardSectionOf(pathname)` (`/settings` → `settings`, `/cycles…` → `cycles`, `/discoveries…` → `discoveries`, `/credentials` → `credentials`, resto → `board`). `SECTIONS` passa a ser `["board","cycles","discoveries","settings","credentials"]`. Sai a dependência de `board.access` e de `activityLinkFor`.
- **`Navbar.tsx`**: `const params = useParams<{ id?: string }>()`; com `params.id`, renderiza `<BoardSectionNav boardId={params.id} />` no centro (grid `grid-cols-[auto_1fr_auto]`, nav `justify-self-center`, `hidden md:flex`). O cluster da direita vira `hidden md:flex`. `useParams` funciona aqui porque `Navbar` é client e fica dentro de `[locale]`; em `/boards/new` não há `id`.
- **Menu do celular**: componente novo `apps/app/shared/components/ui/MobileNavMenu.tsx`. Botão `fixed top-3 right-3 z-50 md:hidden`, `size="icon"`, `MenuIcon`, `aria-label` de `nav.mobileMenu.open`, com ponto `bg-signal` quando `useUnreadNotificationsCount().count > 0`. Abre `Sheet side="right"` com: lista vertical de seções (quando há `boardId`) e uma linha com `RunnersStatus`, `NotificationsBell`, `ModeToggle`, `ProfileDropdown`.
- **Notificações do navegador**: `useBrowserNotifications` hoje roda dentro de `NotificationsBell` (`NotificationsBell.tsx:33`). Com o cluster `hidden md:flex` (montado, só oculto) o hook continua vivo no celular, e o sino dentro do `Sheet` montaria um segundo hook. Extrair a chamada para `apps/app/shared/components/notifications/BrowserNotificationsBridge.tsx`, montado uma vez no `Navbar`, e tirar de `NotificationsBell`.

#### E2. Fim da segunda faixa nas sete páginas

Nas sete páginas (`BoardClient.tsx:436`, `BoardCyclesClient.tsx:121`, `BoardDiscoveriesClient.tsx:60`, `DiscoveryDetailClient.tsx:146`, `BoardSettingsClient.tsx:160`, `BoardMembersClient.tsx:84`, `BoardCredentialsClient.tsx:102`), remover o `<Header … center={<BoardSectionNav …/>} />`.

Componente novo `B/(components)/BoardBreadcrumb.tsx`: usa os primitivos de `breadcrumb` do design system (os mesmos de `Header.tsx`), `hidden md:flex`, com `Boards › <board.name>` e, quando a página não é o kanban, `› <página>`. Aceita `side?: ReactNode` à direita para manter a `BoardSearchTrigger compact` nas páginas que a tinham no `sideElement` (a busca fica visível no celular; só o breadcrumb some). Entra como primeiro filho do `header` do `Container` de cada página. O `h1` `sr-only` de `BoardPageHeader` (`BoardClient.tsx:227`) continua.

Para `BoardClient`:

```diff
 function BoardPageHeader({ board, actions, boardsDictionary }) {
     return (
-        <div className="grid items-center gap-3 2xl:grid-cols-[...]">
-            <div className="min-w-0 text-muted-foreground text-sm">
-                {board ? <BoardSummaryLine … /> : null}
-            </div>
+        <div className="flex flex-col gap-3">
+            {board ? <BoardBreadcrumb board={board} … /> : null}
+            <div className="flex items-center gap-2 2xl:grid 2xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)_minmax(0,1fr)]">
+                <div className="hidden 2xl:block" />
+                <div className="min-w-0 flex-1"><BoardSearchTrigger … /></div>
+                <div className="flex shrink-0 items-center gap-2 2xl:justify-end">{actions}</div>
+            </div>
```

`runs` e `countRuns` saem do cabeçalho; `BoardSummaryLine.tsx` é apagado se não houver outro uso (o grep atual só acha `BoardClient`).

- **`BoardSyncButton.tsx`**: recebe `syncedAt: string | null`; envolve o botão num `Tooltip` com `fillMessage(boardCopy.syncedAt, …)` ou `neverSynced`; texto `hidden md:inline` e `aria-label={boardCopy.sync}`.
- **`BoardViewToggle.tsx`** e o botão de nova tarefa (`useSpecDrafts`, `BoardClient.tsx:279`): texto `hidden md:inline`, `aria-label` com o mesmo texto.

#### E3. Altura e largura das colunas

- Hook novo `B/(components)/useFillViewport.ts`: recebe `ref`, mede `ref.current.getBoundingClientRect().top + window.scrollY` em `useLayoutEffect`, `resize` e `ResizeObserver(document.body)`, e grava `--board-top` em px no elemento.
- `BoardColumns.tsx:300`: o contêiner recebe o `ref` e `md:h-[calc(100dvh-var(--board-top,18rem)-1rem)]`, mantém `overflow-x-auto` (a barra horizontal fica na borda inferior do contêiner, que agora encosta no rodapé) e troca `items-start` por `md:items-stretch`.
- `BoardColumn.tsx:16`: `COLUMN_MAX_HEIGHT` vira `md:h-full md:max-h-full`; a largura `md:w-72` (linha 109) vira `md:w-auto md:min-w-72 md:max-w-96 md:flex-1`. O corpo da coluna mantém a rolagem vertical própria.
- O `1rem` de folga cobre o padding inferior do `Container`; o valor exato é medido no `/test`.

#### E4. Cor nas colunas e no status

- Arquivo novo `B/(components)/columnColor.ts`:

```ts
const LANE_CLASS: Record<ColumnColor, string> = {
    slate: "bg-lane-slate text-lane-slate-foreground",
    blue: "bg-lane-blue text-lane-blue-foreground",
    /* … uma entrada por cor, classes estáticas para o Tailwind achar */
};
export function columnColorClass(color: ColumnColor | null): string { … }
export function columnColorOf(column: BoardScreenColumn, colors: Record<BoardColumnId, ColumnColor>): ColumnColor | null
// null para coluna removida e "não pronta"
```

- `BoardClient`: `const colors = useMemo(() => resolveColumnColors(board.config, board.columnColors), [board])`, passado a `BoardColumns`, `BoardListView` e `BoardSearchProvider` (o provider já recebe o board por `boardId`; conferir onde ele carrega o board e resolver lá).
- `BoardColumn.tsx`: o `header` (linha 120) recebe `columnColorClass(color)` com `rounded-md px-2 py-1`; a contagem herda a cor com opacidade.
- `BoardListView.tsx:285`: o título do grupo recebe o mesmo chip.
- `CardDetailClient.tsx:117` (`CardHeaderMeta`): o nome da coluna em `inColumn` vira um chip com a cor (`columnTitleOf` passa a devolver também a coluna).
- `boardSearchItems.ts` / `BoardSearchDialog.tsx`: o rótulo de coluna de cada resultado recebe o chip.
- O nome do status continua escrito; a cor nunca é o único sinal.

#### E5. Escolha de cor na Configuração

`B/(components)/BoardStageSettingsForm.tsx` (146 linhas, já salva `stages` por `updateStageSettingsMutation`):

- Linhas para Rascunhos e Tarefas antes das etapas e para Concluído depois, só com a cor.
- Cada linha ganha um `HookFormSelect` de cor (`options` com `icon` de amostra, como `SectionMenuLayout` usa em `Select`), `disabled={!canEdit}`.
- Valor inicial = cor efetiva (`resolveColumnColors`). No envio, `colors[id]` entra quando já estava gravada ou quando difere do padrão da posição; assim, salvar sem mexer na cor não gera atividade.
- O corpo vai junto com `stages` no mesmo `PATCH`.
- `boardActivityText.ts:59`: o `if (entry.field === "wipLimit")` / senão `approvalGate` passa a tratar `"color"` explicitamente, com o título da coluna resolvido pelo `columnId` (raias por `boardsDictionary.board.columns`, etapa por `columnOf(stageKey)`) e o nome da cor por `board.columnColors.names` (ou `activity.fields.colorDefault` para `null`).

#### E6. Diálogo de nova tarefa

`B/(components)/NewSpecDialog.tsx`:

- `DialogContent` (linha 265) recebe `onDragEnter`/`onDragOver`/`onDragLeave`/`onDrop`, ativos só com `board.storageAvailable` e sem `isBusy`. Um contador de `dragenter`/`dragleave` evita piscar ao passar por filhos. `onDrop` chama `pickFiles(event.dataTransfer.files)`, a mesma função do `<input type="file">` (linha 318), então tipo, tamanho e quantidade seguem as mesmas regras.
- Enquanto arrasta: camada `pointer-events-none absolute inset-0 rounded-[inherit] border-2 border-dashed border-signal bg-signal/5` com `dropHint` centralizado; `DialogContent` ganha `relative`.
- Sai `RunsOnLine` (linha 66) e a lista de `steps` (linhas 364-366); o botão usa `submit` "Criar".

#### E7. Detalhe da tarefa

- **Tooltip no foco inicial** (`DetailOverlay.tsx`): `DialogContent` e `SheetContent` recebem `onOpenAutoFocus={(event) => { event.preventDefault(); contentRef.current?.focus(); }}` com `tabIndex={-1}` no conteúdo. O foco fica no diálogo, e a dica só abre com ponteiro ou Tab no seletor. `DetailModeSwitch` não muda.
- **Celular**: em `OverlayToolbar` (linha 74), `DetailModeSwitch` e o link `openFullPage` ficam em `hidden md:flex`; no celular a barra só tem o fechar (`justify-end`).
- **Modal mais largo**: `md:max-w-5xl` (linha 141) vira `md:max-w-[min(88rem,94vw)]`. No modo modal, o `body` deixa de rolar sozinho: `min-h-0 flex-1 overflow-hidden`, e cada coluna do conteúdo rola por conta própria.
- **Histórico lateral recolhível**: `apps/app/shared/lib/detailHistoryPreference.ts`, cópia do padrão de `detailOpenPreference.ts` (`useSyncExternalStore`, chave `agent-board:detail-history-collapsed`, evento próprio, `try/catch` no storage). Componente `B/(components)/DetailHistoryAside.tsx`: `aside` de `22rem` com `border-l` e `overflow-y-auto`; recolhido vira um trilho de `2.5rem`; botão na borda (`absolute -left-3 top-4`, `size="icon-sm"`, `PanelRightCloseIcon`/`PanelRightOpenIcon`, `aria-expanded`, `aria-controls`). Transição de largura `200ms ease-out` só com `motion-safe`.
- **`CardPageBody`** (`CardDetailClient.tsx:344`): lê `useDetailOpenMode()`. Com `embedded && mode === "modal"`, o layout é `grid md:grid-cols-[minmax(0,1fr)_auto]`, com o conteúdo à esquerda e `DetailHistoryAside` com `activity` (placement `aside`). Painel e página continuam como hoje. O mesmo vale para o ramo de rascunho (`SpecDraftDetail` recebe `activity`; envolver o retorno com o mesmo split).
- **Ordem**: `CardDetails` sai do `aside` e vira o primeiro bloco da coluna principal; `CardNextStep` passa a ser renderizado dentro de `CardDetails`, como primeira linha. O `aside` (modo página) fica com `CardPullRequest` e a atividade.
- **Tentativa e Parar**: `CardRunRow` sai do fluxo e vai para uma linha `flex items-start justify-between` no topo do detalhe, com o meta à esquerda e `CardRunRow` à direita (`ms-auto`). Conferir se `CardRunControls` com `showState={false}` já põe "Tentativa N de M" e Parar lado a lado; se quebrar linha, `flex-nowrap`.
- **Pedido em markdown**: `RequestPanel.tsx:27` troca o `<p whitespace-pre-wrap>` por `<SpecMarkdown content={request.text} links={links} />`. `RequestPanel` passa a receber `links: SpecLinkBase` de quem chama (repositório do board, `ref` = `config.baseBranch`, `documentPath` = caminho da spec quando houver, senão a raiz).

#### E8. Membros e Atividade na Configuração

- Extrair o corpo de `members/BoardMembersClient.tsx` (sem `Header`/`Container`) para `B/(components)/BoardMembersSection.tsx`, e o de `activity/BoardActivityClient.tsx` para `B/(components)/BoardActivitySection.tsx`.
- `settings/BoardSettingsClient.tsx:192`: `items` ganha `{ key: "members", icon: <UsersIcon/> }` e, quando `canManageMembers(board.access.effectiveRole)`, `{ key: "activity", icon: <HistoryIcon/> }`. O `children` renderiza as seções novas.
- `settings/page.tsx`: acrescenta o prefetch de `queryKeys.boards.members(id)` (o mesmo de `members/page.tsx`); a Atividade carrega no cliente.
- `members/page.tsx` e `activity/page.tsx` viram `redirect(withLocalePath(locale, \`/boards/${id}/settings?section=members\`))` (e `activity`), com `redirect` de `next/navigation`. `BoardMembersClient.tsx`, `BoardActivityClient.tsx` e os `loading.tsx` dessas pastas são apagados; os testes `boardActivityClient.test.tsx` e `boardMembersChangeRole.test.tsx` passam a renderizar as seções.
- `activityLinkFor.ts`: sem uso depois da mudança de `BoardSectionNav`; apagar se o grep confirmar.
- Entradas de `panelTitles.ts:32` para `/members` e `/activity`: remover se ficarem sem uso.

#### E9. Configuração compacta

- `Container width="narrow"` em `BoardSettingsClient` passa para a largura padrão, para menu e conteúdo caberem lado a lado.
- `SectionMenuLayout.tsx`: menu `md:sticky md:top-[calc(3.5rem+1rem)]` (abaixo da navbar de `h-14`; hoje o `sticky top-4` está no `ul`); coluna de conteúdo `max-w-3xl`. Vale também para Credenciais, que usa o mesmo layout.
- `SettingsSection` (local em `BoardSettingsClient`): título e ações na mesma linha (`flex items-start justify-between`), com prop `actions?: ReactNode`; os botões de salvar dos formulários da seção passam para essa prop quando o formulário expõe o botão separado. Se algum formulário não permitir sem refatoração, fica onde está e o desvio vai para o handoff.

#### E10. Ajuda e Credenciais

- Rota nova `apps/app/app/[locale]/(authenticated)/(common)/(pages)/help/page.tsx` (Server Component) com `generateMetadata = panelPageMetadata("/help")` e entrada em `panelTitles.ts`. Renderiza `Container` + `PageHeader` + `Accordion` do design system (`accordion.tsx`) com as perguntas de `dictionary.apps.app.pages.common.help.faq`. Se o `Accordion` exigir client, isolar num `HelpFaq.tsx` com `"use client"`.
- `paths.ts`: `COMMON_ROUTES(...).help = { label, url: buildPath("/help") }`.
- `ProfileDropdown.tsx:91`: item novo "Ajuda" (`CircleHelpIcon`) antes de "Cookies", `Link` para a rota.
- `credentials/BoardCredentialsClient.tsx`: remover o item `execution` (linhas 142-146) e o bloco `section === "execution"` (linhas 202-249), mais os imports que sobrarem (`PlayIcon`, `KeyRoundIcon`, `SettingsHelp` se for o último uso).

### F. Árvore de arquivos do front

```
apps/app/shared/components/ui/
  Navbar.tsx                       (editado)
  BoardSectionNav.tsx              (movido de boards/(components), simplificado)
  MobileNavMenu.tsx                (novo)
  SectionMenuLayout.tsx            (editado)
apps/app/shared/components/notifications/
  BrowserNotificationsBridge.tsx   (novo)
  NotificationsBell.tsx            (editado)
apps/app/shared/lib/
  detailHistoryPreference.ts       (novo)
  panelTitles.ts                   (editado)
apps/app/app/[locale]/(authenticated)/(common)/
  paths.ts                         (editado)
  (pages)/help/page.tsx            (novo) [+ HelpFaq.tsx se precisar de client]
  (pages)/boards/(components)/
    BoardBreadcrumb.tsx            (novo)
    BoardActivitySection.tsx       (novo, extraído)
    BoardMembersSection.tsx        (novo, extraído)
    DetailHistoryAside.tsx         (novo)
    columnColor.ts                 (novo)
    useFillViewport.ts             (novo)
    BoardColumn.tsx, BoardColumns.tsx, BoardListView.tsx, BoardSearchDialog.tsx,
    boardSearchItems.ts, BoardStageSettingsForm.tsx, BoardSyncButton.tsx,
    BoardViewToggle.tsx, DetailOverlay.tsx, NewSpecDialog.tsx, RequestPanel.tsx,
    boardActivityText.ts           (editados)
    BoardSummaryLine.tsx, activityLinkFor.ts, BoardSectionNav.tsx (apagados)
  (pages)/boards/(pages)/[id]/
    BoardClient.tsx, cards/[slug]/CardDetailClient.tsx,
    cycles/BoardCyclesClient.tsx, discoveries/BoardDiscoveriesClient.tsx,
    discoveries/[discoveryId]/DiscoveryDetailClient.tsx,
    settings/BoardSettingsClient.tsx, settings/page.tsx,
    credentials/BoardCredentialsClient.tsx (editados)
    members/page.tsx, activity/page.tsx (viram redirect)
    members/BoardMembersClient.tsx, activity/BoardActivityClient.tsx, loading.tsx das duas (apagados)
```

### G. Ordem de implementação e commits

Um commit por app ou pacote, quebrado por funcionalidade. Como o i18n vai por último, os commits do app só passam no `typecheck` com o commit de i18n aplicado; o `/develop` implementa tudo e o `/review` monta os commits nesta ordem.

| # | Commit | Conteúdo |
|---|--------|----------|
| 1 | `feat(kanban-contract): add column color palette and defaults` | `columnColors.ts`, export, testes |
| 2 | `feat(kanban-contract): record column color changes in board activity` | variante `color`, schema, teste |
| 3 | `feat(sdk): carry column colors on board and stage settings` | tipos |
| 4 | `feat(api): accept column colors in stage settings` | schema, mapper, repositório, rota, testes |
| 5 | `feat(design-system): add lane color tokens` | `globals.css` |
| 6 | `feat(app): show board sections in the top bar and a mobile menu` | Navbar, `BoardSectionNav` movido, `MobileNavMenu`, `BrowserNotificationsBridge`, teste do nav |
| 7 | `feat(app): replace the board header strip with a breadcrumb` | sete páginas, `BoardBreadcrumb`, tooltip de sincronização, controles icon-only, remoção de `BoardSummaryLine` |
| 8 | `feat(app): fit board columns to the viewport` | `useFillViewport`, `BoardColumns`, `BoardColumn` |
| 9 | `feat(app): color columns and statuses by board setting` | `columnColor.ts`, kanban, Lista, detalhe, busca, formulário de Etapas, texto da Atividade, testes |
| 10 | `feat(app): drop files anywhere on the new task dialog` | `NewSpecDialog`, teste |
| 11 | `feat(app): reorganize the task detail with a side history` | `DetailOverlay`, `DetailHistoryAside`, preferência, `CardDetailClient`, `RequestPanel`, testes |
| 12 | `feat(app): move members and activity into board settings` | seções extraídas, redirects, layout compacto, testes |
| 13 | `feat(app): add a help page and drop the execution guide from credentials` | rota `/help`, `ProfileDropdown`, `paths`, Credenciais |
| 14 | `feat(internationalization): add copy for colors, help and board navigation` | chaves novas, alteradas e removidas |
| 15 | `test(e2e): follow board sections into settings` | só se o E2E precisar de ajuste |
| 16 | `docs(features): melhorias-na-ui-1-melhorias` | artefatos do fluxo |

Env nova: nenhuma.

### Verificar no `/test`

Só dá para provar rodando:

- **2560×1440:** a borda inferior das colunas encosta no rodapé (a folga de `1rem` em `useFillViewport` é estimativa); sem barra horizontal com as colunas cabendo; teto de 24rem por coluna num board com 3 etapas.
- **1280 px com muitas etapas:** barra horizontal na borda inferior da área do board, não no meio da página; o `--board-top` acompanha o cabeçalho quando a busca quebra linha.
- **390 px:** barra só com a marca; botão flutuante sem sobrepor conteúdo útil; menu lateral com seções e itens do usuário; indicador de não lida; busca, visualização, sincronizar e nova tarefa numa linha; breadcrumb oculto.
- **Claro e escuro:** contraste do título colorido de cada uma das 8 cores (≥ 4.5:1 medido) e do chip na Lista, no detalhe e na busca.
- **Arrastar e soltar:** PDF solto no meio do diálogo anexa; destaque aparece e some sem piscar ao passar sobre os campos; arquivo inválido mostra erro.
- **Arrastar card:** o drop entre colunas continua funcionando com as colunas em altura cheia (a área de drop é a `section` inteira).
- **Tooltip ao abrir:** abrir o detalhe em modal e em painel não mostra dica; Tab até o seletor mostra.
- **Histórico recolhível:** recolher, fechar, abrir outra tarefa, recarregar a página: continua recolhido.
- **Notificações do navegador:** continuam chegando com a janela estreita (o hook saiu do sino).
- **Redirects:** `/boards/<id>/members` e `/activity` caem na seção certa, com o locale.

## Decisões tomadas sem você

| # | Decisão | Regra | Tipo |
|---|---------|-------|------|
| D1 | Cores gravadas num mapa `columnColors` por id de coluna (`drafts`, `tasks`, `done`, `stage:<key>`) no documento do board, enviado no mesmo `PATCH stage-settings` como `colors` opcional. O regex de chave de etapa aceita `done` e `tasks`, então misturar raias em `stageSettings` colidiria. | least_impact | técnica |
| D2 | Paleta de 8 cores: Ardósia, Azul, Violeta, Petróleo, Verde, Âmbar, Laranja, Rosa (`slate`…`rose`). Fundo de croma baixo para não competir com `--signal`. | spec + repo_pattern (design-overhaul) | produto (nomes visíveis) |
| D3 | Cor padrão = paleta ciclando pela posição de `boardColumns(config)`, Rascunhos primeiro. | spec | produto |
| D4 | Troca de cor entra na Atividade como nova variante `field: "color"` de `stage_settings`, com `columnId`; `null` aparece como "automática". Salvar sem mexer na cor não gera entrada. | repo_pattern | técnica (o texto "automática" é visível) |
| D5 | A barra global descobre o board por `useParams()` e a seção ativa por `usePathname()`, sem contexto vindo do layout. Com Membros e Atividade fora da navegação, ela não precisa mais do papel do usuário. | least_impact | técnica |
| D6 | `BoardSectionNav` vai para `apps/app/shared/components/ui/`, porque passa a ser usado pela `Navbar` compartilhada. | repo_pattern | técnica |
| D7 | `useBrowserNotifications` sai do `NotificationsBell` para um componente montado uma vez na `Navbar`, para o sino poder aparecer no menu do celular sem duplicar notificação nem perder o hook. | least_impact | técnica |
| D8 | Altura das colunas medida em runtime (`--board-top` por `ResizeObserver`), com fallback de `18rem`; largura `min 18rem`, `max 24rem`, `flex-1`. | least_impact | técnica |
| D9 | No celular, o botão Nova tarefa também fica só com ícone, para a busca caber na mesma linha a 390 px. | least_impact | produto (visível) |
| D10 | Histórico recolhível só no modal (fora do corte para painel e página), também para rascunhos; preferência em `localStorage` (`agent-board:detail-history-collapsed`), começando expandido. | spec + repo_pattern (`detailOpenPreference.ts`) | produto (estado inicial) |
| D11 | Sem dica no foco inicial: o foco vai para o próprio conteúdo do diálogo ou painel (`onOpenAutoFocus`), sem mexer no `Tooltip`. | least_impact | técnica |
| D12 | `/members` e `/activity` redirecionam no servidor para `settings?section=…`; os clients antigos viram seções reutilizadas na Configuração. | spec | técnica |
| D13 | A Ajuda fica em `/help` (fora de `/boards`), com o texto de "Como as execuções rodam" e de "segredos" das Credenciais como respostas, em `Accordion` do design system. | spec | produto (o texto dos segredos vai junto) |
| D14 | A linha de resumo sai inteira, inclusive "N rodando · N na fila"; só o horário de sincronização sobrevive, no tooltip. | spec | produto |
| D15 | Configuração compacta via `SectionMenuLayout` (menu sticky abaixo da navbar, conteúdo `max-w-3xl`), o que também afeta Credenciais. | least_impact | técnica |

## Perguntas em aberto

Nenhuma — decididas pela política do ciclo. Decisões de produto que valem uma revisão:

- **D2:** os oito nomes e tons da paleta.
- **D3:** a cor padrão por posição (Rascunhos ganha a primeira cor, Ardósia).
- **D9:** Nova tarefa só com ícone no celular.
- **D10:** o histórico começa expandido no modal.
- **D13:** o texto dos segredos sai das Credenciais junto com "Como as execuções rodam" e vai para a Ajuda.
- **D14:** a contagem "N rodando · N na fila" deixa de aparecer no cabeçalho do board.

## Referências não lidas

- Print do ClickUp anexado ao pedido (detalhe em modal largo com histórico à direita e botão de recolher na borda). Não está acessível aqui; o desenho de E7 segue a descrição em texto da spec.
- Nenhuma busca de referência da Uizze (MCP pago, não usado); a forma das telas segue os playbooks do repo e a direção de `docs/features/design-overhaul/spec.md`.
