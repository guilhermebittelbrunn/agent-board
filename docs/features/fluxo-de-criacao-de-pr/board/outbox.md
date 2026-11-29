# Outbox — fluxo-de-criacao-de-pr

O servidor `kanban` deixou de responder no fim da etapa de análise: `attach_artifact`, `post_update`,
`complete_stage` e `get_card` falharam com "Error POSTing to endpoint". Este arquivo guarda o que a etapa
teria enviado ao card.

## complete_stage — analyze — success

### Análise: plano do corte único pronto (sincronização, ações pela API e agente de conflitos)

**O que foi feito:** o plano está em `docs/features/fluxo-de-criacao-de-pr/analyze/plan.md`, e o `STATE.md` registra `analyze = done`. A entrega segue esta ordem:

- A conferência da PR roda no `tickSafely`, a cada 60 s por card e com até 5 cards por leitura. O botão "Sincronizar agora" fica disponível para o papel `viewer`.
- O contrato passa a guardar a mergeabilidade da PR: `unknown`, `clean`, `behind`, `conflict` ou `blocked`.
- Três ações pela API do GitHub, todas com papel `operator`: marcar como pronta (GraphQL), `update-branch` com `expected_head_sha` e merge com `sha` e `mergeMethod`.
- O gatilho `pr_conflict` usa a chave `onConflict`, e o kit ganha o comando `/resolve-conflicts`.

O plano também prevê 8 `error.code` novos. O webhook, a sincronização e o merge passam a fechar a PR pela mesma função, `recordPullRequestClosed`. O cliente falso do emulador ganha PRs atrás da base, em conflito e mergeadas. A spec foi marcada como `in-progress`, com `feature: fluxo-de-criacao-de-pr`.

**Decisões tomadas sem você** (regra entre parênteses):

1. A reconciliação roda no máximo a cada 60 s por card e confere até 5 cards por leitura. "Sincronizar agora" ignora esse intervalo, com piso de 5 s. Isso dá até 3 chamadas por card, cerca de 1.800 por hora com 10 cards. (`spec`)
2. Os campos `pullRequestCheckedAt` e `pullRequestSyncedAt` ficam no topo do card, porque o board também confere card que ainda não tem PR gravada. (`least_impact`)
3. O estado "atrás da base" vem do `compare` (`behind_by`). Quando `mergeable` volta `null` ou `unknown`, a tela mostra "calculando". (`repo_pattern`)
4. A sincronização também lê as check suites e ignora as que não têm execução. Sem isso, com o webhook desligado, o merge nunca ficaria disponível. (`least_impact`)
5. (produto) O merge só é liberado com os checks em `success`, então um repositório sem CI não mergeia pelo board. (`spec`)
6. Um card sem PR gravada só é reconciliado quando a abertura da PR deu erro, e sempre pela PR mais recente da branch. (`least_impact`)
7. (produto) Os nomes ficam assim: `onConflict`, `pullRequest.mergeMethod` (padrão `merge`), `pr_conflict` e `/resolve-conflicts`. (`repo_pattern`)
8. O `/resolve-conflicts` desfaz o merge com `merge --abort` e encerra com `failed`, nunca com `needs_input`. (`least_impact`)
9. O kit leva o comando completo, copiado com `copyIfMissing`. (`repo_pattern`)
10. As recusas respondem 409 com código próprio. "Marcar como pronta" numa PR que já está pronta responde 200 sem chamar o GitHub. (`repo_pattern`)
11. O cliente falso guarda estado em memória e usa as branches reservadas `feat/qa-pr-*`. No emulador, o `/test` confere só o disparo do agente de conflitos. (`repo_pattern`)
12. (produto) O texto do `mergeNote` muda para dizer que o board só faz o merge quando alguém clica. (`spec`)

**Commits:**

- `d733db2` docs(specs): mark fluxo-de-criacao-de-pr as in progress
- `f7e8151` docs(features): fluxo-de-criacao-de-pr

**Verificação:** a etapa foi só de análise e não mudou código. Os arquivos da feature passaram por uma varredura de segredos e e-mails, e nada apareceu.

**Pendências:**

- O GitHub App precisa da permissão Contents: read & write, e cada instalação precisa aceitar a permissão nova.
- Ainda não foi medido se o token de instalação aceita a mutation `markPullRequestReadyForReview`.
- Falta conferir o fluxo de ponta a ponta num repositório real.
- O `BACKLOG.md` não tem linha para esta spec. O `/spec --sync` cuida disso.
