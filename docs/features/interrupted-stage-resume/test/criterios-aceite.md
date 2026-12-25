# Critérios de aceite: etapa interrompida continua da mesma sessão

Status: ✅ aprovado · ❌ reprovado · 🔒 não verificado

| # | Dado / quando / então | Instrumento | Status |
|---|---|---|---|
| 1 | Dada uma etapa cortada pelo limite de uso, quando o limite volta, então a execução abre a mesma sessão na mesma pasta | `runJob.test.ts`, `runFinishContinuation.emulator.test.ts` | ✅ |
| 2 | Dada uma etapa cortada pelo prazo, quando a repetição roda com runner real, então continua e termina | nenhum percurso de ponta a ponta | 🔒 |
| 3 | Dada uma retomada ligada, quando o runner original não pega em 15 minutos, então outro recomeça do zero | `automaticResume.test.ts`, `runnerClaim.test.ts` | ✅ |
| 4 | Dada a sessão ou a pasta indisponível, quando a execução começa, então recomeça na mesma execução | `runJob.test.ts` | ✅ |
| 5 | Dado um prazo já retomado uma vez, quando vence de novo, então não retoma | `automaticResume.test.ts` | ✅ |
| 6 | Dado um card em espera, então o detalhe diz se continua e em qual runner | browser, claro e escuro | ✅ |
| 7 | Dadas execuções retomadas, então a lista diz "Continuou" ou o motivo do recomeço | browser, claro, escuro e 390 px | ✅ |

## Roteiro de teste manual

1. Suba a pilha (`pnpm stack:up`) e um runner com `apps/runner/scripts/stub-agent.mjs`, com prazo curto no `board.yml` e `STUB_DIRTY_FILE=rascunho.txt`.
2. Dispare uma etapa. Espere o prazo vencer. A pasta em `worktrees/` deve continuar lá, com `rascunho.txt`.
3. Abra o card. O quadro "O que acontece agora" deve dizer que a etapa continua de onde parou e citar o runner.
4. Quando a repetição rodar, confira o mesmo `sessionId` e a mesma pasta. Em Execuções deve aparecer "Continuou a sessão anterior".
5. Repita com `STUB_RESUME_MISSING=1`. A execução deve recomeçar sozinha, com "a sessão não abriu".
6. Repita com o runner original desligado. Depois de 15 minutos, outro runner da mesma pessoa deve assumir.
