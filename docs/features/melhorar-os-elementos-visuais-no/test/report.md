# Relatório de teste — melhorar-os-elementos-visuais-no

Branch `feat/melhorar-os-elementos-visuais-no`. Sem defeito de código encontrado.

## Testes

- `pnpm --filter app test`: 133 arquivos, 1166 testes antes dos testes novos; 1167 depois.
- `pnpm --filter app typecheck`: sem erros.
- `pnpm --filter @repo/internationalization test`: 4 arquivos, 33 testes.
- `pnpm test` na raiz, sem `--force`, com JDK 21: 14 tarefas, nenhuma vinda do cache. `api test:emulator`: 12 arquivos, 175 testes.
- `pnpm check`: falhou no teste novo (`noMagicNumbers`, `useTopLevelRegex`); corrigido, agora passa em 1188 arquivos. Depois do ajuste, só os dois arquivos alterados foram reexecutados (12 testes).
- `apiErrorCodes` não rodou: nenhum `error.code` novo.

Testes criados: um caso de `usage_limit` em `turnActor.test.ts` e outro em `cardTurnBadge.test.tsx`. Isso fecha a lacuna que o review deixou aberta. Nenhum teste da faixa cara; o browser cobre a parte de infra.

## Itens de "Verificar no /test"

1. "Ciclo · na fila" ao vivo: confirmado em parte. Num ciclo de 3 specs com `concurrency: 1`, a primeira mostrou "Ciclo" e as outras duas "Ciclo · na fila", nas colunas e no modo lista. Ao parar o ciclo os selos de pendente sumiram, mas uma leitura 6 s depois do "Parar" ainda os mostrava e outra, ~40 s depois, não; não dá para separar escrita ainda em andamento de polling de 15 s. A troca de "na fila" para "Ciclo" ao vivo ficou 🔒: o primeiro item rodou em `silent` e o ciclo não avançou.
2. Aviso no diálogo de disparo: confirmado no arraste (claro) e no menu "⋯" em 375 px (escuro). Confirmar dispara a etapa. Card fora de ciclo abre o diálogo sem aviso. "Rodar de novo" no detalhe do card ficou 🔒.
3. Selo `usage_limit` com robô: provado só por teste de unidade. Visual 🔒, porque exigiria gravar `waitsForUsageLimit` no Firestore.
4. Selo de ciclo: clicar abre `/boards/<id>/cycles/<cycleId>`. Arrastar começando no selo não abriu o diálogo, e arrastar pelo título abriu (reproduzido duas vezes, sem navegação). Benigno; vale um arraste manual em browser real.
5. Ícone em 375 px: 12×12, selos numa linha. Runner com 40+ caracteres 🔒, porque o executor de teste usa nome curto.
6. Contraste: legível em claro e escuro, sem razão calculada. O anel de foco por Tab no selo de ciclo tem 2 px.
7. Ícone na tabela de progresso do ciclo: confirmado (robô em "Rodando"). Detalhe do rascunho e selos de Rascunhos 🔒: "Nova spec" não abriu o formulário sem runner.
8. Papel `viewer`: 🔒, não exercitado.
9. Falha de `GET /cycles`: 🔒, só por leitura de código.

## Lacunas herdadas do review

- Teste do selo `usage_limit`: fechada (dois casos criados).
- Verificação visual de `usage_limit`, `viewer`, runner longo e rascunho: aberta, depende de dado ou runner que o ambiente de teste não tem.

## Status por critério

- ✅ Robô na vez da IA (`usage_limit` só por teste).
- ✅ Pessoa na vez do usuário ("Sua vez" e "Falhou" no browser; "Aguardando você" e "Spec pronta" só por teste).
- ✅ Sem ícone em "Parado" e Concluído.
- ✅ Ícone discreto e acessível (runner longo 🔒).
- ✅ Ícone no modo lista e na tabela de progresso (detalhe do rascunho 🔒).
- ✅ "Ciclo · na fila".
- ✅ "Ciclo" no card em execução.
- ✅ Selo some ao parar o ciclo (troca ao vivo 🔒).
- ✅ Links para o ciclo.
- ✅ Aviso no diálogo (detalhe do card 🔒).
- ✅ Contraste e tema.
- ✅ Sem texto solto nem `error.code` novo.
- 🔒 Falha de `GET /cycles`.
- 🔒 Papel `viewer`.

## Ambiente e pilha

- Portas: app 50698, API 50699, auth 50700, Firestore 50701, Storage 50703 (reserva 50698–50705). `pnpm stack:down` saiu com 0 e as oito portas deixaram de escutar.
- `agent-board-upload` respondeu 503 `STORAGE_NOT_CONFIGURED`: nenhum print subiu ao card. Os 14 prints ficam em `test/e2e/`, que o `.gitignore` descarta.
- Disco com ~400 MB livres durante a rodada; um comando chegou a falhar com ENOSPC.
- Observação: um card pendente disparado à mão continua com "Ciclo · na fila" enquanto roda fora do ciclo, porque o item segue `pending`.
- Observação: o `next dev` gerou `apps/app/AGENTS.md` e `apps/api/AGENTS.md`, não rastreados e fora do commit.
- Conta de teste só no emulador; nenhum e-mail real, nome ou senha em arquivo ou print.
