---

### Observação

Antes, um card concluído deixava de ser acompanhado depois do merge. Se a branch principal quebrasse depois, por causa da combinação de entregas feitas em separado, o próximo card recebia a falha e ninguém sabia de onde ela vinha.

Agora o card concluído acompanha a verificação automática (CI) da branch principal por 24 horas. Se ela falhar no commit do merge, o card mostra o selo "CI da base falhou" com o link, a linha do tempo registra o fato e quem disparou a última etapa recebe uma notificação. "Abrir card de correção" cria um rascunho preenchido com o link e a referência ao card de origem, sem disparar nada. Não avisa quando a branch principal tem um PR de release aberto; esse caso segue em aberto.

⚠️ **QA:** o merge pelo botão do card só foi testado com resposta simulada do GitHub. Faça um merge de teste num repositório com o GitHub App instalado e confira o selo após uma falha na branch principal.
