# Relatório de teste: executor na nuvem (`cloud-routines-runner`)

Rodada no modo board, sobre a branch `feat/cloud-routines-runner`. Nenhum defeito de código de produção.
O disparo real na Anthropic não foi medido: faltam credencial e API pública.

## Testes

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app test` | 125 arquivos, 1044 testes, passou |
| `pnpm --filter api test` | 131 arquivos, 1711 testes, passou |
| `pnpm --filter @repo/kanban-contract test` | 25 arquivos, 381 testes, passou |
| `pnpm --filter @repo/internationalization test` | 4 arquivos, 33 testes, passou |
| `pnpm --filter api test apiErrorCodes` | 2 testes, passou (nenhum `error.code` novo) |
| typecheck de `app`, `api` e `kanban-contract` | limpo |
| `pnpm check` | 1145 arquivos, limpo |
| `pnpm stack:run pnpm test` (raiz) | 14 de 14 tarefas; `test:emulator` com 169 testes, passou |

O JDK padrão da máquina é o 17. O `test:emulator` rodou com `JAVA_HOME` apontando para o `openjdk@21`.

## Testes criados

- `apps/api/__tests__/cloudExecutorRegistry.test.ts` (6 testes): `getStageExecutor("cloud")` e `cloudSettings()`.
- `apps/app/__tests__/newDiscoveryForm.test.tsx` (+2): com `executor: "cloud"` o aviso "Nenhum runner seu está
  online" aparece e o botão fica desligado.
- `apps/api/__tests__/runMapper.test.ts` (+3): o mapper de `run` lê `executor: "cloud"`, `sessionUrl` e os
  `endReason` novos.

Todos no nível de unidade, sem emulador: o objeto do teste é lógica, não infra.

## Verificar no `/test`: veredito

1. **Disparo real:** 🔒 não verificado. Sem credencial do claude.ai nem API pública. O `fetch` simulado em
   `cloudExecutor.test.ts` cobre headers, corpo `{ text }`, `sessionUrl` só com `https://claude.ai/`, 401/403/404,
   429, 5xx, rede e timeout.
2. **Sessão segue o prompt:** 🔒 não verificado. O texto do prompt foi lido na tela e confere com o contrato.
3. **Formulário de descoberta com `cloud`:** confirmado pelos testes novos.
4. **Minhas credenciais em light, dark, desktop e mobile:** confirmado. Achado menor: em 1280 px a data do badge
   "Recusada" aparece cortada ("recusado em 30 de …"). Em 390 px aparece inteira.
5. **Card com `cloud_unauthorized` e `cloud_rate_limited`:** confirmado, com o nome da coluna.
6. **Emulador com tarefa cadastrada:** confirmado. O `fake` atende e o diálogo mostra "Executor de teste: o
   resultado é simulado."
7. **Sem `API_PUBLIC_URL`:** parcial. A API sobe e a nuvem nunca é escolhida. O desfecho `no_credential` não foi
   percorrido na UI, porque o `fake` atende antes. Fica coberto por `executorChoice.test.ts` e pelos testes de
   `cloudSettings`.
8. **Host do guia:** o guia mostra o host de `NEXT_PUBLIC_API_URL` (`localhost:65115` na pilha). A pilha não define
   `API_PUBLIC_URL`, então não havia valor para comparar. A decisão de expor `apiPublicUrl` segue aberta.

## Validação visual

- Pilha própria: app 65114, API 65115, Auth 65116, Firestore 65117, Storage 65119. O `pnpm stack:down` liberou as
  portas 65114 a 65121, e o `lsof` confirmou as cinco livres.
- Conferido em light e dark, desktop e mobile: linha "Rascunhos" no topo, cadastro mostrando só o fim da URL e do
  token, badge "Recusada", guia aberto e fechado com o prompt rolando por dentro, cards de falha, sem rolagem
  horizontal no mobile.
- Copiar prompt: o clique foi feito, mas o resultado não foi observável no Chromium sem permissão de área de
  transferência. Fica no teste de componente e no roteiro manual.
- Recusa de Fire URL fora do padrão pela UI: não percorrida. A regex tem cobertura em `credential.test.ts` e na rota.
- Prints em `docs/features/cloud-routines-runner/test/e2e/` (descartados pelo `.gitignore`). O comando
  `agent-board-upload` não existe no `PATH` desta sessão, então os prints não foram enviados ao card.

## Achado de copy (🟡)

O painel "Com que credencial cada disparo roda" (`howItRuns` em `boards.ts`) ainda diz que, sem runner capaz, o
disparo é recusado. Não cita a nuvem e contradiz a descrição da seção da nuvem logo abaixo. É copy de produto; não
alterei.

## Lacunas herdadas

| Lacuna | Veredito |
|--------|----------|
| `openScheduledTask` e `recordCheck` | Aberta: exigiria emulador e a regra de não gravar segredo já tem cobertura na rota |
| `getStageExecutor("cloud")` e `cloudSettings()` | Fechada |
| Mapper de `run` lendo `cloud` | Fechada |
| `NewDiscoveryForm` com `cloud` | Fechada |
| `pumpBoard` quando `setSessionUrl` lança | Aberta, baixa prioridade |
| Disparo real | Aberta (🔒); consta em `docs/PRE-PRODUCTION.md` |

## Decisões em aberto (produto)

Timeout de 10 s do `/fire` com retry retentável, host do guia e nota "roda na nuvem" no `TriggerStageDialog`.

## Estado de dev alterado

Só no emulador, que terminou com o `stack:down`. Nenhuma senha, token ou e-mail real em arquivo.
