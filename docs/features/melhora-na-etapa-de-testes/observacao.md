---

### Observação

Duas etapas de teste rodando ao mesmo tempo na mesma máquina disputavam os mesmos endereços: uma testava o sistema da outra, e quem terminava primeiro derrubava o ambiente do colega. Quando uma etapa falhava por motivo passageiro, o card parava em falha e alguém precisava mandar rodar de novo.

Agora cada teste sobe o próprio ambiente em endereços livres e o desmonta no fim sem afetar os demais, então duas etapas rodam lado a lado. Falha passageira repete sozinha, por padrão uma vez (configurável no board), e o card mostra "Tentativa 2 de 2" enquanto isso acontece. Se a repetição também falhar, o card para em falha como antes. Tempo esgotado e limite de passos da sessão não repetem.

⚠️ **CTO:** se uma cópia local do projeto for apagada sem desligar antes o ambiente de teste, os processos continuam rodando e consumindo memória. Vale uma spec para o programa desligar o ambiente antes de apagar a cópia.
