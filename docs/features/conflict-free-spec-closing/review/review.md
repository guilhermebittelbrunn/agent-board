# Revisão: fechar uma spec sem gerar conflito no BACKLOG.md

Escopo: `git diff origin/main...HEAD` (46 arquivos) e o [`handoff`](../develop/handoff.md). Revisão por leitura e
gates estáticos. O produto não rodou. Depois das correções, rodaram a suíte do `kanban-contract` e quatro arquivos de
teste da API.

Resultado: nenhum bloqueante. O corte de MVP da spec está coberto. Quatro correções aplicadas, uma delas de
concorrência na rota de sincronização.

## Branch

- `feat/conflict-free-spec-closing`, reutilizada. O board nomeou a branch, e a base `origin/main` já está nela.
- Regex do repositório: válida, na forma sem `project`, aceita para mudança em vários apps e pacotes.

## Achados

| Severidade | Onde | Problema | Ação |
|------------|------|----------|------|
| 🟡 | `apps/api/app/(routes)/boards/[id]/cards/sync/route.ts:21` | A lista de cards passou a ser lida antes do GitHub e a mesma lista ia para o plano de escrita. A criação usa `batch.set` (`card.repository.ts:401`), então um card criado durante a leitura por outra sincronização, e já disparado ou aprovado, era sobrescrito inteiro. O plano (5.7) só previa o `ready` regravado | Corrigido |
| 🟡 | `apps/api/(shared)/lib/backlog-read.ts:252` | Arquivo sem frontmatter não tem card e é relido sempre. Com 200 ou mais `docs/features/<slug>/spec.md` assim, eles gastam o limite em toda sincronização, porque as entregues entram na fila antes das abertas. Uma spec aberta fora do índice nunca é lida. As que o índice lista não são afetadas | Mantido, decisão 1 |
| 🟡 | `apps/api/(shared)/lib/backlog-read.ts:360` | Falha 5xx ou timeout de 10 s na árvore derruba a sincronização mesmo com o índice legível. Só árvore `null` ou `truncated` volta ao índice. É o que o plano pede (5.5), mas num repositório em que a árvore sempre estoure o tempo a sincronização deixa de funcionar | Mantido, decisão 2 |
| 🟢 | `packages/kanban-contract/src/specBacklog.ts:88` | Em `specAuthoring.path` com `{slug}` repetido e seguido de dígito (`specs/{slug}/{slug}2.md`), a regex virava `\12`, que não é a referência ao grupo 1, e nenhum arquivo casava | Corrigido |
| 🟢 | `docs/TASK-PIPELINE.md:15`, `:42`, `:252` | O diagrama falava em "backlog já atualizado", a tabela dizia que o fechamento "atualiza a fila", e o exemplo punha a aprovação no `BACKLOG.md` | Corrigido |
| 🟢 | `apps/api/(shared)/lib/card-sync.ts:454` | Linha de comentário fora da largura do arquivo | Corrigido |

## Correções aplicadas

- `cards/sync/route.ts`: a primeira lista (`known`) serve só para evitar releitura; o plano usa uma lista nova, lida
  depois do GitHub, como era antes desta branch. Custa uma leitura de `listByBoard` a mais por sincronização e
  desvia do plano, que previa o mesmo número de leituras. Sobra a janela curta entre essa lista e a gravação, que já
  existia.
- `specBacklog.ts`: `\1` virou `(?:\1)`.
- `docs/TASK-PIPELINE.md`: os três trechos seguem a regra nova.
- `card-sync.ts`: só a quebra do comentário.

## Raio de impacto

- `specLocator`, `SpecLocation`: consumidos só por `backlog-read.ts`. App e runner não usam.
- `GithubTreeEntry.sha`: `repo-detection.ts` e `setup-writer.ts` leem a árvore e ignoram o campo.
- `KIT_VERSION` 10: `BoardKitVersionNotice.tsx` passa a avisar os repositórios com kit 9 ou anterior. `kit-version` do
  kit e deste repositório, digest e trechos gerenciados foram atualizados juntos. `board-mode.md` é igual nos dois
  lugares e não mudou.
- `@repo/sdk`: só comentários. `specReadVersion` sai no `toCardDTO`.
- `backlogSuspects` recebe também specs fora do índice. As `in-progress` com PR mergeada passam a aparecer no aviso,
  como o plano previu (seção 7).

## Riscos da spec, conferidos por leitura

| Risco | Conclusão |
|-------|-----------|
| Árvore cortada ou ausente | `readFromIndex` não decide nada pela ausência na árvore. Card de pasta conhecida que o índice não alcança fica como estava |
| Reaproveitamento por sha | Exige `ref` nulo, faixa fora de Rascunhos, status preenchido e versão atual do leitor. A aprovação de rascunho grava `ref` da branch, então não entra |
| Paridade com o conteúdo lido | O card guarda tudo o que `readSpecFile` devolve para frontmatter válido, e o caminho vem da fila |
| Limite de 200 | Conta só as leituras. Acima dele o card existente mantém o que tinha, com sha e versão antigos, e é relido na próxima |
| Órfãos | Só vira órfão o card sem arquivo na pasta e sem link; card nascido no board segue protegido |
| Mesmo `id` aberto e entregue | Vale a ordem do índice; fora dele, a entregue. O outro sai como `slug_duplicated` |
| Pastas customizadas | Normalizadas com `resolveRepoPath`. Board gravado sem `specAuthoring` recebe o padrão no mapper |
| Sem índice ou kit antigo | 422 como antes. Pasta que não casa deixa o índice decidir tudo |
| Sincronizações concorrentes | Corrigido o caso do achado 1. Uma leitura mais velha ainda pode gravar por cima de uma mais nova; o sha diverge da árvore e a sincronização seguinte corrige |

Segurança (`security-audit`, modo guidance): nenhum achado. A rota mantém `requireBoardApi("prioritize")`; o conteúdo da
spec continua dado, lido pelo parser que já existia; os caminhos vêm da árvore ou do índice com `..` barrado; o template
do `board.yml` é escapado antes de virar regex; os cards usados no reaproveitamento são só os do próprio board.

Regras escritas: nenhum texto fora do histórico manda o fechamento por slug editar `BACKLOG.md` ou `AUDIT.md`. As menções
restantes são da auditoria completa, de leitura ou de resolução de conflito em branch antiga.

## Verificar no `/test`

Primeiro, a afirmação que sustenta o corte:

1. Duas specs fechadas em branches diferentes mergeiam sem conflito em `specs/`. Repro: V1 do plano, num clone
   descartável, com o §9 da skill, inclusive com um documento que cite as duas.
2. "2ª passada: 87 `unchanged`, 4 leituras". Repro: V2, com cliente que lê o disco e calcula o sha como o git. O teste
   original foi apagado, então o número precisa ser refeito.
3. Card criado durante a leitura do GitHub sobrevive. Repro: no teste da rota, um cliente cujo `getTree` grave no
   repositório em memória um card de `search-cards` em `stage` com `activeRunId`; depois da sincronização, a faixa e a
   execução têm de continuar lá.
4. Segunda sincronização pela API não escreve, e `specReadVersion` está no documento e fora da resposta. Repro: V3, na
   pilha do emulador.
5. Kit 9 atualizado para 10 muda só os trechos do `/spec` e do `/test`. Repro: V4.
6. O sha de `git/trees` é o mesmo de `contents` no GitHub real. Repro: V5; sem acesso, 🔒. Se fosse diferente, nada seria
   reaproveitado e toda sincronização releria tudo.
7. A suíte e o `test:emulator` depois das correções desta revisão. O handoff não rodou o `test:emulator`.
8. O commit de fechamento desta spec não contém `BACKLOG.md` nem `AUDIT.md` (V6).

## Lacunas de teste

| Lacuna | Situação |
|--------|----------|
| Rota sem teste da ordem das leituras (handoff) | Aberta, com outro alvo: provar que o plano usa a lista lida depois do GitHub (item 3 acima) |
| Entrada de modo `120000` na árvore (handoff) | Aberta |
| `{slug}` repetido e seguido de dígito em `specLocator` | Nova |
| Mais de 200 links com árvore cortada: aviso `limit` e card mantido | Nova |
| Falha do GitHub em `getTree` com o índice legível | Nova; o esperado é o erro do GitHub (decisão 2) |

## Decisões tomadas

A revisão rodou dentro de um ciclo do board, então o orquestrador aplicou a recomendação nas duas. Nenhuma mudou código.

1. **Arquivos sem frontmatter gastam o limite.** Não muda agora. Só atinge repositório com 200 ou mais
   `spec.md` sem frontmatter e specs abertas fora do índice; listar a spec no índice resolve. A correção é ler as
   abertas antes das entregues ou guardar o sha dos ignorados. Regra: menor impacto.
2. **Falha na árvore derruba a sincronização.** O erro continua. Voltar ao índice em silêncio esconderia as
   specs fora dele numa falha passageira, e tentar de novo é um clique. Regra: padrão do repositório (`catch` atual com
   `githubErrorResponse`), já escrita no plano.

## Fora de escopo

- `packages/internationalization/translations/packages/shared/utils.ts:200` e `:209`, e
  `translations/apps/app/pages/common/boards.ts:550`: três textos ainda dizem que a tarefa saiu ou não está "no índice".
  O primeiro manda devolvê-la ao índice, o que já não é preciso. O plano deixou os textos do app para outra tarefa
  (D12).

## Gates

| Comando | Resultado |
|---------|-----------|
| `pnpm check` | 1730 arquivos, sem erro |
| `pnpm turbo run typecheck` | 13 de 13 tarefas |
| `pnpm --filter @repo/kanban-contract test` | 978 testes, todos passaram |
| `vitest run` em `cardSync`, `readBacklog`, `boardCardsRoutes` e `cardMapper` | 130 testes, todos passaram |
| Cobertura do `apiErrors` | Não se aplica: nenhum `error.code` nem texto novo |

## Commits realizados

- `cd8a0d1c` `fix(kanban-contract): match a repeated slug followed by a digit`
- `57d6606d` `fix(api): plan the backlog sync on cards read after GitHub`
- `25a426bb` `docs: drop the backlog update from the closing step`
- `docs(features): conflict-free-spec-closing`, com esta revisão e o `STATE.md`

Os quatro vão para `origin/feat/conflict-free-spec-closing` no fim da etapa.
