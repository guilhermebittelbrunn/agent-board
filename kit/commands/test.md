<!-- board-mode:start -->
## Modo board (`--board <card-id>`)

Se `$ARGUMENTS` contiver `--board <card-id>`, esta execução foi disparada pelo agent-board e **não há
ninguém no teclado**. Siga [`.claude/rules/board-mode.md`](../rules/board-mode.md): onde ela conflitar com
os passos abaixo, ela vence. Nesta etapa, em resumo:

- Sem perguntas: gere sempre o roteiro de teste manual; rode e2e só se o ambiente tiver browser.
- Nunca reutilize uma porta ocupada: suba a sua própria pilha em portas livres e derrube só o que você subiu.
- Teste relacionado falhando por defeito do código → `needs_rework`; por ambiente → `failed` com o motivo.
- Defeito ou teste faltando fora do escopo da tarefa → `complete_stage.suggestions` (§4 da regra), não
  Pendências; defeito da tarefa continua sendo `needs_rework`.
- Mudança visual: envie ao board um print por tela tocada, claro e escuro, com `agent-board-upload`
  (§4 da regra).
- Termine com commit dos testes criados e de `docs/features/<slug>/test/`, e push.
- Com `success` e `spec: <id>` no `STATE.md`, feche a spec na mesma branch antes do push, se o repositório
  tiver a skill `spec-audit`: siga o §9 dela para conferir o corte e arquivar em `docs/features/<slug>/spec.md`,
  com a evidência numa seção `## Entrega` do próprio arquivo, e faça um commit próprio,
  `docs(specs): archive <id>`. Não edite `specs/BACKLOG.md` nem `specs/reference/AUDIT.md`, mesmo que a skill
  mande: quem escreve os dois é a auditoria completa, e o board lê a entrega pelo arquivo da spec. Entrega
  parcial planejada não arquiva. Sem esse passo, as specs que dependem dela continuam bloqueadas.
- Com `--cycle <ciclo-id>`, siga a §2.1 da regra: sem `ask`, decisões em `complete_stage.decisions`.
<!-- board-mode:end -->

