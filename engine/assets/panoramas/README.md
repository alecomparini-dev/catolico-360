# Panoramas experimentais

## Imagens atuais — entrada e antes do altar

Em 02/12/2026, o usuário forneceu duas novas imagens e confirmou o mapeamento pelas posições, independentemente da ordem dos anexos:

| Ponto | Arquivo no projeto | Arquivo recebido | Dimensões | Posição |
| --- | --- | --- | --- | --- |
| P0 | [`capela-entrada.png`](capela-entrada.png) | `P0.png` | 1774 × 887 px | Entrada da igreja, olhando para o altar |
| P1 | [`capela-antes-altar.jpg`](capela-antes-altar.jpg) | `P1.jpg` | 2048 × 1024 px | Diante dos degraus, antes da mesa do altar |

As fontes foram copiadas sem alteração. Ambas têm proporção 2:1 e altar no centro; os dois cubemaps usam rotação de **0°**. Somente as faces WebP derivadas entram no build. Origem fotográfica, altura e distância física não foram verificadas. O retorno usa o rumo 180°, voltado para a entrada.

A substituição prepara o percurso pelo corredor central para o Degrau 5, com chegada antes do altar. A navegação ainda usa troca direta. A geração das imagens direcionais e a caminhada foram adiadas por solicitação do usuário.

## Fontes anteriores — histórico

Os dois PNGs sintéticos abaixo foram preservados como histórico e já não alimentam os cubemaps atuais.

### Panorama anterior de P0

`capela-sintetica-360.png` foi gerada em 02/12/2026 pela ferramenta integrada de geração de imagens, como recurso original para experimentar o **Degrau 2**. Representa uma capela católica fictícia; não é fotografia de uma igreja real.

- Formato: PNG, 1774 × 887 px (proporção 2:1).
- Estado: material histórico de teste do Degrau 2, substituído pela nova imagem de entrada.
- Validações pendentes: nitidez, fluidez e carregamento em celular físico; substituição por captura real. A costura traseira e os polos foram inspecionados visualmente, mas uma imagem gerada não valida a qualidade de uma captura fotográfica.
- O PNG original permanece fora do build e suas faces anteriores foram substituídas.

## Pedido usado na geração

> Generate one photorealistic full-sphere equirectangular 360-degree panorama of a fictional modest Brazilian Catholic chapel interior, in an exact 2:1 wide composition if supported. Use one fixed camera at approximately 1.6 m height in the middle of the nave. Place the altar at the horizontal center; continue pews, side walls, windows, ceiling and floor around the entire room. Show the rear of the nave at both horizontal edges, which must join seamlessly. Use natural warm daylight and believable architecture. No people, readable text, logos, watermarks, cutaways, panels, mirrored rooms or fisheye circles.

## P1 anterior — atrás da mesa do altar

[`capela-sintetica-360-p1.png`](capela-sintetica-360-p1.png) foi gerada a partir do P0 para preparar o segundo ponto de observação. A câmera está atrás da mesa do altar, a aproximadamente 1,6 m de altura, voltada para a porta no fundo da nave. O crucifixo da parede amarela fica próximo e atrás da câmera. Na imagem plana, ele aparece inteiro perto da borda direita para evitar que o corte do panorama atravesse a figura. A imagem sintética foi incorporada à navegação experimental do Degrau 3 por meio das [faces P1](p1/README.md).

- Formato: PNG, 1774 × 887 px (proporção 2:1).
- Conferência visual: a [face oposta à nave](p1/full/pz.webp) foi projetada como cubemap e mostra uma única figura de Jesus, com uma cabeça e duas pernas, na parede amarela. Essa face não é outro panorama.
- Limite: a correspondência geométrica exata entre panoramas e a costura da imagem gerada precisam de validação na navegação 360°.

### Pedido final usado para corrigir o P1

> Use case: precise-object-edit. Image 1 is the EDIT TARGET and must keep its exact P1 viewpoint behind the altar table looking down the nave: central rear doorway, central aisle and pews, altar table in immediate foreground, arched wood roof, windows, chairs, lectern, floor, daylight, lens perspective and 2:1 1774x887 panorama composition. Image 2 is the reference for the original single crucifix on the yellow sanctuary wall. Image 1 currently has a bad repeated crucifix at BOTH far borders: when wrapped, Jesus has two heads and three legs. Correct only this defect. REMOVE the crucifix from the FAR LEFT border completely, replacing it with continuous plain yellow sanctuary recess wall. Keep exactly ONE crucifix with ONE anatomically correct Jesus near the FAR RIGHT border, but shift this entire cross just far enough inward (approximately x=90%-92% of image width) that the whole head, crossbar, hands, torso, two legs, and both feet are inside the image and none are cut by the right edge. The two outermost borders should both depict matching plain yellow wall with no body part at the seam. The single cross remains on the nearby wall behind and slightly to the right of the camera, consistent with a viewpoint behind the altar table. Exactly one head, one torso, two arms, two legs, two feet. Do not place any crucifix on the altar table, in the central aisle, or on the rear wall. No other edits; no duplicate statue, no text, no logos.
