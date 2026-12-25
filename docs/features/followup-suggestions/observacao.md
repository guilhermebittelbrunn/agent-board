---

### Observação

Quando uma etapa do agente terminava, os problemas que ele achava fora do escopo, como um bug em outra tela, iam para um texto livre de pendências. Alguém precisava abrir um card à mão para cada um.

Agora o relatório traz até cinco tarefas sugeridas, cada uma com "Criar rascunho" e "Dispensar". O rascunho nasce na coluna Rascunhos com o texto da sugestão como pedido e um link para o card de origem. Exemplo: um review que acha erro na ordenação da busca sugere uma correção; um clique cria o rascunho, e um segundo clique não gera outro. Cada decisão fica na linha do tempo do card de origem, e quem só tem leitura vê as sugestões sem os botões.

⚠️ **CTO:** a sugestão é reservada antes de virar rascunho. Se o servidor cair nesse intervalo, ela fica como criada sem rascunho e sem botão de dispensar. Decidir se a reserva ganha prazo de expiração.
