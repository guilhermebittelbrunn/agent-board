---

### Observação

Até agora, o runner local rodava as etapas de um card com as permissões, os hooks e os servidores que estavam na própria branch do card. Uma etapa que mudasse a configuração do agente alterava o que a etapa seguinte podia fazer na máquina da pessoa, e ninguém percebia antes do merge.

Agora as etapas usam a configuração da base (a branch principal), e a versão da branch só vale depois do merge. Quando a branch mexe nesses arquivos ou na configuração de CI, o card mostra a lista dos arquivos afetados, e a confirmação do merge repete o aviso. Exemplo: uma branch que adiciona um hook ao agente mostra o aviso no card, e o merge segue liberado para quem dispara etapas.

⚠️ **CTO e donos dos runners locais:** atualizar o Git para a versão 2.41 ou superior nas máquinas que rodam cards. Em versão anterior, uma branch que muda regras de formato de arquivo fecha a etapa com erro. Publicar API e app juntos, porque sem a API nova o aviso não aparece.
