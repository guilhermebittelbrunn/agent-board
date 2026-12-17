# Relatório de teste — runner-secret-scan

**Veredito:** sem defeito de código. Nenhum critério reprovado. Três pontos seguem sem medição porque a máquina de teste não tem o Gitleaks real nem uma sessão real do `claude`.

## Validação visual

Não feita. O diff não toca `apps/app`, `packages/design-system` nem API nova; não há tema, responsivo ou layout a avaliar. Não foi subida stack nem browser.

## Itens "Verificar no /test" do review

| # | Item | Veredito |
|---|------|----------|
| 1 | Suíte do runner depois das correções | ✅ 398 testes passam |
| 2 | Repositório aninhado com `fsmonitor` não executa nada fora do clone | ✅ Com o hook real e um Gitleaks falso, a saída ficou vazia e o marcador não foi criado. O mesmo `git add` feito à mão cria o marcador. Virou teste permanente |
| 3 | Gitleaks real dentro de uma sessão do `claude` | 🔒 não verificado: sem sessão real e sem o binário |
| 4 | Tempo de cada varredura no repositório real | 🔒 a medida de 0,43 s do handoff não foi repetida |
| 5 | Estouro do timeout de 60 s do hook libera o comando | 🔒 não verificado |
| 6 | Sem Gitleaks no `PATH` | ✅ em parte: `gitleaksSupport` devolve `ok:false` com a orientação de instalar, e a nota de início está coberta por `runJob.test.ts`. Sem `runJob` de ponta a ponta |
| 7 | `push --all` e o caminho `--branches` | ✅ em unidade (montagem do intervalo). De ponta a ponta: 🔒 |
| 8 | `gitleaks:allow` e `.gitleaksignore` com `.gitleaks.toml` próprio | 🔒 não verificado |
| 9 | Hook com `sandbox.enabled: true` | 🔒 a aceitação do worktree vinculado está confirmada em teste; o sandbox real não foi exercitado |
| 10 | Saída 0 com stderr não gera aviso a cada commit | 🔒 o risco de ruído no card continua aberto |

## Testes executados

- `@repo/kanban-contract`: 523 passam.
- `api`: 2026 passam.
- `runner`: 398 passam (eram 391).
- `app`: 1506 passam.
- Typecheck de runner, api, contrato e app, e `pnpm check` (1364 arquivos): sem erro.
- `pnpm test` na raiz, com cache: falhou só em `api#test:emulator`. Causa de ambiente: JDK 17 e um emulador de Firestore já ativo sem o de Storage. O `app:test`, interrompido pelo turbo nessa corrida, passou isolado.
- `JAVA_HOME=/opt/homebrew/opt/openjdk@21 pnpm stack:run pnpm test`: 14 de 14 tarefas passam, incluindo 189 testes de emulador.
- `apiErrorCodes` não rodou: não há `error.code` novo. `--force` não foi usado.

## Testes criados

- `apps/runner/__tests__/scanCardRepository.test.ts`: 6 testes com git real em `/tmp` e um Gitleaks contador, cobrindo o escopo do clone do card.
- `apps/runner/__tests__/secretScanHook.test.ts`: +1 teste do repositório aninhado com `fsmonitor`.

Nível escolhido: unidade com git real e Gitleaks falso, o mais barato que prova o comportamento. Teste com o Gitleaks real ficou de fora porque o CI não tem o binário.

## Lacunas herdadas do review

- Nenhum teste roda o Gitleaks real: **aberta**. Vira o roteiro manual.
- `runQuietly` coberto só por processo e smoke: **aberta**. Agora também passa por git real, mas não pelo Gitleaks.
- `scanCardRepository` e `isCardRepository` sem unidade: **fechada**.

## Critérios de aceite

10 critérios em `test/criterios-aceite.md`, nenhum ❌. Os que dependem do Gitleaks real (recusa com a regra real, `gitleaks:allow`, timeout de 60 s) ficam 🔒. O roteiro manual de 9 passos está no mesmo arquivo.

## Estado de dev

Nada alterado em Firebase nem no board. Os repositórios temporários em `/tmp` foram apagados. Nenhuma pilha foi subida para este relatório, então não há portas a liberar.
