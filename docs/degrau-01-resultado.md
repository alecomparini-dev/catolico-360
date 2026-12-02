# Degrau 1 — Registro de implementação e testes

**Data:** 02/12/2026

**Versão em desenvolvimento:** v0.1.0

**Estado:** base incorporada à `develop`; validação móvel e WebView ainda pendentes. O usuário autorizou iniciar o Degrau 2 usando a imagem criada aqui.

- **Objetivo demonstrado:** projeto web independente executa uma cena Three.js em tela cheia, com animação, ajuste de tamanho e indicador de desempenho.
- **Arquivos e recursos criados:** código e lockfile em `engine/`; panorama sintético experimental em [`engine/assets/panoramas/`](../engine/assets/panoramas/README.md), reservado para o Degrau 2.
- **Dispositivos, sistemas e navegadores testados:** navegador integrado do Codex no macOS, nas versões de desenvolvimento e produção; viewport padrão de 932 × 1189 px e viewport horizontal de 844 × 390 px. O segundo tamanho é uma simulação de tela; não equivale a um teste em celular real.
- **Medições:** 60 FPS observados nas duas dimensões no navegador integrado; 1 draw call, 1 geometria e 0 texturas na cena básica. Build de produção: JavaScript de 532,13 KB (132,29 KB comprimidos com gzip), CSS de 1,50 KB (0,72 KB com gzip). Imagem gerada: 1774 × 887 px, cerca de 2,5 MB em PNG; não faz parte do build.
- **Problemas visuais e de controle:** nenhum erro visível ou de console no teste de desktop. Controles de navegação não pertencem a este degrau. A qualidade da imagem 360° ainda não foi testada dentro da cena.
- **Hipóteses testadas e resultado:** Vite, TypeScript e Three.js compilaram; a cena renderizou; o renderer atualizou a resolução para 844 × 390 px ao redimensionar. O limite inicial de densidade de pixels é 2×; ainda precisa ser avaliado em aparelho.
- **Decisões aprovadas:** usar Vite e Three.js para a fundação. TypeScript e isolamento em `engine/` seguem a proposta técnica apresentada.
- **Pendências:** testar em navegador móvel real; registrar sistema, navegador e FPS; verificar um contêiner WebView quando disponível; conferir desmontagem e retomada nesse ambiente; avaliar a imagem gerada no Degrau 2. A tentativa de abrir a prévia pelo IP da rede foi recusada pela política de segurança do navegador após a permissão ser negada; esse acesso não foi validado. A prévia foi mantida apenas no endereço local do computador.
- **Critério de saída atendido?** Ainda não. Falta a validação móvel prevista no plano e a avaliação do usuário.
- **Próximo degrau:** primeiro ambiente 360° em P0, após aprovar o Degrau 1.

## Verificações executadas

1. `npm run build`: passou, incluindo `tsc --noEmit` e build do Vite 8.4.1.
2. Navegador integrado no macOS: cena visível e animada; indicador de FPS atualizado; sem mensagens de erro ou aviso no console capturado.
3. Redimensionamento para 844 × 390 px: canvas e resolução reportada acompanharam a nova dimensão.
4. `npm run preview`: build de produção aberto e renderizado no navegador integrado, com 60 FPS reportados e sem mensagens de erro ou aviso no console capturado.

O aviso do Vite sobre arquivo JavaScript acima de 500 KB sem compressão corresponde ao pacote inicial do Three.js. O tamanho transferido comprimido foi registrado acima; uma meta de rede só será definida após medições em aparelho.
