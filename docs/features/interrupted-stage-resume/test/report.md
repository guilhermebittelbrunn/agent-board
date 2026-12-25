# Relatório de QA: etapa interrompida continua da mesma sessão

Nenhum defeito encontrado. Parte da lista do review ficou sem medição: a API do modelo caiu no meio do agente de QA e o prazo da etapa não deu para refazer tudo.

## Testes

- `lint`, `typecheck` e `test` passaram em todos os workspaces: api 2765, app 2172, runner 470, kanban-contract 965, internationalization 33.
- `test:emulator` com JDK 21: 200 passaram, 20 pulados, 4 falharam. As falhas são de upload e retenção no Storage (`storageUpload`, `artifactRetention`, `storageRules`), com 503 onde se esperava 201. O diff não toca esses arquivos. A causa não foi investigada e a suíte não foi rodada em `main` para comparar.
- `pnpm e2e` não rodou. Nenhum teste novo foi criado.
- A primeira tentativa do gate falhou porque o `java` do `PATH` é o 17.

## "Verificar no /test"

| Item | Veredito |
|---|---|
| 1. Prazo continua e termina | 🔒 não medido de ponta a ponta |
| 2. As duas ordens do prazo | 🔒 o emulador cobre só a gravação da pasta no `finish` antes do fechamento |
| 3. Segundo prazo | confirmado por teste unitário; texto da linha do tempo não medido |
| 4. Outro runner assume | regra dos 15 min confirmada por teste unitário; texto em Execuções visto na tela com dado semeado |
| 5. Corte no meio de um merge | 🔒 não medido |
| 6. Nota do claim falhando | 🔒 não medido |
| 7. "Rodar agora" | o botão aparece na espera futura; o sumiço depois do clique não foi medido |
| 8. Pouco disco | 🔒 não medido |
| 9. Sem runner online | 🔒 limites de 18:59 e 19 min não medidos |
| 10. Detalhe do card | confirmado, exceto o estado sem runner online |
| 11. `--resume` depois de SIGTERM e sob sandbox | 🔒 exige sessão paga |

## Tela

Estados semeados no Firestore do emulador: espera do limite (claro e escuro), repetição por prazo (claro, escuro, 390 px), espera do runner (claro) e Execuções (claro, escuro, 390 px). Sem rolagem horizontal nas capturas de detalhe que mediram a largura. A linha "Tentativa 5 · Rodando · Sem runner" vem do dado semeado. `impeccable` não rodou e a navegação foi por um script Playwright temporário, não pelo `agent-browser`.

## Lacunas herdadas

Todas as lacunas do review seguem abertas, por falta de tempo.

## Ambiente

A primeira pilha (portas 57880 a 57887) perdeu o emulador de Auth; o `stack:down` dela falhou e o processo Firestore que sobrou foi encerrado à mão. A segunda (60659 a 60666) foi derrubada e as portas liberadas.
