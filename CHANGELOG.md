# Histórico de evoluções

## 02/12/2026 — Novos panoramas para preparar o Degrau 5

- Substituídos os cubemaps pelas imagens fornecidas pelo usuário: P0 na entrada e P1 antes da mesa do altar, com as fontes anteriores preservadas como histórico.
- Regeneradas as 24 faces WebP de prévia e resolução completa. Alinhados ambos os pontos com altar no rumo 0° e atualizados nomes e descrições.
- Testes e build aprovados; novos panoramas e troca P0 → P1 conferidos no navegador integrado. A caminhada e as imagens direcionais ficam para a próxima etapa, conforme solicitação do usuário.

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

## 02/12/2026 — Controles virtuais v0.4.0 em validação

- Adicionados joystick esquerdo para olhar e botão direito para caminhar, com captura independente de ponteiros e limpeza ao soltar ou cancelar.
- A ligação só pode ser acionada quando a câmera aponta para o rumo de saída dentro de um cone provisório de 40°; a interface indica quando há caminho e para onde olhar quando não há.
- Adicionado aviso de orientação horizontal em viewport móvel vertical e reorganizados os indicadores e ajustes em paisagem.
- Testes de regra de rota e ciclo do joystick passaram; ida e volta, layouts horizontais e aviso de retrato foram observados no navegador integrado. Multitouch em aparelho físico permanece pendente.
- Corrigido o sentido vertical do joystick após avaliação do usuário: cima olha para cima e baixo olha para baixo. O botão agora responde ao pressionamento do ponteiro, inclusive quando o joystick está em uso.
- Após ajustes sucessivos, fixada em 1,1 rad/s a velocidade máxima de rotação do joystick na sensibilidade padrão, aprovada pelo usuário (cerca de 39% abaixo da velocidade inicial).
- Habilitado o arraste do panorama com o dedo no celular como alternativa ao joystick; os controles virtuais permanecem disponíveis.
