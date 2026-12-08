---

### Observação

Quem disparava uma etapa não escolhia onde ela rodava: com um runner online ia para a máquina, sem ele ia para a nuvem. Com as máquinas ocupadas, uma etapa local falhava depois de quatro minutos como "sem runner". A descoberta de spec nunca ia para a nuvem.

Agora o disparo, o Novo ciclo e a Nova descoberta oferecem Automático, Runner local e Nuvem quando as duas opções servem. Runner local com máquinas ocupadas espera uma vaga, e o prazo da etapa começa quando ela entra. Uma escolha explícita nunca troca de lugar sozinha: se o escolhido sumir, a etapa falha e a retentativa segue no mesmo lugar. Uma revisão marcada como Nuvem roda na nuvem mesmo com o notebook ligado.

⚠️ **QA e CTO:** a descoberta na nuvem roda sem as travas da máquina local (a sessão pode criar branch e dar push). Antes de liberar, decidir se fica assim e medir disparo na nuvem, descoberta e recusa pela tela, com tarefa agendada e runner reais.
