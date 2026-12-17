---

### Observação

Quem decide o merge de um card em Aguardando PR não conseguia ver a mudança funcionando sem sair do board. O endereço do ambiente de preview que a Vercel, a Netlify ou a Cloudflare geram para cada PR ficava só na página do GitHub.

Agora o card em Aguardando PR mostra o link do preview e o estado dele (em construção, pronto ou com falha). O detalhe da PR ganha uma seção "Preview" com o mesmo link. Quando a PR recebe um commit novo, o link passa a apontar para o deploy desse commit. Em repositórios sem preview, a tela não muda.

⚠️ **Dono do GitHub App do board:** marcar o evento "Deployment status" e dar a permissão "Deployments: Read-only" nas configurações do GitHub App. Sem isso, o link não aparece em nenhum card.
