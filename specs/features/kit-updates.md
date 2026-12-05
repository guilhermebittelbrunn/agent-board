---
id: kit-updates
title: Kit com versão, atualização e teste de sincronia
status: in-progress
value: médio
effort: M
audience: dx
phase: 2
area: [kit, packages/kanban-contract, apps/api, apps/app, packages/internationalization]
depends_on: []
contends_on: [kit/apply.mjs]
feature: kit-updates
updated: 2026-12-04
---

# Kit com versão, atualização e teste de sincronia

> **Resumo**
> - **O quê:** o kit grava a própria versão no repositório importado, o `apply.mjs` ganha um modo que atualiza as seções e arquivos que ele gerencia, um teste no CI confere que o kit e o `.claude/` deste repositório não divergem, e a Configuração do board avisa quando o repositório está com o kit antigo.
> - **Por quê:** a regra do modo board e as seções dos comandos mudam a cada poucas PRs. Hoje, depois da primeira instalação, o kit nunca mais altera um repositório importado, e ninguém fica sabendo que ele está rodando com o contrato velho.
> - **Status:** `in-progress` · valor médio · esforço M · dx
> - **Próximo passo:** `/develop kit-updates` (plano em `docs/features/kit-updates/analyze/plan.md`)

## Problema

O kit é o que um repositório precisa para rodar no board. O `apply.mjs` só cria o que falta: se o arquivo já
existe ou a seção do modo board já está no comando, ele mantém como está. Quando este repositório muda a regra
do modo board (o que aconteceu nas PRs de ciclo, de PR e de confiabilidade do fluxo), um repositório importado
antes continua com a versão antiga, e a etapa roda com instruções que não batem com as ferramentas da API. O
erro aparece como etapa falhando ou agente chamando ferramenta que não existe, sem pista de que a causa é o kit.

Do lado deste repositório, as cópias em `kit/` e em `.claude/` são mantidas à mão, e já divergiram: em 2026-12-03,
`kit/commands/mediate.md` tem uma frase sobre a PR do `get_card` que `.claude/commands/mediate.md:8` não tem. Os
outros comandos e a regra do modo board diferem só por linha em branco.

## O que já existe no repo

- `kit/apply.mjs:13-18`: marcador `<!-- board-mode:start -->`, lista dos arquivos que o kit gerencia;
  `:29-37` (`copyIfMissing`) e `:53-68` (`insertSection`) não sobrescrevem nada que já exista.
- `kit/commands/` (sete seções), `kit/.claude/rules/board-mode.md` e `kit/.claude/commands/resolve-conflicts.md`.
- `packages/kanban-contract/__tests__/boardConfigYaml.test.ts:7` valida o `board.yml` do kit e o deste
  repositório; o `apply.mjs` não tem teste.
- O board já lê arquivos do repositório pelo GitHub App (sincronização do `BACKLOG.md` e do `board.yml`).
- `.github/workflows/ci.yml:118-140`: mudança só em `.claude/` pula `e2e` e `coverage`.
- **Lacuna:** versão do kit, atualização de instalação existente, teste de sincronia e aviso no board.

## Referências

- [`kit/README.md`](../../kit/README.md) e [`docs/board/IMPORT.md`](../../docs/board/IMPORT.md): o que o kit
  instala e o roteiro de importação.
- [`.claude/rules/board-mode.md`](../../.claude/rules/board-mode.md): o contrato que o kit leva para fora.
- Prevalência de mercado não se aplica: nenhuma das ferramentas de
  [`DECISIONS.md`](../../docs/board/DECISIONS.md#construir-ou-adotar) instala arquivos no repositório do usuário.

## Proposta — corte de MVP

- [ ] O kit tem um número de versão no contrato, gravado no repositório importado pelo `apply.mjs`.
- [ ] Um modo de atualização no `apply.mjs` que troca o conteúdo entre os marcadores de cada comando e os
  arquivos que o kit gerencia, mostra o que mudou e não toca no resto do arquivo.
- [ ] Um teste no CI que falha quando `kit/` e o `.claude/` deste repositório divergem nos trechos
  gerenciados, e quando um comando citado no `board.yml` não existe ou não tem a seção do modo board.
- [ ] Na Configuração do board, um aviso quando a versão do kit no repositório é menor que a atual, com o
  comando para atualizar.

### Fora do corte

- O board abrir uma PR com a atualização do kit: depende do App ter escrita em conteúdo, item ainda pendente
  no `docs/PRE-PRODUCTION.md`.
- Instalar o hook de branch protegida pelo kit: fica para depois desta spec, que resolve como o kit atualiza.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Constante da versão do kit |
| `packages/sdk` | Campo da versão do kit no board |
| `apps/api` | Ler a versão do repositório junto da sincronização da configuração |
| `apps/app` | Aviso na Configuração |
| `kit` | Versão gravada, modo de atualização com marcador de fim, teste do `apply.mjs` |
| Infra/env | Nenhum |

## Riscos e trade-offs

- Quem editou dentro dos marcadores perde a edição na atualização. O modo precisa mostrar a diferença antes de
  gravar.
- Repositórios instalados antes desta spec não têm marcador de fim; o `/analyze` precisa definir como a
  atualização acha o fim da seção antiga.

## Sinais de pronto

- Mudar uma linha da regra do modo board só em `.claude/` faz o CI falhar.
- Um repositório com o kit antigo mostra o aviso no board e, depois do comando de atualização, deixa de mostrar.

## Perguntas em aberto

- A versão do kit segue a do contrato ou tem número próprio? — **recomendação:** número próprio, inteiro,
  incrementado quando um trecho gerenciado muda.
