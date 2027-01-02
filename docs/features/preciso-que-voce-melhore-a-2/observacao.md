---

### Observação

Toda máquina conectada ao board recebia os mesmos seis passos, qualquer que fosse o sistema. No Linux, o instalador parava com erro quando a pasta do comando não estava no caminho do terminal, e o Claude Code não era encontrado logo depois. No Windows nativo, a instalação falhava sem explicar o motivo.

Agora a tela de configuração tem uma aba por sistema, com os comandos e os problemas comuns de cada um. O instalador no Linux usa uma pasta própria quando nenhuma outra está disponível. Sem o serviço de inicialização automática, a instalação para antes de criar arquivos e explica o motivo. No Windows nativo, o passo recusa e indica o WSL2. Num Ubuntu 24.04 limpo, o Claude Code responde logo após a instalação.

⚠️ **QA:** antes de liberar para os donos de máquina, testar a instalação num Windows com WSL2 e num Linux com serviço de inicialização real e AppArmor ativo. Esses cenários foram simulados, não executados.
