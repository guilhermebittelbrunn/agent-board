<!-- board-mode:start -->
## Modo board (`--board <card-id>`)

Se `$ARGUMENTS` contiver `--board <card-id>`, esta execução foi disparada pelo agent-board e **não há
ninguém no teclado**. Siga [`.claude/rules/board-mode.md`](../rules/board-mode.md): onde ela conflitar com
os passos abaixo, ela vence. Nesta etapa, em resumo:

- Sem perguntas: gere sempre o roteiro de teste manual; rode e2e só se o ambiente tiver browser.
- Nunca reutilize uma porta ocupada: suba a sua própria pilha em portas livres e derrube só o que você subiu.
- Teste relacionado falhando por defeito do código → `needs_rework`; por ambiente → `failed` com o motivo.
- Mudança visual: envie ao board um print por tela tocada, claro e escuro, com `agent-board-upload`
  (§4 da regra).
- Termine com commit dos testes criados e de `docs/features/<slug>/test/`, e push.
- Com `--cycle <ciclo-id>`, siga a §2.1 da regra: sem `ask`, decisões em `complete_stage.decisions`.
<!-- board-mode:end -->

