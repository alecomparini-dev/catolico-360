# Histórico de evoluções

## 02/12/2026 — Planejamento inicial

- Criados a visão do produto, a documentação do tour e o plano inicial.
- Substituído o resumo de sete etapas pelo roadmap detalhado de **11 degraus** após receber o texto completo da conversa “Protótipo passo a passo”.
- Preservada a conversa original em `docs/fontes/roadmap-original.txt`.
- Criados `ROADMAP.md` e `ARCHITECTURE.md` como pontos permanentes de continuidade.

Nenhum degrau de implementação foi concluído nesta data.

## 02/12/2026 — Fundação da engine v0.1.0 em validação

- Criado o projeto web independente em `engine/` com Vite, TypeScript e Three.js.
- Adicionada cena 3D básica em tela cheia, ajuste de resolução, indicador de FPS e descarte explícito de recursos.
- Gerado um panorama sintético 360° para teste posterior no Degrau 2, sem incluí-lo no build atual.
- Build e abertura no navegador desktop verificados; teste em aparelho móvel e WebView ainda pendente.

## 02/12/2026 — P0 em 360° v0.2.0

- Convertido o panorama sintético do Degrau 1 em um Main Cubemap de seis faces WebP, com prévia e resolução completa.
- Implementados olhar por mouse/toque, ajuste de FOV e sensibilidade, orientação inicial e refinamento de faces conforme o campo de visão.
- Verificados build, navegação e indicador no navegador integrado em desktop e viewport horizontal simulada. A captura fotográfica real e o teste em celular continuam pendentes.
- Ajustado o FOV inicial para 90° em celular e 75° em desktop. Degrau encerrado para o protótipo atual por decisão do usuário; limites de captura e teste físico seguem documentados.

## 02/12/2026 — P0 ↔ P1 v0.3.0 em validação

- Convertido o novo panorama sintético P1 em faces WebP de prévia e resolução completa.
- Criado o mapa de pontos e ligações dirigidas com rumo global, posição relativa esquemática e troca direta de ida e volta.
- A prévia do destino é carregada antes da troca; as texturas do ponto anterior são liberadas após a chegada.
- Build e navegação nos dois sentidos verificados no navegador integrado, inclusive em 844 × 390 px. A avaliação do usuário e o teste em celular real continuam pendentes.
