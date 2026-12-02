# Degrau 2 — P0 navegável em 360°

**Data:** 02/12/2026

**Versão em desenvolvimento:** v0.2.0
**Estado:** concluído para o protótipo atual, com a capela sintética aprovada para este experimento.

O usuário autorizou iniciar este degrau usando o panorama criado no Degrau 1. Como a imagem é sintética, este experimento valida a navegação e o pipeline de cubemap. A validação da representação **fotográfica real** permanece pendente.

## Experimento implementado

1. O panorama 2:1 foi convertido em seis faces do Main Cubemap P0. A prévia tem 128 × 128 px por face; o conjunto nítido tem 512 × 512 px por face. O [registro do recurso](../engine/assets/panoramas/p0/README.md) fixa a orientação para conectar P1 depois.
2. A câmera parte voltada ao altar (rumo 0°, inclinação 0°). Em celular, o FOV vertical padrão é **90° em retrato** e **75° em paisagem**; no desktop permanece em **75°**. Na simulação web, a janela é considerada de telefone quando o lado menor mede até 600 px e o maior até 1.200 px. Se a janela for redimensionada ou girada enquanto o FOV ainda segue o padrão, ele acompanha a orientação; depois de um ajuste manual, o valor é preservado. O botão de retorno ao altar restaura o padrão do modo e da orientação atuais. O usuário pode arrastar para olhar 360° na horizontal e quase 180° na vertical, limitado a ±89,7° para evitar inversão. A roda do mouse e o painel de ajustes alteram o FOV entre 45° e 90°; a sensibilidade do arraste varia de 0,5× a 2×.
3. As seis prévias carregam primeiro. Depois, até duas faces nítidas visíveis são solicitadas ao mesmo tempo. O painel permite comparar com o carregamento de todas as faces. Cada prévia é descartada da GPU quando a face nítida a substitui; todos os recursos são liberados ao encerrar a engine.
4. O indicador registra FPS, resolução interna, chamadas de desenho, geometrias, texturas, tempo para a prévia e soma dos tamanhos comprimidos dos arquivos solicitados. Essa soma **não é tráfego de rede medido** e inclui recursos que podem vir do cache.

## Tamanho dos recursos

| Recurso | Bytes |
| --- | ---: |
| Panorama original PNG, 1774 × 887 px | 2.613.309 |
| Seis faces WebP de prévia, 128 px | 12.960 |
| Seis faces WebP completas, 512 px | 213.890 |
| Comparação: seis faces JPEG qualidade 88, 512 px | 301.890 |
| Comparação: seis faces PNG sem perda, 512 px | 2.087.200 |

WebP foi escolhido provisoriamente pelo menor tamanho neste recurso de teste. A tabela compara **tamanho**, sem afirmar equivalência visual entre os formatos. A fonte limita a nitidez: faces maiores que 512 px apenas ampliariam os detalhes já presentes na imagem de 1774 px de largura.

## Verificações realizadas

- `npm run build` passou: TypeScript sem erros e build de produção gerado com URLs relativas para as seis faces nítidas. As seis prévias pequenas foram incorporadas ao JavaScript pelo Vite.
- O navegador integrado do Codex no macOS abriu as versões de desenvolvimento e produção. O altar apareceu no rumo inicial 0°; arrastes horizontais e verticais mudaram o rumo e a inclinação; o botão **Voltar ao altar** restaurou a orientação e o FOV inicial.
- A simulação de viewport horizontal de 844 × 390 px mostrou o P0 e os ajustes sem corte dos controles principais. O indicador passou a mostrar 844 × 390 px após redimensionar.
- A regra de FOV usa 90° em retrato e 75° em paisagem para entrada móvel, user agent de celular ou viewport com dimensões de telefone; no desktop amplo usa 75°. O ajuste permanece entre 45° e 90°. A janela de 844 × 390 px usada na simulação corresponde ao modo paisagem. Essa simulação não reproduz GPU, desempenho, rede ou sensores de um aparelho físico.
- O rumo 180° mostrou a porta traseira; a junção da imagem não teve ruptura grosseira nessa inspeção visual. Teto e piso puderam ser observados próximos dos polos. Isso não substitui a inspeção de uma fotografia 360° real.
- A opção **Todas as faces** chegou a 6/6 faces nítidas, com 222 KiB de arquivos carregados no indicador. Nas capturas do navegador integrado apareceram 60 FPS, 6 chamadas de desenho, 1 geometria e 6 texturas. O número de FPS é uma observação local, não uma medição sustentada em aparelho.
- Não apareceram erros nem avisos no console capturado após o teste do panorama.

## Escopo aprovado e continuidade

- O usuário definiu que celular inicia em 90° e navegador desktop em 75°, e pediu o encerramento deste degrau com essa alteração.
- O teste anterior em viewport horizontal de 844 × 390 px ocorreu no navegador desktop; não equivale a teste de toque ou desempenho em celular físico. A regra de FOV está implementada para celular, mas ainda não foi conferida em aparelho real.
- O P0 do protótipo continua sendo a imagem sintética criada no Degrau 1. Uma captura fotográfica real poderá substituir o recurso quando estiver disponível; essa validação não bloqueia o encerramento solicitado para este protótipo.
- Comparar qualidade percebida dos formatos e resoluções em tela de celular e conexão móvel continua recomendável antes de fixar parâmetros para produção.
- O teste básico de WebView herdado do Degrau 1 continua pendente até haver um contêiner disponível.

**Degrau 2 encerrado para o protótipo atual por decisão explícita do usuário.** Permanecem registrados os limites do teste em celular e a origem sintética da imagem; os parâmetros técnicos poderão ser recalibrados quando houver captura real e aparelho de referência.
