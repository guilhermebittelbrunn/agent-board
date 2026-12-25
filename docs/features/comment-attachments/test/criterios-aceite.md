# Critérios de Aceite (Checklist)

- [x] **Anexar por três caminhos**
  No comentário e em "O que mudar", a pessoa anexa pelo botão "Anexar imagem", colando ou arrastando, até três imagens. Colar texto continua colando texto, inclusive quando a área de transferência traz também uma imagem.

- [x] **Recusa ao lado do arquivo**
  Um PDF, um GIF ou uma imagem acima de 3 MB aparece na lista com o motivo e não é enviado. A quarta imagem mostra "No máximo 3 imagens." e as válidas já escolhidas continuam na lista.

- [x] **A API recusa o que não é imagem**
  Um PDF aceito pela rota de upload e ligado a um comentário ou pedido responde `422 CARD_COMMENT_ATTACHMENT_INVALID`, e nenhum evento nem execução é criado. O mesmo arquivo continua aceito no rascunho.

- [x] **Comentário só com imagem**
  Sem texto e com ao menos uma imagem, o comentário é publicado e a linha do tempo não mostra corpo vazio. Sem texto e sem imagem, a tela marca o campo e a API responde `400 VALIDATION_FAILED`; texto só com espaços conta como vazio.

- [x] **Pedido só com imagem**
  Rodar a etapa de novo com imagem e sem texto grava o pedido, liga à execução criada e chega em `feedback.request` com `text` vazio. Sem texto e sem imagem, a etapa dispara sem pedido, como antes.

- [x] **Disparo recusado não gasta a imagem**
  Se a API recusar o disparo, por exemplo porque já há execução no card, o diálogo mantém texto e imagens. A tentativa seguinte usa o mesmo arquivo, sem novo upload.

- [x] **Um arquivo, um lugar**
  Repetir o `POST` de um comentário com o mesmo `path` responde 422 na segunda vez, e só um evento cita a imagem. A regra vale para arquivo de outra pessoa, enviado em outro board, já usado num rascunho ou com `path` inventado.

- [x] **`viewer` só com texto**
  O `viewer` não vê o botão, e colar ou arrastar imagem não faz nada. Pela API, o upload, o comentário com `attachments` e o disparo com imagens respondem `403 BOARD_ROLE_INSUFFICIENT`; o comentário só com texto responde 201.

- [x] **O agente recebe e lê**
  `get_card` traz `attachments` (id, nome, tipo, tamanho) em `feedback.request` e em cada item de `feedback.comments`, com lista vazia quando não há. `get_attachment` devolve os mesmos bytes por HTTP e por MCP, e a execução criada por `retry` ou por resposta herda o pedido com as imagens.

- [x] **Só do próprio card**
  O id de um anexo de comentário de outro card, mesmo no mesmo board, responde `404 AGENT_ATTACHMENT_NOT_FOUND`. Comentário apagado, imagem expirada e id inexistente dão a mesma resposta, sem distinguir os casos.

- [x] **Miniatura e prévia**
  A linha do tempo mostra a miniatura e abre a imagem na prévia dos prints. Link vencido faz a miniatura pedir para recarregar; imagem expirada mostra "Imagem expirada" e desliga o botão.

- [x] **Editar muda só o texto**
  A edição mantém as imagens e não oferece remoção. Num comentário com imagem o texto pode ficar vazio; num comentário sem imagem, a API responde `400 VALIDATION_FAILED`, e o pedido de uma execução continua sem edição.

- [x] **Apagar leva as imagens**
  Depois de "Apagar", o comentário some, `get_attachment` responde 404 e os objetos saem do bucket. Com o bucket fora do ar a resposta continua 204, e a rotina diária termina a remoção.

- [x] **Retenção sem capa**
  Um card em Concluído ou Descartados há mais que `retention.imageDays`, sem print de etapa, perde as imagens dos comentários e do pedido. Com `0` nada expira, card ainda no fluxo não perde nada e o anexo do pedido original do card não é tocado.

- [x] **Arquivo solto some**
  Um arquivo enviado e não ligado há mais de 24 horas é apagado na rotina seguinte, venha do comentário, do disparo ou do rascunho. Tentar ligá-lo depois responde 422 e a tela orienta a enviar de novo.

- [x] **A limpeza não toca no que está em uso**
  Na mesma rodada, avatar, anexo de rascunho e imagem de comentário continuam no bucket. Um arquivo ligado enquanto a rotina roda sobrevive ou a ligação é recusada, nunca os dois.

- [x] **Documento órfão não apaga arquivo em uso**
  Se sobrar um documento vencido em `pendingUpload` para um arquivo que um comentário ou rascunho já cita, a rotina remove o documento e mantém o objeto. O log registra `upload_cleanup_cited`.

- [x] **Duplo clique e fechar no meio**
  Durante o envio os botões ficam desligados e o diálogo de disparo não fecha. Cancelar antes de enviar descarta a escolha sem criar nada.

- [x] **Documentos antigos e abas antigas**
  Comentários anteriores aparecem como antes. Uma aba aberta antes do deploy comenta e dispara só com texto sem erro, porque `attachments` é opcional.

- [x] **Tema, celular e teclado**
  As telas tocadas funcionam em claro, escuro e 390 px, sem rolagem horizontal. O fluxo inteiro, menos colar e arrastar, funciona por teclado, com foco visível e nomes acessíveis.

## Roteiro de teste manual

Preparação: `pnpm stack:up` com JDK 21, um usuário dono do board, um segundo usuário convidado como Leitor, um PNG, um PDF e um PNG acima de 3 MB. Para as miniaturas na pilha de teste, veja no relatório o ajuste do host do Storage na CSP.

1. Abra um card, clique em "Anexar imagem" e escolha o PNG, o PDF e o PNG grande. O PNG entra na lista; os outros dois mostram o motivo em vermelho.
2. Cole uma imagem no campo do comentário e arraste outra sobre o formulário. Durante o arraste aparece "Solte para anexar". Com três imagens, o botão fica desligado.
3. Publique sem texto. O comentário aparece com as miniaturas em duas colunas.
4. Clique numa miniatura. A prévia abre com o nome do arquivo e "Anexada por <login>". `Escape` fecha.
5. Em "Ações do comentário", edite e salve sem texto. As imagens continuam.
6. Apague o comentário. O link antigo da imagem passa a responder 404.
7. Num card com etapa já executada, clique em "Rodar de novo", anexe uma imagem sem escrever nada e confirme. A execução recebe o pedido.
8. Com o diálogo aberto, dispare a mesma etapa por outra aba e confirme no primeiro. A API responde `409`, o diálogo mantém a imagem e, depois de parar a execução, a confirmação não envia o arquivo outra vez.
9. Entre como Leitor. Não há botão de anexar, colar imagem não faz nada e o comentário só com texto publica.
10. Mova um card com imagem em comentário para Concluído, use `retention.imageDays: 1`, recue `movedAt` e chame `GET /cron/artifact-retention` com o `CRON_SECRET`. A miniatura passa a mostrar "Imagem expirada".
11. Repita os passos 1 a 4 e o 7 em claro, escuro e 390 px.
