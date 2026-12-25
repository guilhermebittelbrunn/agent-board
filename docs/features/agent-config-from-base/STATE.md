---
slug: agent-config-from-base
title: Permissões do agente vêm da base, e mudança nelas aparece antes do merge
task: -
spec: agent-config-from-base
branch: feat/agent-config-from-base
epic: -
updated: 2026-12-24 18:09
---

# Pipeline: permissões do agente vêm da base, e mudança nelas aparece antes do merge

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-24 16:27 | analyze/plan.md | Runner repõe no worktree a versão da base dos arquivos de configuração do agente que a branch mudou, lê `allow` da base e soma os `deny`; API marca `sensitive` nos arquivos da branch; aviso no card e na confirmação do merge |
| develop | done    | 2026-12-24 17:23 | develop/handoff.md | Rodada 2: diálogo de merge com altura máxima e rolagem, faixa mantida na releitura do mesmo card, alvo dos links; 2196 testes do app, typecheck e `pnpm check` passam; tela fica para o `/test` |
| review  | done    | 2026-12-24 17:31 | review/review.md | Rodada 2: dois contornos fechados no runner (`.gitattributes` sem commit e `.claude` como repositório aninhado), faixa some depois do merge, quebra de palavra longa no diálogo; gates estáticos passam; 390x667 fica para o `/test` |
| test    | done    | 2026-12-24 18:06 | test/report.md  | Rodada 2 aprovada: confirmação do merge rola em 390x667, contornos do runner confirmados com o `claude` real, suítes e e2e passam; achados de foco médio e baixo no relatório |
| observe | done    | 2026-12-24 18:09 | observacao.md   | Permissões, hooks e servidores do agente vêm da base no runner local; card e confirmação do merge avisam quando a branch muda esses arquivos |

## Notas

- Plano feito em modo board, dentro de um ciclo, sem perguntas: as 16 decisões estão na seção 11 do plano, com a regra
  usada.
- Limite medido na análise: um comando do projeto com `allowed-tools: Bash` libera o Bash inteiro numa sessão `-p`, com
  qualquer `--allowedTools`. Fica fora do corte, e o `/test` precisa medir o `allow` com um comando sem esse campo
  (seções 1.3 e 8.1 do plano).
- O percurso com o `claude` real pelo runner não foi medido na análise; está encomendado ao `/test`.
- O `/test` reprovou um critério de tela na rodada 1 (diálogo de merge sem altura máxima). Corrigido e medido de novo na
  rodada 2.
- Ficaram abertos, sem bloquear: contorno de foco cortado nos links sensíveis, foco fora da vista na volta do Tab com o
  diálogo rolado, e rolagem por toque não verificada.
