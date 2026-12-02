# P1 — atrás da mesa do altar

As 12 faces WebP desta pasta foram derivadas do [panorama P1 sintético](../capela-sintetica-360-p1.png) por [`build_cubemap.py`](../../../tools/build_cubemap.py). A imagem original tem 1774 × 887 px e não é uma captura real.

## Orientação registrada

- Centro horizontal da origem (50% da largura): porta no fundo da nave. No referencial comum do tour, essa é a direção **180°**.
- Direção oposta, na face `pz` depois da projeção: crucifixo na parede amarela. No referencial comum, essa é a direção **0°**.
- O cubo de P1 gira 180° em torno do eixo vertical para alinhar as duas imagens. A face `nz` mostra a porta; a face `pz` mostra o crucifixo.
- Horizonte: linha central da origem, sem correção aplicada. A altura de aproximadamente 1,6 m veio do pedido de geração e não foi medida.
- Distância entre P0 e P1: desconhecida. A posição no código usa uma unidade esquemática apenas para registrar que P1 está adiante de P0 no rumo do altar.

## Arquivos e carregamento

| Conjunto | Resolução por face | Formato/qualidade | Tamanho total |
| --- | --- | --- | ---: |
| Prévia, seis faces | 128 × 128 | WebP 68 | 15.486 bytes |
| Completo, seis faces | 512 × 512 | WebP 88 | 226.972 bytes |

A prévia de todas as direções carrega antes da troca de ponto. Depois, o panorama ativo refina até duas faces visíveis por vez; a troca libera as texturas do ponto anterior. Para regenerar, execute `python3 tools/build_cubemap.py p1` em `engine/` com Pillow instalado.

A continuidade visual com P0 foi conferida no navegador integrado em 02/12/2026. A correspondência física dos objetos, a costura e a escala precisam de nova avaliação com capturas reais. A ligação direta de teste cruza a mesa do altar; o desvio será tratado em etapa futura.
