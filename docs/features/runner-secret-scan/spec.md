---
id: runner-secret-scan
title: Runner barra segredo antes do commit do agente
status: done
value: alto
effort: M
audience: confianca
phase: 2
area: [apps/runner, packages/kanban-contract, apps/api, apps/app]
depends_on: []
contends_on: [apps/runner/src/protected-branch.ts, packages/kanban-contract/src/boardConfig.ts, packages/kanban-contract/src/cardEvent.ts]
feature: runner-secret-scan
updated: 2026-12-09
---

# Runner barra segredo antes do commit do agente

> **Resumo**
> - **O quê:** toda sessão do runner varre o que o agente vai commitar e recusa o commit com senha, token ou chave, avisando o card.
> - **Por quê:** os artefatos de `docs/features/` são versionados e já levaram senha de teste para o histórico duas vezes. O CI só olha depois do push, e o push no modo board acontece sem ninguém revisar.
> - **Status:** `done` · valor alto · esforço M · confianca
> - **Próximo passo:** nenhum. Entregue pela PR #54, mergeada em `main` em 2026-12-07; a conferência está na seção "Entrega".

## Problema

No modo board, o agente commita e dá push no fim de cada etapa, sem revisão humana antes. A regra de
commits do repositório registra dois casos de senha gravada em `test/report.md`, um deles no mesmo arquivo
que afirmava não ter gravado senha. A proteção no momento do commit é uma instrução de texto ao agente.

O job `secrets` do CI pega o segredo, mas só na PR ou no push para `main`. A essa altura o commit já está
na branch remota do card, e removê-lo exige reescrever histórico, o que o próprio board proíbe. Num
repositório importado de outra pessoa, nem a instrução nem o job de CI existem.

## O que já existe no repo

- `.claude/rules/git-commits.md:45-54` — o relato dos dois vazamentos e a instrução de varrer o artefato antes do commit.
- `.github/workflows/ci.yml:55-95` — job `secrets`: Gitleaks `8.30.1` com SHA-256 fixado, varrendo só os commits novos da PR ou do push em `main`.
- `docs/SETUP.md` (seção "Varredura de segredo") — como rodar o Gitleaks localmente com `--redact` e como tratar falso positivo (`gitleaks:allow` ou `.gitleaksignore` na raiz, lidos sem configuração).
- `apps/runner/src/protected-branch.ts:316-334` — o hook `PreToolUse` que o runner injeta já reconhece `git commit` e `git push` e decide recusar.
- `docs/board/DECISIONS.md:114` (Riscos e mitigações) — o hook vale mesmo com `--dangerously-skip-permissions`, avisa o card e deixa passar quando não consegue ler o comando.
- **Lacuna:** nenhuma varredura de segredo no runner nem no kit. A do CI vale só para este repositório e roda depois do push.

## Referências

- Gitleaks: https://github.com/gitleaks/gitleaks (coletado em 2026-12-02). Binário único, licença MIT; o CI deste repositório já usa a versão `8.30.1`.
- Uso em pre-commit com `--staged`: https://dev.classmethod.jp/en/articles/precommit-gitleaks-secret/ (coletado em 2026-12-02).

## Proposta — corte de MVP

- [x] Antes de um `git commit` do agente, o runner varre o que está no índice com o Gitleaks e recusa o commit quando encontra algo. A recusa traz arquivo, linha e regra, com o valor redigido.
- [x] Antes de um `git push`, varre os commits que ainda não estão no remoto, para cobrir commit feito por fora do hook.
- [x] O card recebe um evento "commit recusado: possível segredo em `<arquivo>:<linha>`", e o agente recebe a recusa como saída da ferramenta para corrigir e tentar de novo.
- [x] O `board.yml` aceita desligar a checagem; ligada por padrão. Falso positivo se resolve com `gitleaks:allow` ou `.gitleaksignore` no repositório, que o Gitleaks já lê sozinho.
- [x] Sem o Gitleaks instalado, o runner avisa uma vez no início da sessão, com aviso no card, e segue (falha aberta, como o hook de branch).

### Fora do corte

- Varrer o histórico já existente do repositório: tarefa única, fora do runner.
- Instalar o Gitleaks pelo runner: fica como pré-requisito documentado da máquina.
- Push protection do GitHub: configuração do repositório, a citar no `docs/SETUP.md` como complemento.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Campo opcional de varredura no `board.yml`; tipo do evento de recusa |
| `apps/api` | Evento novo na linha do tempo |
| `apps/app` | Texto do evento |
| `apps/runner` | Checagem no hook de commit e de push; detecção do Gitleaks instalado |
| Infra/env | Gitleaks instalado na máquina do runner (pré-requisito documentado) |

## Riscos e trade-offs

- Falso positivo trava a etapa. A mensagem com a regra e os mecanismos de exceção do próprio Gitleaks deixam o agente ou a pessoa ajustar.
- Falha aberta sem scanner mantém o comportamento atual. Falha fechada seria mais segura, mas quebraria runners já instalados.
- O hook lê o texto do comando, como o de branch: um commit por alias ou `sh -c` escapa da checagem do commit. A varredura no push e o job `secrets` do CI cobrem esse caso.

## Sinais de pronto

- Um agente que grava uma senha num relatório tem o commit recusado e termina a etapa sem a senha no histórico.
- O card mostra o arquivo e a linha, sem o valor.

## Perguntas em aberto

- Falha aberta ou fechada sem scanner? **Recomendação:** aberta, com aviso no card. Afeta o último item do corte.
- Qual scanner? **Recomendação:** Gitleaks, que o CI já usa e que lê as mesmas exceções. Afeta o corte inteiro e o pré-requisito de infra.

## Entrega

Entregue pela PR #54 (`feat/runner-secret-scan`), mergeada em `main` em 2026-12-07 sem o fechamento na branch. A
auditoria de 2026-12-09 conferiu os cinco itens do corte no código de `main` (`498c2332`); a evidência está na seção
"Entregues" do [`AUDIT.md`](../../../specs/reference/AUDIT.md#entregues). O `/test` não achou defeito de código
(runner 398, api 2026, contrato 523 testes, `stack:run pnpm test` verde). O Gitleaks real dentro de uma sessão do
`claude` ficou sem medição, com roteiro manual no relatório. Pré-requisito de máquina: Gitleaks no `PATH` de cada
runner, registrado no `docs/PRE-PRODUCTION.md`.

O que saiu diferente do texto acima:

- Só as sessões de card varrem. A descoberta e a auditoria do backlog rodam sem a varredura.
- O aviso no card diz "O runner recusou um commit: possível segredo em `<arquivo>:<linha>`…".
- Um erro durante a varredura também deixa o commit passar, com aviso no card, como acontece quando falta o Gitleaks.
