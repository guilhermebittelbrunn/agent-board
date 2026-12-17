---

### Observação

Antes, a tela Meus boards mostrava nome, repositório e papel de cada board, mas nada sobre o trabalho parado. Quem tinha um card esperando sua resposta só descobria abrindo o board, e o mesmo valia para card com falha ou parado em Aguardando PR.

Agora cada cartão mostra até três selos: cards aguardando você, com falha e em Aguardando PR. Zero não aparece, então board sem pendência continua igual. Um board com um card aguardando resposta e dois com falha mostra "1 aguardando você" e "2 com falha". Os números atualizam ao abrir a página e ao voltar para a aba, e clicar no selo abre o board. Quem perdeu o acesso a um board não vê selo nele.

⚠️ **QA:** depois do deploy em produção, abra Meus boards com um board que tenha card aguardando resposta e confirme que o selo aparece. Os testes locais não provam que as contagens funcionam no ambiente real; se falharem, o cartão fica sem selo e ninguém é avisado.
