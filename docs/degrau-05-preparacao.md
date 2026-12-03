# Degrau 5 — Preparação dos novos pontos P0 e P1

**Data:** 02/12/2026  
**Estado:** panoramas substituídos; caminhada ainda não implementada.

## Escolha confirmada pelo usuário

- **P0:** arquivo recebido `P0.png`, entrada da igreja.
- **P1:** arquivo recebido `P1.jpg`, antes da mesa do altar, diante dos degraus.
- O mapeamento segue as posições e os nomes dos arquivos, confirmado pelo usuário após esclarecer a ordem invertida dos anexos.
- A nova escolha substitui a autorização anterior de atravessar provisoriamente a mesa. O trecho planejado agora percorre o corredor central e termina antes do altar.
- A solicitação desta etapa é substituir primeiro os panoramas; a geração das imagens direcionais e a implementação da caminhada ficam para depois.

## Alterações e verificação

- Fontes copiadas sem alteração para `engine/assets/panoramas/capela-entrada.png` e `capela-antes-altar.jpg`; os PNGs anteriores foram preservados como histórico.
- Regeneradas 24 faces WebP: seis prévias de 128 px e seis faces de 512 px para cada ponto. Total dos dois conjuntos: **414.482 bytes**, antes do empacotamento.
- Os dois panoramas têm o altar no centro, rumo global 0°. Removida a rotação de 180° do P1 antigo. A ida chega no rumo 0°; a volta continua no rumo 180°; restaurar a vista de qualquer ponto olha para o altar.
- Atualizados nomes, descrições e orientação de retorno na interface.
- `npm test`: quatro testes existentes aprovados. `npm run build`: tipos e build aprovados; permanece o aviso pré-existente de pacote JavaScript maior que 500 kB.
- Conferidos no navegador integrado P0, troca para P1 e chegada no rumo 0°, incluindo viewport horizontal de 844 × 390 px. O novo P1 mostra a mesa à frente da câmera. A interface pede olhar para a entrada para retornar.

## Próxima etapa

Definir e gerar as imagens direcionais de ida e volta a partir destas novas referências, experimentar a densidade de capturas e implementar a transição. Altura, distância física, correspondência geométrica e desempenho em aparelho real ainda não foram medidos. As fontes têm proporção 2:1 e são projetadas pelo pipeline existente; a proporção isoladamente não comprova uma captura esférica calibrada.

**Critério de saída do Degrau 5:** não atendido nesta preparação; a navegação permanece por troca direta.
