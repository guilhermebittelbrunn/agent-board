# Critérios de Aceite (Checklist)

Rodada 2, depois do retrabalho. Cada critério tem o status e o meio usado: ✅ medido, ❌ falhou, 🔒 não verificado (o motivo está no texto). O detalhe das medições está em `test/report.md`.

- [x] **Barra superior com as seções do board** ✅ (navegador, unit)
  Dentro de um board, a barra global mostra Quadro, Ciclos, Descobertas, Configuração e Minhas credenciais, com a seção atual destacada. Fora de `/boards/<id>` (lista de boards, Ajuda) a barra não mostra seções. Quem não tem acesso ao board continua recebendo 404 da API; a barra só lê o id da URL.

- [x] **Menu do celular (390 px)** ✅ (navegador, unit)
  A barra mostra só a marca e o botão de menu, com ponto de não lida quando há notificação. O painel lateral lista as seções dentro de um board e os itens da conta; em `/boards` mostra só a conta. O menu do perfil abre de dentro do painel e recebe foco.

- [x] **Painel do celular fecha ao mudar de rota** ✅ (navegador, unit)
  Escolher "Ajuda" no menu do perfil aberto dentro do painel navega para `/help` e fecha o painel, como já acontecia ao tocar numa seção. Re-render sem mudança de rota mantém o painel aberto. Medido a 390 px: depois da navegação não existe `[role=dialog]` na página.

- [x] **Breadcrumb e cabeçalho do board** ✅ (navegador, unit)
  As páginas do board mostram "Boards > nome do board > página" no lugar do `Header` antigo; no celular o breadcrumb some e a página fica só com a linha de ações. Busca, alternância Kanban/Lista, Sincronizar, Pausar disparos e Nova tarefa cabem numa linha a 390 px, só com ícones (da esquerda para a direita, todos dentro de 359 px) e sem rolagem horizontal da página. O botão de pausa mantém o nome acessível "Pausar disparos".

- [x] **Tooltip do Sincronizar** ✅ (navegador)
  Passar o ponteiro ou focar o botão por teclado mostra "Backlog sincronizado em <data e hora>". Sem sincronização anterior o texto deve dizer "nunca": esse ramo não foi visto na tela (o board já estava sincronizado). Durante a sincronização o botão fica desabilitado e o rótulo diz "Sincronizando".

- [x] **Colunas ocupam a altura da janela** ✅ (navegador)
  A 1440×900 e a 2560×1440 a borda inferior do quadro fica a 16 px do rodapé e a página não ganha rolagem vertical. A altura acompanha mudanças acima do quadro depois do carregamento: ao sincronizar (aviso do backlog some e `--board-top` passa de 327 px para 240 px) e ao pausar os disparos (banner entra, 310 px). Nos dois casos `--board-top` é igual à posição real do quadro e a folga continua em 16 px, sem recarregar.

- [x] **Largura das colunas e barra horizontal** ✅ (navegador)
  Cada coluna tem no mínimo 18 rem (288 px) e no máximo 24 rem (384 px). Com 9 colunas a 2560 px a barra horizontal aparece colada na borda inferior do quadro. Com poucas colunas elas dividem o espaço sem barra. O board de teste tem 9 colunas; o caso de 3 colunas foi simulado escondendo as demais pelo DOM e mediu 384 px cada, sem barra.

- [x] **Cor por coluna: exibição** ✅ (navegador, unit)
  O título de cada coluna do quadro leva a cor do mapa `columnColors`, ou a cor padrão da posição quando o board ainda não gravou nenhuma. A mesma cor aparece no chip do grupo na Lista, no chip "Coluna" do detalhe e no subtítulo dos resultados da busca. O nome da coluna sempre vem escrito; a cor nunca é o único sinal.

- [x] **Cor por coluna: configuração e Atividade** ✅ (navegador, rota, unit)
  Na Configuração, seção Etapas, o dono escolhe uma das 8 cores por coluna e salva junto com limites e aprovação. A Atividade registra "Cor de Rascunhos: automática → Âmbar" e "Cor de Análise: automática → Rosa". Salvar só um limite grava apenas "Limite de WIP de Análise: sem limite → 4", sem evento de cor. O `PATCH /boards/[id]/stage-settings` recusa chave de coluna que não existe no `board.yml` e cor fora da paleta com `VALIDATION_FAILED` (400), coberto por teste de rota; a chamada HTTP com chave inválida não foi feita no navegador.

- [ ] **Cor por coluna: papéis sem permissão** 🔒 (unit, rota)
  `viewer` e `operator` veem os selects de cor desabilitados e a API repete a recusa com o guard `configure`. Se o board não tem `columnColors` gravado, a tela cai na cor padrão da posição. O desabilitado visual não foi visto no navegador: não foi aberta sessão com papel menor. Em `boardFlow.spec.ts` o viewer abre o board e não vê o menu de mover, mas a Configuração não é percorrida.

- [x] **Contraste dos títulos coloridos** ✅ (navegador, `getComputedStyle`)
  Título, contagem e subtítulo de cada uma das 8 cores atingem 4,5:1 nos dois temas. Tema claro: título 9,95 a 10,24, contagem 6,67 a 6,86, subtítulo 5,07 a 5,21. Tema escuro: título 9,36 a 9,47, contagem 7,23 a 7,32, subtítulo 6,02 a 6,08. Chips da Lista, da busca e do detalhe usam o mesmo par: 9,95 a 10,24 no claro e 9,36 a 9,47 no escuro.

- [x] **Detalhe do card em janela com histórico lateral** ✅ (navegador)
  Em `md` ou mais, a janela mostra Detalhes e abas à esquerda e a Atividade à direita, em coluna de 22 rem (352 px). A janela tem no máximo 88 rem (1408 px a 2560 px de largura). A preferência de recolher persiste ao fechar, abrir outro card e navegar de novo ao board. Abaixo de `md` o histórico fica empilhado, sem botão. O rascunho usa o mesmo layout.

- [x] **Bloco da PR no detalhe** ✅ (navegador)
  Card com PR aberta mostra o bloco "Pull request" (estado, checks, reviews, botões de marcar como pronta e de merge) uma única vez nos modos janela, painel lateral e página. Card sem PR e sem falha de PR não mostra o bloco. O teste de componente do layout lado a lado continua inexistente.

- [x] **Detalhe: "O que acontece agora" e execução** ✅ (navegador)
  O detalhe abre com Detalhes primeiro e o resumo do estado do card. Com execução ativa, o botão Parar fica no canto superior direito da linha do título, junto de "Tentativa 2 de 3", sem estourar o cabeçalho a 1440 nem a 1024 px. Depois de parar, o motivo ("Parado por …") aparece abaixo do botão "Rodar de novo", também sem estourar a 1024 px.

- [x] **Detalhe sem dica ao abrir** ✅ (navegador)
  Ao abrir o detalhe, o foco cai no próprio diálogo e nenhuma dica fica visível. O primeiro Tab leva ao seletor de modo e mostra a dica "Janela".

- [x] **Aba "Pedido" em markdown** ✅ (navegador)
  O pedido do rascunho aparece com título, lista e links formatados. Link para caminho do repositório vira link do GitHub (`…/blob/feat/<slug>/docs/guia.md`); HTML digitado no pedido (`<b>`) aparece como texto, não é interpretado.

- [x] **Nova tarefa: soltar arquivo em qualquer ponto** ✅ (navegador com `DragEvent` sintético, unit)
  Arrastar um arquivo sobre o diálogo mostra o destaque "Solte para anexar" sobre o diálogo inteiro; o destaque não some ao passar pelos campos internos e some ao sair. Soltar um PDF anexa; soltar um tipo não aceito mostra "não é imagem (PNG, JPEG, WebP), PDF nem texto" sem perder o anexo válido. Limite de 5 arquivos de 3 MB. Arrasto real do sistema operacional não foi feito.

- [x] **Nova tarefa: destaque com o diálogo rolado** ✅ (navegador)
  Com 420 px de altura e a área interna rolada até o fim (51 px de rolagem), a camada de destaque cobre o diálogo inteiro (22 a 398 px dentro de um diálogo de 21 a 399 px) e a barra de rolagem fica toda dentro da borda.

- [x] **Configuração: menu fixo e Membros/Atividade** ✅ (navegador, curl)
  O menu lateral fica fixo abaixo da barra ao rolar. Membros e Atividade são itens da Configuração (`settings?section=members|activity`); só quem gerencia membros vê Atividade. `/boards/<id>/members` e `/activity` redirecionam para a seção correta logado; sem sessão respondem 307 para `/pt-br/sign-in?redirect=…`. Que um papel sem gestão de membros não vê Atividade só está coberto por teste de componente.

- [x] **Configuração: tabela de Etapas contida na página** ✅ (navegador)
  Com o conteúdo limitado a `max-w-3xl`, a tabela de Etapas rola na horizontal dentro do próprio cartão (802 px de tabela em 724 px de área) e a página não ganha barra. A coluna "Aprovação" fica atrás dessa rolagem a 1440 px. Isso não viola o critério de largura da spec, mas pesa na leitura e está registrado como achado médio no relatório.

- [x] **Ajuda** ✅ (navegador)
  "Ajuda" no menu do usuário abre `/help` dentro e fora de um board, com 10 perguntas em acordeão (uma aberta por vez, `aria-expanded` correto). A resposta sobre papéis confere com `roles.ts`. Em Credenciais não aparece "Como as execuções rodam"; o menu tem só Runners e Tarefas agendadas.

- [x] **Pausa de disparos nesta branch** ✅ (navegador)
  Com uma execução rodando, o diálogo de pausa mostra "1 rodando agora". Pausar mostra o banner "Disparos pausados por … " acima das colunas e troca o botão por "Retomar"; retomar devolve o botão e o quadro volta a 240 px.

- [x] **Arrastar card entre colunas** ✅ (navegador)
  Com as colunas em altura cheia, arrastar o card de Análise para Executando abre o diálogo "Disparar a etapa Executando?"; "Cancelar e voltar o card" devolve o card à coluna de origem.

- [x] **Contrato, SDK e API de cores** ✅ (unit, rota)
  `columnColorsSchema` valida id de coluna e cor da paleta (teto de 53 entradas); `toColumnColors` descarta coluna removida do `board.yml` e cor fora da paleta; `colors` ausente mantém o mapa gravado e presente substitui o mapa inteiro. Nenhum `error.code` novo; `apiErrorCodes` passa.

- [ ] **Notificações do navegador com janela estreita** 🔒
  O hook vive em `BrowserNotificationsBridge`, montado uma vez na `Navbar`. A notificação nativa do sistema não é observável pelo `agent-browser`; a contagem de não lidas sobe (selo "1" no sino, ponto no botão do celular) e o teste de componente cobre o hook.

- [x] **Fluxo e2e do board** ✅ (Playwright)
  `boardFlow.spec.ts` (importação, caminhada até Aguardando PR, pergunta e resposta, viewer sem menu de mover, falha com retentativa) passa 7 de 7, e a suíte inteira passa 24 de 25 com uma falha isolada que não repetiu (ver relatório).

- [x] **Tema claro, escuro e responsivo** ✅ (navegador)
  Quadro, Lista, detalhe, Configuração, Ajuda, Credenciais, Nova tarefa, busca e menu do celular foram vistos em claro e escuro, a 390, 1024, 1280, 1440 e 2560 px, sem rolagem horizontal da página.

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed`, `pnpm dev`; entre pelo botão do GitHub (popup do emulador) e importe `agent-board-demo/sample-app`.

1. Abra o quadro a 1440×900. Esperado: barra com as cinco seções, breadcrumb "Boards > sample-app", títulos de coluna coloridos, sem rolagem vertical da página e a borda inferior das colunas a 16 px do rodapé.
2. Clique em Sincronizar backlog. Esperado: o aviso de arquivos sem card aparece e as colunas continuam a 16 px do rodapé, sem recarregar.
3. Clique em Pausar disparos e confirme. Esperado: banner acima das colunas, colunas ainda a 16 px do rodapé; Retomar volta ao estado anterior.
4. Passe o ponteiro no Sincronizar e depois chegue nele com Tab. Esperado: tooltip com a data da última sincronização nos dois casos.
5. Vá em Configuração > Etapas. Troque Rascunhos para Âmbar e Análise para Rosa; salve. Esperado: "Alterações salvas", cores novas no quadro e, em Atividade, "Cor de Rascunhos: automática → Âmbar" e "Cor de Análise: automática → Rosa".
6. Mude só o limite de cards de Análise e salve. Esperado: um evento "Limite de WIP de Análise", nenhum evento de cor novo.
7. Abra `/pt-br/boards/<id>/members` e `/activity` logado. Esperado: cai em `settings?section=members` e `settings?section=activity`. Deslogado: 307 para o login com `redirect`.
8. Mova um card de Tarefas para Análise e deixe o fluxo andar até Aguardando PR. Abra o card em Janela. Esperado: Detalhes à esquerda, bloco "Pull request" abaixo, Atividade à direita. Repita em Painel lateral e Página: o bloco aparece uma vez.
9. Na janela, clique em "Recolher histórico", feche, abra outro card e volte ao board. Esperado: o histórico continua recolhido.
10. Clique em Nova tarefa e arraste um PDF para o diálogo. Esperado: destaque sobre o diálogo inteiro e anexo listado ao soltar; um `.exe` mostra o erro de formato. Repita com a janela a 420 px de altura e o diálogo rolado.
11. Crie um rascunho com título, lista, um link para `docs/guia.md` e um `<b>` digitado. Esperado: a aba Pedido formata título, lista e link; o `<b>` aparece como texto.
12. Force uma falha com `node apps/api/scripts/fake-executor.mjs script <boardId> <slug> failed` e dispare a etapa. Esperado: "Tentativa 2 de 3" e Parar no canto superior direito do detalhe; ao parar, "Parado por …" abaixo do botão.
13. Reduza para 390 px. Esperado: só a marca e o botão de menu; o painel mostra as seções e a conta; "Ajuda" no menu do perfil leva a `/help` e fecha o painel. Em `/boards` o painel mostra só a conta.
14. Alterne para o tema escuro e repita 1, 5, 8 e 13.
15. Entre com um segundo login do emulador convidado como `viewer` ou `operator` e abra Configuração > Etapas. Esperado: selects de cor desabilitados; Atividade só aparece para quem gerencia membros. (Passo não executado nesta rodada.)
