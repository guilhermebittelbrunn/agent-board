# Relatório de teste: agenda de ciclos

Resultado: **bloqueado**. Um defeito de contraste na seleção dos dias exige correção no código. O resto passou ou
ficou sem medição pelos motivos abaixo.

## Defeitos

- **Alto, `BoardCycleScheduleForm.tsx`, dias da semana (`ToggleGroup` outline).** O dia marcado só ganha fundo
  `accent`. Contraste medido: cerca de 1,13:1 no tema claro e 1,2:1 no escuro; a WCAG 1.4.11 pede 3:1. Para
  quem só lê (operator, controles desabilitados) os sete dias parecem iguais. Correção possível: `data-[state=on]`
  com fundo e texto do tema primário, ou listar os dias ligados em texto na linha de status. O
  `FlowMetricsPeriodToggle` usa o mesmo estilo.
- **Médio, texto × código.** A seção diz "Pode começar até 1 hora depois do horário"
  (`packages/internationalization/translations/apps/app/pages/common/boards.ts:1810`), mas
  `CYCLE_SCHEDULE_CATCH_UP_MS` vale 3 h (`packages/kanban-contract/src/cycleSchedule.ts:7`). Confirmado na leitura
  do código.

## Verificar no `/test`: veredito dos 10 itens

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
8. **Visual: medido, com o defeito de contraste acima.** `scrollWidth` 390 = `innerWidth` 390 (sem rolagem
   horizontal); foco com anel de 2 px; `toolbar "Dias"` com nome acessível e botões com o nome completo do dia.
9. **Notificação: switch confirmado, sino 🔒.** O switch do tipo novo aparece em Conta › Notificações; nenhuma
   recusa aconteceu para gerar o item no sino.
10. **Janela de 3 h com o cron da Vercel: fora de escopo.** Só em produção; segue em `docs/PRE-PRODUCTION.md`.

## Testes

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter @repo/kanban-contract test` | 760 passam |
| `pnpm --filter @repo/internationalization test` | 33 passam |
| `pnpm --filter api test apiErrorCodes` | 2 passam |
| typecheck de `api` e `app` | sem erro |
| `pnpm --filter api test:emulator` (JDK 21) | 202 passam |
| `pnpm test` na raiz, sem `--force` | exit 0, 14/14 tasks: api 2361 + emulador 202, app 1802, kanban-contract 760, sdk 16, runner 417 |
| `biome check` nos testes novos | sem erro |

## Testes criados e lacunas

Sete testes novos no app e dois no emulador. O emulador se justifica porque a transação e a leitura do documento
real são o objeto do teste.

- **Fechadas:** `CycleSummary` com `origin: "schedule"`; texto de atividade `cycle_schedule`; reserva com `slot`
  anterior a `armedAt`; reserva com mapa `cycleSchedule` malformado; linha "Horário de" para quem edita e para quem
  só lê; nome acessível dos dias (o role exposto é `toolbar`, não `group`); teste de emulador do handoff.
- **Aberta:** `saveCycleSchedule` e `disableCycleSchedule` sem teste de emulador. O diff não alterou esse caminho
  nesta etapa e o risco é baixo.
- **Fora de escopo:** janela de 3 h com o cron da Vercel.

Arquivos: `apps/api/__tests__/cycleSchedule.emulator.test.ts`, `apps/app/__tests__/boardActivityItem.test.tsx`,
`apps/app/__tests__/boardCycleScheduleForm.test.tsx`, `apps/app/__tests__/liveStatusRegions.test.tsx`.

## Qualidade visual

Notas da auditoria (0 a 4): acessibilidade 2, tema 3, responsivo 4, consistência 4, estados 3. O
`impeccable detect` e o `sloplint` não rodaram.

- Médio: contraste do dia marcado (defeito acima).
- Baixo: a linha "Próximo ciclo" fica longa em 390 px.
- Baixo: espaço grande entre a ajuda e a descrição no desktop.
- Baixo: overlay "1 Issue" do Next em dev, causa não investigada.

## Validação executável

Pilha própria com `pnpm stack:up`, tema claro, escuro e 390 px. Screenshots em `test/e2e/` (ignorados pelo git).
Dez prints foram enviados ao board com `agent-board-upload`. O envio de `08-agenda-claro-mobile.png` saiu em
tema escuro por engano e foi reenviado em claro; o arquivo errado continua no card com o rótulo "tema claro".

- Portas da última pilha: app 49464, api 49465, Auth 49466, Firestore 49467, Storage 49469 (49470 e 49471
  reservadas). As pilhas anteriores (65475–65482 e 49219–49226) também foram derrubadas.
- `pnpm stack:down` saiu com exit 0; `lsof` não encontrou porta respondendo.
- `CRON_SECRET`: a pilha reconstrói o env a partir de `apps/api/.env.example`. Um valor aleatório descartável foi
  posto ali só durante o boot e o arquivo foi restaurado com `git checkout`.
- Estado de dev alterado: só o emulador local (board `sample-app`, um ciclo, duas contas de teste). Nada em
  Firebase real.

## Follow-ups

1. (alto) Tornar visível o dia marcado, inclusive em somente leitura.
2. (médio) Alinhar o texto "1 hora" com a janela real de 3 h.
3. Passada com segundo maintainer, rebaixamento do dono e runner offline, para fechar os itens 4, 5, 6 e o sino do 9.
4. Teste de emulador para `saveCycleSchedule` e `disableCycleSchedule`.
