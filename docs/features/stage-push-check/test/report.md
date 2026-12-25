# QA: a etapa só fecha como concluída com o trabalho na branch do remoto

Feito em modo board, dentro de um ciclo, sobre `git diff origin/main...HEAD` na branch `feat/stage-push-check`.

**Veredito: passou.** Nenhum critério falhou. Dois ficaram sem verificação (API antiga e sandbox em Linux).

## Gates

| Comando | Resultado |
|---------|-----------|
| `pnpm stack:run pnpm test` (antes dos testes novos, sem cache) | 14 de 14 tasks: api 2764, api com emulador 221, app 2175, kanban-contract 967, runner 489, auth 211, design-system 176, security 65, shared 51, analytics 41, e2e (unit) 40, next-config 34, internationalization 33, sdk 16 |
| `pnpm --filter runner test` (depois dos testes novos) | 492 de 492, 32 arquivos |
| `pnpm turbo run test` | 13 de 13 tasks (12 do cache) |
| `pnpm --filter api test apiErrorCodes` | 2 de 2 |
| `pnpm turbo run typecheck` | 13 de 13, sem cache; `runner typecheck` repetido depois dos testes novos |
| `pnpm check` | limpo, 1731 arquivos |

O primeiro `pnpm check` depois dos testes novos apontou uma regex dentro de um teste meu; troquei por `startsWith` e
rodei de novo. A suíte Playwright (`pnpm e2e`) não rodou.

## Testes criados

| Arquivo | Caso | Faixa |
|---------|------|-------|
| `apps/runner/__tests__/protectedBranchHook.test.ts` | recusa com `HEAD` solto | unit, `deps` falsos |
| `apps/runner/__tests__/protectedBranchHook.test.ts` | ciclo sem contador legível: sem "três avisos" e resumo cortado em `MAX_MARKDOWN` | unit, `deps` falsos |
| `apps/runner/__tests__/unpushedWork.test.ts` | submódulo sujo não conta, ponteiro movido conta | git local em diretório temporário |

Nenhum teste novo exige emulador. O que já cobria o resto: `cardEvents`, `cardEventMapper` e `agentToolsRoutes` na
`api`; `cardEventItem` no `app`; `agentContract` no contrato; `runJob`, `session`, `sessionLog` e `runnerConstants` no
`runner`.

Lacunas herdadas da revisão:

| Lacuna | Situação |
|--------|----------|
| Submódulo | Fechada |
| `MAX_SUMMARY` igual a `MAX_MARKDOWN` | Fechada pelo comportamento: o teste compara o tamanho do resumo com a constante do contrato |
| Nota de ciclo sem as três recusas | Fechada |
| `HEAD` solto na mensagem | Fechada |
| `writeRefusals` falhando numa sessão real | Aberta. O caminho com `deps` falsos basta |

## Verificar no `/test`

| # | Item | Veredito | O que foi medido |
|---|------|----------|------------------|
| 1 | `updatedInput` por HTTP | Confirmado | CLI real contra o `/mcp` da `api` local. Fora de ciclo, em `acceptEdits` e em `bypassPermissions`: relatório com `unpushedWork` pendente. Em ciclo, em `bypassPermissions`: `outcome: failed` com a nota das três recusas |
| 2 | Push com sandbox ligado | Confirmado | `refs/remotes/origin/feat/cycle-alerts` igual ao `HEAD` depois do push, e o `complete_stage` seguinte passou. O git imprimiu `could not lock config file ... Operation not permitted` e `unable to write upstream branch configuration` |
| 3 | Arquivos deixados pelo sandbox | Confirmado no macOS que não sobra nada; Linux sem verificação | `git status --porcelain` vazio dentro da sessão e no worktree mantido |
| 4 | F1 a F5 ponta a ponta | Confirmado | Agente de teste, `api` e `app` reais. Detalhe abaixo |
| 5 | Aviso na tela | Confirmado | Claro, escuro, 390 px, caminho longo e título de `unchecked` |
| 6 | Instalação que muda o lockfile | A hipótese caiu | Em `acceptEdits`, `git checkout -- deps.lock` foi negado e `git restore deps.lock` foi permitido. O agente desfez a mudança sem commitar e fechou sem aviso |
| 7 | Recusa fora de "Permissões negadas" | Confirmado | O `result` do CLI lista as recusas em `permission_denials`, e a nota do runner não as conta. Na sessão do item 6 a nota contou só a negativa do `git checkout` |

Sobre o item 6: o resultado vale para o Claude Code 2.1.358. O repositório de teste não tinha `permissions.allow`.

Sobre o item 2: o sandbox não deixa escrever num remoto `file://` fora do clone, e o proxy recusa host de loopback.
Para medir sem rede, apontei o `pushurl` do clone para um bare dentro do `.git`, onde a escrita é permitida. A sessão,
o sandbox e o push são reais; a URL do remoto não é a de produção.

## Evidências ponta a ponta

Board `agent-board-demo/sample-app` importado no emulador, runner real e remoto bare local.

- `search-cards`, `STUB_UNPUSHED=once`: as cinco etapas concluíram sem aviso e a branch `feat/search-cards` tem os
  cinco commits no remoto. O agente de teste só dá push depois de uma recusa.
- `keyboard-shortcuts`, `STUB_UNPUSHED=always` com 24 entradas pendentes: cada etapa concluiu com aviso, 1 commit,
  20 nomes e "e mais 4 arquivos". A branch não existe no remoto.
- `dark-theme` em ciclo: três execuções da análise fecharam como falha com a nota das três recusas. `develop` nunca foi
  disparado. `offline-mode`, o item seguinte, rodou as cinco etapas sem aviso.
- `slack-alerts`, etapa limpa: nenhum aviso.
- `legacy-sync`, `git status` falhando: `{"state":"unchecked"}` nas cinco etapas, todas concluídas.
- CLI real, `ghost-dependent` e `broken-frontmatter`: três recusas e depois aceite com aviso (fora de ciclo) e `failed`
  (em ciclo).

Na tela (relatório do card, coluna Atividade):

- Título "Parte do trabalho não subiu para a branch", frase "1 commit não estava no remoto quando a etapa fechou.",
  "Arquivos sem commit:" e a lista. No plural, "3 commits não estavam no remoto".
- Título "Envio do trabalho não conferido" com o texto pedindo para conferir a branch.
- Os nomes com HTML e markdown aparecem literais (zero `img`, `a` e `strong` dentro da caixa).
- Sem rolagem horizontal em 1440 px (caixa de 245 px) nem em 390 px (267 px).
- Contraste de todo o texto da caixa: 15,38:1 no claro, 13,3:1 no escuro.

O caso de caminho longo usou um evento editado direto no Firestore do emulador, com um caminho de diretórios e um nome
de 200 caracteres, porque o git agrupa diretório novo numa entrada só.

Apoio em `test/e2e/` (fora do git): `01` a `08`. Cinco foram enviados ao card: aviso com arquivos (escuro), caminho
longo (claro), não conferido (claro), ciclo com falha no celular (escuro) e aviso no celular (claro).

## Qualidade visual (Impeccable)

Critérios do `audit` aplicados sobre a passada do `agent-browser`. O detector `impeccable detect` não rodou.

| Dimensão | Nota |
|----------|------|
| Acessibilidade | 4 |
| Performance | 4 |
| Tema | 4 |
| Responsivo | 4 |
| Integridade da implementação | 3 |
| Total | 19/20 |

Nenhum achado alto ou médio. Baixos:

- Com 20 nomes, a caixa toma a altura da coluna Atividade e empurra o resumo do agente, nos dois temas
  (`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/UnpushedWorkNotice.tsx:35`).
- Quando nada sobe, cada etapa repete a mesma caixa na linha do tempo. O dado está certo, mas a leitura fica longa.

## Outros achados (baixos, não bloqueiam)

- Diretório novo aparece como uma entrada (`apps/`) e conta como 1 arquivo, então "4 arquivos" pode esconder muitos
  (`apps/runner/src/unpushed-work.ts`, `--untracked-files=normal`, como o plano definiu).
- A recusa é contada mesmo quando a chamada do agente está incompleta. Nas sessões reais o haiku omitiu `cardId` e
  `stage`: o hook recusou pela sobra, e a API só teria recusado o formato depois. Numa chamada assim, o agente gasta
  uma das três tentativas sem ter feito um pedido válido (`apps/runner/src/protected-branch-hook.ts`,
  `completeStageAnswer`).

## O que falta testar

| Lacuna | Situação |
|--------|----------|
| Sandbox em Linux | Aberta |
| API antiga com runner novo | Aberta, só por leitura |
| `pnpm e2e` (Playwright) | Não rodou aqui; o diff não muda os fluxos da suíte |
| Board contra GitHub e Firestore reais | Fora de escopo: o GitHub foi o cliente falso da `api` |

## Ambiente

- Pilha de `pnpm stack:up`: app 58090, api 58091, auth 58092, firestore 58093, demais até 58097. `pnpm stack:down`
  liberou as oito portas.
- Um servidor git HTTP temporário em `127.0.0.1:59298` foi usado numa tentativa do item 2 e encerrado.
- Dois runners de teste, com `--home` em diretório temporário, encerrados; o diretório foi apagado.
- Dados de QA: contas `qa-stage-push@example.com` e `qa-stage-push-check@example.com`, só no emulador, que foi
  descartado. Nada foi criado em projeto Firebase real.
- As medições com CLI real usaram a assinatura do Claude logada nesta máquina, com haiku.
- Para abrir a sessão no navegador usei um token do emulador em `POST /api/auth/session`: o popup de login do emulador
  não terminou sob o `agent-browser`.

## Pendências de infraestrutura

- Publicar a API antes de atualizar os runners.
- Rodar `pnpm --filter runner install-bin` em cada máquina com runner.
