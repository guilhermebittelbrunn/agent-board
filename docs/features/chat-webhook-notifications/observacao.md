---

### Observação

Os avisos do board só chegavam ao sino do painel e ao celular de quem estava com a tela aberta. Quem combina o trabalho pelo Discord não tinha um lugar comum para saber que um card esperava resposta, que uma etapa falhou ou que uma entrega foi aberta ou unida ao código principal.

Agora, quem pode configurar o board cola o endereço de um canal do Discord em Configuração, escolhe quais avisos chegam lá e envia uma mensagem de teste para conferir. Cada aviso marcado vira uma mensagem com título, texto e link para o card, e nunca é enviado duas vezes. Se o Discord estiver fora do ar, o aviso continua chegando ao painel, e a seção mostra o motivo da última falha.

⚠️ **CTO:** antes do deploy, configurar `CREDENTIALS_ENCRYPTION_KEY` e `NEXT_PUBLIC_APP_URL` no ambiente de produção da API, e definir a expiração automática dos registros de envio no banco. ⚠️ **QA:** enviar um teste a um canal real do Discord, porque o envio de verdade ainda não foi conferido.
