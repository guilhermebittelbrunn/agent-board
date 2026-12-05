---
slug: preciso-que-voce-faca-melhorias
title: Usabilidade do board, detalhe em modal ou painel e "tarefa" no lugar de "spec"
task: -
spec: preciso-que-voce-faca-melhorias
branch: feat/preciso-que-voce-faca-melhorias
epic: -
updated: 2026-12-02 20:55
---

# Pipeline: usabilidade do board, detalhe em modal ou painel e "tarefa" no lugar de "spec"

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-02 16:05 | analyze/plan.md | Cinco fatias (A: textos, rascunho, Convidar; B: cabeçalho; C: detalhes; D: modo de abrir; E: menu lateral) numa PR; modo de detalhe por `history.pushState` com provider no layout de `[id]`; só `apps/app`, i18n e uma prop opcional no `Sheet` |
| develop | done    | 2026-12-02 17:30 | develop/handoff.md | Rodada 3: navegação das seções na barra superior (slot `center` no `Header`), faixa do Board com busca ao centro, ajuda curta em Credenciais e ícones nos runners |
| review  | done    | 2026-12-02 20:30 | review/review.md | Rodada 3: correção do overlay confirmada por leitura; faixa do Board passou a empilhar até `2xl` (1280 px ainda quebrava); merge de `origin/main` pendente (10 conflitos em `apps/app`) |
| test    | blocked | 2026-12-02 20:55 | test/report.md | Rodada 3: sem 🔴 (modal/painel abrem, faixa do Board ok de 768 a 1536 px); gates verdes (app 1194, raiz 14/14); sobra 🟡 campo de comentário abaixo da dobra a 1280x700 e dois 🟢 (foco/Esc, aria-label do menu) |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise em modo board: as decisões técnicas estão em "Decisões tomadas sem você" no plano (D1 a D12); nenhuma pergunta de produto ficou aberta.
- Nenhuma mudança em `@repo/kanban-contract`, `@repo/sdk`, `apps/api`, Firestore ou env. O filtro da descoberta usa `cardSlug` da proposta e a lista de cards que o app já carrega.
- Rotas interceptadas do Next.js foram descartadas: não deixam honrar o modo "Página inteira" sem navegação dura.
