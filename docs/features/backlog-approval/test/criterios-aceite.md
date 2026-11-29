# Critérios de Aceite (Checklist)

Status de cada item no [`report.md`](report.md). Ao lado do título: meio de verificação (unit, rota, emulador) ou 🔒 quando só dá para conferir com o app de pé.

- [ ] **Spec com frontmatter quebrado vira card**
  O sync cria card para o arquivo cujo frontmatter não abre, com slug pelo nome do arquivo (ou pela pasta em `docs/features/<slug>/spec.md`), título pelo primeiro `#` e bloqueio `frontmatter_invalid` com a mensagem do YAML (até 200 caracteres) e a linha. O arquivo não aparece mais em "Arquivos que não viraram card". Se o arquivo for corrigido com outro `id`, o sync mantém um card só, na mesma posição, sem órfão.

- [ ] **Card não pronto mostra o motivo**
  Frontmatter inválido, status fora do fluxo (`deferred`, `superseded`, `rejected`), dependência não entregue e dependência fora do índice aparecem como texto ao lado do card, nos grupos "Aguardando aprovação", "Dependências não entregues", "Frontmatter inválido", "Status fora do fluxo" e "Fora do índice", nessa ordem. Spec `done` vai para "Entregues", que começa fechado e mostra o contador.

- [ ] **Botão "Aprovar" só onde faz sentido**
  Aparece na lista e na página do card para spec `proposed`. Sem bloqueio, o botão está habilitado. Com bloqueio, fica desabilitado com o motivo visível e ligado por `aria-describedby`. Quem tem papel `viewer` não vê o botão. Status fora do fluxo não tem botão, só o motivo.

- [ ] **Aprovar move o card para o fim de Tarefas**
  A aprovação grava `specApproval` (login, data, sha), marca o card como pronto e dá a ele a maior `order` de Tarefas. O toast diz que o card está em Tarefas. Não chama o GitHub. A data de `specApproval.at` volta como ISO depois de recarregar a página e no `get_card`.

- [ ] **Clique repetido na aprovação**
  Com `approvingSlug` o botão fica em `loading`. Uma segunda chamada à API responde 409 `CARD_SPEC_ALREADY_APPROVED` sem mexer na ordem nem na aprovação.

- [ ] **Um `error.code` 409 por motivo de recusa**
  `CARD_NOT_IN_TASKS`, `CARD_SPEC_ORPHAN`, `CARD_SPEC_ALREADY_APPROVED`, `CARD_SPEC_FRONTMATTER_INVALID`, `CARD_SPEC_STATUS_BLOCKED`, `CARD_SPEC_DEPENDENCY_PENDING`, `CARD_SPEC_DEPENDENCY_MISSING` e `CARD_SPEC_STATUS_NOT_APPROVABLE`, cada um com copy em `apiErrors`. A transação repete a regra, então um sync que entra no meio e acrescenta bloqueio faz a aprovação falhar com o código dele.

- [ ] **Autorização e escopo**
  `POST .../spec/approve` exige `prioritize`: viewer recebe 403 (`BOARD_ROLE_INSUFFICIENT`), operator e owner passam. Slug inexistente ou card de outro board responde 404 `CARD_NOT_FOUND`, sem alterar o card do outro board. Bloqueios e arquivos pulados ficam visíveis para qualquer papel.

- [ ] **Re-sync preserva ou derruba a aprovação**
  Enquanto o arquivo estiver em `proposed` ou `approved`, a aprovação fica. Se surgir bloqueio (dependência pendente, frontmatter quebrado, status fora do fluxo), o card sai da fila de Tarefas e mostra o motivo. Card sem mudança não é reescrito a cada sync. Card antigo sem `blockers` lê `[]` até o primeiro sync depois do deploy.

- [ ] **`get_card` e `/analyze` tratam `proposed` aprovado como `approved`**
  `get_card` devolve `card.specApproval` com login, data e sha, sem `userId`. O `/analyze` em modo board segue com `proposed` quando há `specApproval`, qualquer que seja a origem do card.

- [ ] **Arquivos pulados persistem**
  `board.backlogSync.skipped` guarda até 200 entradas mais `skippedTotal`; a lista sobrevive a recarregar a página, não tem botão de fechar e é trocada no sync seguinte. Acima do que foi guardado aparece "e mais N".

- [x] **Tema e responsivo** (medido: light, dark e 375 px sem overflow; contraste 4,62 e 5,86)
  A lista agrupada, o motivo ao lado do botão desabilitado e as linhas "Bloqueio" e "Aprovação" da página do card ficam legíveis em light, dark e 375 px, com contraste suficiente no texto `text-muted-foreground text-xs`.

## Roteiro manual

Pré-requisito: `pnpm emulators`, `pnpm seed`, `pnpm dev`; board do `sample-app`. Credenciais do emulador vêm de `.claude/dev-credentials.local.md` (gitignored).

1. Entre como owner, abra o board do `sample-app` e clique em Sincronizar. Esperado: "Não prontas" com os grupos na ordem Aguardando aprovação, Dependências não entregues, Frontmatter inválido, Status fora do fluxo, Fora do índice, Entregues (fechado, com contador).
2. `cycle-alerts` mostra "Depende de slack-alerts (...)", `ghost-dependent` mostra "Depende de ghost-spec, que não está no backlog", `legacy-sync` mostra "Bloqueada: status deferred". Nenhum dos três tem botão habilitado.
3. Abra `yaml-broken`: a página mostra "Bloqueio" com a mensagem do YAML e a linha. Anote a linha e compare com a linha 4 do arquivo (`title:`).
4. Em "Aguardando aprovação", clique em Aprovar num card sem bloqueio. Esperado: toast "Spec aprovada. O card está em Tarefas.", o card sai de "Não prontas" e entra no fim de Tarefas.
5. Recarregue a página do card: "Aprovação" mostra "Aprovada por <login> em <data>" com data válida.
6. Chame de novo `POST /boards/<id>/cards/<slug>/spec/approve`. Esperado: 409 `CARD_SPEC_ALREADY_APPROVED`.
7. Entre como viewer: sem botão Aprovar; o `POST` direto responde 403.
8. No fake, edite `yaml-broken` com `id: yaml-fixed` e sincronize. Esperado: um card só, mesma posição, sem órfão.
9. Recarregue o board depois de um sync que pulou arquivos: a lista "Arquivos do backlog que não viraram card" continua lá.
10. Repita 1, 3 e 4 em dark e a 375 px.
11. Concorrência: dispare `POST .../spec/approve` e `POST .../cards/sync` em paralelo algumas vezes; confira se algum card terminou com `specApproval` e `ready: false` sem bloqueio.
