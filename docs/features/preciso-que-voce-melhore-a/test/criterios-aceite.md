# Critérios de Aceite (Checklist)

✅ medido nesta etapa. 🔒 não verificado, com o motivo. ❌ falhou (nenhum).

- [x] ✅ **Trilha em toda página autenticada**
  As rotas da tabela mostram a trilha descrita em 360, 390 e 1280 px. `activity` e `members` caem na Configuração com a trilha dela. A lista mostra "Boards" sem link. A 768 px só o detalhe em modal e painel foi medido.

- [x] ✅ **Nome do board sempre presente**
  O nome aparece em todas as larguras medidas e é cortado quando tem 60 caracteres. O caso "Quadro" (leitura do board falhando) não foi forçado.

- [x] ✅ **Cada nível leva à página que o nome diz**
  Conferido pela estrutura da trilha em todas as rotas e por clique no modal. O nome do board nos ciclos leva ao board.

- [x] ✅ **Trilha numa linha a 360 px**
  Uma linha e sem rolagem lateral, com nome curto, nome de 60 caracteres e título longo. Links com 40 px ou mais.

- [x] ✅ **Subir sem o voltar do navegador**
  Todas as páginas têm o link "Boards" ou o menu com o item de início.

- [ ] 🔒 **Trilha com erro, carregamento e 404**
  Os 404 de board, card, ciclo e descoberta mostram a trilha (os dois últimos dizem "Board não encontrado", defeito anterior). Resposta 500 e esqueletos não foram forçados.

- [x] ✅ **Trilha no modal e no painel**
  Tarefa, ciclo e descoberta mostram a trilha. A 768 e 800 px a trilha termina 10 px antes dos controles.

- [x] ✅ **Sair do detalhe pela trilha não prende o voltar**
  Em modal (1280) e painel (1280), o voltar e o avançar não reabriram o detalhe fechado. Clique duplo não pulou duas páginas. O caso com recarga é anterior a esta entrega e está no relatório.

- [x] ✅ **Abrir em outra aba**
  Cmd+clique abriu outra aba e o modal continuou aberto. Ctrl e botão do meio não foram testados no navegador.

- [x] ✅ **Kanban sem rolagem da página**
  Excesso de 0 px em 360x640, 390x844, 1280x700 e 2560x1440, sem aviso, com arquivos pulados e com pausa. Filtro de estado medido em 360 e 1280. A 844x390 a página rola 166 px, como o critério permite. Board sem cards e "sem runner" não foram montados.

- [x] ✅ **Colunas com a mesma altura**
  As 10 colunas, entre elas uma com 23 cards e uma vazia, têm a mesma altura em cada janela. O título fica parado.

- [ ] 🔒 **Um eixo por área**
  Medido: trilho com `scrollHeight - clientHeight = 0` e fim da coluna sem mover a página. O gesto diagonal e a inércia exigem celular real.

- [x] ✅ **Avisos numa linha no celular**
  Linha de 40 px, "+1" com dois avisos, folha com texto completo e "Retomar". Com um aviso só, "Retomar" fecha a folha e a linha some. O foco cai no `body` (ver relatório).

- [x] ✅ **Avisos no desktop**
  Avisos completos acima do quadro e página sem rolagem a 1280x700 e 2560x1440.

- [x] ✅ **Visão Lista como antes**
  A 390 px a Lista rola na vertical (2537 px) sem deslocamento lateral, e voltar ao Kanban mostra o quadro do topo.

- [x] ✅ **Início no menu do celular**
  Item de 40x40, `aria-current="page"` só na lista, fecha o menu na própria lista, navega a partir de Novo board. A 360x553 o último item é alcançável.

- [x] ✅ **Logo e nome do app levam aos boards**
  Clique sobre o texto "agent-board" leva a `/boards` no kanban, na Conta e na Ajuda. Área de 40 px.

- [ ] 🔒 **Papéis e temas**
  Claro e escuro capturados em kanban, menu, painel e ciclo. O papel leitor não foi conferido, e a linha e a folha de avisos não foram vistas no escuro.

- [ ] 🔒 **Nada muda fora do pedido**
  Os testes de unidade de arrastar e mover passam. Arrastar com o mouse não foi repetido no navegador.

## Roteiro de teste manual

1. `pnpm stack:up` e entrar com GitHub pelo emulador. Importar `sample-app` e sincronizar.
2. No celular ou a 360 px, abrir o board. Deve aparecer "Boards › sample-app" numa linha e a página não deve rolar.
3. Abrir um card, um ciclo e uma descoberta. Em cada um, tocar no nome do board: a página do board abre sem recarregar.
4. No computador, escolher "Janela" num card, abrir outro pelo quadro e tocar no nome do board na barra do modal. O voltar não deve reabrir o modal.
5. Pausar os disparos. A 360 px deve haver uma linha "Disparos pausados." que abre a folha; "Retomar" encerra a pausa.
6. Abrir o menu do celular e tocar no ícone de casa. Depois tocar no texto do nome do app.
7. Só em celular real (Safari no iOS e Chrome no Android): deslizar na diagonal sobre as colunas (deve mover um eixo só), deslizar até o fim de uma coluna (a página não deve puxar), observar a barra de endereço e testar o gesto de voltar pela borda.
