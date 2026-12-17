# Relatório de teste: agenda de ciclos

Resultado da rodada 2: **aprovado**. Os dois defeitos que bloquearam a rodada 1 estão fechados e medidos no app.
Ficam sem medição só os itens que dependem de cenário que esta pilha não reproduz (seção "Itens da rodada 1 que
continuam 🔒").

## Histórico: rodada 1

A rodada 1 (commit `31ca3e2b`) bloqueou por dois defeitos: contraste de cerca de 1,1:1 entre dia marcado e
desmarcado, e a copy "1 hora" contra a janela real de 3 h. Os commits `4e0643ea` (dia marcado com
`bg-primary`/`text-primary-foreground`) e `dc31f469` (copy "3 horas") os corrigem. O diff desde a rodada 1 toca só
`BoardCycleScheduleForm.tsx` (uma linha de classe), `boards.ts` (uma string) e documentos.

## Defeitos: veredito da rodada 2

- **Contraste do dia marcado: fechado.** Medido pelo cálculo de contraste da WCAG sobre as cores computadas no
  navegador, com a opacidade dos ancestrais composta sobre o fundo do card:

  | Situação | Tema | Dia marcado × card | Dia marcado × desmarcado | Texto × dia marcado |
  |----------|------|--------------------|--------------------------|---------------------|
  | Maintainer, editável | escuro | 16,0:1 | 16,0:1 | 15,9:1 |
  | Maintainer, editável | claro | 17,0:1 | 17,0:1 | 16,4:1 |
  | Operator, somente leitura (opacidade 0,5) | escuro | 4,8:1 | 4,8:1 | 4,8:1 |
  | Operator, somente leitura (opacidade 0,5) | claro | 3,3:1 | 3,3:1 | 3,2:1 |

  O alvo é 3:1 (WCAG 1.4.11). O pior caso, somente leitura no claro, fica em 3,3:1, igual à estimativa do review:
  passa com folga pequena. Em 390 px os valores se repetem e `scrollWidth` é 390 igual a `innerWidth` (sem rolagem
  horizontal). A diferença aparece nos prints: dias Ter e Qui escuros no claro, claros no escuro. O texto a 3,2:1 no
  claro somente leitura é de controle desabilitado, isento de contraste de texto na WCAG.
- **Texto × código: fechado.** A tela mostra "Próximo ciclo: 10 de dez. de 2026, 22:00. Pode começar até 3 horas
  depois do horário." para maintainer e para operator.

Nenhum defeito novo.

## Verificar no `/test`: veredito dos 5 itens do review (rodada 2)

1. **Contraste do dia marcado, editável: confirmado.** 16,0:1 no escuro e 17,0:1 no claro (estimativa do review
   ~17:1). Texto sobre o chip 15,9:1 e 16,4:1.
2. **Contraste em somente leitura: confirmado.** 4,8:1 no escuro e 3,3:1 no claro, em desktop e em 390 px. O defeito
   não continua aberto.
3. **Hover sobre dia marcado: confirmado.** Com o cursor sobre "Terça-feira" (marcada), o fundo computado ficou
   `oklab(0.225 … / 0.9)`, o primário a 90%, e o texto continuou claro, sem voltar ao `bg-accent`.
4. **Troca de estado em câmera lenta: 🔒 não verificado.** O nit é uma transição de cor curta herdada do `Toggle` do
   design system; medir exigiria DevTools com animações a 10%, que o `agent-browser` não expõe. Baixo.
5. **Texto da janela: confirmado**, ver acima.

## Verificar no `/test`: veredito dos 10 itens (rodada 1)

Itens 1 a 3, 7 e 10 não dependem do diff do retrabalho e valem como estão. Os itens 4, 5 (parte do `PUT` e do aviso
de troca de dono), 6, 7 e o sino do 9 **continuam 🔒** na rodada 2: o retrabalho não toca esses caminhos e a rodada
não os reproduziu (fila e `wipLimit` precisam de dois ciclos e um limite; `owner_lost`, `refused`, `missed` e
`no_specs` pedem rebaixar o dono ou editar o documento; o fuso do navegador do QA é igual ao salvo; nenhuma recusa
gerou item no sino). O item 8 (visual) foi refeito na rodada 2, com o contraste fechado.

1. **Reserva no emulador: confirmado.** `pnpm --filter api test:emulator` com JDK 21: 17 arquivos, 202 testes;
   `cycleSchedule.emulator` com 5. A consulta por `cycleSchedule.enabled` respondeu no emulador; índice composto em
   produção não foi provado.
2. **Disparo pela leitura: confirmado.** Ciclo "Rodando" com 3 tarefas, "Iniciado pela agenda de @qa-agenda";
   a seção mostra "Último horário: ciclo iniciado" com link "Ver ciclo" e próximo horário 11/12 00:18.
3. **Disparo pela rota: confirmado em parte.** 503 `CRON_NOT_CONFIGURED` sem a variável; 401
   `CRON_UNAUTHORIZED` sem header e com header errado; 200 `{boards:1,fired:0}` na segunda chamada. `fired:1`
   pela rota não foi observado, porque a leitura do board reservou o horário antes; coberto por teste com mock.
4. **Fila e `wipLimit`: 🔒.** Só se viu "uma por vez". Fila atrás de ciclo manual e vaga de coluna ficam para
   outra passada.
5. **Papéis: confirmado em parte.** Operator vê a seção desabilitada, sem botão de salvar e com o texto de
   somente leitura. 🔒 `PUT` direto com 403 em execução e aviso de troca de dono (só em teste).
6. **`owner_lost`, `refused`, `missed`, `no_specs`: 🔒.** Só testes unitários.
7. **Fuso da linha "Horário de": confirmado só em teste de componente.** O navegador do QA estava em
   `America/Sao_Paulo`, igual ao fuso salvo, então a divergência não apareceu na tela.
8. **Visual: medido; o defeito de contraste da rodada 1 está fechado.** `scrollWidth` 390 = `innerWidth` 390 (sem rolagem
   horizontal); foco com anel de 2 px; `toolbar "Dias"` com nome acessível e botões com o nome completo do dia.
9. **Notificação: switch confirmado, sino 🔒.** O switch do tipo novo aparece em Conta › Notificações; nenhuma
   recusa aconteceu para gerar o item no sino.
10. **Janela de 3 h com o cron da Vercel: fora de escopo.** Só em produção; segue em `docs/PRE-PRODUCTION.md`.

## Testes

Rodada 2:

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app test` | 207 arquivos, 1802 passam |
| `pnpm --filter @repo/internationalization test` | 33 passam |
| `pnpm --filter api test apiErrorCodes` | 2 passam |
| `pnpm --filter app typecheck` e `pnpm --filter api typecheck` | sem erro |
| `pnpm test` na raiz, sem `--force` (JDK 21) | exit 0, 14/14 tasks, 5 em cache; inclui o `test:emulator` da API, que nunca vem do cache |

O emulador passou na rodada 1 (202 testes) e o diff desde então não toca a API; o `pnpm test` da raiz o rodou de
novo e passou. `kanban-contract` (760) passou isolado e dentro do `pnpm test`.

Uma execução intermediária de `pnpm turbo run test` terminou com `@repo/kanban-contract#test` em exit 1, sem que eu
capturasse a saída. O mesmo pacote passou isolado e dentro do `pnpm test` logo depois, e não está no diff. A suspeita
é o `kitApply.test.ts` (3,3 s, cria diretórios e roda git) sob carga paralela; não foi investigado.

Rodada 1: 760 no contrato, 33 na internacionalização, 2 no `apiErrorCodes`, 202 no emulador, `pnpm test` com 14/14
tasks (api 2361 + emulador 202, app 1802, sdk 16, runner 417).

## Testes criados e lacunas

Nenhum teste novo na rodada 2. Na rodada 1 foram sete no app e dois no emulador (a transação e a leitura do
documento real são o objeto do teste). Arquivos: `apps/api/__tests__/cycleSchedule.emulator.test.ts`,
`apps/app/__tests__/boardActivityItem.test.tsx`, `apps/app/__tests__/boardCycleScheduleForm.test.tsx`,
`apps/app/__tests__/liveStatusRegions.test.tsx`.

Decisões de custo: contraste e hover não cabem em teste de jsdom, que não calcula cor; a prova veio de medição no
navegador. A copy está coberta pelo `@repo/internationalization` e pelo `boardCycleScheduleForm.test`, que passam.
API, contrato e SDK não mudaram no diff.

Lacunas, com veredito:

- Teste que liga a copy `late` a `CYCLE_SCHEDULE_CATCH_UP_MS` (levantada no review): **aberta**. Confirmei o valor na
  tela, mas nada impede a divergência de voltar.
- `saveCycleSchedule` e `disableCycleSchedule` sem teste de emulador: **aberta**; o retrabalho não tocou o caminho.
- Fila e `wipLimit`, `PUT` de operator e troca de dono, `owner_lost`/`refused`/`missed`/`no_specs`, fuso divergente
  e sino: **abertas**, 🔒 pelos motivos da seção dos 10 itens.
- Janela de 3 h com o cron da Vercel: **fora de escopo** (só em produção, segue em `docs/PRE-PRODUCTION.md`).
- Itens da rodada 1 fechados (cobertura de `origin: "schedule"`, `slot` anterior a `armedAt`, mapa malformado, linha
  "Horário de", nome acessível dos dias, teste de emulador do handoff): seguem fechados.

## Qualidade visual

Telas tocadas: Configuração › Ciclo e agenda, como maintainer e como operator, em claro, escuro e 390 px.

Notas da auditoria (0 a 4): acessibilidade 3 (era 2 na rodada 1), tema 4, responsivo 4, consistência 4, estados 3.
O `impeccable detect` e o `sloplint` não rodaram.

- Médio: nenhum. O contraste da rodada 1 está fechado.
- Baixo: em somente leitura no claro, o texto dos dias fica em 3,2 a 3,4:1. É controle desabilitado e legível nos
  prints.
- Baixo: em 390 px o botão flutuante do Next (modo dev) cobre o fim de "Pode começar até 3 horas…" no fim do scroll.
  Só existe em desenvolvimento.
- Baixo: a linha "Próximo ciclo" quebra em duas linhas em 390 px, sem corte.

## Validação executável (rodada 2)

Pilha própria com `pnpm stack:up`. Login pelo popup GitHub do emulador, sem senha, com duas contas de QA:
`qa-agenda@example.com` (maintainer e dono do board) e `qa-operador@example.com` (operator, por convite). Board
`agent-board-demo/sample-app` importado do zero; agenda ligada às 22:00 com Ter e Qui marcados, 3 specs por ciclo,
salva com "Roda com a credencial de @qa-agenda".

Prints em `docs/features/cycle-schedule/test/e2e/` (`r2-01` a `r2-09`; o `.gitignore` os descarta, o texto acima é a
prova). Nove foram enviados ao board com `agent-board-upload`, um por tela e tema, com o rótulo conferido contra a
classe `dark` do `<html>` no momento da captura. Na rodada 1, um print de tema escuro ficou no card com o rótulo
"tema claro" (`08-agenda-claro-mobile.png`, reenviado em claro).

- Portas: app 52975, api 52976, Auth 52977, Firestore 52978, Storage 52980 (52979, 52981 e 52982 reservadas).
- `pnpm stack:down` saiu com exit 0 ("pilha derrubada; portas ... liberadas"); `lsof` não achou nada escutando em
  52975, 52976, 52977, 52978 e 52980.
- Estado de dev alterado: só o emulador local (um board, duas contas, uma agenda salva). Nada em Firebase real, então
  nenhuma conta nova para `docs/PRE-PRODUCTION.md`.
- `apps/api/AGENTS.md` e `apps/app/AGENTS.md` apareceram como arquivos não rastreados durante a sessão (criados às
  00:47, não por esta etapa). Ficam fora do commit da feature.

## Follow-ups

1. Teste que compare o número de horas da copy `late` com `CYCLE_SCHEDULE_CATCH_UP_MS`.
2. Passada com segundo maintainer, rebaixamento do dono e runner offline, para fechar os itens 🔒.
3. Teste de emulador para `saveCycleSchedule` e `disableCycleSchedule`.
4. Investigar a falha intermitente do `kitApply.test.ts` sob `pnpm turbo run test`, se voltar.
