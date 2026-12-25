# Critérios de Aceite (Checklist)

O status medido de cada item está no [`report.md`](report.md).

- [ ] **Digitar o título de um card mostra o card**
  Com o card "Atalhos de teclado no quadro" no board, digitar esse título no pedido mostra "Tarefas parecidas" com o card até meio segundo depois da última tecla. Caixa, acento e pontuação não mudam o resultado, e o card de título idêntico vem em primeiro.

- [ ] **Título curto também funciona**
  "Tema escuro" traz o card nas duas ordens das palavras, e digitar só "tema" não mostra nada. Um título de um termo, ou feito de palavras com menos de três letras, aparece quando é digitado inteiro.

- [ ] **Pedido repetido ou parecido encontra o card mesmo com outro título**
  Um rascunho aparece quando alguém repete o pedido dele, ainda que o título tenha mudado. O pedido idêntico fica acima das semelhanças parciais e abaixo do título idêntico. Num card nascido de proposta de descoberta a comparação usa só o título.

- [ ] **No máximo três itens**
  Com mais de três parecidos, a lista mostra três, do mais parecido para o menos. Empates seguem a ordem dos cards no board.

- [ ] **Cada item diz em que coluna o card está**
  O item mostra o título e a coluna, com a cor dela. Rascunhos, Não prontas, Concluído e Descartados aparecem com o próprio nome, e uma etapa que saiu do `board.yml` aparece como "Etapa removida".

- [ ] **O link abre o card sem perder o que foi digitado**
  Clicar no item abre a página do card em nova aba. Na aba original o diálogo continua aberto, com o texto e os anexos escolhidos.

- [ ] **Criar mesmo assim**
  Com o aviso na tela, "Criar" continua habilitado e cria o rascunho sem confirmação extra. O rascunho que está sendo criado não entra na lista, e um clique duplo cria um rascunho só.

- [ ] **Sem parecidos, nada muda**
  Com o campo vazio, só espaços ou um pedido novo, o diálogo não tem título nem espaço reservado para o bloco. Apagar o texto ou usar "Descartar rascunho" remove a lista, e reabrir com texto guardado a traz de volta.

- [ ] **Falha ou demora na leitura dos cards não atrapalha**
  Se a leitura falha ou ainda não terminou, o bloco não aparece e o diálogo não mostra erro por causa dele. A pessoa escreve, anexa e cria normalmente.

- [ ] **A lista não muda no meio da digitação**
  A lista só é recalculada depois de 300 ms sem digitar. Enquanto a pessoa digita, os itens anteriores ficam no lugar.

- [ ] **Texto longo não gera aviso por acaso nem trava o campo**
  Só os primeiros 140 caracteres contam. Com 10.000 caracteres colados a digitação continua fluida, e um título citado depois do corte não traz o card.

- [ ] **Correção de CI não sugere o próprio card**
  Em "Abrir card de correção" o diálogo não lista o card que quebrou a base, embora o texto cite o título dele. Uma correção já aberta para a mesma falha aparece.

- [ ] **Teclado e leitor de tela**
  Tab leva do campo aos links, que têm foco visível e o nome "Abrir {título} em nova aba". A região `aria-live` recebe só a contagem, no singular ou no plural.

- [ ] **Tema e celular**
  O bloco é legível nos temas claro e escuro. Em 390 px o título longo corta em duas linhas, a coluna desce quando não cabe e o rodapé continua alcançável pela rolagem.

- [ ] **Permissão continua a mesma**
  Quem não pode disparar etapas não vê "Nova tarefa" e, portanto, não vê o aviso. A lista só traz cards que a pessoa já vê no quadro, e nenhuma rota nova é chamada.

# Roteiro de teste manual

Preparo: `pnpm stack:up` (com `JAVA_HOME` apontando para o JDK 21), entrar com GitHub pela janela do emulador, criar o board `agent-board-demo/sample-app` e sincronizar o backlog. No fim, `pnpm stack:down`.

| # | Passo | Resultado esperado |
|---|-------|--------------------|
| 1 | Abrir "Nova tarefa" e digitar `atalhos de teclado no quadro` | "Tarefas parecidas" com o card, selo "Tarefas", em até meio segundo |
| 2 | Trocar por `tema escuro`, depois por `tema` | Aparece "Tema escuro"; com `tema` a lista some |
| 3 | Digitar `exportar os números para planilha` | Nenhum aviso |
| 4 | Voltar ao texto do passo 1, anexar um `.txt` e clicar no item | Card abre em nova aba; na original, texto e anexo continuam |
| 5 | Clicar em "Cancelar" e reabrir | Texto e lista voltam; o anexo não (regra anterior) |
| 6 | Clicar em "Descartar rascunho" | Campo vazio e lista removida |
| 7 | Digitar um pedido novo, clicar duas vezes em "Criar" | Um rascunho só, em "Rascunhos" |
| 8 | Reabrir e repetir o pedido do passo 7 | O rascunho aparece na lista |
| 9 | Num card concluído com "CI da base falhou", clicar em "Abrir card de correção" | O card de origem não aparece |
| 10 | Criar essa correção e abrir o diálogo de novo | A correção já aberta aparece |
| 11 | Repetir o passo 1 em tema claro, escuro e em 390 px; percorrer com Tab | Texto legível, foco visível, rodapé alcançável |

O passo 9 precisa de `pullRequest.baseCheckFailure` no card. No GitHub real ele vem de webhook; no emulador, é preciso gravar o campo no documento do card.
