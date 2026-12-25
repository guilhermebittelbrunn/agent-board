---

### Observação

Quando alguém pedia mudanças ou aprovava uma PR, o card não mostrava nada disso. Ele continuava como "PR aberta" e sugeria o merge, mesmo com um pedido de mudanças pendente, e ninguém do board era avisado.

Agora o card mostra "Mudanças pedidas" ou "Aprovada" ao lado da PR, no quadro e na Lista. Com mudanças pedidas e nenhuma execução rodando, a vez volta para a pessoa, o próximo passo manda ler a review e corrigir, e o card aparece no filtro "Sua vez". A confirmação do merge nomeia quem pediu mudanças. Cada aprovação ou pedido vira uma linha na linha do tempo e um aviso para os outros membros, que pode ser desligado em Notificações. Exemplo: quando a Ana pede mudanças na PR #291, o card vai para "Sua vez" e os outros membros recebem o aviso, menos a própria Ana. Com a tela aberta e nada rodando, o selo só aparece depois de recarregar a página.

⚠️ **Quem administra o GitHub App:** assinar o evento "Pull request review" nas permissões e eventos do App, no GitHub. Sem isso, a review não chega ao board e nada muda na tela. Publicar o servidor antes da tela, ou os dois juntos.
