---

### Observação

Specs do backlog com erro no cabeçalho não apareciam no board, e as que estavam paradas não mostravam o motivo; o aviso das specs ignoradas sumia ao recarregar a página. Descobrir por que uma spec travava exigia abrir o repositório, e aprovar pedia editar o arquivo, publicar na base principal e sincronizar.

Agora todas as specs do backlog aparecem no board. Quando uma não pode andar, o card mostra o motivo, por exemplo "Depende de slack-alerts (proposed)" ou "Bloqueada: status deferred". Uma spec em proposta, sem bloqueio, ganha o botão Aprovar na lista e na página do card; aprovada, ela vai para o fim de Tarefas. Quem tem papel de leitor vê os motivos, mas não vê o botão. A lista de arquivos ignorados continua visível depois de recarregar a página.

⚠️ **Responsável pelo board:** sincronize cada board depois do deploy, antes de aprovar qualquer spec pelo painel. Cards criados antes desta entrega só recebem os motivos de bloqueio na primeira sincronização; até lá, uma spec com dependência pendente pode ser aprovada.
