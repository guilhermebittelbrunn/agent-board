---
id: melhorias-na-ui-1-melhorias
title: Navegação na barra superior, colunas com cor, detalhe da tarefa com histórico lateral e guia de uso
status: done
value: alto
effort: G
audience: time
phase: 3
area: [apps/app, apps/api, packages/kanban-contract, packages/sdk, packages/internationalization, packages/design-system]
depends_on: []
contends_on: ["apps/app/shared/components/ui/Navbar.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSectionNav.tsx", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx"]
feature: melhorias-na-ui-1-melhorias
updated: 2026-12-09
---

# Navegação na barra superior, colunas com cor, detalhe da tarefa com histórico lateral e guia de uso

> **Resumo**
> - **O quê:** um pacote de ajustes de interface em sete frentes. As seções do board passam para a barra superior (no celular, um botão flutuante abre um menu lateral) e a linha de resumo sob o título dá lugar ao breadcrumb. As colunas do kanban ocupam a altura da tela e ganham uma cor por status, escolhida na Configuração. O diálogo de nova tarefa aceita arquivos arrastados em qualquer ponto e perde os avisos. O detalhe da tarefa abre com "Detalhes" no topo, o histórico numa coluna lateral recolhível e o pedido renderizado como markdown. Membros e Atividade entram no menu lateral da Configuração. O bloco "Como as execuções rodam" vira uma página Ajuda, com perguntas e respostas sobre o board, aberta pelo menu do usuário.
> - **Por quê:** hoje o board gasta duas faixas de cabeçalho antes da primeira coluna, num monitor de 27" as colunas param no meio da tela e a barra de rolagem horizontal aparece cedo, no celular os controles ocupam três linhas, e no detalhe da tarefa a informação mais consultada (em que etapa está, quem está rodando, a tentativa atual) fica espalhada.
> - **Status:** `done` · valor alto · esforço G · time
> - **Próximo passo:** nenhum. Entregue pela PR #47, mergeada em `main` em 2026-12-03; a conferência está na seção "Entrega".

## Problema

Quem usa o board abre a tela dele dezenas de vezes por dia, e o pedido lista atritos que se acumulam em cada visita.

O topo da página tem a barra global (marca, runners, notificações, tema e perfil) e, logo abaixo, uma segunda faixa com breadcrumb e as seções do board. Embaixo dela ainda vem a linha "repositório · base main · Backlog sincronizado em … · 2 rodando · 0 na fila". São três faixas antes da primeira coluna. A altura máxima das colunas é calculada com um desconto fixo da altura da janela, então num monitor de 27" a coluna para antes do fim da tela e a barra de rolagem horizontal fica no meio da página.

No celular, a alternância de visualização e o botão de sincronizar mostram texto ao lado do ícone, e a busca vai para outra linha. No diálogo de nova tarefa, anexar exige clicar no botão e escolher o arquivo; arrastar não funciona. O diálogo também explica as etapas do agente e o runner que vai rodar, texto que quem já usa o board não lê mais.

No detalhe da tarefa, o modal abre com uma dica de ferramenta pendurada no seletor de modo. O histórico fica empilhado abaixo do conteúdo, o bloco "Detalhes" vem por último, o "O que acontece agora" fica separado dele, e "Tentativa 2 de 3" aparece longe do botão de parar. A aba "Pedido" mostra o markdown cru.

As colunas não têm cor, então o nome do status atual, onde aparece fora do kanban, não remete à coluna. Membros e Atividade ocupam lugar próprio na navegação, embora sejam configuração do board. E a explicação de como as execuções rodam fica escondida em "Minhas credenciais", que é o lugar de cadastrar runners.

## O que já existe no repo

- `apps/app/shared/components/ui/Navbar.tsx:16` — barra global fixa no topo: marca à esquerda; `RunnersStatus`, `NotificationsBell`, `ModeToggle` e `ProfileDropdown` à direita. Não sabe em que board a pessoa está.
- `apps/app/shared/components/ui/Header.tsx:25` — segunda faixa de cada página, com breadcrumb e um slot `center`; o breadcrumb já tem a versão "voltar para" no celular.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSectionNav.tsx:63` — seções do board (Board, Ciclos, Descobertas, Membros, Configuração, Atividade, Credenciais) como links no desktop e um `DropdownMenu` no celular. É usado no slot `center` do `Header` em sete páginas (`BoardClient.tsx:436`, `BoardCyclesClient.tsx:121`, `BoardDiscoveriesClient.tsx:60`, `DiscoveryDetailClient.tsx:146`, `BoardSettingsClient.tsx:160`, `BoardMembersClient.tsx:84`, `BoardCredentialsClient.tsx:102`).
- `.../boards/(components)/BoardSummaryLine.tsx:15` — a linha "repositório · base · sincronizado em · N rodando · N na fila", montada em `BoardPageHeader` (`.../boards/(pages)/[id]/BoardClient.tsx:226`), num grid com a busca e as ações.
- `.../boards/(components)/BoardColumn.tsx:16` — `COLUMN_MAX_HEIGHT = "md:max-h-[max(24rem,calc(100dvh-18rem))]"`: o desconto de 18rem é fixo, não acompanha a altura real do cabeçalho. Largura fixa `md:w-72` (linha 109); o contêiner rola na horizontal em `BoardColumns.tsx:300`.
- `.../boards/(components)/BoardColumn.tsx:109` — o fundo da coluna é `bg-muted/50` para todas; o título não tem cor. O contrato não tem campo de cor: `stageConfigSchema` em `packages/kanban-contract/src/boardConfig.ts:87` só traz nome, chave, comando e regras; as raias fixas (Rascunhos, Tarefas, Concluído) estão em `packages/kanban-contract/src/boardLanes.ts:18`.
- `apps/api/app/(routes)/boards/[id]/stage-settings/route.ts:13` — a Configuração já grava ajustes por etapa fora do `board.yml`: limite de cartões e aprovação, salvos no board no Firestore, editáveis só por quem pode configurar (`requireBoardApi("configure")`), com a mudança registrada na Atividade (`diffStageSettings`, `packages/kanban-contract/src/boardActivity.ts:208`). A rota recusa chave que não seja de uma etapa do `board.yml` (linha 22), então as raias fixas não têm onde guardar ajuste hoje.
- `.../boards/(components)/BoardViewToggle.tsx` e `BoardSyncButton.tsx` — controles da barra do board, com texto visível em todas as larguras.
- `.../boards/(components)/NewSpecDialog.tsx:313` — anexos só por `<input type="file">`; o texto do diálogo inclui `steps.read/ask/write` e `runsOn` (`packages/internationalization/translations/apps/app/pages/common/boards.ts:402-407`), e o botão diz "Começar a tarefa" (linha 413).
- `.../boards/(components)/DetailModeSwitch.tsx:41` — seletor de modo (página, modal, painel) feito de `ToggleGroupItem` dentro de `Tooltip`. Ao abrir o modal, o foco inicial cai no primeiro item e a dica aparece sem o ponteiro estar lá. O seletor e o botão de tela cheia (`DetailOverlay.tsx:87`) aparecem também no celular.
- `.../boards/(components)/DetailOverlay.tsx:141` — o modal do detalhe vai até `md:max-w-5xl`. Em modo embutido, `CardDetailClient.tsx:363` põe a atividade como `stacked`, abaixo do conteúdo, em coluna única (linha 397).
- `.../cards/[slug]/CardDetailClient.tsx:401-446` — ordem atual: `CardNextStep` ("O que acontece agora"), `CardRunRow` (tentativa e parar), perguntas, abas de conteúdo; à direita, PR, `CardDetails` e atividade.
- `.../boards/(components)/RequestPanel.tsx:27` — o pedido sai em `<p className="whitespace-pre-wrap">`. O renderizador de markdown já existe em `SpecMarkdown.tsx` e é usado na aba da spec.
- `.../boards/(pages)/[id]/settings/BoardSettingsClient.tsx:192` — a Configuração já usa `SectionMenuLayout` com Fonte, Etapas, Fluxo e Descoberta. Qualquer membro abre a tela; só quem pode configurar edita (`canConfigureBoard`, linha 144).
- `.../boards/(components)/activityLinkFor.ts:5` — a Atividade só aparece para quem passa em `canManageMembers`; a API recusa os demais. A página de Membros abre para qualquer membro e só quem gerencia altera.
- `.../boards/(pages)/[id]/credentials/BoardCredentialsClient.tsx:134` — "Minhas credenciais" com menu lateral Runners, "Como as execuções rodam" e Tarefas agendadas (`boards.ts:1365`).
- **Lacuna:** não há navegação do board na barra global, nem cor por coluna, nem altura de coluna ligada ao espaço real, nem área de soltar arquivos no diálogo, nem histórico lateral no modal, nem guia de uso do board fora das credenciais.

## Referências

- Print do ClickUp anexado ao pedido: detalhe da tarefa em modal largo, com o conteúdo à esquerda e os comentários e o histórico numa coluna à direita, recolhível por um botão na borda.
- Direção visual do board: [`docs/features/design-overhaul/spec.md`](../../features/design-overhaul/spec.md) e [`docs/design/README.md`](../../design/README.md).
- Spec anterior que criou os modos de abertura do detalhe e o menu lateral da Configuração: [`preciso-que-voce-faca-melhorias`](../preciso-que-voce-faca-melhorias/spec.md).

## Proposta — corte de MVP

**1. Board**

- [x] A linha de resumo sob o título sai. No desktop, o breadcrumb (Boards › nome do board, mais a página atual quando não é o kanban) ocupa o lugar dela. No celular, nenhum dos dois aparece.
- [x] O horário da última sincronização do backlog passa para a dica do botão Sincronizar.
- [x] No kanban, as colunas crescem até o fim da janela, seja qual for a altura do monitor, e a barra de rolagem horizontal fica colada no rodapé da área do board. A rolagem horizontal só aparece quando as colunas não cabem na largura.
- [x] Dentro de um board, as seções aparecem centralizadas na barra superior global, na mesma faixa dos itens do usuário. Fora de um board (lista de boards, novo board, conta), a barra fica como hoje. A segunda faixa de cabeçalho deixa de existir nas páginas do board.
- [x] No celular, a barra superior mostra só a marca. Um botão flutuante de menu no canto superior direito, com margem para as bordas, abre um menu lateral com as seções do board (quando a pessoa está num board) e os itens do usuário: runners, notificações, tema e perfil. Fora de um board, o menu traz só os itens do usuário.
- [x] No celular, a alternância de visualização e o botão Sincronizar mostram só o ícone (com nome acessível), e a busca fica na mesma linha deles.

**2. Diálogo de nova tarefa**

- [x] Arrastar arquivos para qualquer ponto do diálogo os anexa, com destaque visual enquanto o arquivo está sobre ele. As regras de tipo, tamanho e quantidade continuam as mesmas do botão.
- [x] Saem a explicação das etapas e a linha de qual runner vai rodar.
- [x] O botão de enviar passa a dizer "Criar".

**3. Detalhe da tarefa**

- [x] Abrir o detalhe não mostra nenhuma dica de ferramenta até o ponteiro ou o teclado chegar ao seletor de modo.
- [x] No celular, o seletor de modo e o botão de tela cheia não aparecem.
- [x] No modo modal, o diálogo fica mais largo e o histórico vai para uma coluna à direita, com um botão para recolher e expandir. A escolha fica guardada no navegador.
- [x] "Detalhes" é o primeiro bloco do conteúdo e inclui o "O que acontece agora".
- [x] "Tentativa N de M" e o botão Parar ficam na mesma linha, no canto superior direito do detalhe.
- [x] A aba "Pedido" renderiza o texto como markdown, com o mesmo componente da aba da spec.

**4. Cor por status**

- [x] Cada coluna tem uma cor, aplicada ao fundo do título da coluna, com contraste legível nos temas claro e escuro. Vale para as etapas do `board.yml` e para as raias fixas (Rascunhos, Tarefas, Concluído).
- [x] A cor é escolhida na Configuração, na seção Etapas, a partir de uma paleta fixa de cores nomeadas. Cada cor da paleta tem um par claro e escuro com contraste conferido, então não existe escolha que deixe o título ilegível.
- [x] Enquanto ninguém escolhe, cada coluna recebe uma cor padrão da paleta pela posição, para o board já abrir colorido.
- [x] A escolha vale para o board inteiro e fica guardada junto dos outros ajustes por etapa da Configuração, sem mexer no `board.yml`. Só quem pode configurar o board altera; os demais veem a cor sem poder mudar. A mudança aparece na Atividade, como as de limite e aprovação.
- [x] A mesma cor marca o nome do status atual onde ele aparece fora do kanban: na visão Lista, no detalhe da tarefa e nos resultados da busca.

**5. Membros e Atividade na Configuração**

- [x] Membros e Atividade saem da navegação do board e viram itens do menu lateral da Configuração. Atividade só aparece para quem pode lê-la, como hoje. As URLs antigas levam ao item correspondente.

**6. Configuração**

- [x] A tela de Configuração ganha uma disposição mais compacta: menu lateral fixo, conteúdo de cada seção com largura de leitura, cabeçalho de seção e ações alinhados no topo.

**7. Guia de uso**

- [x] "Como as execuções rodam" sai de "Minhas credenciais".
- [x] Um guia de perguntas e respostas explica o board: o que é cada coluna, como uma tarefa anda de etapa, o que fazer quando o agente pergunta, o que são runner, ciclo e descoberta, por que uma etapa não começou e quem pode fazer o quê. O conteúdo atual de "Como as execuções rodam" entra como uma das respostas.
- [x] O guia é uma página Ajuda própria, aberta por um item do menu do usuário na barra superior. Ela não depende de board: abre do mesmo jeito dentro e fora de um.

### Fora do corte

- Cor livre (código hex ou seletor de cor) e cor por pessoa: a escolha é da paleta e vale para todos do board.
- Cor declarada no `board.yml`.
- Recolher o histórico também no modo painel e na página inteira: o pedido cita só o modal.
- Busca dentro do guia e conteúdo do guia gerado a partir de `docs/board/`: o texto fica no dicionário pt-br, como o resto da interface.
- Mudança nas rotas de membros e atividade: Membros e Atividade mudam de lugar na interface, mas as rotas e os guards continuam os mesmos. A única mudança em `apps/api` é a da cor.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | A paleta de cores nomeadas, a cor padrão por posição e a cor como ajuste opcional por coluna (etapas e raias fixas), com a mudança de cor entrando no registro da Atividade. |
| `packages/sdk` | O tipo dos ajustes por etapa e o corpo da gravação passam a levar a cor. |
| `apps/api` | A gravação dos ajustes da Configuração aceita e valida a cor, inclusive para as raias fixas, e registra a mudança na Atividade. As rotas de membros e atividade e os guards ficam iguais. |
| `apps/app` | Barra global ciente do board, menu lateral no celular, cabeçalho do board, colunas, diálogo de nova tarefa, detalhe da tarefa, Configuração (com a escolha de cor), Credenciais e a página Ajuda. |
| `packages/design-system` | Tokens da paleta de status, com par claro e escuro. |
| `packages/internationalization` | Textos da Ajuda, nomes das cores, "Criar", nomes acessíveis dos ícones no celular, dica de sincronização, item Ajuda do menu do usuário; saem `steps`, `runsOn` e o item `execution` do menu de credenciais. |
| Infra/env | Nenhuma. |

## Riscos e trade-offs

- A barra global hoje é igual em todo o app. Fazer ela conhecer o board atual exige que o layout do board entregue os dados de navegação para cima, o que mexe num componente usado em todas as páginas.
- Tirar a segunda faixa de cabeçalho mexe nas sete páginas do board de uma vez, e na spec `preciso-que-voce-faca-melhorias`, que mudou os mesmos arquivos.
- No celular, notificações e perfil saem da barra e vão para o menu lateral. O aviso de notificação nova precisa continuar visível no botão flutuante, senão some da tela.
- A cor é o único ajuste por coluna que também vale para as raias fixas. A gravação de ajustes hoje recusa qualquer chave fora das etapas do `board.yml` e precisa passar a aceitar as raias. Se uma etapa sair do `board.yml`, a cor dela fica órfã, como já acontece com limite e aprovação.
- Cor como único sinal de status não serve a quem não distingue cores. O nome do status continua escrito ao lado.
- Com colunas que preenchem a largura, um board com poucas etapas fica com colunas muito largas. A largura precisa de um teto.
- A suíte E2E encontra as seções pela navegação atual; os seletores mudam.

## Sinais de pronto

- Num monitor de 2560×1440, o kanban mostra as colunas até o rodapé da janela, sem faixa vazia abaixo e sem barra horizontal quando as colunas cabem.
- Nas páginas do board, no desktop, há uma só barra no topo, com as seções no centro, e o breadcrumb aparece onde estava a linha de resumo.
- No celular (390 px), a barra mostra só a marca, o botão flutuante abre o menu lateral com as seções e os itens do usuário, e a busca, a visualização e a sincronização cabem numa linha.
- Arrastar um PDF para o meio do diálogo de nova tarefa o anexa.
- Abrir o detalhe em modal não mostra nenhuma dica; o histórico aparece à direita e some com um clique, e continua recolhido ao abrir outra tarefa.
- O pedido com títulos e listas em markdown aparece formatado na aba "Pedido".
- Um board recém-importado já mostra cada coluna com cor no título. Quem pode configurar troca a cor de Rascunhos e de uma etapa na Configuração; a nova cor aparece no kanban, no status da tarefa na visão Lista e no detalhe, nos dois temas, e a troca aparece na Atividade. Quem só lê vê as cores sem poder mudar.
- Membros e Atividade estão no menu lateral da Configuração, e a Atividade continua invisível para quem não pode lê-la.
- O item Ajuda do menu do usuário abre o guia, dentro e fora de um board, e ele responde ao menos as perguntas listadas no item 7.

## Decisões tomadas sem você

- **As raias fixas também ganham cor editável.** O pedido diz "cada status/coluna", e Rascunhos, Tarefas e Concluído são colunas como as outras na tela. Aplicado no item 4 e nos riscos.
- **A cor sai de uma paleta fixa, não de um seletor livre.** Com cor livre, uma escolha ruim deixa o título ilegível num dos temas; a paleta vem com o par claro e escuro já conferido. Aplicado no item 4 e em "Fora do corte".
- **Cada coluna nasce com uma cor padrão pela posição**, para o board já abrir colorido sem ninguém configurar nada.
- **Quem altera a cor é quem pode configurar o board, e a troca entra na Atividade**, igual aos outros ajustes por etapa da Configuração.

## Perguntas em aberto

Nenhuma. As três perguntas da primeira rodada foram respondidas no card em 2026-12-03:

1. **Cor das colunas:** escolhida na Configuração. Aplicado no item 4, no impacto por camada e nos riscos.
2. **Lugar do guia:** uma página Ajuda aberta pelo menu do usuário. Aplicado no item 7.
3. **Menu no celular:** seções do board e itens do usuário, com a barra superior mostrando só a marca. Aplicado no item 1 e nos riscos.

## Entrega

Entregue pela PR #47 (`feat/melhorias-na-ui-1-melhorias`), mergeada em `main` em 2026-12-03 sem o fechamento na
branch. A auditoria de 2026-12-09 conferiu os 25 itens do corte no código de `main` (`498c2332`); a evidência está na
seção "Entregues" do [`AUDIT.md`](../../../specs/reference/AUDIT.md#entregues). Na segunda rodada, o `/test` mediu e
viu corrigidos no navegador os quatro defeitos da primeira, com app 1472, api 1987, contrato 481 e i18n 33 testes.

O que saiu diferente do texto acima:

- O breadcrumb fica no cabeçalho da página do board, não na barra global.
- O diálogo de nova tarefa guarda uma frase curta de descrição; a explicação das etapas e a linha do runner saíram.
- A Ajuda ganhou também a pergunta sobre segredos, que saiu de Minhas credenciais junto com "Como as execuções
  rodam".
- Não há teste do `BoardSyncButton` nem dos redirecionamentos de Membros e Atividade.
