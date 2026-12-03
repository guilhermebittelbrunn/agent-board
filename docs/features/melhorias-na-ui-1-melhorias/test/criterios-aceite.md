# Critérios de Aceite (Checklist)

Status de cada item no `test/report.md`. Marcados aqui só os que a validação deu como cumpridos; os demais estão falhos ou só parcialmente medidos.

- [x] **Barra superior com as seções do board**
  Dentro de um board, a barra global mostra Quadro, Ciclos, Descobertas, Configuração e Minhas credenciais, com a seção atual destacada. Fora de `/boards/<id>` (lista de boards, Ajuda) a barra não mostra seções. Quem não tem acesso ao board continua recebendo 404 da API; a barra só lê o id da URL.

- [x] **Menu do celular (390 px)**
  A barra mostra só a marca e o botão de menu, com ponto de não lida quando há notificação. O painel lateral lista as seções (dentro de um board) e os itens da conta; em `/boards` mostra só a conta. O menu do perfil abre de dentro do painel e recebe foco.

- [ ] **Painel do celular fecha ao navegar pelo menu do perfil**
  Escolher "Ajuda" no menu do perfil aberto dentro do painel navega para `/help` e deve fechar o painel, como já acontece ao tocar numa seção. Hoje o painel fica aberto sobre a página nova. Não cobre erro de API; é só comportamento de navegação.

- [x] **Breadcrumb e cabeçalho do board**
  As páginas do board mostram "Boards > nome do board > página" no lugar do `Header` antigo; no celular o breadcrumb vira "voltar". Busca, alternância Kanban/Lista, Sincronizar e Nova tarefa ficam numa linha, com só ícones abaixo de `md`.

- [x] **Tooltip do Sincronizar**
  Passar o ponteiro ou focar o botão mostra "Backlog sincronizado em <data e hora>"; sem sincronização anterior mostra "nunca". Durante a sincronização o botão fica desabilitado e o rótulo diz "Sincronizando".

- [ ] **Colunas ocupam a altura da janela**
  A 1440×900 e 2560×1440 a borda inferior das colunas fica a 16 px do rodapé e a página não ganha rolagem vertical. A altura precisa acompanhar mudanças acima do quadro (aviso do backlog que aparece depois de sincronizar, busca que quebra linha), e não só o carregamento e o redimensionamento da janela. Hoje, depois de sincronizar, as colunas terminam 104 px acima do limite até a página ser recarregada.

- [x] **Largura das colunas e barra horizontal**
  Cada coluna tem no mínimo 18 rem (288 px) e no máximo 24 rem. Com mais colunas do que cabem, a barra horizontal fica colada na borda inferior do quadro. Com poucas colunas, elas se dividem o espaço sem barra.

- [x] **Cor por coluna: exibição**
  O título de cada coluna do quadro leva a cor do mapa `columnColors` (ou a cor padrão da posição, quando o board ainda não gravou nenhuma). A mesma cor aparece no chip do grupo na Lista, no chip "Coluna" do detalhe e no subtítulo dos resultados da busca. O nome da coluna sempre vem escrito; a cor nunca é o único sinal.

- [x] **Cor por coluna: configuração e Atividade**
  Na Configuração, seção Etapas, o dono escolhe uma das 8 cores por coluna e salva junto com limites e aprovação. A Atividade registra "Cor de <coluna>: automática → <cor>". Salvar só limites não grava evento de cor. O `PATCH /boards/[id]/stage-settings` recusa chave de coluna que não existe no `board.yml` com `VALIDATION_FAILED` (400) e continua exigindo o papel de dono (`requireBoardApi("configure")`).

- [ ] **Cor por coluna: papéis sem permissão**
  `viewer` e `operator` veem os selects de cor desabilitados e a API repete a recusa. Se o board não tem `columnColors` gravado, a tela cai na cor padrão da posição em vez de ficar sem cor.

- [ ] **Contraste dos títulos coloridos**
  Título, contagem e subtítulo de cada uma das 8 cores atingem 4,5:1 nos dois temas. Os títulos passam com folga (9,4 a 10,2:1); a contagem de cards, em 12 px com opacidade 70 %, fica em 4,43 a 4,56:1 no tema claro, abaixo do mínimo em cinco das oito cores.

- [x] **Detalhe do card em janela com histórico lateral**
  Em `md` ou mais, a janela mostra Detalhes e abas à esquerda e a Atividade à direita, em coluna de 22 rem, com botão para recolher. A janela tem no máximo 88 rem (1408 px a 2560 px de largura). A preferência de recolher persiste ao fechar, abrir outro card e recarregar. Abaixo de `md` o histórico fica empilhado, sem botão.

- [x] **Bloco da PR no detalhe**
  Card com PR aberta mostra o bloco "Pull request" (estado, checks, reviews, botões de marcar como pronta e de merge) uma única vez nos modos janela, painel lateral e página. Card sem PR e sem falha de PR não mostra o bloco.

- [ ] **Detalhe: "O que acontece agora" e execução**
  O detalhe abre com Detalhes primeiro e o resumo do estado do card. Com execução ativa, o botão Parar fica no canto superior direito da linha do título, sem estourar o cabeçalho a 1024 px. Em retentativa, "Tentativa N de M" aparece ao lado do Parar.

- [x] **Aba "Pedido" em markdown**
  O pedido do rascunho aparece com título, lista e links formatados. Link para caminho do repositório vira link do GitHub; HTML digitado no pedido não é interpretado.

- [x] **Nova tarefa: soltar arquivo em qualquer ponto**
  Arrastar um arquivo sobre o diálogo mostra o destaque "Solte para anexar" sobre o diálogo inteiro; o destaque some ao sair e não pisca ao passar sobre os campos internos. Soltar um PDF anexa; soltar um tipo não aceito mostra a mensagem de erro de formato sem perder os anexos válidos. Limite de 5 arquivos de 3 MB.

- [ ] **Nova tarefa: destaque com o diálogo rolado**
  Com a janela baixa e o diálogo rolado, o destaque de soltar cobre toda a área visível do diálogo. Hoje ele cobre só a altura inicial e deixa a parte de baixo sem destaque.

- [x] **Configuração: menu fixo e Membros/Atividade**
  O menu lateral fica fixo abaixo da barra ao rolar. Membros e Atividade são itens da Configuração (`settings?section=members|activity`); só quem gerencia membros vê Atividade. `/boards/<id>/members` e `/activity` redirecionam para a seção correta mantendo o locale; sem sessão, caem no login com `redirect`.

- [ ] **Configuração: tabela de Etapas legível**
  Com o conteúdo limitado a `max-w-3xl`, a tabela de Etapas deve mostrar todas as colunas sem rolagem horizontal em 1440 px. Hoje a coluna "Aprovação" fica atrás da rolagem.

- [x] **Ajuda**
  "Ajuda" no menu do usuário abre `/help` dentro e fora de um board, com 10 perguntas em acordeão (uma aberta por vez, `aria-expanded` correto). As respostas conferem com os papéis de `roles.ts`. Em Credenciais não aparece mais "Como as execuções rodam".

- [x] **Contrato, SDK e API de cores**
  `columnColorsSchema` valida id de coluna e cor da paleta (teto de 53 entradas); `toColumnColors` descarta coluna removida do `board.yml` e cor fora da paleta; `colors` ausente mantém o mapa gravado e presente substitui o mapa inteiro. Sem `error.code` novo.

- [x] **Tema claro, escuro e responsivo**
  As telas tocadas (quadro, Lista, detalhe, Configuração, Ajuda, Nova tarefa, busca) funcionam em claro, escuro, 1024, 1440, 2560 e 390 px, sem rolagem horizontal da página no celular.

## Roteiro de teste manual

Pré-requisito: `pnpm emulators`, `pnpm seed`, `pnpm dev`; login pelo GitHub do emulador; importar `agent-board-demo/sample-app` e sincronizar o backlog.

1. Abra o quadro a 1440×900. Esperado: barra com as cinco seções, breadcrumb "Boards > sample-app", colunas com títulos coloridos, sem rolagem vertical da página.
2. Clique em Sincronizar backlog. Esperado: o aviso de arquivos sem card aparece e as colunas continuam terminando a 16 px da borda inferior. (Hoje falha: recarregue a página para corrigir.)
3. Passe o ponteiro no Sincronizar e depois use Tab até ele. Esperado: tooltip com a data da última sincronização nos dois casos.
4. Vá em Configuração > Etapas. Troque a cor de Rascunhos para Âmbar e a de Análise para Rosa; salve. Esperado: confirmação, cores novas no quadro e na Lista, e na seção Atividade as linhas "Cor de Rascunhos: automática → Âmbar" e "Cor de Análise: automática → Rosa".
5. Salve só um limite de cards. Esperado: nenhuma linha nova de cor na Atividade.
6. Abra `/pt-br/boards/<id>/members` e `/activity` logado. Esperado: cai em `settings?section=members` e `settings?section=activity`.
7. Mova um card de Tarefas para Aguardando PR e dispare. Abra o card em Janela. Esperado: Detalhes à esquerda, bloco "Pull request" abaixo, Atividade à direita. Repita em Painel lateral e Página: o bloco aparece uma vez.
8. Na janela, clique em "Recolher histórico", feche, abra outro card e recarregue. Esperado: o histórico continua recolhido.
9. Clique em Nova tarefa e arraste um PDF para o diálogo. Esperado: destaque sobre o diálogo, anexo listado ao soltar; um `.exe` mostra o erro de formato.
10. Crie um rascunho com título, lista e link em markdown. Esperado: a aba Pedido formata os três.
11. Reduza para 390 px. Esperado: só a marca e o botão de menu; o painel mostra as seções e a conta; tocar em "Ajuda" no perfil leva a `/help` (e o painel deveria fechar).
12. Alterne para o tema escuro e repita 1, 4, 7 e 11.
13. Entre como `viewer` ou `operator` (outro login do emulador, com papel menor) em Configuração > Etapas. Esperado: selects de cor desabilitados.
