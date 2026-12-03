# Degrau 4 — Controles virtuais no celular horizontal

**Data:** 02/12/2026  
**Versão:** v0.4.0  
**Estado:** implementado e testado no navegador integrado em viewports horizontais simuladas; velocidade do joystick aprovada pelo usuário; teste em aparelho pendente.

## Implementação

1. Em telas de celular, o joystick esquerdo controla continuamente o rumo e a inclinação da câmera. Arrastar o panorama com o dedo também move a câmera. O botão direito solicita a troca direta para o ponto conectado. Cada controle usa seu próprio ponteiro; soltar ou cancelar o dedo do joystick zera o movimento. O arraste por mouse permanece disponível no desktop.
2. O botão só fica ativo quando a câmera está a até **40°** do rumo de saída da ligação. Fora desse cone, a interface mostra **Sem caminho** e indica para onde olhar. O limite é provisório e será ajustado após uso em aparelho. P0 exige olhar para o altar (0°); P1 exige olhar para a nave (180°).
3. Em viewport móvel vertical, um aviso cobre o tour e pede para girar o aparelho. Isso mantém a experiência horizontal sem depender de uma API de travamento de orientação, que não funciona de forma uniforme nos navegadores. Os controles respeitam as áreas seguras da tela.
4. A troca direta de P0 ↔ P1 continua temporária. A caminhada visual pertence ao Degrau 5. A câmera chega nos rumos definidos no Degrau 3; para voltar, é preciso apontá-la para a rota de retorno.

## Verificações realizadas

- `npm test` passou com quatro verificações: cone de direção e passagem por 360°, regra de retorno, isolamento do ponteiro ativo do joystick e sentido dos eixos, inclusive cancelamento.
- `npm run build` passou com checagem de tipos e geração dos arquivos estáticos. O aviso do Vite sobre o tamanho do pacote JavaScript permanece; não houve nova dependência de produção.
- No navegador integrado do Codex, foram observadas viewports de **844 × 390**, **667 × 375** e **568 × 320 px**. Joystick, botão, instrução de rota e ajustes permaneceram visíveis sem sobreposição dos controles principais.
- Um arraste no joystick alterou o rumo; ao apontar para fora do cone, o botão ficou desabilitado e exibiu a orientação necessária. Depois de restaurar a vista, o botão navegou de P0 para P1. Ao apontar P1 para 180°, navegou de volta para P0.
- Em **390 × 844 px**, o aviso para girar o celular apareceu sobre o tour. O indicador mostrou cerca de **60 FPS**, seis chamadas de desenho, uma geometria e seis texturas no navegador e computador usados. Esses números não representam desempenho em aparelho físico.
- Após o usuário identificar o eixo vertical invertido, o sinal foi corrigido: mover o joystick para cima aumenta a inclinação da câmera; para baixo a reduz. O teste automatizado fixa os dois sentidos.
- Após ajustes sucessivos, o usuário aprovou a velocidade angular máxima de **1,1 rad/s** com sensibilidade 1,0, cerca de **39% abaixo** dos 1,8 rad/s iniciais.
- O arraste do panorama com o dedo foi habilitado como alternativa ao joystick, mantendo a captura de ponteiro separada do botão e do joystick.

## Pendências para o critério de saída

- Testar **dois toques físicos simultâneos** no celular: manter o joystick ativo enquanto pressiona o botão; soltar cada dedo em ordens diferentes; cancelar um toque; tocar fora dos controles; verificar atraso e toques perdidos. O teste automatizado de IDs distintos do joystick não substitui esse uso real.
- Testar o arraste do panorama com o dedo em aparelho real, inclusive ao alternar entre panorama, joystick e botão de caminhada.
- Validar tamanho, posição, velocidade de rotação aprovada e cone de 40° com pessoas e aparelhos diferentes, inclusive áreas seguras e gestos do sistema.
- Repetir os testes em navegador móvel real e, quando houver contêiner, em WebView. Os panoramas P0/P1 continuam sintéticos e a rota ainda atravessa a mesa do altar.
- Decidir depois como apresentar a experiência em retrato. Por enquanto, o aviso para girar o celular continua cobrindo o tour.

**Critério de saída:** ainda não declarado atendido. A implementação está pronta para teste em celular horizontal.
