# Tour virtual 360°

## Direção técnica definida

- Usar **Three.js** como ponto de partida para a experiência 3D no navegador.
- Usar fotografias 360° organizadas em **cubemaps**, com carregamento sob demanda da região visível para reduzir peso, tempo de carregamento e uso de recursos.
- Os panoramas completos dos pontos de observação são chamados de **Main Cubemaps**. Entre eles, a caminhada em terceira pessoa usa **imagens direcionais**, inclusive para o caminho de volta; microcubemaps laterais no trecho foram descartados.
- Construir um **ambiente fotográfico navegável com elementos 3D interativos**, incluindo um avatar leve e animado. O percurso é predefinido, com pontos em que o usuário pode parar e olhar ao redor.
- **Não usar Gaussian Splatting**.
- Capturar as fotos 360° na altura planejada para a câmera em terceira pessoa.

## Caminhada entre pontos

O usuário deve perceber uma caminhada contínua, e não apenas um salto entre panoramas. Entre dois pontos de observação, a experiência usa fotografias adicionais na direção do deslocamento, movimento do avatar e transição da câmera para criar sensação de avanço e paralaxe.

Durante o trajeto, a câmera permanece orientada para a caminhada. O usuário pode pedir uma rotação, mas a câmera só gira suavemente quando o avatar chega ao próximo ponto de observação. Para indicar que o comando foi recebido, o avatar vira ligeiramente a cabeça na direção solicitada, sem mudar a rota nem a câmera naquele momento. Essa escolha reduz a necessidade de capturar todas as direções ao longo de cada trecho.

No celular, a experiência deve ser horizontal. O joystick esquerdo controla a câmera; o botão direito controla a caminhada. Os dois precisam funcionar com toques simultâneos.

## Restrições e prioridades

- A rota deve ser controlada; o protótipo não exige liberdade de movimento de um mundo 3D aberto.
- Planejar os pontos antes de obstáculos, como colunas e paredes, para evitar situações de oclusão difíceis de representar com fotografias.
- Priorizar tamanho dos arquivos, velocidade de carregamento e desempenho em dispositivos móveis.
- Sombras e iluminação realista do avatar podem ser trabalhadas depois; o protótipo pode começar sem sombra.

## Questões para validar no protótipo

1. Qual técnica de transição entre fotografias dá a melhor sensação de caminhar sem distorções visíveis?
2. A câmera deve seguir o avatar continuamente ou usar uma transição coordenada ao fim de cada trecho? A preferência expressa foi acompanhar o avatar, se a qualidade e o desempenho permitirem.
3. Quantas fotos de transição são necessárias por trecho e em quais posições devem ser capturadas?
4. Como alinhar posição, escala e animação do avatar com o piso fotográfico, incluindo degraus?
5. Qual divisão do cubemap e estratégia de carregamento produzem o melhor equilíbrio entre qualidade, memória e latência?
6. O comportamento da câmera fora do centro do panorama precisa ser testado visualmente; um panorama simples não recompõe automaticamente a perspectiva correta ao deslocar a câmera.

## Fontes das decisões

- Conversa “Arquitetura Tour Virtual 360” (ChatGPT, 02/12/2026)
- Conversa “Opinião sobre controles virtuais” (ChatGPT, 02/12/2026)
