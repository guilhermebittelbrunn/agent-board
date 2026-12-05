# Relatório de teste: registro de quem fez o quê no board

Veredito: sem defeito de código que exija reimplementar. Dois desvios de comportamento (🟡), nenhum bloqueante. Seis critérios ficaram sem prova no app, só cobertos por teste de rota.

## Testes

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app test` | 133 arquivos, 1155 testes, passa |
| `pnpm --filter api test` | 136 arquivos, 1790 testes, passa |
| `pnpm --filter @repo/kanban-contract test` | 26 arquivos, 419 testes, passa |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passa |
| `pnpm --filter api test apiErrorCodes` | 2 testes, passa |
| typecheck de api, app, kanban-contract e sdk | 4 de 4 sem erro |
| `pnpm check` | limpo, 1196 arquivos |
| `pnpm stack:run pnpm test` (equivale ao `pnpm test` da raiz, com JDK 21) | 14 de 14 tarefas; `api:test:emulator` com 13 arquivos e 180 testes |

A primeira passada do app falhou em 5 testes, todos do arquivo novo `boardActivityClient.test.tsx`. O fixture estava errado; depois do ajuste a suíte inteira passou. Nenhum `--force`: o cache do turbo bastou.

### Testes criados

- `apps/api/__tests__/activityLog.test.ts` (+2): `detail` com campo de segredo ou `kind` desconhecido não chama `append`, registra `board-activity-invalid` e o valor do segredo não aparece no log.
- `apps/api/__tests__/cardRunsRoutes.test.ts` (+6): `rerun` e `approve` gravam `rerun` e `approve_stage`; `cycle`, `retry`, `answer` e `pr_comment` respondem 201 sem gravar evento.
- `apps/app/__tests__/boardActivityClient.test.tsx` (novo, 5): estado vazio, lista, "Carregar mais", botão desabilitado durante a busca e erro `BOARD_ROLE_INSUFFICIENT` traduzido.
- `apps/api/__tests__/boardActivity.emulator.test.ts` (novo, 5): consulta ordenada com cursor e três linhas no mesmo milissegundo, sem repetir nem vazar outro board; `expiresAt` de 180 dias nas duas coleções; `updatedAt` do card avançando com o evento; `expiresAt: null` no comentário. Esse teste usa o emulador porque o objeto dele é a gravação e a consulta reais. O emulador não exige índice composto, então o índice de produção segue só em `docs/PRE-PRODUCTION.md`.

## Itens de "Verificar no `/test`"

| # | Item | Veredito |
|---|------|----------|
| 1 | Gravação real e `expiresAt` | Confirmado no emulador. |
| 2 | Consulta com índice e paginação | Confirmado. No app, com 46 linhas: 20, 40 e 46, sem repetição, botão some no fim, sem rolagem horizontal. Dois cliques seguidos em "Carregar mais" deram 40, não 60. A primeira página chegou hidratada pelo RSC. Índice real em produção: 🔒, o emulador não o exige. |
| 3 | Ordem do evento de disparo | Desvio confirmado, cosmético. No grupo Análise a ordem na tela é Relatório, "disparou a etapa", Atualização do executor. Como a lista vai do mais novo ao mais velho, o evento da pessoa foi gravado depois da atualização que o despacho escreve. |
| 4 | Sinal de pronto | Confirmado: "moveu para Concluído" no card e "Limite de WIP de Executando: sem limite → 3" no topo da Atividade. |
| 5 | Outra aba sem recarregar | Derrubado com o card parado: nada apareceu em 27 s nem em mais 15 s. Com run ativa, não medido. |
| 6 | Papel | Confirmado com quatro contas. Dono e mantenedor veem a aba; operador e leitor não, e a URL direta mostra "Seu papel neste board não permite esta ação." O 403 no prefetch não quebra a página. |
| 7 | Aprovar e descartar spec | Aprovar confirmado, no grupo Tarefas. Descartar: 🔒, a pilha não tinha rascunho. |
| 8 | Visual | Confirmado em dark e light a 1280 px e em 390 px. Sem rolagem horizontal; evento `action` sem espaço vazio. Contraste não medido em número. |
| 9 | Suíte depois das correções | Confirmado. |

Do handoff, a recarga com mudança de arquivo e o TTL real seguem 🔒: o fixture não altera o `board.yml` e o emulador não aplica TTL.

## Critérios de aceite

16 critérios em `criterios-aceite.md`.

- ✅ Mover; disparar, rodar de novo e aprovar etapa; parar; WIP e gate; Atividade só para mantenedor ou acima; paginação; linha legível com registro estranho; expiração (`expiresAt` medido, TTL real 🔒); falha ao registrar não derruba a ação; tema e responsivo.
- ❌ "Outra tela aberta vê o evento novo".
- 🔒 Descartar spec; `flow-settings` e `discovery-settings` no app; recarga do `board.yml`; linhas de membros na Atividade; credencial sem segredo.

## Achados

- 🟡 **Outra aba com o card parado não atualiza.** `useFindBoardCardBySlug` só faz polling com run ativa, e os eventos só recarregam quando o `updatedAt` do card muda. Ou o critério passa a dizer "só com run ativa, ou ao recarregar", ou a tela relê o card ao ganhar foco. Não bloqueia: a spec pede que a timeline siga as regras de leitura existentes e não fala de atualização ao vivo.
- 🟡 **"Disparou a etapa" aparece depois da atualização do executor.** Corrigir exige gravar o evento antes de `triggerStage`. Cosmético.

## Lacunas herdadas

| Lacuna | Veredito |
|--------|----------|
| `appendPersonAction`, `append` e `listByBoard` sem teste contra banco | Fechada |
| Rota `runs` com `rerun`, `approve_stage` e gatilhos sem evento | Fechada |
| `BoardActivityClient` sem teste de componente | Fechada |
| `recordBoardActivity` com `detail` inválido | Fechada |
| Descartar spec no app | Aberta |
| Recarga com mudança de arquivo, credencial, convite e papel na Atividade, flow e discovery no app | Abertas no app; cobertas por teste de rota |
| Índice composto e TTL em produção | Aberta (infra, fora do alcance do emulador) |

## Ambiente

- Pilha própria em portas livres: app 55919, API 55920, Auth 55921, Firestore 55922, Storage 55924 (o `stack:up` reservou também 55923, 55925 e 55926). `pnpm stack:down` saiu com 0 e liberou as portas; as cinco principais não respondem.
- A sessão `default` do `agent-browser` é compartilhada entre execuções: a aba chegou a apontar para a pilha de outro worktree. O QA refez o login numa sessão nomeada.
- `agent-board-upload` falhou nos 6 prints com 503 `STORAGE_NOT_CONFIGURED`, limitação do board. Os prints em `test/e2e/` são descartados pelo `.gitignore`; a evidência é o texto acima.
- O disco ficou com menos de 400 MiB livres durante a rodada e uma captura falhou uma vez por falta de espaço.
- Dado de dev: só o emulador da pilha, apagado no `stack:down`. Nenhum dado em projeto Firebase real, nenhuma senha gravada.
- `apps/api/AGENTS.md` e `apps/app/AGENTS.md` aparecem como não rastreados e não são desta etapa; ficam fora do commit.
