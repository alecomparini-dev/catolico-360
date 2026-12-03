# P0 — Entrada da igreja

As 12 faces WebP desta pasta foram derivadas de [`../capela-entrada.png`](../capela-entrada.png) por [`build_cubemap.py`](../../../tools/build_cubemap.py). O usuário forneceu a imagem `P0.png` em 02/12/2026 e confirmou a posição deste ponto. A fonte foi copiada sem alteração; tem 1774 × 887 px, proporção 2:1. A procedência fotográfica não foi verificada.

## Orientação registrada

- Posição escolhida: Entrada da igreja, olhando pelo corredor central em direção ao altar.
- Centro horizontal da fonte: altar, no rumo global **0°** e no centro da face `nz`.
- Rotação do cubemap: **0°**. Vista restaurada: rumo **0°**.
- Rumo **180°**: direção da entrada, na face `pz`.
- Horizonte: linha central da fonte, sem correção; altura e distância física entre capturas não foram medidas.
- As posições no código continuam esquemáticas. P1 agora fica antes do altar, substituindo o ponto anterior atrás da mesa.

## Arquivos e carregamento

| Conjunto | Resolução por face | Formato/qualidade | Tamanho total |
| --- | --- | --- | ---: |
| Prévia, seis faces | 128 × 128 | WebP 68 | 12.582 bytes |
| Completo, seis faces | 512 × 512 | WebP 88 | 191.806 bytes |

As seis prévias carregam antes da exibição; o panorama ativo refina até duas faces visíveis por vez. Para regenerar, execute `python3 tools/build_cubemap.py p0` em `engine/` com Pillow instalado. Só as faces WebP são usadas pela engine.

A substituição foi conferida no navegador integrado. A navegação ainda usa troca direta; imagens direcionais, continuidade da caminhada e validação em celular físico pertencem à próxima etapa. Os PNGs sintéticos anteriores permanecem no diretório superior como histórico.
