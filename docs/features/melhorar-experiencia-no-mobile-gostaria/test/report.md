# Relatório de teste: melhorar a experiência no celular

Branch `feat/melhorar-experiencia-no-mobile-gostaria` (não protegida). O diff é só front (`apps/app` e
`packages/design-system`), sem SDK, API, i18n nem `error.code`. A superfície de runtime existe, então o app foi
dirigido com o `agent-browser` numa pilha própria, em 390 e 360 px (e 700 px para o menu) e 1280 px, nos temas claro
e escuro.

**Veredito: aprovado com ressalvas.** Nenhum defeito alto. Um defeito médio novo (texto cortado numa linha de membro
em 360 e 390 px) e um achado fora do diff (menu do perfil não abre dentro da folha), que se repete na base. Três
itens do roteiro ficaram sem verificação por falta de estado no emulador.

## Cobertura automatizada

| Comando | Resultado |
|---|---|
| `pnpm --filter app test` | 232 arquivos, 2057 testes, todos passaram (inclui o teste novo) |
| `pnpm --filter @repo/design-system test` | 18 arquivos, 176 testes passaram |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm --filter @repo/design-system typecheck` | sem erro |
| `pnpm check` | 1684 arquivos, nenhum problema |
| `pnpm turbo run test` | 13 de 13 tarefas ok (12 em cache) |
| `pnpm test` (raiz) | **falhou só em `api#test:emulator`**: ver abaixo |
| `pnpm --filter api test apiErrorCodes` | não se aplica: o diff não adiciona `error.code` |

`pnpm test` na raiz: o `api:test:emulator` recusou rodar com "Firestore e Storage emulators must be either both
running or both stopped". Há um processo `java` de outro projeto escutando na porta 8080 (a do emulador do
Firestore) fora da minha pilha. Não o derrubei, porque a regra é só encerrar o que o `stack:down` registrou. O
`api:test` normal (201 arquivos, 2717 testes) passou. Em uma rodada anterior do `pnpm test` o `app:test` também saiu
com falha sem imprimir saída; foi o turbo cancelando a tarefa quando o emulador falhou. Rodado sozinho, passou. A
falha da raiz é de ambiente, não do diff.

### Teste criado

`apps/app/__tests__/boardStagesTableStack.test.tsx` (2 testes): `BoardStagesTable` repete o título das colunas
seguintes em cada linha (rótulo `span.md:hidden`, sem repetir a primeira coluna) e o `thead` leva `max-md:hidden`. É o
buraco que deixou a omissão de `stackOnMobile` passar na revisão. Faixa barata, sem mocks nem processo externo.

### Decisões de custo

- `Table` (`design-system`): já tinha dois casos em `table.test.tsx` (modo empilhado e "sem stackOnMobile"). Não
  acrescentei teste de infra; a prova do layout por breakpoint é o `agent-browser`, porque o jsdom não aplica media
  query.
- `BoardMembersTable` e tabela de etapas de `FlowMetricsTables`: não criei teste novo. O de membros já cobre troca de
  papel e cancelar convite (`boardMembersChangeRole`, `boardMembersCancelInvite`); o layout empilhado foi medido no
  app. Não criei teste para essas duas passando a prop: o padrão do teste novo vale para elas, mas o ganho marginal
  não pagou o custo de montar os mocks de hooks de membros.
- `MobileNavMenu`, `BoardSectionNav`, `RunnersStatus`: já têm teste no diff do develop. Sem teste novo.
- Nenhum teste da faixa cara (emulador, regras, sessão) foi criado: o diff não toca infra.

## Verificar no `/test` (lista do `review.md`)

| # | Item | Veredito | O que foi medido |
|---|---|---|---|
| 1 | Etapas empilhadas | **confirmado** | 390 px (escuro) e 360 px (claro): linhas com `display: flex`, 215 px de altura, cabeçalho oculto, `scrollWidth` do documento igual a `clientWidth` (390 e 360). "Comando e agente" e "Retrabalho volta para" quebram linha no rótulo sem sobrepor o valor. |
| 2 | Membros empilhados | **derrubado em parte** | Sem rolagem lateral da página (360 px). O gatilho "Ações de qa-writer" ficou visível em x 153–181. Mas o texto "convidado em 19 de dez. de 2026, 12:25" na linha "Conferido" do convite pendente aparece cortado ("convidado em 19 de dez. de 2"): `scrollWidth` do wrapper 398 contra `clientWidth` 326. Causa provável: `whitespace-nowrap` em `BoardMembersTable.tsx:212`. O gatilho tem 28 × 28 px. Troca de papel de membro ativo: 🔒 (só havia dono e convite pendente). |
| 3 | Folha: largura, sem par de itens, 40 × 40 | **confirmado** | Folha de 72 px a 390, 360 e 700 px. Nenhum `top` repetido entre os dez itens. Fechar, seções, notificações, configuração, tema e perfil: 40 × 40. Runners: 45 × 40 (com a contagem "0"). Todos são filho direto da `<section>`, então o `*:min-h-10 *:min-w-10` pegou. |
| 4 | Popovers a partir da folha | **confirmado em parte** | Runners (x 25–377) e notificações (x 12–378) abrem dentro de 390 px. Perfil: 🔒, ver achado fora do diff. |
| 5 | Fora de um board | 🔒 **não verificável** | Não abri a folha na lista de boards. O código esconde as seções sem `boardId`. |
| 6 | Kanban com rolagem própria | **confirmado** | Coluna "Não prontas" a 390 px: corpo com `scrollHeight` 819 e `clientHeight` 494 antes de clonar. Depois de clonar os cards 8 vezes no DOM: `scrollHeight` 7387, `clientHeight` 494, e `scrollHeight` do documento continuou 860. `overflow-y: auto`. `scroll-snap-type: x mandatory` e, ao pedir `scrollTo({left:150})`, o quadro voltou ao snap em 0 com a coluna mantendo a rolagem de 1500. Coluna mínima de 384 px com banners altos: 🔒, não montei o caso. O documento tem 860 px contra 844 de viewport (16 px de rolagem vertical da página no celular, mesma altura no quadro quase vazio): achado baixo. |
| 7 | Toggle e ordenação | **confirmado** | A 390 px: Kanban/Lista 40 × 40, "Ordem do quadro" 130 × 40, "Resultado" 86 × 40. A 1280 px: 28 px de altura. |
| 8 | Botões de execução do card | 🔒 **não verificável** | O card aprovado ("Nada pendente agora") não renderiza `data-run-controls`; o botão exige runner online e uma ação disponível. A leitura do código mostra `max-md:w-full max-md:*:flex-1 md:justify-end`. |
| 9 | Progresso do ciclo | **confirmado, com achado baixo** | 360 px, `scrollLeft` 200: a coluna fixa permanece em x = 1, fundo opaco nos dois temas (escuro `lab(6.7…)`, claro `lab(100 0 0)`), `border-right` de 1 px presente. A célula "Tarefa" do cabeçalho usa `bg-muted` (claro `lab(95.4…)`) e o resto do cabeçalho é transparente sobre a faixa: a célula fixa fica um tom mais escura que o cabeçalho. Visível no print em tema claro. |
| 10 | Métricas | **confirmado em parte** | 360 px: "Por etapa" empilhada, cartões e "Intervenções por tipo" dentro da largura, `scrollWidth` 360. "Falhas por motivo" só foi vista vazia ("Nenhuma falha no período"); com dado: 🔒. |
| 11 | Desktop a 1280 px | **confirmado** | Barra com "Quadro, Ciclos, Descobertas, Números" em texto; gatilho de runners com o texto "Nenhum runner online" (153 px); Etapas e Membros com 6 colunas, `thead` em `table-header-group` e linhas `table-row`; quadro com `snap: none`, `align-items: stretch` e documento sem rolagem (800 de 800); toggle de 28 px; ciclo sem nenhuma célula `sticky`. Botões de execução à direita: 🔒 (item 8). |
| 12 | Leitor de tela no Safari | 🔒 **não verificável** | Sem Safari nem VoiceOver nesta máquina. Segue como conferência manual. |

"A verificar" do handoff: os itens 1 a 12 acima os cobrem; o item 4 do handoff (entre 640 e 767 px o gatilho de
runners mostra só ícone e contagem) foi **confirmado** a 700 px: o `textContent` do gatilho na folha é "0".

## Achados

### Defeito médio (não bloqueia, mas deve voltar ao `/develop`)

- **Texto cortado em linha de membro com convite pendente.** `BoardMembersTable.tsx:212` tem
  `whitespace-nowrap` num `span`. No modo empilhado a coluna de valor tem cerca de 178 px e o texto
  "convidado em 19 de dez. de 2026, 12:25" não cabe, então a linha ganha rolagem lateral dentro do cartão (398 px
  contra 326). Correção sugerida: `max-md:whitespace-normal` nesse span. Não corrigi: é código de produção.
  O critério "trocar papel sem rolar de lado" não é afetado, porque o gatilho fica à vista.

### Fora do diff (pré-existente)

- **Menu do perfil não abre dentro da folha do celular.** Ao tocar no avatar, a folha fecha e nenhum `role=menu`
  aparece. Repeti com a base (`MobileNavMenu.tsx` do commit `68952efd`, antes do diff): comportamento igual. Não é
  regressão. Pode ser limitação do driver (outros menus do Radix só abriram pelo teclado), mas o teclado também
  fechou a folha no perfil. Vale uma investigação separada, porque é onde fica o "Sair" no celular.

### Qualidade visual (Impeccable)

Rodei `critique` e `audit` por inspeção nos prints e nas medições, no modo Operate. `impeccable detect` e
`sloplint` não foram executados.

| Dimensão | Nota (0–4) | Comentário |
|---|---|---|
| Acessibilidade | 3 | Nomes acessíveis e foco corretos nos itens medidos. O gatilho de ações dos membros tem 28 × 28 px (abaixo de 40). |
| Tema claro e escuro | 4 | Folha, tabelas empilhadas, ciclo e quadro legíveis nos dois temas; fundo da coluna fixa opaco. |
| Responsivo | 3 | Sem rolagem lateral da página em 360 e 390 px. O texto cortado do convite pendente derruba um ponto. |
| Consistência e estados | 3 | Estados vazio e carregando preservados; a célula "Tarefa" do cabeçalho do ciclo destoa. |
| Anti-padrões | 4 | Nada novo. |

Achados médios e baixos:

- **Médio** · Configurações > Membros, 360 e 390 px, claro: texto cortado, descrito acima
  (`BoardMembersTable.tsx:212`).
- **Médio** · Configurações > Membros, 360 px: gatilho "Ações de qa-writer" com 28 × 28 px; o plano pediu 40 px só
  para toggle e ordenação, então não é regressão. Provável `ActionsMenu`.
- **Baixo** · Ciclo > Andamento, claro: célula fixa "Tarefa" um tom mais escura que o cabeçalho
  (`CycleProgressTable.tsx:108`, `bg-muted` contra o cabeçalho transparente).
- **Baixo** · Quadro a 390 px: documento 16 px mais alto que a viewport. Provável
  `h-[calc(100dvh-var(--board-top,18rem)-1rem)]` em `BoardColumns.tsx:353`.
- **Baixo** · Lista a 390 px: "Sincronizar backlog", "Pausar disparos" e "Nova tarefa" medem 32 px de altura; fora do
  corte da spec.

## Critérios de aceite

| Critério | Status | Meio |
|---|---|---|
| Folha do menu estreita, sem linha com dois itens | ✅ | e2e, 390/360/700 px, claro e escuro |
| Folha fora de um board | 🔒 | não coberto |
| Popovers abertos a partir da folha cabem na tela | ❌ perfil (pré-existente); ✅ runners e notificações | e2e |
| Tabela de etapas empilhada | ✅ | e2e + teste novo |
| Tabela de membros empilhada e ação alcançável | ❌ texto cortado (médio); ✅ ação à vista | e2e |
| Troca de papel de um membro ativo | 🔒 | sem membro ativo no emulador; unit cobre a troca |
| Coluna do kanban com rolagem própria | ✅ (384 px com banner 🔒) | e2e |
| Toggle e ordenação com 40 px | ✅ | e2e |
| Botões de execução do card | 🔒 | sem runner online |
| Progresso do ciclo com coluna fixa | ✅ (achado baixo no cabeçalho) | e2e |
| Métricas legíveis em 360 px | ✅ (falhas com dado 🔒) | e2e |
| Desktop sem mudança | ✅ (botões de execução 🔒) | e2e |
| Tabelas sem `stackOnMobile` não mudam | ✅ | unit (`table.test.tsx`) |
| Texto no dicionário e nome acessível | 🔒 | Safari com VoiceOver; nome acessível ✅ nos itens medidos |

## Lacunas herdadas

| Lacuna | Veredito |
|---|---|
| Nenhum teste confere que as três tabelas passam `stackOnMobile` (review) | **Fechada em parte**: `BoardStagesTable` coberta pelo teste novo; membros e métricas continuam sem teste de prop. O e2e confirmou o resultado visual nas duas. |
| Layout por breakpoint sem teste automatizado (handoff) | **Continua aberta**: o jsdom não aplica media query; medido com o `agent-browser`. A suíte Playwright (`pnpm e2e`) não foi estendida. |
| `stackOnMobile` sem teste de carregando e vazio (handoff) | **Continua aberta.** Vazio de "Falhas por motivo" visto no app (linha única, dentro da largura). |
| "Tabela sem a prop não muda" também no DOM de `thead`/`tbody` (review) | **Continua parcial**: o teste existente cobre só a ausência do rótulo. |
| Leitor de tela no Safari | **Continua aberta**, só manual. |

## Ambiente do e2e

- `pnpm stack:up` (JDK 21 via `JAVA_HOME=/opt/homebrew/opt/openjdk@21`): app em 57702, API em 57703, Auth em
  57704, Firestore em 57705, Storage em 57707 (reservadas também 57706, 57708 e 57709).
- `pnpm stack:down`: saída "pilha derrubada; portas 57702 a 57709 liberadas", e conferi as cinco portas principais
  com `lsof`: nenhuma respondia. Saída 0.
- Um `java` de outro projeto escuta em 8080; não o toquei.

## Estado de dev alterado

Só no emulador, que morreu com o `stack:down`: seed (`user@example.com`, `user2@example.com`, senha de seed
documentada em `docs/SETUP.md`), conta de GitHub de QA `qa-mobile@example.com` criada pelo popup, board
`agent-board-demo--sample-app`, backlog sincronizado, convite a `qa-writer`, card `slack-alerts` aprovado e um ciclo.
Nenhum projeto Firebase real foi tocado, então não há conta nova para o `docs/PRE-PRODUCTION.md`. Modifiquei
temporariamente `MobileNavMenu.tsx` para comparar com a base e o restaurei (`git checkout`); o working tree só tem o
teste novo.

## Evidências

Prints em `docs/features/melhorar-experiencia-no-mobile-gostaria/test/e2e/` (ignorados pelo `.gitignore`; o texto
acima é a prova). Doze foram enviados ao card com `agent-board-upload`: menu (claro e escuro), etapas (claro e
escuro), membros (claro), kanban no celular (claro e escuro), ciclo (claro e escuro), números (escuro), lista (claro)
e kanban desktop (escuro). Dados de QA fictícios, sem pessoa real.

## Roteiro manual

Está em `test/criterios-aceite.md`.

## Correção posterior ao QA

O `span` de `BoardMembersTable.tsx:212` passou a usar `max-md:whitespace-normal md:whitespace-nowrap`, que resolve o texto cortado do convite pendente abaixo de `md`. A correção passou em `pnpm check`. Não foi medida de novo no browser, porque a pilha já tinha sido derrubada; o critério de membros segue como ❌ até a próxima passada visual.
