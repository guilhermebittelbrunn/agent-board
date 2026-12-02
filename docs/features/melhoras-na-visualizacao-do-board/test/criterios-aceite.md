# Critérios de Aceite (Checklist)

Status de cada item no [`report.md`](report.md). Ao lado do título: meio de verificação (unit, e2e com o app de pé) ou 🔒 quando nenhum dos dois alcança.

- [ ] **"Não prontas" é coluna do kanban entre Rascunhos e Tarefas** (unit + e2e)
  A coluna tem título, contagem e o subtítulo "Specs fora da fila de Tarefas", como as outras. Ela fica logo depois de Rascunhos e antes de Tarefas, em qualquer largura a partir de `md`. A contagem inclui as specs do grupo Entregues, mesmo recolhido. Para leitor de tela a contagem é lida como "N cards"; com uma spec só, "1 card".

- [ ] **Sem card não pronto, a coluna não existe** (unit + e2e)
  Num board sem spec fora da fila (ou ainda sem sincronizar) nenhuma coluna "Não prontas" é desenhada, nem seção no modo lista, e as demais colunas ficam como antes. Aprovar a última spec da coluna a faz sumir da tela sem recarregar. O foco do teclado cai no `body` nesse caso, como já caía com a seção antiga.

- [ ] **A seção "Não prontas" embaixo do board deixou de existir** (e2e)
  Nem no kanban nem no modo lista sobra um bloco recolhido depois das colunas. Procure por todo `h2` "Não prontas": só um aparece, dentro do quadro. A página não ganha altura extra no fim.

- [ ] **Grupos por motivo, na ordem, com Entregues recolhido** (unit + e2e)
  Dentro da coluna os grupos seguem a ordem Aguardando aprovação, Dependências não entregues, Frontmatter inválido, Status fora do fluxo, Fora do índice e Entregues. Grupo sem spec não aparece. Entregues começa fechado, mostra "N specs" (singular "1 spec") e só abre por clique. Os títulos dos grupos são `h3` dentro do `h2` da coluna.

- [ ] **Cada linha mostra título, selo, motivo e Aprovar quando cabe** (unit + e2e)
  A linha traz o título como link para a página do card, o selo do status da spec ("Proposta", "Adiada") ou "Spec removida" para spec fora do índice, e o motivo do bloqueio em texto. Spec com bloqueio tem o botão Aprovar desabilitado e ligado ao motivo por `aria-describedby`. Quem não pode priorizar (leitor) não vê Aprovar, mas vê o motivo. Título longo quebra em até três linhas sem cortar o selo.

- [ ] **Aprovar tira a spec da coluna e a põe no fim de Tarefas** (unit + e2e)
  O clique chama a aprovação uma vez; duplo clique rápido não gera segunda chamada (o botão fica em `loading` e a API responderia 409 `CARD_SPEC_ALREADY_APPROVED`). A contagem da coluna cai em um, a de Tarefas sobe em um e a spec aparece por último na fila. Vale no kanban e no modo lista.

- [ ] **Nada arrasta para dentro ou para fora da coluna, e nenhum menu oferece isso** (unit + e2e)
  As linhas de "Não prontas" não têm `draggable` nem menu "⋯". Soltar um card de Tarefas sobre a coluna não destaca o destino e não chama mover nem reordenar. O menu de qualquer outro card não lista "Mover para Não prontas". Mover um card não pronto continua barrado pela API com `CARD_NOT_READY`.

- [ ] **Modo lista: seção na mesma posição, aberta** (unit + e2e)
  A seção "Não prontas" fica entre Rascunhos e Tarefas, nasce aberta (só Concluído nasce fechado), usa os mesmos grupos e o Aprovar funciona. A preferência kanban/lista continua sendo lembrada como antes.

- [ ] **Página do card não pronto mostra "Não prontas" em Coluna** (e2e)
  Abrir `/boards/<id>/cards/<slug>` de uma spec fora da fila exibe o campo Coluna com "Não prontas". Card de Tarefas, de etapa e de Concluído mantêm o título atual.

- [ ] **Painel do board vazio e a coluna convivem** (e2e)
  Quando só há specs não prontas, o painel "Nenhuma spec pronta ainda" continua aparecendo, com a prévia de até três specs e "e mais N", e a coluna "Não prontas" fica abaixo com as mesmas specs. A alternância Kanban/Lista e o botão Sincronizar do cabeçalho seguem a regra de antes (a coluna derivada não conta como card do board). A duplicação é decisão de produto; confira que a tela fica legível.

- [ ] **Altura máxima e rolagem interna a partir de `md`** (e2e)
  Toda coluna tem `max-height: max(24rem, 100dvh - 18rem)`. Com a coluna cheia, o cabeçalho (título, contagem, subtítulo) fica fixo e só o corpo rola. A página não cresce com o número de cards. Colunas vazias ou curtas não mudam de altura. Com avisos acima do quadro (arquivos pulados no sync, executor ausente) a página pode rolar um pouco; o que não pode é crescer com os cards.

- [ ] **Arrastar até o fim de Tarefas com a coluna cheia (1280×600)** (e2e)
  Com Tarefas rolada até o topo, arrastar o primeiro card até a borda de baixo do corpo faz o corpo rolar sozinho (auto-rolagem nativa). Soltar sobre o cabeçalho de Tarefas manda o card para o fim da fila, sem rolar, e a API responde 200 em `PUT .../cards/order`. Se a rolagem não acontecesse e soltar no cabeçalho também falhasse, a entrega voltaria para retrabalho.

- [ ] **Foco por teclado sem anel cortado** (e2e)
  Tab até o "⋯" de um card de Tarefas e até o Aprovar da coluna mostra o anel de foco inteiro; a área de rolagem tem `2px` de folga e o anel é de `3px`, então confira que as bordas dos botões ficam longe da borda da área.

- [ ] **Celular (375px): colunas empilhadas, sem rolagem interna** (e2e)
  Abaixo de `md` a ordem é Rascunhos, Não prontas, Tarefas, e nenhuma coluna tem altura máxima. Sem rolagem horizontal da página. Aprovar continua ao alcance do toque e o texto não corta.

- [ ] **Tema claro e escuro com contraste legível** (e2e)
  O subtítulo, a contagem e o texto do motivo têm contraste de pelo menos 4,5:1 nos dois temas; o selo e o botão desabilitado são decoração de estado e ficam fora da conta. Nenhum texto some ou muda de cor sem fundo.

- [ ] **Autorização espelhada na API**
  Todo papel vê a coluna e os motivos. Aprovar aparece só para quem prioriza; a rota `POST .../spec/approve` continua exigindo `prioritize` (viewer recebe 403 `BOARD_ROLE_INSUFFICIENT`) e recusa spec bloqueada com 409. O diff não mexe em `apps/api`, `@repo/sdk` nem `@repo/kanban-contract`, e nenhum `error.code` novo foi criado.

## Roteiro de teste manual

Ambiente: `pnpm emulators`, `pnpm seed`, `pnpm dev`, login com GitHub pelo popup do emulador (qualquer e-mail novo, screen name em formato de login). Em "Novo board" escolha `agent-board-demo/sample-app` e clique em "Sincronizar backlog". Para um board com a coluna cheia, crie cards de preenchimento direto no Firestore do emulador (coleção `card`, `lane: "tasks"`, `ready: true`, `order` crescente) e recarregue; não sincronize de novo, porque o sync os trataria como órfãos.

1. Abra o quadro em 1280×800, tema claro. Resultado: Rascunhos, "Não prontas 7", Tarefas 3, Análise… O subtítulo é "Specs fora da fila de Tarefas". Os grupos aparecem na ordem do critério 4 (com o fake faltam "Fora do índice" e "Entregues"; crie um card com `orphan: true` e outro com `spec.status: "done"` para vê-los).
2. Role a página até o fim: nenhuma seção "Não prontas" depois das colunas.
3. Clique em "Aprovar" de "Avisos no Slack quando um card espera você" duas vezes seguidas. Resultado: um único toast, a coluna cai para 6, Tarefas ganha o card por último.
4. Tente arrastar uma linha de "Não prontas": nada se move. Arraste um card de Tarefas e solte sobre "Não prontas": nada acontece. Abra o "⋯" de um card de Tarefas: nenhuma opção "Mover para Não prontas".
5. Com Tarefas cheia, reduza a janela para 1280×600. O corpo de Tarefas rola por dentro. Arraste o primeiro card até a borda de baixo do corpo e espere: o corpo rola sozinho. Solte sobre o cabeçalho "Tarefas": o card vai para o fim.
6. Tab por uma coluna cheia até o "⋯" de um card e até o Aprovar: o anel de foco aparece inteiro.
7. Alterne para Lista: "Não prontas" fica entre Rascunhos e Tarefas, aberta. Aprove por ali.
8. Troque para o tema escuro e repita 1 e 7. Depois 375×812 nos dois temas: colunas empilhadas, "Não prontas" em segundo, sem rolagem interna.
9. Abra uma spec não pronta pelo link da linha: Coluna "Não prontas".
10. Convide `qa-reader` em Membros, entre como ele (popup, screen name `qa-reader`): vê a coluna e os motivos, sem Aprovar.
11. Apague os cards prontos no Firestore do emulador e recarregue: o painel "Nenhuma spec pronta ainda" e a coluna aparecem juntos.
