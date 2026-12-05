# Revisão: melhorias-na-ui-1-melhorias

Etapa rodada em modo board, dentro de um ciclo. Escopo: `git diff origin/main...HEAD` (104 arquivos, 3628 inserções e 1662 remoções, 12 commits) mais o `develop/handoff.md`. A revisão leu o código e rodou só os gates estáticos; nada foi executado no navegador.

## Branch

- `feat/melhorias-na-ui-1-melhorias`, nomeada pelo board e reutilizada. Base `origin/main`.
- Regex do padrão de branch: passou (`branch OK: feat/melhorias-na-ui-1-melhorias`). Nada renomeado nem criado.

## Achados

### 🔴 Bloqueante

Nenhum que exija reimplementação. O único defeito de comportamento encontrado foi corrigido aqui (primeiro item de 🟡).

### 🟡 Atenção

| Arquivo:linha | Problema | Ação |
|---|---|---|
| `apps/app/.../cards/[slug]/CardDetailClient.tsx:468` | No modo modal com histórico lateral, o ramo `sideBySide` montava só `main` e `DetailHistoryAside`, e o bloco `CardPullRequest` sumia. Quem abria um card com PR em modal perdia o estado da PR e os botões de merge e de fechar. Nem a spec nem o plano pedem isso: o plano diz que o `aside` do modo página fica com `CardPullRequest` e a atividade. | Corrigido: no modo modal, `CardPullRequest` entra na coluna principal, logo depois de `CardDetails`. Ele já devolve `null` quando o card não tem PR nem falha de PR. |
| `apps/app/.../boards/(components)/hasActiveRun.ts` | O diff apaga `countRuns`. A `main` (feature `board-dispatch-pause`, ainda fora desta branch) passou a usar `countRuns(cards ?? []).running` no `BoardClient.tsx` para o diálogo de pausar disparos. O merge da base já conflita nesse arquivo, e depois de resolvido o texto ainda vai faltar a função. | Registrado em Pendências. Não restaurei a função agora porque não há uso dela nesta branch, e o Biome acusaria export sem uso só depois do merge. |
| `apps/app/CLAUDE.md` (seção Páginas) e `CLAUDE.md` raiz ("Referência viva") | As páginas do board deixam de ter `Header` e a Configuração sai de `width="narrow"`, o que contraria "Toda tela interna tem `Header`" e "Formulários e configurações usam `width="narrow"`". A referência viva aponta para `boards/(pages)/[id]/members/`, que agora é só um `redirect`; o corpo da tela foi para `BoardMembersSection.tsx`. A mudança segue a spec. O problema é a documentação, que passa a descrever outra coisa. | Não editei: arquivos `CLAUDE.md` ficam fora do que esta etapa pode mudar sozinha. Registrado em Pendências. |

### 🟢 Sugestão

| Arquivo:linha | Observação |
|---|---|
| `apps/app/.../boards/(components)/NewSpecDialog.tsx:182` | `carriesFiles` exige `canDrop`. Se `isBusy` virar verdadeiro com um arquivo sobre o diálogo, o `dragleave` deixa de decrementar o contador e a camada de destaque pode ficar presa até o próximo `drop`. Caso raro; fica como nota. |
| `apps/app/.../boards/(components)/DetailHistoryAside.tsx:25` e `:43` | A transição anima `width`, que dispara layout (o `STANDARDS.md` da `review-animations` prefere `transform`/`opacity`). O conteúdo some e aparece na hora (`md:hidden`) enquanto a largura ainda anima: ao expandir, o painel renderiza espremido por 200 ms. Respeita `motion-safe` e dura 200 ms com `ease-out`. Vai para o `/test` olhar. |
| `apps/app/.../boards/(components)/BoardSyncButton.tsx:38` | Com `disabled`, o `Button` do design system tem `pointer-events-none`, então o tooltip com o horário não abre durante a sincronização. Aceitável: o rótulo já diz "Sincronizando". |
| `apps/app/shared/components/ui/MobileNavMenu.tsx:56` | `<section aria-label="Seções do board">` envolve um `<nav aria-label="Seções do board">`: dois marcos com o mesmo nome no menu do celular. O `section` pode sair. |
| `apps/app/.../boards/(components)/BoardBreadcrumb.tsx:53` | `BreadcrumbLink` renderiza `<a>` cru, então clicar em "Boards" recarrega a página. O `Header` antigo fazia igual; não é regressão. |
| `apps/api/app/(routes)/boards/[id]/reload/route.ts:117` | O reload filtra `columnColors` só na resposta; o documento continua com a cor de uma etapa removida, que volta se a etapa voltar ao `board.yml`. É o mesmo comportamento de `stageSettings`, e o mapper filtra na leitura. |

### ✅ OK

- Contrato primeiro: paleta, `columnColorSchema`, `columnColorsSchema` (regex de id de coluna, teto de 53 entradas), `resolveColumnColors`, `diffColumnColors` e a variante `color` de `StageSettingChange` vivem em `@repo/kanban-contract`. A API valida o corpo com `columnColorsSchema` importado de lá (`run.schema.ts`) e o app usa `columnColorSchema` no formulário. Nenhum schema paralelo.
- Autorização: `PATCH /boards/[id]/stage-settings` continua em `requireBoardApi("configure")` (só dono). Além do schema, a rota recusa chave fora de `boardColumns(ctx.board.config)` com `VALIDATION_FAILED` 400 (`stage-settings/route.ts:33`). O formulário desabilita os selects para quem não configura, e a API repete a regra.
- Atividade: a troca de cor entra no mesmo registro `stage_settings`, com `before`/`after` `null` para "automática". O texto vem de `boardActivityText.ts` com chaves do dicionário.
- Membros e Atividade na Configuração: a Atividade só aparece com `canManageMembers`, o mesmo papel que a API exige em `GET /boards/[id]/activity` (`requireBoardApi("manageMembers")`). Os redirects de `/members` e `/activity` mantêm o locale e codificam o id.
- SDK como fachada: nenhuma chamada nova fora do `apiClient`. O SDK só ganhou tipos (`BoardColumnColorsDTO`, `columnColors`, `colors?`).
- i18n: nenhum texto solto em JSX. Chaves novas no dicionário pt-br, chaves removidas sem uso restante. As respostas da Ajuda batem com `roles.ts` (leitor comenta; operador dispara, responde, aprova, sincroniza e move; mantenedor gerencia membros e lê a Atividade; só o dono configura).
- Markdown do pedido: `RequestPanel` usa o `SpecMarkdown` existente, que monta React a partir dos tokens do `marked` e só transforma em link `http(s)` ou caminho do repositório. Texto de card não vira HTML.
- Firestore: `columnColors` grava como mapa inteiro com `update`, e as chaves com `:` ficam dentro do valor, não viram caminho de campo. `__proto__` não passa no regex do id.
- Design system: tokens `--lane-*` em `:root`, `.dark` e `@theme`; classes literais em `columnColor.ts` para o Tailwind encontrar. Componentes reaproveitados: `Sheet`, `Tooltip`, `Accordion`, `Breadcrumb`, `HookFormSelect`.
- Comentários: nenhum cita plano, handoff ou etapa. Os novos explicam regra ou restrição (stub de `ResizeObserver`, storage bloqueado).
- Spec: as sete frentes do corte de MVP estão implementadas. Os desvios do handoff (cor no mesmo formulário de limites, histórico com `sticky`, salvar no título só na seção Fonte, sem prefetch de membros) não saem do corte.
- `useParams` na `Navbar`: o único segmento `[id]` do app está sob `boards`, então a barra só mostra as seções dentro de um board.
- Segurança (`security-audit`, modo guidance): a superfície é a rota de configuração e o conteúdo de card renderizado como markdown. O principal afetado é membro do board; a fronteira é o guard de papel efetivo, que não mudou. Nenhum achado.

### 👁 Verificar no `/test`

Primeiro o item 1, que é a correção desta etapa. Os itens 2 a 17 vêm do handoff e não dá para confirmar lendo código.

1. **PR no modal.** Card com PR aberta, detalhe em modo modal a 1280 px: o bloco da PR aparece abaixo de Detalhes, com estado e botões. Repetir em modo painel e página: o bloco aparece uma vez só.
2. Colunas a 2560×1440 e 1440×900: a borda inferior fica a até 16 px do rodapé e a página não rola na vertical. Medir `getBoundingClientRect()` das colunas e `document.scrollingElement.scrollHeight` com `agent-browser eval`.
3. Sem barra horizontal quando as colunas cabem; nenhuma coluna passa de 24rem num board de 3 etapas; com muitas etapas a barra fica colada no rodapé, e `--board-top` acompanha quando a busca quebra linha.
4. 390 px: barra só com a marca, botão flutuante sem cobrir conteúdo, ponto de não lida, menu lateral com seções (dentro de um board) ou só itens da conta (em `/boards`), busca + visualização + sincronizar + nova tarefa numa linha, breadcrumb oculto. Abrir o `ProfileDropdown` de dentro do `Sheet` e conferir que o menu abre e recebe foco.
5. Tooltip do Sincronizar mostra o horário (ou "nunca") ao passar o ponteiro e ao focar por Tab.
6. Contraste dos títulos coloridos nas 8 cores, claro e escuro, no kanban, na Lista, no detalhe e na busca. O número do handoff (9,4 a 10,2) é cálculo sobre os tokens; medir na tela com `getComputedStyle`, incluindo a contagem com `opacity-70` e o subtítulo com `opacity-75`.
7. Arrastar um PDF para o meio do diálogo de nova tarefa: anexa, o destaque aparece e some sem piscar, e arquivo inválido mostra o erro. Com o diálogo rolado, conferir se a camada cobre a área visível.
8. Detalhe em modal e em painel: nenhuma dica ao abrir; Tab até o seletor mostra a dica.
9. Histórico lateral: largura, `sticky`, botão de recolher sem corte na borda, preferência mantida ao fechar, abrir outra tarefa e recarregar; modal a 1280 e 2560 px; rascunho com o mesmo layout. Observar o expandir (conteúdo espremido durante a transição de largura).
10. "Tentativa N de M" e Parar na mesma linha, no canto superior direito, com execução ativa; motivo da parada embaixo, sem estourar o `PageHeader` a 1024 px.
11. Aba "Pedido" com título, lista e link relativo em markdown.
12. Arrastar card entre colunas com as colunas em altura cheia.
13. Cor: board recém-semeado já colorido; o dono troca Rascunhos e uma etapa; a Atividade mostra "Cor de Rascunhos: automática → Âmbar"; salvar só limites não registra cor. `viewer` e `operator` veem os selects desabilitados. `PATCH` com `colors: { "stage:x": "blue" }` para etapa inexistente volta 400 `VALIDATION_FAILED`.
14. Configuração: menu `sticky` abaixo da navbar ao rolar, conteúdo em `max-w-3xl`, Membros e Atividade no menu; `/boards/<id>/members` e `/activity` respondem `307` com `Location` em `settings?section=…` e locale; papel sem gestão de membros não vê Atividade.
15. Ajuda: o item do menu do usuário abre `/help` dentro e fora de um board; Credenciais sem "Como as execuções rodam".
16. Notificações do navegador continuam chegando com a janela estreita (o hook está em `BrowserNotificationsBridge`, montado uma vez na `Navbar`).
17. `pnpm e2e` (`boardFlow.spec.ts`): convite de membro em `settings?section=members`.

## Correções aplicadas

- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx`: no modo modal (`sideBySide`), `CardPullRequest` volta ao detalhe, na coluna principal, depois de `CardDetails`.

```tsx
// depois
<CardDetails … />
{sideBySide ? (
    <CardPullRequest board={board} boardsDictionary={boardsDictionary} card={card} />
) : null}
{card.doneBySync ? ( … ) : null}
```

## Raio de impacto

- `BoardDTO.columnColors` (obrigatório): produzido pelo `boardMapper` em toda leitura de board; consumido por `apps/app` (kanban, Lista, busca, detalhe, formulário). `apps/runner` não lê o campo. Fixtures que montam `BoardDTO` à mão precisam do campo; as desta branch já têm. As que a `main` trouxe com `board-dispatch-pause` vão precisar depois do merge (ver Pendências).
- `UpdateBoardStageSettingsRequest.colors?`: só o formulário de limites envia. Sem `colors`, o mapa gravado fica como está.
- `StageSettingChange` ganhou `color`: só `boardActivityText.ts` faz `switch` sobre `field`, e trata a variante.
- `globals.css` do design system: só acrescenta tokens. Nada existente mudou de valor.
- `Navbar` global: passa a montar `BrowserNotificationsBridge`, `BoardSectionNav` (dentro de um board) e `MobileNavMenu` em todas as telas autenticadas. Fora de board, o desktop fica igual; no celular os itens da conta vão para o menu flutuante.
- `SectionMenuLayout` e `SettingsSection` (compartilhados): o menu agora gruda abaixo da navbar e o conteúdo fica em `max-w-3xl`, o que também vale para Credenciais e para as abas da conta que usam o layout. `actions` em `SettingsSection` é opcional.

## Lacunas de teste

Lacunas do handoff, com veredito:

- `BoardBreadcrumb`, `useFillViewport`, `DetailHistoryAside`, `HelpClient` sem teste: **continua aberta**.
- Layout lado a lado do detalhe (`CardPageBody` com `mode === "modal"`) sem teste de componente: **continua aberta**, agora com mais um motivo. Um teste que monte o card com PR em modo modal e confira o bloco da PR teria pegado o defeito corrigido aqui.
- `PATCH stage-settings` com `colors` só com repositório mockado, sem leitura de volta no emulador: **continua aberta**. Custo baixo de fechar no `test:emulator` existente, se o `/test` achar que vale.

A regra de `toStageSettingsRequest` (cor só quando foi gravada ou difere do padrão da posição) tem teste em `apps/app/__tests__/stageSettingsSchema.test.ts:53`. Nenhuma lacuna nova além da do modal com PR.

## Decisões tomadas sem você

| Decisão | Regra | Produto? |
|---|---|---|
| Recolocar `CardPullRequest` no modal, na coluna principal, e não dentro do histórico recolhível, para os botões da PR não sumirem quando o histórico estiver fechado. | `least_impact` | não |
| Não restaurar `countRuns` antes do merge da base; registrar como pendência do merge. | `least_impact` | não |
| Não editar `CLAUDE.md` raiz nem `apps/app/CLAUDE.md`; registrar a divergência como pendência. | `policy` | não |
| Manter os desvios do handoff (cor no formulário de limites, histórico `sticky` em vez de rolagem por coluna, salvar no título só na seção Fonte, sem prefetch de membros): ficam dentro do corte da spec. | `spec` | sim (título "Limites, aprovação e cores" e botão "Salvar alterações" são texto visível) |

## Gates

| Comando | Resultado |
|---|---|
| `pnpm turbo run typecheck --filter=app --filter=api --filter=@repo/kanban-contract --filter=@repo/sdk --filter=@repo/design-system --filter=@repo/internationalization` | passou, 6 de 6 tarefas |
| `pnpm check` | passou, 1326 arquivos, nenhuma correção |
| `pnpm --filter api test apiErrorCodes` | passou, 1 arquivo, 2 testes |

Suítes Vitest não rodadas aqui (são do `/test`). Números do handoff: kanban-contract 474 testes, api 1948, app 1425.

## Pendências

- **Merge de `origin/main` não entrou.** O `git merge origin/main` conflitou em `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/BoardClient.tsx` (a `main` recebeu `board-dispatch-pause`, que mexe no cabeçalho do board e acrescenta banner e diálogo de pausa) e foi abortado. Os demais arquivos tocados pelas duas branches mesclam sem conflito de texto. Ao resolver:
  - `countRuns` precisa voltar a `hasActiveRun.ts` (com o caso de teste), ou o diálogo de pausa precisa de outra contagem: a `main` usa `countRuns(cards ?? []).running`.
  - Os testes que a `main` trouxe montando `BoardDTO` (por exemplo `boardDispatchPause.test.tsx`, `useBoardCrud.test.tsx`, `boardMapper.test.ts`) podem precisar de `columnColors: {}`.
  - O botão de pausar disparos da `main` entra nas ações do novo `BoardPageHeader`, que esta branch reorganizou (sem `flex-wrap`, rótulos só a partir de `md`).
  - Rodar typecheck e as suítes de `app` e `api` depois do merge.
- `CLAUDE.md` raiz ("Referência viva") e `apps/app/CLAUDE.md` (seção Páginas) descrevem o layout antigo das páginas do board e a página de membros como referência. Atualizar à parte.

## Plano de commits

1. `fix(app): keep the pull request block in the card detail modal`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx`
2. `docs(features): melhorias-na-ui-1-melhorias review`
   - `docs/features/melhorias-na-ui-1-melhorias/review/review.md`
   - `docs/features/melhorias-na-ui-1-melhorias/STATE.md`

Artefatos varridos: sem senha, token, chave ou e-mail de pessoa.

## Commits realizados

- `a6841e9c` fix(app): keep the pull request block in the card detail modal
- `docs(features): melhorias-na-ui-1-melhorias review`, com este arquivo e o `STATE.md`

Os dois commits foram enviados para `origin/feat/melhorias-na-ui-1-melhorias` no fim da etapa, disparada pelo board.

---

# Segunda revisão (após retrabalho)

Modo board, dentro de um ciclo. Escopo: `git diff f5d0c149..HEAD -- apps packages`, ou seja, os quatro commits de retrabalho (`bba211f4`, `f971df35`, `2d007be4`, `6450663c`) e o merge de `origin/main` (`af472c29`, que trouxe `board-dispatch-pause`). A revisão leu o código e rodou só os gates estáticos.

## Branch

`feat/melhorias-na-ui-1-melhorias`, nomeada pelo board e reutilizada. Base `origin/main`, já mesclada. Regex do padrão de branch: passou. Nada renomeado nem criado.

## Defeitos do `/test` e a correção de cada um

| Defeito | Correção no código | Veredito por leitura |
|---|---|---|
| 1. `--board-top` velho depois de Sincronizar | `useFillViewport.ts:22-36`: o `ResizeObserver` passa a observar os irmãos anteriores de cada ancestral do quadro, e um `MutationObserver` em `document.body` (`childList`, `subtree`) mede de novo quando um elemento entra ou sai. | Plausível. O aviso do backlog e o banner de pausa são renderizados de forma condicional acima das colunas, e a entrada deles no DOM dispara o `MutationObserver`. Sem teste automático do caminho novo. |
| 2. Painel do celular continua aberto ao ir para `/help` | `MobileNavMenu.tsx:28-34`: guarda o `pathname` da abertura e fecha o `Sheet` quando ele muda, com o padrão de ajuste de estado durante o render. | Plausível. Navegar para a mesma rota ou trocar só a query não fecha; os links de seção já fecham pelo `onNavigate`. |
| 3. Camada de soltar arquivo não cobre o diálogo rolado | `NewSpecDialog.tsx:273,287`: o `DialogContent` deixa de rolar (`overflow-hidden`) e a rolagem vai para um `div` interno; a camada `absolute inset-0` fica presa ao `DialogContent`, que é `fixed`. | Plausível, com um ajuste aplicado aqui (ver Achados). |
| 4. Contagem da coluna abaixo de 4,5:1 no tema claro | `BoardColumn.tsx:139`: `opacity-70` virou `opacity-85`. Tailwind 4.1 aceita a classe. | Plausível: com o título em 9,9 a 10,2:1, 85% de opacidade deve passar de 4,5:1, mas é estimativa. Precisa de medição. |

## Merge em `BoardClient.tsx`

Conferido contra `origin/main` e contra `f5d0c149`.

- Da pausa de disparos, nada se perdeu: `canPauseDispatches`, `useDispatchPauseControls` (botão, `PauseDispatchesDialog`, `resume`), `BoardDispatchPauseBanner` no `BoardScreen`, `pauseButton` em `headerActions` e as props `canPause`, `isResuming` e `onResume`. `countRuns` voltou a `hasActiveRun.ts:54` e o diálogo usa `countRuns(cards ?? []).running` (`BoardClient.tsx:367`).
- Desta feature, também nada: sem `<Header>`, `BoardBreadcrumb` no `BoardPageHeader`, `BoardSummaryLine` fora, `columnColors` via `resolveColumnColors` passado ao kanban e à Lista, `syncedAt` no `BoardSyncButton` para o tooltip, botão Nova tarefa só com ícone no celular e linha de ações sem `flex-wrap`.
- Os outros arquivos tocados pelos dois lados (`board.mapper.ts`, `board.repository.ts`, `boardActivity.ts`, `board.ts` do SDK, `boardActivityText.ts`, `boards.ts` do i18n e fixtures de teste) mesclaram somando as duas mudanças, sem perda.

## Achados

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

| Arquivo:linha | Problema | Ação |
|---|---|---|
| `BoardClient.tsx:343` | O botão "Pausar disparos", vindo da `main`, mostrava o texto em qualquer largura. Esta feature deixou as ações do cabeçalho sem `flex-wrap` e só com ícone no celular; a 390 px, com visualização, sincronizar, pausar e nova tarefa na mesma linha, o rótulo longo empurrava a linha para fora da tela. | Corrigido: `aria-label` com o mesmo texto e rótulo em `hidden md:inline`, igual ao botão Nova tarefa. O nome acessível continua "Pausar disparos", que é o que `boardDispatchPause.test.tsx` procura. |
| `NewSpecDialog.tsx:287` | O contêiner de rolagem usava `-m-6 p-6`, mas o `DialogContent` do design system tem `p-5`. O contêiner passava 4 px para fora da área visível em cada lado, e a barra de rolagem e o fim do conteúdo ficavam parcialmente cortados pelo `overflow-hidden`. | Corrigido: `-m-5 p-5`. |
| `apps/app/__tests__/hasActiveRun.test.ts` | `countRuns` voltou ao código, mas o caso de teste apagado junto com ela não voltou. | Corrigido: o arquivo voltou a ser igual ao da `main`, e a branch deixa de mexer nele. |

### 🟢 Sugestão

| Arquivo:linha | Observação |
|---|---|
| `useFillViewport.ts:35` | O `MutationObserver` cobre o `body` inteiro. Cada lote de mudança no DOM (polling de cards, toasts, tooltips) chama `getBoundingClientRect` e `setProperty`. O custo é um layout por lote e o valor quase nunca muda; comparar antes de gravar evitaria a escrita. Não mexi. |
| `useFillViewport.ts:22` | Os irmãos observados são os que existem na montagem. Um irmão que entra depois é medido quando entra, mas uma mudança de tamanho posterior dele só é pega se o `body` ou a janela mudarem. |
| `NewSpecDialog.tsx:287` | Com a rolagem interna, o botão de fechar do diálogo fica parado no canto e o conteúdo rola por baixo dele. |

### ✅ OK

- i18n: o delta do retrabalho não adiciona texto; o `aria-label` novo usa `board.dispatchPause.pause`, que já existe.
- Comentários: nenhum novo cita etapa ou artefato do fluxo.
- Motion (`review-animations`): o retrabalho não cria nem altera animação.
- Segurança: o delta do retrabalho não toca guard, sessão, token nem conteúdo de card. A pausa de disparos veio da `main` já revisada na PR dela.

### 👁 Verificar no `/test`

1. `--board-top` depois de Sincronizar, com o aviso do backlog aparecendo: medir `getBoundingClientRect().top` das colunas e o valor de `--board-top` (devem bater) e a distância da borda inferior ao rodapé, sem recarregar. Repetir pausando os disparos: o banner aparece acima das colunas e a altura tem de acompanhar.
2. A 390 px, abrir o painel, abrir o menu do perfil, escolher "Ajuda": o painel fecha. Repetir com uma seção do board.
3. Diálogo de nova tarefa a 420 px de altura, rolado até o fim: arrastar um arquivo e conferir que a camada cobre o diálogo inteiro; conferir que a barra de rolagem não fica cortada na borda.
4. Contagem nas colunas coloridas no tema claro e no escuro, nas 8 cores, com `getComputedStyle`: 4,5:1 ou mais.
5. A 390 px, como dono, com cards no board: visualização, sincronizar, pausar e nova tarefa na mesma linha sem rolagem horizontal; o botão de pausa só com o ícone e com nome acessível "Pausar disparos".
6. Pausa de disparos de ponta a ponta nesta branch: pausar com uma execução rodando (o diálogo diz "1 rodando agora"), banner, retomar.

## Correções aplicadas

- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/BoardClient.tsx`: botão "Pausar disparos" com `aria-label` e rótulo visível só de `md` em diante.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NewSpecDialog.tsx`: contêiner de rolagem com `-m-5 p-5`, igual ao `p-5` do `DialogContent`.
- `apps/app/__tests__/hasActiveRun.test.ts`: caso de teste de `countRuns` restaurado, arquivo idêntico ao da `main`.

## Lacunas de teste

- `useFillViewport`: **aberta**. `useFillViewport.test.tsx` cobre medida inicial, `resize` e limpeza; não cobre o irmão observado nem o `MutationObserver`.
- `MobileNavMenu` fechando ao mudar de rota: **aberta**, sem teste.
- `countRuns`: **fechada aqui** (caso restaurado).
- `BoardBreadcrumb`, layout lado a lado do detalhe com PR, `PATCH stage-settings` com `colors` só com mock: seguem como o relatório de teste deixou (abertas, a última fora de escopo).
- Merge de `origin/main`: **fechada** pelo retrabalho. `CLAUDE.md` desatualizado: **aberta**, fora do que esta etapa edita.

## Decisões tomadas sem você

| Decisão | Regra | Produto? |
|---|---|---|
| Botão de pausar só com ícone no celular, como os outros botões do cabeçalho. | `repo_pattern` | não |
| Alinhar o contêiner de rolagem ao `p-5` do `DialogContent`. | `least_impact` | não |
| Restaurar o teste de `countRuns` a partir da `main` em vez de deixar a lacuna para o `/test`: é desfazer uma remoção, não criar teste. | `least_impact` | não |
| Não mexer no custo do `MutationObserver` em `useFillViewport`; fica como sugestão. | `least_impact` | não |

## Gates

| Comando | Resultado |
|---|---|
| `pnpm --filter app typecheck` | passou, sem erros |
| `pnpm check` | passou, 1339 arquivos, nenhuma correção |
| `pnpm --filter api test apiErrorCodes` | não rodado: o delta não toca i18n de erro. O handoff do retrabalho registra o typecheck dos 13 workspaces depois do merge. |

Suítes Vitest não rodadas aqui. Número do handoff do retrabalho: app com 1462 testes passando.

## Plano de commits

1. `fix(app): show only the icon of the pause dispatches button on mobile`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/BoardClient.tsx`
2. `fix(app): align the new task dialog scroll area with the dialog padding`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NewSpecDialog.tsx`
3. `test(app): restore the countRuns case`
   - `apps/app/__tests__/hasActiveRun.test.ts`
4. `docs(features): melhorias-na-ui-1-melhorias review`
   - `docs/features/melhorias-na-ui-1-melhorias/review/review.md`
   - `docs/features/melhorias-na-ui-1-melhorias/STATE.md`

Artefatos varridos: sem senha, token, chave ou e-mail de pessoa.

## Commits realizados

- `5d5e0de0` fix(app): show only the icon of the pause dispatches button on mobile
- `6dba6193` fix(app): align the new task dialog scroll area with the dialog padding
- `99704f21` test(app): restore the countRuns case
- docs(features): melhorias-na-ui-1-melhorias review (este registro e o `STATE.md`)

Antes do commit, `vitest run` em `hasActiveRun.test.ts` e `boardDispatchPause` passou com 22 testes. Os quatro commits foram enviados para `origin/feat/melhorias-na-ui-1-melhorias` no modo board.
