# Linha de base visual: ui-ux-polish

Passada de levantamento feita antes de qualquer mudança de código, para alimentar o `/analyze ui-ux-polish`.
Nada foi corrigido. Os achados abaixo descrevem o app como estava em 2026-12-02, na branch
`guilhermebittelbrunn/claude-feat-agent-skills`.

Régua usada: modo Operate do Impeccable (`reference/audit.md` e `reference/critique.md`), verbo `audit` do
Hallmark no escopo App screens (`references/flow.md` § App screens, `references/gates.md`) e as regras do
`web-design-guidelines` na leitura do código. A direção visual da `design-overhaul` (tokens de
`packages/design-system/styles/globals.css`, acento `--signal`) é tratada como fixa: nenhum achado propõe
trocar paleta, tipografia ou acento.

## Ambiente

- Pilha própria com `pnpm stack:up`: app em `http://localhost:52247`, API em `52248`, Auth emulator em
  `52249`, Firestore em `52250`, Storage em `52252`. Seed rodado direto em `apps/api/scripts/seed-emulator.mjs`
  contra o emulador.
- Login pelo popup do GitHub do Auth emulator, com a conta `qa-ui-ux-polish@example.com` (login
  `qa-polish`). Ela só existiu no emulador e sumiu com a pilha. Nenhuma conta foi criada em projeto real.
- Dados gerados pela própria UI: import de `agent-board-demo/sample-app` (e uma tentativa com
  `invalid-config` para ver o erro), sincronização do backlog (11 cards), disparo da Análise de
  "Busca por texto nos cards" (o executor de teste levou o card até Aguardando PR), um ciclo com
  "Tema escuro" e uma descoberta com 5 propostas.
- `pnpm stack:down` saiu com código 0 e a mensagem "pilha derrubada; portas 52247, 52248, 52249, 52250,
  52251, 52252, 52253, 52254 liberadas". `nc -z` confirmou as portas do app, API e emuladores fechadas.
- Os `apps/app/AGENTS.md` e `apps/api/AGENTS.md` que o `next dev` gerou foram apagados.
- Viewports: 1440x900 (desktop) e 390x844 (celular), tema escuro e claro pelo botão de tema do cabeçalho.
- Prints em `docs/features/ui-ux-polish/test/e2e/` (gitignored). A evidência é o texto deste arquivo.

O que não deu para alcançar:

- Esqueletos de carregamento: o dev server respondeu rápido demais para capturar `loading.tsx`. Só o
  carregamento de botão (disparo da etapa, sincronizar) foi visto.
- Runner online, card com pergunta pendente (`needs_input`), card com falha e retrabalho: exigem
  `fake-executor` com roteiro, que não rodei para não gastar a passada.
- Papel Leitor e outro membro: só havia o dono.
- Diálogo "Nova spec", paleta de busca (`⌘K`), abas Preferências e Notificações da conta e Atividade com
  registros: não abertos.
- O daemon do `agent-browser` reiniciou três vezes no meio da passada e perdeu a sessão. Recuperei com
  `state load`; nenhum achado depende disso.

## Notas por dimensão

### Impeccable audit (0 a 4)

| Dimensão | Nota | Leitura |
|---|---|---|
| Acessibilidade | 3 | Todo texto medido passa AA nos dois temas (menor razão: 4,63:1 no claro, 6,46:1 no escuro). Os anéis de foco aparecem em 29 de 31 paradas de Tab no quadro. Falham os nomes acessíveis dos grupos da Descoberta e uma parada de Tab sem anel. |
| Performance | não medida | Rodou em `next dev`. Não há base para nota. |
| Theming | 3 | Claro e escuro coerentes, tokens usados. Única fuga visual: células vazias de grade mostrando a cor de borda (V15). |
| Responsivo | 2 | Sem rolagem horizontal da página a 390px, mas a navegação quebra: abas cortadas nas páginas estreitas (V1) e trilha sem ancestrais no celular (V2). Botões de 28px. |
| Integridade de implementação | 3 | `impeccable detect` não achou nada (0 achados nos `.tsx` de `(authenticated)` e `shared/components`, 0 em `/pt-br/sign-in` a 390x844). O desvio está nos estados: vazio e erro com formatos diferentes por tela. |
| Total | 11/16 | Quatro dimensões medidas. Faixa "Aceitável" quando proporcionalizada. |

O detector vazio não prova que o código está limpo: ele não julga layout nem estados.

### Heurísticas de Nielsen (critique)

Execução degradada, num contexto só (subagente delegado, sem ferramenta de subagente), sem overlay e sem
snapshot persistido.

| # | Heurística | Nota | Ponto principal |
|---|---|---|---|
| 1 | Visibilidade do estado | 3 | Card em Aguardando PR com PR aberta mostra "Parado" (V8). |
| 2 | Correspondência com o mundo real | 3 | Status crus em inglês na copy (V4). |
| 3 | Controle e liberdade | 3 | Parar ciclo e descartar proposta pedem confirmação. Sem caminho de volta ao quadro no card pelo celular (V2). |
| 4 | Consistência e padrões | 2 | Selos (V7), vazios (V6) e largura de página (V1) mudam de tela para tela. |
| 5 | Prevenção de erro | 3 | "Iniciar ciclo com 0 specs" habilitado (V12). |
| 6 | Reconhecimento em vez de memória | 3 | Modo Kanban/Lista não fica na URL (V25). |
| 7 | Flexibilidade e eficiência | 3 | Busca com `⌘K`, menu de ações por teclado em cada card. |
| 8 | Estética e minimalismo | 3 | Densidade boa. Texto repetido no quadro vazio (V14) e meta em fila de pontos (V13). |
| 9 | Recuperação de erro | 2 | 404 de board e card só mostram um UUID, sem ação (V3). Senha errada só em toast (V10). |
| 10 | Ajuda e documentação | 3 | Explicações curtas em cada tela (membros, credenciais, configuração). |
| Total | | 28/40 | |

### Leitura do Hallmark (audit, App screens)

- Para que serve: quem opera o pipeline acompanha cards entre etapas e decide o que depende dele.
- O que funciona e fica: o quadro de colunas com contagem, o diálogo de disparo com comando, modelo,
  branch e limite, e a linha do tempo do card agrupada por etapa. Contraste e foco estão no piso.
- O que parece gerado: meta strings unidas por ponto médio (gate 10, 13 arquivos), rótulo-sobretítulo
  "Descobertas" acima do H1 da descoberta (gate 9) e selos com ponto decorativo em parte dos estados.
- O que está quebrado: navegação das páginas estreitas e do celular (V1, V2), estados de erro sem saída
  (V3) e a regra de quatro estados por região, que cada tela cumpre de um jeito (V6).

`sloplint` não rodou: o projeto não tem o carimbo Hallmark no CSS e a auditoria foi julgada pelos prints,
como o verbo `audit` prevê.

## Achados

| id | sev. | tela | tema / viewport | o que foi observado | `arquivo:linha` provável | padrão | skill / regra |
|---|---|---|---|---|---|---|---|
| V1 | alta | Configuração, detalhe da descoberta | ambos / desktop | Nas páginas com `width="narrow"`, a navegação do board fica dentro do container de 848px. A aba "Quadro" aparece cortada como "adro" (`scrollLeft` 27), "Minhas credenciais" vira "Minhas credenc", a busca encolhe. Nas outras abas a mesma navegação ocupa 1377px, então a página muda de largura ao trocar de aba. | `apps/app/shared/components/ui/Container.tsx:150-158` (a classe estreita envolve também o `header`), `apps/app/shared/components/ui/pageLayout.ts:7`; consumidores `settings/BoardSettingsClient.tsx:120`, `discoveries/[discoveryId]/DiscoveryDetailClient.tsx:100` | responsivo | Impeccable audit (responsivo), Hallmark App screens (shell do projeto) |
| V2 | alta | todas com trilha; card | ambos / 390px | No celular a trilha esconde todos os itens anteriores (`display: none`) e mostra só a página atual, sem link. No card, que não tem a navegação do board, o único caminho para o quadro é o botão voltar do navegador; o logo leva à lista de boards. | `apps/app/shared/components/ui/Header.tsx:32-45` (`hidden md:block`, `hidden md:inline-flex`) | responsivo | Impeccable critique (H3), web-design-guidelines (navegação) |
| V3 | alta | board e card inexistentes | escuro / desktop | `/boards/nao-existe` mostra "Board não encontrado. (Código do erro: 036d12ed-…)" numa caixa tracejada, sem botão. Título "Quadro", trilha "Boards > Quadro" e as abas do board continuam lá, todas apontando para um board que não existe. No card: título "Card", mesma mensagem com UUID. | `packages/shared/utils/helpers/handleClientError.ts:5` (anexa o `requestIdLabel`); estado de erro de `BoardClient.tsx` e `CardDetailClient.tsx` | erro | Hallmark (estado de erro diz o que fazer), Impeccable critique (H9) |
| V4 | média | novo board, quadro (Kanban e Lista) | ambos / desktop | Valores crus do frontmatter na copy: "Specs approved de specs/BACKLOG.md" na prévia das colunas, "Depende de slack-alerts (proposed)" e "Bloqueada: status deferred" nos cards não prontos. | `BoardColumnsPreview.tsx:186` com `boards.ts:76`; `cardBlockerMessage.ts:34-38` com `boards.ts:230-231` | copy | regra de ouro 2 (texto via dicionário), Impeccable critique (H2) |
| V5 | média | detalhe do ciclo | ambos / desktop | A atividade do ciclo mostra markdown cru: "Executor de teste: \`/analyze dark-theme\` iniciado na branch \`feat/dark-theme\`." A linha do tempo do card mostra o mesmo evento com `code` renderizado. | `(components)/CycleActivity.tsx:18` (primeira linha como texto puro) e `:70` | copy | Impeccable critique (H4) |
| V6 | média | Atividade, Ciclos, Descobertas, Credenciais, colunas do quadro | ambos / desktop | Cinco formatos de vazio: Atividade usa ícone, título e texto centralizados no meio da tela (topo em ~y500); Ciclos usa uma linha da tabela "Nenhum ciclo ainda."; Descobertas, Credenciais e Ciclo usam caixa tracejada com uma frase; as colunas usam três textos ("Nenhum card", "Arraste um card de Tarefas para cá." e um texto próprio por coluna). Só Rascunhos aponta uma ação. | `activity/BoardActivityClient.tsx`, `cycles/BoardCyclesClient.tsx`, `boards.ts:190-191` | estado vazio | Hallmark App screens (vazio diz o que cabe ali e a ação que preenche) |
| V7 | média | quadro, card, ciclo, descoberta, membros | ambos / desktop | Selos com ponto colorido: "Aberta", "Concluída", "Proposta", "Aprovada", "Rodando", "Terminado", "Pesquisando", "Adiada". Sem ponto: "Rascunho", "Parado", "Dono", "Para decidir", "Padrão do repositório". Na tabela do ciclo o estado da spec vira palavra minúscula colorida ("rodando", "pronta", "feita"). O mesmo fim aparece como "Terminado", "Terminados", "Concluída" e "Concluído". | `Badge` do design system; `CycleStatusBadge.tsx`, `CycleProgressTable.tsx` | selo | Hallmark gate 10 (ponto decorativo), Impeccable critique (H4) |
| V8 | média | card | ambos / desktop e 390px | Card em Aguardando PR, PR aberta e checks passando: selo cinza "Parado" ao lado do título; a caixa "O que acontece agora" diz "Nada pendente agora."; abaixo dela, solto, "Aguardando o merge". O estado real (o merge é humano) fica em texto de 12px fora da caixa. | `(components)/cardRunReason.ts:44`; cabeçalho de `cards/[slug]/CardDetailClient.tsx` | selo | Impeccable critique (H1) |
| V9 | média | Descobertas | ambos / desktop | Os grupos não têm nome acessível próprio: toolbar lida como "Código do repositórioBacklog e specs atuaisPesquisa na web", radiogroups como "EquilibradoProdutoExperiência de devConfiança" e "358". O `FormLabel` não nomeia o `ToggleGroup`. A trilha do grupo ocupa a largura toda com as opções coladas à esquerda. | `(components)/DiscoveryToggleField.tsx:57-103` | foco | web-design-guidelines (rótulo de grupo), Impeccable audit (ARIA) |
| V10 | média | sign-in | escuro / 390px | Submeter vazio mostra "Email inválido" e "A senha deve ter pelo menos 6 caracteres", em vez de pedir os campos. Senha errada só aparece em toast ("Senha incorreta."), embaixo da tela, longe do formulário. O placeholder da senha é "••••••••" e parece preenchido. "Email" aqui, "E-mail" na conta. | `packages/internationalization/translations/apps/app/pages/signIn/index.ts:8,15-16` | erro | Impeccable critique (H9), web-design-guidelines (erro junto do campo) |
| V11 | média | quadro (Kanban) | ambos / desktop | A coluna "Não prontas" tem barra de rolagem própria dentro da página que também rola. O título de grupo "Dependências não entregues" quebra em duas linhas e a contagem quebra em "2 / specs". | `(components)/NotReadyCards.tsx:161` | densidade | Impeccable audit (responsivo) |
| V12 | média | novo ciclo | escuro / desktop | "Iniciar ciclo com 0 specs" fica habilitado; o erro "Escolha pelo menos uma spec." só aparece depois do clique. A dica diz "Toque para escolher" no desktop. | `cycles/new/NewCycleClient.tsx`; `boards.ts:491` | erro | Impeccable critique (H5) |
| V13 | baixa | quadro, card, wizard, ciclo, configuração | ambos / desktop | Meta em fila de pontos médios, por exemplo "agent-board-demo/sample-app · base main · Backlog sincronizado em … · 1 rodando · 0 na fila", que quebra como "· 1 / rodando". 13 arquivos em `boards/(components)`. | `(components)/BoardSummaryLine.tsx` e os demais com `·` | densidade | Hallmark gate 10 |
| V14 | baixa | quadro vazio | escuro / desktop | "Backlog ainda não sincronizado" aparece na linha de resumo e de novo como título do banner logo abaixo. | `(components)/BoardSummaryLine.tsx` | copy | Impeccable critique (H8) |
| V15 | baixa | novo board (regras) | ambos / desktop | 7 itens em 3 colunas: as duas células vazias da última linha aparecem como bloco cinza, a cor de `bg-border` vazando pelo `gap-px`. | `(components)/BoardRulesSummary.tsx:67` (mesmo padrão em `BoardRolesGuide.tsx:23` e `CycleSummary.tsx:94`) | densidade | Impeccable audit (theming) |
| V16 | baixa | quadro | ambos / desktop e 390px | Botão "Aprovar" com 28px de altura; o "+" de Rascunhos usa `size="icon-xs"`. O escopo App screens pede 32 a 40px com área de toque de 44px. | `(components)/BoardColumn.tsx:145` | responsivo | Hallmark App screens (densidade), Impeccable audit (alvo de toque) |
| V17 | baixa | quadro | claro / desktop | O `radiogroup` "Modo de exibição do quadro" ganha uma parada de Tab própria, depois do rádio "Kanban", sem anel (outline `none`, sem sombra). O mesmo acontece com a `tablist` do card. | seletor Kanban/Lista em `BoardClient.tsx` | foco | Hallmark Floor 6, Impeccable audit (teclado) |
| V18 | baixa | diálogo de disparo | escuro / desktop | Durante o envio, "Disparar Análise" vira só um spinner, sem texto. | `(components)/TriggerStageDialog.tsx` | carregamento | web-design-guidelines (botão de carregamento mantém o rótulo) |
| V19 | baixa | card, descoberta, membros | ambos / desktop e 390px | Caminhos quebram no lugar errado: "specs/features/search-cards." / "md" no painel Detalhes, "orchestrator.ts:" / "1" na descoberta, "qa-" / "polish" na tabela de membros no celular. | painel Detalhes de `CardDetailClient.tsx`; propostas de `DiscoveryDetailClient.tsx`; `members/BoardMembersClient.tsx` | responsivo | Impeccable audit (responsivo) |
| V20 | baixa | card | qualquer | Título da aba "Card \| agent-board" em vez do título do card. | metadata de `cards/[slug]/page.tsx` | copy | web-design-guidelines (título do documento) |
| V21 | baixa | novo board | qualquer | Três botões "Escolher" com o mesmo nome acessível, sem o repositório no nome. | `new/NewBoardClient.tsx` | foco | web-design-guidelines (nome acessível) |
| V22 | baixa | card, novo board | ambos / desktop | "Sincronizar agora" (painel da PR) e "Trocar repositório" (wizard) aparecem como texto sem borda ao lado de botões contornados; leem como rótulo, não como ação. | `(components)/CardPullRequest.tsx`; `new/NewBoardClient.tsx` | consistência | Impeccable critique (H4) |
| V23 | baixa | detalhe da descoberta | ambos / desktop | Rótulo "Descobertas" acima do H1, repetindo a trilha logo acima. | `discoveries/[discoveryId]/DiscoveryDetailClient.tsx` | copy | Hallmark gate 9 (sobretítulo) |
| V24 | baixa | notificações, runners | escuro / desktop | Todo item de notificação tem ícone "info" mais o ponto de não lida; texto "1 de 1 specs concluídas". O popover de runners mostra `agent-board-runner start` sem o botão Copiar que Credenciais tem. | popover de notificações e de runners do cabeçalho | copy | Impeccable critique (H4) |
| V25 | baixa | quadro | qualquer | Alternar Kanban e Lista não muda a URL; recarregar ou compartilhar perde o modo. | seletor Kanban/Lista em `BoardClient.tsx` | consistência | Hallmark App screens (estado na URL) |

Contagem: 3 altos, 9 médios, 13 baixos.

Tela pública, só registro: no celular, o print do produto no hero da landing fica ilegível a 390px e mostra
o botão primário em índigo, que o app não usa mais desde a `design-overhaul`. Fica fora desta fatia.

O que está bom e deve ficar: contraste AA em tudo que medi, anel de foco com o `--signal` em quase todo
controle, rótulos acessíveis completos nos cards ("Ações de Busca por texto nos cards", "Aprovar Avisos de
ciclo"), confirmação antes de parar ciclo e descartar proposta, e nenhuma rolagem horizontal da página no
celular.

## Achados por padrão

| Padrão | Achados | Onde corrigir |
|---|---|---|
| Responsivo e navegação | V1, V2, V16, V19 | `Container.tsx` (tirar o `header` da largura estreita), `Header.tsx` (no celular, mostrar ao menos o pai imediato como link), tamanho dos botões no `Button` do design system ou nos consumidores |
| Estado de erro | V3, V10, V12 | um estado de erro compartilhado no `Container` que diga o que houve e ofereça a saída (voltar aos boards ou ao quadro), com o código do erro em segundo plano; erro de login junto do formulário |
| Estado vazio | V6, V14 | um `EmptyState` único do design system (título, uma frase, ação opcional), usado em Atividade, Ciclos, Descobertas, Credenciais e colunas, mais um texto só para coluna de etapa vazia |
| Selo de status | V7, V8 | um mapa estado → variante do `Badge` com regra única de ponto (ou ponto para todos os estados vivos, ou para nenhum) e um vocabulário único para "terminado"; selo do card derivado de `cardRunReason` |
| Copy | V4, V5, V13, V20, V23, V24 | dicionário pt-br: traduzir os status do frontmatter antes de interpolar, renderizar a linha de atividade do ciclo com o mesmo componente de markdown inline do card, separar meta em itens em vez de pontos |
| Foco e nome acessível | V9, V17, V21 | `DiscoveryToggleField` (ligar `aria-labelledby` ao rótulo), seletor Kanban/Lista (o grupo não recebe Tab), nome com contexto nos botões "Escolher" |
| Densidade | V11, V15 | `NotReadyCards` (título e contagem sem quebra, sem rolagem interna), grades `gap-px` com células vazias da cor do cartão |
| Carregamento | V18 | `Button` com estado de carregamento que mantém o rótulo |
| Consistência | V22, V25 | variante de botão nas ações secundárias e modo de exibição em query param |
