---
id: preciso-que-voce-faca-melhorias
title: Usabilidade do board, detalhes em modal ou painel e "tarefa" no lugar de "spec"
status: done
value: alto
effort: G
audience: time
phase: 3
area: [apps/app, packages/internationalization, packages/design-system]
depends_on: []
contends_on: ["apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSectionNav.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/BoardClient.tsx"]
feature: preciso-que-voce-faca-melhorias
updated: 2026-12-09
---

# Usabilidade do board, detalhes em modal ou painel e "tarefa" no lugar de "spec"

> **Resumo**
> - **O quê:** um pacote de oito ajustes de usabilidade no app. O principal é escolher como abrir o detalhe de uma tarefa, ciclo ou descoberta (página inteira, modal ou painel lateral), com a escolha guardada no navegador. Junto vêm o detalhe reorganizado em abas com a atividade ao lado, links diretos no ciclo e na descoberta, "tarefa" no lugar de "spec" na interface, rascunho preservado no diálogo de nova tarefa, cabeçalho mais enxuto e menu lateral nas telas de configuração e de credenciais.
> - **Por quê:** hoje todo detalhe troca de página, e voltar ao board custa um clique e a posição da rolagem. O detalhe do card esconde a spec atrás de uma aba e põe a atividade no meio da coluna principal. Fechar o diálogo de nova spec apaga o texto. O cabeçalho repete o nome do board três vezes, e as telas de configuração e de credenciais são uma pilha longa de cartões com muito texto.
> - **Status:** `done` · valor alto · esforço G · time
> - **Próximo passo:** nenhum. Entregue pela PR #42, mergeada em `main` em 2026-12-03; a conferência está na seção "Entrega".

## Problema

Quem acompanha o board passa a maior parte do tempo indo e voltando entre o board e o detalhe de um card. Cada
ida é uma navegação de página: o board perde a rolagem e o contexto, e comparar dois cards exige abrir e voltar
duas vezes. Ciclos e descobertas têm o mesmo problema, e de dentro deles não dá para abrir a spec de uma linha
da tabela.

No detalhe do card, a spec, que é o que a pessoa mais lê, fica numa aba secundária. A linha do tempo ocupa a
coluna principal, e os artefatos ficam num painel à direita. No ciclo, decisões, "Para revisar" e atividade
aparecem empilhados em duas colunas, e na descoberta só o selo de status leva à spec aceita.

Há atritos menores que somam: o texto digitado em "Nova spec" some ao clicar fora do diálogo (já registrado no
`BACKLOG.md`, em "Precisam de decisão"); o botão "Convidar" fica desalinhado do campo; e as telas de
configuração e de credenciais pedem rolagem longa para achar uma seção, com parágrafos de ajuda sempre à vista.

## O que já existe no repo

Caminhos relativos a `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`, salvo indicação.

- `(pages)/[id]/cards/[slug]/CardDetailClient.tsx:395` (`CardActivity`): abas "Linha do tempo" (padrão) e
  "Spec"; num rascunho, a segunda aba vira "Artefatos". Em `:525` (`CardPageBody`), a coluna principal tem
  próximo passo, controles de execução e as abas; o `aside` (`:580`) tem PR, detalhes e artefatos.
- `(components)/SpecDraftDetail.tsx:134` (`RequestPanel`): o pedido e os anexos só aparecem no card em Rascunhos.
- `(pages)/[id]/cycles/[cycleId]/CycleDetailClient.tsx:75`: resumo, tabela de progresso e, abaixo, decisões
  numa coluna e "Para revisar" mais atividade em outra.
- `(components)/CycleProgressTable.tsx:107`: o título da spec na tabela é texto, sem link.
- `(components)/DecidedProposalList.tsx:40`: na descoberta, só o selo "Aceita" é link para o card; o título
  (`:31`) não. Não há filtro na lista.
- `(components)/BoardSearchDialog.tsx:174`: a busca abre o resultado com `router.push`, sempre em página inteira.
- `(components)/NewSpecDialog.tsx:210`: fechar o diálogo chama `reset()` e descarta texto e anexos.
- `(components)/InviteMemberForm.tsx:89`: o botão usa `md:mt-[1.375rem]` para compensar a altura do rótulo; o
  alinhamento depende desse número.
- `(components)/BoardSectionNav.tsx:96`: a navegação entre seções (Board, Ciclos, Descobertas, Membros,
  Configuração, Credenciais) fica no corpo da página, com a busca à direita. Cada seção repete o componente.
- `(pages)/[id]/BoardClient.tsx:212`: o cabeçalho do board empilha a navegação, o título com o nome do board e a
  linha de resumo (`(components)/BoardSummaryLine.tsx`); o `Header` de `apps/app/shared/components/ui/Header.tsx`
  já mostra o nome do board no breadcrumb.
- `(pages)/[id]/settings/BoardSettingsClient.tsx` e `(pages)/[id]/credentials/BoardCredentialsClient.tsx`:
  seções empilhadas em `SettingsSection` e cartões, sem índice. O `SettingsHelp` mostra a ajuda como texto
  corrido.
- `apps/app/shared/lib/boardViewPreference.ts:8`: o modo Kanban/Lista do board fica num cookie, para o servidor
  renderizar o modo certo na primeira pintura. `apps/app/shared/lib/themePreference.ts:32` já usa `localStorage`.
- `packages/internationalization/translations/apps/app/pages/common/boards.ts`: cerca de cem ocorrências de
  "spec"/"specs" em textos visíveis. A coluna `tasks` já se chama "Tarefas" (`:176`).
- `packages/design-system`: `Dialog`, `Sheet`, `Tabs` e `Tooltip` do shadcn já estão no pacote. Os ícones do app
  vêm do `lucide-react`; o `react-icons` não é dependência de nenhum workspace.
- **Lacuna:** abrir detalhe sem sair do board, um detalhe que privilegia a leitura da spec, links diretos de
  ciclo e descoberta para a tarefa, rascunho que sobrevive ao fechar o diálogo, cabeçalho sem repetição e
  navegação por menu nas telas longas.

## Referências

- Busca e atalho, que passam a respeitar o modo de detalhe:
  [`adicionar-uma-barra-de-pesquisa`](../adicionar-uma-barra-de-pesquisa/spec.md).
- Direção visual do board: [`design-overhaul`](../../features/design-overhaul/spec.md) e
  [`docs/design/README.md`](../../design/README.md).
- Telas e specs que as constroem: [`docs/board/SCREENS.md`](../../board/SCREENS.md).
- Rotas interceptadas e paralelas do Next.js, caminho natural para abrir um detalhe por cima do board mantendo a
  URL: https://nextjs.org/docs/app/building-your-application/routing/intercepting-routes (consultado em
  2026-12-02).

## Proposta — corte de MVP

### 1. Modo de abrir o detalhe

- [x] No canto superior direito do detalhe de tarefa, ciclo e descoberta há um seletor com três opções em ícone,
      cada uma com rótulo acessível e dica ao passar o mouse: **Página inteira** (o comportamento de hoje),
      **Modal** e **Painel lateral**.
- [x] A escolha vale para os três tipos e fica guardada no `localStorage` do navegador. Sem escolha, o padrão é
      Página inteira.
- [x] **Modal:** o detalhe abre sobre a tela atual; clicar fora, `Esc` ou o botão de fechar devolvem a pessoa à
      tela de origem, na mesma rolagem.
- [x] **Painel lateral:** o detalhe abre num painel à direita, sem bloquear a tela de trás. A pessoa continua
      arrastando cards, rolando e abrindo menus. O painel fecha pelo botão de fechar ou é substituído ao abrir
      outro detalhe.
- [x] O modo vale para toda entrada que abre um detalhe: card no board (kanban e lista), linha das listas de
      ciclos e de descobertas, resultado da busca e os links novos dos itens 2b e 2c.
- [x] A URL muda para a do detalhe nos três modos. Recarregar a página ou abrir o link em outra aba mostra a
      página inteira; o botão voltar do navegador fecha o modal ou o painel.
- [x] Em telas pequenas (abaixo de `md`), Modal e Painel lateral ocupam a tela toda.

### 2. Conteúdo do detalhe

**a) Tarefa (card fora de Rascunhos)**

- [x] A coluna principal mostra, em abas, **Tarefa** (a spec, aba padrão), **Pedido** (texto e anexos, quando
      o card nasceu de um pedido) e **Artefatos**. O painel de artefatos da lateral deixa de existir.
- [x] A atividade (linha do tempo e comentários) vai para um bloco à direita com cara de conversa: mensagens em
      ordem cronológica, a mais recente embaixo, altura máxima e rolagem própria, campo de comentário fixo no
      pé do bloco. Ao abrir, o bloco já está rolado até o fim.
- [x] Próximo passo, controles de execução e perguntas pendentes continuam acima das abas. PR e detalhes do card
      ficam na lateral, acima da atividade.
- [x] No modal, no painel lateral e em telas estreitas, a atividade desce para baixo das abas, com a mesma altura
      máxima.

**b) Ciclo**

- [x] O título de cada linha da tabela de progresso é link para o detalhe da tarefa, aberto no modo escolhido.
- [x] Abaixo da tabela, abas **Decisões** e **Para revisar**, com a contagem no rótulo.
- [x] A atividade do ciclo vai para o bloco de conversa à direita, igual ao da tarefa.

**c) Descoberta**

- [x] Na lista de propostas decididas, o título de uma proposta aceita também é link para a tarefa, além do selo.
- [x] Um interruptor "Ocultar tarefas já iniciadas", desligado por padrão, esconde da lista as propostas
      aceitas cuja tarefa já saiu de Rascunhos. Proposta aceita com tarefa ainda em Rascunhos, proposta
      recusada e proposta pendente continuam visíveis.

### 3. "Tarefa" no lugar de "spec"

- [x] Todo texto visível do app troca "spec"/"specs" por "tarefa"/"tarefas": botões, títulos, dicas, colunas da
      tabela do ciclo, mensagens de erro (`apiErrors`), toasts e `aria-label`.
- [x] Nomes de código, `error.code`, rotas, o `board.yml`, a pasta `specs/` do repositório e os documentos em
      `docs/` não mudam.
- [x] A coluna "Tarefas" mantém o nome. Os textos ligados a ela passam a falar de tarefas aprovadas (por
      exemplo, a dica "Specs aprovadas, na ordem do board" vira "Tarefas aprovadas, na ordem do board").

### 4. Rascunho preservado em "Nova tarefa"

- [x] Fechar o diálogo (botão, `Esc` ou clique fora) guarda o texto digitado. Ao reabrir no mesmo board, o
      texto volta.
- [x] O texto fica no `localStorage`, por board, e é apagado quando a tarefa é criada ou quando a pessoa usa um
      botão "Descartar rascunho" no próprio diálogo.
- [x] Anexos já escolhidos não sobrevivem ao fechar: arquivo não cabe no `localStorage`. O diálogo avisa isso
      quando há anexo e a pessoa fecha.

### 5. Cabeçalho

- [x] O bloco com o nome do board como título (`h1`) sai das páginas das seções; o nome fica só no breadcrumb.
- [x] A navegação entre seções sobe para a barra superior, centralizada, em todas as seções do board.
- [x] Na seção Board, uma faixa logo abaixo da barra traz o status do board à esquerda (repositório, base,
      última sincronização, execuções), a busca ao centro e, à direita, Kanban/Lista, Sincronizar e Nova tarefa.
      As outras seções não têm essa faixa.
- [x] Em telas pequenas, a navegação vira um menu compacto na barra superior e a faixa quebra em linhas.

### 6. Convite de membro

- [x] No cartão "Convidar pelo login do GitHub", o botão "Convidar" fica alinhado à base do campo e do seletor de
      papel em qualquer largura, sem margem calculada à mão.

### 7. Configuração com menu lateral

- [x] A tela de configuração ganha um menu lateral com uma entrada por categoria (Arquivo do board, Etapas,
      Fluxo, Descoberta e as demais seções existentes). Clicar numa entrada mostra só aquela categoria; a
      categoria aberta aparece na URL, para recarregar e compartilhar.
- [x] Cada entrada do menu e cada título de seção têm ícone.
- [x] Em telas pequenas, o menu vira uma lista de seleção no topo.

### 8. Credenciais com menu lateral e menos texto

- [x] "Minhas credenciais" segue o mesmo modelo do item 7, com uma categoria por bloco de hoje (runners,
      credenciais de execução, tarefas agendadas).
- [x] Parágrafos de ajuda viram frase curta mais um ícone de ajuda; passar o mouse ou focar o ícone mostra o
      texto completo. O mesmo vale para a tela de configuração.
- [x] Ícones visuais nos títulos, nas linhas de status e nos botões principais das duas telas, todos do
      `lucide-react`, a biblioteca que o app já usa. O pedido citava `react-icons`; ele não entra.

### Fora do corte

- Lembrar o modo de detalhe por tipo de entidade. A escolha é uma só para os três, como pedido.
- Guardar a preferência de modo na conta da pessoa (Firestore). O `localStorage` resolve um navegador por vez.
- Abrir mais de um painel lateral ao mesmo tempo ou fixar o painel entre sessões.
- Renomear "spec" fora da interface: código, rotas, `board.yml`, pasta `specs/`, comandos do pipeline e
  documentação.
- Persistir anexos do rascunho entre aberturas do diálogo.
- Menu lateral nas outras seções (Membros, Ciclos, Descobertas).

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum. O modo de detalhe é preferência de tela, não domínio do board |
| `packages/sdk` | Nenhum. `CardDTO`, ciclos e descobertas já trazem o que as telas novas mostram |
| `apps/api` | Nenhum, salvo se o filtro da descoberta precisar do estado do card e ele não vier no DTO da descoberta. O `/analyze` confere |
| `apps/app` | Seletor e preferência do modo de detalhe; detalhe aberto como página, modal ou painel; reorganização dos detalhes de tarefa, ciclo e descoberta; rascunho em `localStorage`; cabeçalho e navegação na barra superior; menu lateral e ícones em configuração e credenciais; alinhamento do convite |
| `packages/design-system` | Possível ajuste no `Sheet` para o painel sem bloquear a tela de trás. Nenhuma dependência nova: os ícones vêm do `lucide-react` |
| `packages/internationalization` | Troca de "spec" por "tarefa" nos textos visíveis; rótulos do seletor de modo, das abas novas, do filtro da descoberta, do menu lateral e das dicas de ajuda |
| Infra/env | Nenhuma |

## Riscos e trade-offs

- **Tamanho.** São oito itens em telas diferentes. O `/analyze` deve propor a entrega em fatias, nesta ordem de
  menor risco: itens 3, 4 e 6; depois 5; depois 2; depois 1; por último 7 e 8. O item 1 depende do 2, porque o
  detalhe precisa caber num modal e num painel.
- **Painel sem bloquear a tela de trás.** O `Sheet` do shadcn é modal por padrão (foco preso e overlay). O
  painel precisa de foco gerenciado sem prender a página, e o arrastar do board precisa continuar funcionando
  com ele aberto. O `/test` confere arrastar um card com o painel aberto.
- **URL e rotas.** Abrir o detalhe por cima do board mantendo a URL pede rotas interceptadas do Next.js, que
  convivem com `[locale]` e com os grupos de rota do app. Se o custo for alto, o `/analyze` pode propor
  abrir o detalhe por estado do cliente com `history.pushState`, desde que o voltar do navegador feche o detalhe.
- **Preferência só no cliente.** Com `localStorage`, o servidor não sabe o modo. Não há problema na primeira
  pintura porque o modo só decide o que acontece ao clicar; a página inteira é sempre o que o servidor entrega.
- **Troca de nomenclatura.** Cerca de cem textos mudam de uma vez. Testes e a suíte E2E que procuram texto
  ("Nova spec", "specs") quebram e precisam ser atualizados junto.
- **Atividade com altura máxima.** Em telas baixas, um bloco de conversa curto demais esconde o campo de
  comentário. A altura máxima precisa considerar a altura da janela.
- **"Tarefa" em dois sentidos.** Com a coluna "Tarefas" mantida, um card em Rascunhos é uma tarefa mas não
  está em "Tarefas". Os textos em volta da coluna precisam deixar claro que ela guarda as tarefas aprovadas,
  na ordem do board.

## Sinais de pronto

- Com o modo Painel lateral escolhido, clicar num card do board abre o detalhe à direita; arrastar outro card no
  board continua funcionando; clicar em outro card troca o conteúdo do painel.
- Com o modo Modal, clicar fora fecha o detalhe e o board está na mesma rolagem de antes.
- Recarregar a página com o modal aberto mostra o detalhe em página inteira.
- Fechar e reabrir o navegador mantém o modo escolhido.
- O detalhe de uma tarefa abre na aba Tarefa, com a spec renderizada; a atividade aparece à direita, rolada até a
  mensagem mais recente.
- Na tabela de progresso de um ciclo, clicar no título de uma linha abre a tarefa no modo escolhido.
- Na descoberta, ligar "Ocultar tarefas já iniciadas" tira da lista as propostas aceitas cuja tarefa saiu de
  Rascunhos; desligado, que é o estado inicial, a lista fica como hoje.
- Nenhum texto visível do app contém "spec" (conferido por busca no dicionário pt-br), e a coluna continua
  "Tarefas".
- Escrever em "Nova tarefa", clicar fora e reabrir mostra o mesmo texto.
- O nome do board não aparece mais como título grande nas seções; a navegação entre seções está na barra
  superior.
- O botão "Convidar" fica alinhado ao campo em `sm`, `md` e `lg`.
- Configuração e credenciais mostram um menu lateral; cada entrada abre só a sua categoria; a ajuda aparece ao
  passar o mouse no ícone.

## Decisões tomadas sem você

- **Uma spec só para os oito itens**, com entrega em fatias proposta pelo `/analyze`. O pedido chegou num card
  só, e dividir em oito cards agora espalharia o contexto. Se preferir dividir, responda no card.
- **Padrão do modo de detalhe: Página inteira**, porque é o comportamento de hoje e ninguém é surpreendido.
- **Recarregar ou abrir o link em outra aba mostra página inteira** nos três modos: é o que um link
  compartilhado precisa mostrar.
- **Card em Rascunhos** recebe o mesmo arranjo (abas Tarefa, Pedido e Artefatos, atividade à direita) para os
  dois detalhes não divergirem.
- **Rascunho de "Nova tarefa" por board, só texto**, no `localStorage`; anexos ficam de fora.
- **Ajuda por ícone** usa o `Tooltip` do design system e também abre com foco do teclado, para não depender do
  mouse.

## Perguntas em aberto

Nenhuma. As quatro perguntas da primeira rodada foram respondidas no card em 2026-12-02:

1. **Coluna "Tarefas":** mantém o nome; não vira "Fila". Aplicado no item 3 e nos riscos.
2. **Cabeçalho:** navegação entre seções na barra superior, em todas as seções, e a faixa de status, busca e
   botões só na seção Board. Aplicado no item 5.
3. **Ícones:** `lucide-react`, sem dependência nova. Aplicado no item 8 e no impacto por camada.
4. **Filtro da descoberta:** "já rodou" quer dizer que a tarefa saiu de Rascunhos; o interruptor começa
   desligado. Aplicado no item 2c.

## Entrega

Entregue pela PR #42 (`feat/preciso-que-voce-faca-melhorias`), mergeada em `main` em 2026-12-03 sem o fechamento na
branch. O `STATE.md` ficou com `test` em `blocked` na rodada 3: nenhum defeito alto, um 🟡 (o campo de comentário fica
abaixo da dobra a 1280x700 na página inteira) e dois 🟢 (foco e Esc; nome acessível do menu). A PR foi mergeada assim,
e a [`melhorias-na-ui-1-melhorias`](../melhorias-na-ui-1-melhorias/spec.md) (PR #47) continuou o trabalho em cima dela.

A auditoria de 2026-12-09 conferiu o corte no código de `main` (`498c2332`) e arquivou a spec com ressalvas. A
evidência está na seção "Entregues" do [`AUDIT.md`](../../../specs/reference/AUDIT.md#entregues).

- O 🟡 não foi remedido. Pela leitura do código, ele pode continuar: a PR #47 criou a coluna lateral do histórico só
  para o modo Modal, e na página inteira o bloco de atividade manteve a altura máxima de antes. Virou tarefa direta no
  [`BACKLOG.md`](../../../specs/BACKLOG.md#tarefas-diretas).
- O menu do celular tem nome acessível hoje (`MobileNavMenu.tsx`).
- "Tarefa" no lugar de "spec": entregue na PR #42. O aviso de sincronização do backlog, que chegou depois com a
  `backlog-sync-audit`, voltou a dizer "spec" em três textos; registrado como achado no `AUDIT.md`.
- Cabeçalho: entregue e depois refeito pela PR #47, com a navegação na barra global e Membros e Atividade no menu da
  Configuração. A faixa do Board traz a busca e as ações, sem o status do board (repositório, base, execuções); a
  última sincronização foi para a dica do botão Sincronizar.
- O aviso de que os anexos não ficam no rascunho aparece como toast ao fechar, não como texto fixo no diálogo.
- O detalhe do card ganhou uma quarta aba, Execuções, com a `run-session-log`.
