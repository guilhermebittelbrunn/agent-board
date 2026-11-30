---

### Observação

Descobrir a próxima funcionalidade exigia rodar uma varredura à mão, fora do board, e as ideias ficavam só no terminal de quem rodou. Sem registro do que já foi recusado, uma ideia descartada podia voltar na varredura seguinte.

Agora a página Descobertas faz a varredura dentro do board. Quem opera escolhe onde procurar (código, backlog ou web), o foco e quantas propostas quer, e cada proposta mostra as fontes que a sustentam. Aceitar cria um card em Rascunhos, pronto para aprovar; aceitar e refinar faz o agente perguntar antes de gravar; descartar registra um motivo, e a ideia descartada não volta. Com a pesquisa na web desligada em Configuração, uma descoberta olha só o código e o backlog.

⚠️ **QA:** a descoberta real, com o agente rodando num runner local, não foi executada, e a aparência da página ainda não foi comparada com os mockups. Antes de liberar, rode uma descoberta de ponta a ponta e confira se as propostas aparecem e se a pesquisa na web fica bloqueada quando desligada.
