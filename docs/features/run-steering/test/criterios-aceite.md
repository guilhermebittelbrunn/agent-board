# Critérios de Aceite (Checklist)

Comentário no card chega à sessão que está rodando. O status de cada item e o meio usado para conferi-lo estão em
[`report.md`](report.md).

- [ ] **A ação "Enviar ao agente agora" só aparece quando a sessão aceita mensagens**
  O botão aparece com a execução do card em andamento, num runner local que anuncia suporte, para quem pode disparar
  etapa. Execução na fila, encerrada, na nuvem ou pessoa com papel `viewer` veem só "Publicar comentário".

- [ ] **Runner sem suporte mostra a dica de atualização**
  Com `acceptsMessages` falso num runner local, a tela mostra a dica e não oferece o botão. Pela API, o envio é
  recusado com `LIVE_COMMENT_RUNNER_OUTDATED` e nada é gravado.

- [ ] **A mensagem entra uma vez na sessão e aparece como entregue**
  O comentário nasce como "Aguardando o agente" e passa a "Entregue ao agente às HH:MM" em menos de um minuto, salvo
  quando uma ferramenta longa está em curso. A oferta repetida pelo heartbeat não escreve a mesma mensagem de novo.

- [ ] **O registro da sessão mostra quando a mensagem entrou**
  A linha "Mensagem de <login>" aparece na posição do momento da entrada, com o texto puro, sem renderizar
  markdown. O texto é cortado em 500 caracteres e segredos são mascarados.

- [ ] **A sessão termina sozinha depois do último resultado**
  Com ou sem mensagem, o runner fecha a entrada no primeiro `result` e o processo sai sem esperar o prazo da etapa.
  Heartbeat que responde com mensagem depois disso não escreve nada.

- [ ] **Recusa do `complete_stage` não bloqueia mensagens seguintes**
  Um `complete_stage` que volta com erro mantém a sessão aberta para comentários. Depois de um aceito, a mensagem
  não conta como entregue e vai para a próxima execução.

- [ ] **Comentário enviado depois do fim da sessão fica como não entregue**
  O envio com `liveRunId` de uma execução encerrada grava o comentário com "Não entregue: vai na próxima execução".
  Ele não é oferecido ao vivo à etapa seguinte.

- [ ] **Parar a etapa com mensagem à espera**
  O comentário passa de "Aguardando o agente" para "Não entregue". Nenhum comentário fica aguardando depois que a
  execução fecha, seja por parada, prazo, runner perdido ou `complete_stage`.

- [ ] **O que não foi entregue chega na próxima execução**
  O comentário aparece em `feedback.comments`, mesmo que no meio exista uma execução parada na fila ou que falhou
  antes de abrir a sessão. A espera pelo limite de uso herda o pedido e os comentários da execução que parou.

- [ ] **Limite de turnos ou de uso com mensagem na fila**
  O runner encerra o processo e não deixa a CLI abrir um segmento novo com limite próprio. A mensagem segue para a
  próxima execução.

- [ ] **Confirmação perdida no heartbeat**
  Se o heartbeat que confirma a entrega falhar, o id vai de novo no heartbeat seguinte ou no `finish`. Reenviar não
  duplica o comentário nem a linha do registro.

- [ ] **Permissão conferida na API**
  `viewer` que envia com `liveRunId` recebe 403 `BOARD_ROLE_INSUFFICIENT` e continua podendo publicar comentário
  comum. Execução de outro card responde `CARD_RUN_NOT_ACTIVE`, e execução na nuvem, 409 `LIVE_COMMENT_CLOUD_RUN`.

- [ ] **Teto de mensagens à espera**
  A sexta mensagem pendente na mesma execução é recusada com `LIVE_COMMENT_LIMIT_REACHED`, com texto traduzido. O
  campo mantém o que foi digitado.

- [ ] **Comentário chega como dado**
  `@caminho` não anexa arquivo, `<` não abre tag e texto começado por `/` não vira comando. O texto vai em JSON numa
  linha, depois de um aviso fixo.

- [ ] **Envio repetido, campo vazio e erro**
  Durante o envio os dois botões ficam desabilitados e o clicado mostra carregamento. Campo vazio não envia, e numa
  recusa o texto continua no campo.

- [ ] **Comentário comum e runner antigo continuam como antes**
  "Publicar comentário" não entra na sessão em andamento e não ganha selo. Runner sem `liveMessages` continua
  válido no contrato e nunca recebe mensagem.

- [ ] **Tema, celular e anúncio do selo**
  Em claro, escuro e 390 px, botões e selos cabem sem corte nem rolagem lateral. O selo que nasceu pendente fica
  numa região `aria-live` para anunciar a mudança.

## Roteiro de teste manual

Pré-requisito: `pnpm stack:up`, seed, board do repositório de exemplo importado com login pelo GitHub do emulador,
runner registrado e ligado com o repositório de teste (ver `docs/SETUP.md`, "Runner local com o agente de teste").

| Passo | Entrada | Resultado esperado |
|-------|---------|--------------------|
| 1 | Ligar o runner com `STUB_LIVE=1`, mover um card para Análise e disparar | Card "Rodando", com os dois botões no painel de atividade |
| 2 | Escrever um texto e clicar em "Enviar ao agente agora" | Toast "Mensagem enviada. Ela entra na sessão em instantes." e selo "Aguardando o agente" |
| 3 | Esperar até um minuto | Selo "Entregue ao agente às HH:MM"; o terminal do runner diz que o comentário entrou |
| 4 | Aba Execuções, abrir a execução | Linha "Mensagem de <login>" com o texto |
| 5 | Ligar o runner com `STUB_HANG=1`, disparar, enviar e parar antes de 30 s | Selo "Não entregue: vai na próxima execução" |
| 6 | Disparar de novo | O comentário está em `feedback.comments` do `get_card` |
| 7 | Entrar como `viewer` e abrir o card rodando | Só "Publicar comentário" |
| 8 | Repetir o passo 2 em tema escuro e em 390 px | Botões empilhados, selos inteiros, sem rolagem lateral |
