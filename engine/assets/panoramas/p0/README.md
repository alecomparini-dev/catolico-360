# P0 — capela experimental

As 12 faces WebP desta pasta foram derivadas de [`../capela-sintetica-360.png`](../capela-sintetica-360.png) por [`../../../tools/build_p0_cubemap.py`](../../../tools/build_p0_cubemap.py). A origem é uma imagem **sintética**, não uma captura de igreja real. Não usar este P0 como prova de qualidade fotográfica final.

## Orientação registrada

- Centro horizontal da origem (50% da largura): altar; essa é a direção **0°** e a visão inicial da câmera.
- Rumo 180°: porta ao fundo da nave.
- Horizonte: linha central da origem; correção aplicada: **0°**. A referência ainda precisa ser medida em uma captura real.
- Altura da captura: aproximadamente **1,6 m apenas no pedido de geração**, sem medição física.
- Ordem das faces na `BoxGeometry` do Three.js: `px`, `nx`, `py`, `ny`, `pz`, `nz`. O altar está no centro de `nz`.

## Arquivos e carregamento

| Conjunto | Resolução por face | Formato/qualidade | Tamanho total |
| --- | --- | --- | ---: |
| Prévia, seis faces | 128 × 128 | WebP 68 | 12.960 bytes |
| Completo, seis faces | 512 × 512 | WebP 88 | 213.890 bytes |

A prévia carrega nas seis direções. O modo padrão refina até duas faces visíveis por vez conforme a direção e o campo de visão da câmera. O painel **Ajustes do teste** permite carregar todas as faces para comparar o comportamento. Faces já refinadas permanecem em memória durante a visita ao P0; a textura de prévia correspondente é liberada ao ser substituída.

Para regenerar, instale Pillow no ambiente de desenvolvimento e execute, em `engine/`, `python3 tools/build_p0_cubemap.py`. O script imprime também o tamanho equivalente de JPEG qualidade 88 e PNG sem perda, sem adicionar essas alternativas ao build.
