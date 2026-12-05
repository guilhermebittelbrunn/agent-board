---
id: runner-repo-deny-rules
title: Sessões do runner respeitam as regras deny do repositório
status: in-progress
value: médio
effort: P
audience: confianca
phase: 2
area: [apps/runner]
depends_on: []
contends_on: [apps/runner/src/session.ts]
feature: runner-repo-deny-rules
updated: 2026-12-04
---

# Sessões do runner respeitam as regras deny do repositório

> **Resumo**
> - **O quê:** o runner passa as regras `permissions.deny` do repositório para a sessão do agente, como já faz com `allow`.
> - **Por quê:** um bloqueio escrito pelo dono do repositório (ler `.env`, rodar `rm -rf`, publicar pacote) pode não valer quando a etapa roda pelo board.
> - **Status:** `in-progress` · valor médio · esforço P · confianca
> - **Próximo passo:** `/develop runner-repo-deny-rules` (plano em `docs/features/runner-repo-deny-rules/analyze/plan.md`)

## Problema

O worktree do runner nunca passa pelo diálogo de confiança do Claude Code. No `/test` da `protected-branch-guard`, uma sessão direta ignorou o `permissions.allow` do repositório por isso. O runner contornou o `allow` lendo a lista e somando ao `--allowedTools`, mas não faz o mesmo com `deny` e `ask`. Se a sessão também ignora o `deny`, as regras que o repositório escreveu para proteger segredo ou evitar comando destrutivo somem justamente quando ninguém está olhando.

## O que já existe no repo

- `apps/runner/src/session.ts:328-345` — `readAllowList`, só `allow`, descartando regra que começa com `-`.
- `apps/runner/src/session.ts:90-99` e `:134-136` — `deniedTools` e `--disallowedTools`, usados só em descoberta.
- **Lacuna:** `deny` do repositório não chega à sessão por nenhum caminho garantido; ninguém mediu se a sessão lê o arquivo sozinha.

## Referências

- Settings e precedência de permissões: https://code.claude.com/docs/en/settings (coletado em 2026-12-02)
- Flags da CLI: https://code.claude.com/docs/en/cli-reference
- Achado A37 em `specs/reference/AUDIT.md`
- `runner-sandbox` (approved) cobre leitura de arquivo pelo sistema operacional; esta spec cobre regras de ferramenta.

## Proposta — corte de MVP

- [ ] Medição registrada: num repositório de teste com uma regra `deny` (ex.: `Bash(cat .env)`), rodar uma etapa pelo runner e anotar se a sessão recusa.
- [ ] O runner lê `permissions.deny` do `.claude/settings.json` do repositório e soma ao `--disallowedTools` em toda etapa, com o mesmo filtro de segurança do `allow`.
- [ ] Regra presente em `allow` e `deny` fica negada.
- [ ] O log da etapa diz quantas regras `deny` foram aplicadas.

### Fora do corte

- `ask`: sem ninguém para responder, vira negação ou liberação, e isso é decisão de produto; fica registrado como pergunta.
- `settings.local.json` do repositório: não é versionado.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `apps/runner` | Leitura de `deny` e montagem do `--disallowedTools` |
| Docs | Uma linha em `docs/board/` sobre o que o runner herda do repositório |

## Riscos e trade-offs

- Regra `deny` ampla demais trava a etapa: é o comportamento que o dono do repositório pediu, e a recusa aparece no log.
- Com `--dangerously-skip-permissions`, a negação pela linha de comando ainda vale; a medição confirma.

## Sinais de pronto

- No repositório de teste, a etapa não consegue executar o comando negado e o log mostra a regra aplicada.

## Perguntas em aberto

- O que fazer com regras `ask` sem ninguém no teclado? — **recomendação:** tratar como `deny` no modo board.
