---

### Observação

Quando uma etapa falhava, o card mostrava um motivo técnico e os botões de sempre. Com o runner desatualizado ou sem login do Claude, o único botão era "Rodar de novo", que falhava do mesmo jeito. Ninguém sabia se bastava tentar outra vez ou se era preciso ajustar algo na máquina.

Agora o card falho traz a causa em linguagem simples e o botão que costuma resolver. Runner desatualizado destaca "Ver meus runners"; limite de turnos com sessão guardada destaca "Continuar"; erro do serviço do Claude destaca "Rodar de novo". A lista de execuções mostra a mesma causa, e quem não disparou a execução vê o nome de quem disparou, sem botões de ajuste.

⚠️ **Donos das máquinas com runner:** atualizem o runner com `pnpm --filter runner install-bin` depois do merge; até lá, erros do Claude Code aparecem como "Etapa terminou em falha". ⚠️ **CTO:** se a sessão nem chega a abrir, como numa falha de clone, o card ainda oferece "Ver registro da sessão", que não encontra nada.
