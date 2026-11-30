---
slug: firestore-read-budget
title: Menos leituras no Firestore e página de serviço indisponível
task: -
spec: firestore-read-budget
branch: feat/firestore-read-budget
epic: -
updated: 2026-11-29 22:00
---

# Pipeline: menos leituras no Firestore e página de serviço indisponível

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-11-29 20:27 | analyze/plan.md | Revisão e contagem de runs ativas no board, leitura de cards sem mudança ou só dos alterados (índice composto novo), cache de 60 s do guard, claim com 2 leituras, runner 30 s/120 s, tela 15 s com pausa por foco e ociosidade, 503 `FIRESTORE_QUOTA_EXCEEDED` em toda rota e página `/unavailable` |
| develop | done    | 2026-11-29 21:05 | develop/handoff.md | Revisão e contador de runs no board, leitura sem mudança ou por diferença (com queda para leitura completa sem o índice), cache de 60 s do guard, claim com 2 leituras, runner 30 s/120 s, tela 15 s com pausa por foco e ociosidade, 503 `FIRESTORE_QUOTA_EXCEEDED` e página `/unavailable`; testes de emulador ficam para o CI |
| review  | in-progress | 2026-11-29 21:14 | review/review.md | Sem bloqueante; duas correções (cursor de cards perdido no gc a cada 5 min, instante da leitura antes do `tick`); gates estáticos ok; plano de 19 commits na branch `feat/firestore-read-budget` |
| test    | done    | 2026-11-29 22:00 | test/report.md  | Sem defeito de produção; 20 critérios verificados (o erro real `RESOURCE_EXHAUSTED` fica 🔒); suíte 27/27 tarefas (api 1312, app 824), emulador 150/150 em portas próprias; cinco testes novos; F1 a F9 percorridos no navegador |
| observe | pending | -                | -               | - (opcional) |

## Notas

- Análise dentro de um `/cycle`, sem perguntas. As 19 decisões estão no fim do plano. Duas mudam comportamento
  visível e valem conferência no `/review`: a janela de espera do runner sobe de 2 para 4 min (D6) e o horário de
  retorno da cota segue o horário de verão do Pacífico, não 08:00 UTC fixo como a spec escreve (D9).
- Pré-requisito de infra: publicar o índice composto `card` (`boardId`, `updatedAt`) no projeto de produção. Sem
  ele a lista funciona, mas lê tudo a cada mudança.
- Develop: sete desvios pequenos do blueprint, listados no topo do `develop/handoff.md`. O mais visível: a página
  `/unavailable` não entra em `PANEL_PAGE_TITLES`, porque o teste de títulos só aceita telas do grupo autenticado.
- Review: branch `feat/firestore-read-budget` criada a partir do HEAD da branch anterior (fora do padrão, sem remoto).
  A lista "Verificar no `/test`" do `review/review.md` soma ao F1–F9 a sobrevivência do cursor depois de 5 min e o
  `activeRunCount` voltando a 0 depois de parar uma etapa e de um `no_runner`.
- Test: a suíte de emulador rodou num emulador próprio (portas 8085/9098/9198) e passou depois de atualizar um
  literal desatualizado em `runnerClaim.emulator.test.ts` (janela de espera de 2 para 4 min). O `review` continua
  `in-progress` porque o plano de commits ainda não foi executado; os cinco arquivos de teste desta etapa entram nos
  commits 5, 7, 10, 11 e 14 do plano. Observação fora do escopo: uma leitura de polling que falha com 500 troca o
  quadro por "500 - Internal Server Error", em inglês, comportamento anterior à feature.
