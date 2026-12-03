# Arquitetura e decisões do Católico360

Este arquivo registra apenas decisões expressas nas conversas. Detalhes técnicos que ainda precisam de prova estão em [`docs/plano-do-prototipo.md`](docs/plano-do-prototipo.md).

**Base atual dos panoramas:** P0 na entrada da igreja e P1 antes da mesa do altar, ambos com altar no rumo 0°. Esta escolha substitui a posição anterior atrás do altar; ver o registro de preparação do Degrau 5 abaixo.

## Decisões atuais

1. A engine do tour começa como projeto web isolado do restante do aplicativo, usando **Three.js**.
2. O ambiente é principalmente fotográfico, com elementos 3D interativos. O personagem principal é um avatar 3D animado em **terceira pessoa**.
3. Os pontos principais de observação usam **Main Cubemaps 360°**. Neles, a câmera pode olhar ao redor.
4. A caminhada usa **percursos predefinidos** e **imagens direcionais** entre pontos, em ambos os sentidos quando houver ida e volta.
5. Durante a caminhada, o avatar pode virar levemente a cabeça em resposta ao joystick, mas o corpo e a câmera seguem o percurso. O giro solicitado da câmera ocorre na chegada ao próximo Main Cubemap.
6. No celular, a experiência é **horizontal**, com joystick esquerdo para a câmera e botão direito para caminhar. Os dois controles precisam aceitar toque simultâneo.
7. O projeto precisa funcionar no navegador e, futuramente, em **WebView no Flutter**, em Android e iOS, com as mesmas funções essenciais.
8. **Gaussian Splatting** foi descartado. **Micro Cubemaps no trecho de caminhada em terceira pessoa** também foram descartados.
9. Leveza, qualidade visual e desempenho em celular são prioridades desde a fundação.
10. A primeira pessoa é uma possibilidade secundária futura, fora do primeiro protótipo.

## Ainda não decidido

- Formato e tamanho dos blocos do cubemap, compressão e política de cache.
- Técnica final da transição de caminhada e número de fotos intermediárias.
- Distância ideal entre pontos e FOV.
- Política de interrupção e de vários pedidos de giro em sequência.
- Técnica para alinhar avatar com piso e degraus.
- Metas finais de tempo de carregamento e memória.

## Registro de novas decisões

Para cada mudança, adicionar aqui a data, o degrau, a decisão, a evidência do teste e o impacto nas outras etapas. Não apagar uma decisão antiga sem registrar por que ela mudou.

### 02/12/2026 — Degrau 1: ferramenta e estrutura da engine

- **Decisão aprovada pelo usuário:** usar Vite com Three.js. A implementação usa TypeScript sem framework de interface e fica em `engine/`, independente dos demais pilares do aplicativo.
- **Evidência inicial:** `npm run build` passou; a cena abriu no navegador integrado no macOS e reagiu ao redimensionamento. Ver [registro dos testes](docs/degrau-01-resultado.md).
- **Impacto:** o build gera arquivos estáticos com caminhos relativos para preparar o teste em WebView; o código da engine possui ciclo de vida e propriedade explícita dos recursos gráficos.
- **Ainda pendente:** confirmar qualidade e desempenho em navegador móvel e WebView. A imagem 360° sintética foi avaliada inicialmente no Degrau 2.

### 02/12/2026 — Degrau 2: experimento de Main Cubemap em P0

- **Abordagem provisória:** converter o panorama sintético 2:1 em seis faces WebP independentes. Carregar primeiro seis prévias de 128 px e depois até duas faces visíveis de 512 px por vez. A opção de carregar todas as faces permite comparação.
- **Orientação:** altar no rumo 0° e centro de `nz`; porta traseira no rumo 180°; horizonte sem correção. Esses dados se referem à imagem sintética e serão revistos com uma captura real.
- **Evidência inicial:** [registro do Degrau 2](docs/degrau-02-resultado.md). O build passou e a navegação foi observada no navegador integrado em desktop e viewport horizontal simulada.
- **Impacto:** as seis faces possuem texturas substituíveis de forma independente e são liberadas pelo `ResourceScope`. A estratégia de carregamento e os tamanhos **ainda não são decisões finais** para as capturas reais ou para o celular.
- **Correção solicitada pelo usuário:** FOV vertical inicial de 90° em celular e 75° em navegador desktop. O comando de retorno ao altar recupera o valor padrão do dispositivo.

### 02/12/2026 — Degrau 3: ligação experimental P0 ↔ P1

- **Estrutura em validação:** cada ponto possui panorama, rotação, posição relativa esquemática e ligações dirigidas com rumos de saída e chegada. O rumo global 0° é o altar; 180° é a porta ao fundo da nave.
- **Alinhamento:** a imagem P1 tem a porta no centro e recebe rotação de 180° para compartilhar o referencial de P0. A ida chega no rumo 0° e a volta no rumo 180°.
- **Transição temporária:** a prévia do destino carrega antes da troca direta, e os recursos do ponto anterior são liberados. O trecho atravessa a mesa do altar; caminhada e desvio de obstáculos ainda não foram implementados.
- **Evidência inicial:** [registro do Degrau 3](docs/degrau-03-resultado.md). Build passou; ida e volta foram observadas no navegador integrado e em viewport horizontal simulada.
- **Impacto:** a distância real entre capturas ainda não foi medida. O usuário propôs uma etapa futura de desvio de obstáculos, mencionando o degrau 8; a numeração será revisada depois.

### 02/12/2026 — Degrau 4: comandos virtuais em validação

- **Entrada:** joystick à esquerda move apenas a câmera; botão à direita solicita apenas a ligação disponível. Cada controle trata seu ponteiro, permitindo dois toques independentes. Toque no panorama móvel não substitui o joystick.
- **Regra provisória de rota:** selecionar a ligação cujo rumo de saída é mais próximo da câmera, se a diferença for de até 40°. Fora desse cone, mostrar a direção necessária e desabilitar a caminhada. O limite e a velocidade do joystick precisam de teste ergonômico em aparelho.
- **Orientação:** em retrato móvel, mostrar um aviso para girar o dispositivo; em paisagem, exibir os controles com margens de área segura. A página não depende de travamento de orientação pelo navegador.
- **Evidência inicial:** [registro do Degrau 4](docs/degrau-04-resultado.md). Testes de unidade e build passaram; ida, volta e estados de rota foram observados no navegador integrado. Multitouch físico e WebView seguem pendentes.
- **Impacto:** a seleção por rumo já usa os dados das ligações, sem codificar P0/P1 no controle. A troca direta continua até o Degrau 5.

### 02/12/2026 — Preparação do Degrau 5: novos panoramas

- **Decisão do usuário:** usar `P0.png` na entrada e `P1.jpg` antes da mesa do altar, substituindo primeiro as imagens e deixando a caminhada para a próxima etapa. O percurso planejado termina diante dos degraus, sem atravessar a mesa.
- **Alinhamento:** ambas as fontes têm altar no centro; os cubemaps usam rotação 0°. Foi removida a rotação 180° do P1 anterior. A ligação de ida mantém rumo 0° e a de volta mantém rumo 180°.
- **Evidência:** fontes copiadas sem alteração, faces regeneradas, testes e build aprovados, novos pontos e ida observados no navegador integrado. Ver [registro da preparação](docs/degrau-05-preparacao.md).
- **Impacto:** os PNGs antigos permanecem como histórico. A posição e distância ainda são esquemáticas; as imagens direcionais devem usar as novas fontes como referência. A troca direta permanece até implementar a caminhada.
