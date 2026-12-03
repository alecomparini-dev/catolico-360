# Católico360 — roadmap detalhado do protótipo

Este é o guia central para desenvolver a **Católico360 Engine** em etapas pequenas. Foi reconstruído a partir da conversa completa colada pelo usuário em 02/12/2026, preservada em [`fontes/roadmap-original.txt`](fontes/roadmap-original.txt), e das decisões das conversas anteriores do projeto. O texto original é a referência quando surgir dúvida sobre o que foi dito; este arquivo organiza o trabalho para execução.

## Como ler este plano

- **Decisão:** algo explicitamente definido nas conversas.
- **Proposta do roadmap:** sequência, meta ou solução sugerida na conversa do protótipo, ainda sujeita à aprovação e aos testes de cada degrau.
- **Hipótese técnica:** ideia que só se torna decisão após um experimento registrado.
- **Critério de saída:** condição para considerar o degrau concluído. O usuário avalia o resultado antes de começar o próximo.

Não marcar um degrau como concluído apenas porque o código compila. Cada etapa precisa de demonstração, teste, registro do que funcionou e decisão de avançar ou ajustar.

## Premissas e decisões já estabelecidas

| Tema | Direção registrada | Situação no primeiro protótipo |
| --- | --- | --- |
| Experiência principal | Terceira pessoa com avatar | Implementar a partir do degrau 6 |
| Experiência secundária | Primeira pessoa | Considerar na arquitetura, fora do protótipo final inicial |
| Orientação no celular | Horizontal | Usar nos controles e na validação Flutter |
| Engine gráfica | Three.js como base inicial | Degrau 1 |
| Ambiente | Capturas fotográficas reais | Desde o primeiro ambiente |
| Pontos de observação | Main Cubemaps 360° | Degraus 2 e 3 |
| Caminhada entre pontos | Imagens direcionais de ida e volta | Degrau 5 |
| Rota | Percursos predefinidos | Desde o degrau 3 |
| Controle à esquerda | Joystick exclusivo para câmera | Degrau 4 |
| Controle à direita | Botão exclusivo para caminhada | Degrau 4 |
| Toques | Suporte a toques simultâneos | Degraus 4 e 10 |
| Pedido de giro caminhando | Cabeça do avatar reage; câmera gira após a chegada | Degrau 7 |
| Gaussian Splatting | Descartado | Não implementar |
| Micro Cubemaps na caminhada em terceira pessoa | Descartados | Usar imagens direcionais |
| Integração prevista | WebView dentro do Flutter | Teste básico cedo; consolidação no degrau 10 |
| Prioridades | Leveza, qualidade visual e desempenho | Medir em todos os degraus |

### Distinção que não podemos perder

**Main Cubemap** é o panorama 360° de um ponto onde o avatar pode parar e a câmera pode olhar livremente. **Imagem direcional** serve ao trecho de caminhada, com a câmera voltada para o percurso. O plano não pede microcubemaps laterais ao longo desses trechos. Carregamento por partes do campo de visão do Main Cubemap foi discutido na arquitetura, mas o tamanho e o esquema de divisão dependem dos testes.

## Método de trabalho para cada degrau

1. **Planejar:** detalhar o objetivo, os dados necessários e o menor experimento capaz de responder à dúvida daquele degrau.
2. **Validar a abordagem com o usuário:** apresentar opções e consequências concretas antes da implementação daquela etapa. Essa é a metodologia acordada na conversa do roadmap.
3. **Implementar pouco a pouco:** manter uma versão executável ao longo da etapa.
4. **Testar:** verificar qualidade visual, controles e desempenho em navegador móvel; incluir WebView quando previsto.
5. **Reavaliar:** comparar o resultado com o critério de saída e ajustar a captura ou técnica se necessário.
6. **Documentar:** atualizar este roadmap, [`../ARCHITECTURE.md`](../ARCHITECTURE.md) e [`../CHANGELOG.md`](../CHANGELOG.md) com decisões e resultados.
7. **Versionar:** consolidar uma versão estável no Git, se esta for a etapa de desenvolvimento em curso.
8. **Encerrar:** registrar um resumo para a conversa/etapa seguinte.

O roadmap propõe uma conversa por degrau dentro do projeto Católico360: `00 — Roadmap do protótipo`, `01 — Fundação da Engine`, até `11 — Protótipo final`. Os arquivos do repositório são a memória permanente; uma conversa nova deve começar lendo estes documentos e o resumo da etapa anterior.

### Modelo de registro ao concluir uma etapa

```md
## Degrau NN — data e versão
- Objetivo demonstrado:
- Arquivos e recursos criados:
- Dispositivos, sistemas e navegadores testados:
- Medições: FPS, carregamento, memória, tamanho dos recursos:
- Problemas visuais e de controle:
- Hipóteses testadas e resultado:
- Decisões aprovadas:
- Pendências:
- Critério de saída atendido? Sim/Não
- Próximo degrau:
```

## Degrau 1 — Fundação da engine

**Andamento:** implementação v0.1.0 incorporada à `develop`. Ver [proposta aprovada](degrau-01-proposta.md) e [registro dos resultados](degrau-01-resultado.md). O critério de saída ainda não foi declarado atendido; o usuário autorizou iniciar o Degrau 2 com as pendências móveis abertas.

**Objetivo:** criar a base da engine de tours virtuais, isolada do restante do aplicativo Católico360. Nome de trabalho do projeto: **Católico360 Engine**. A conversa propôs começar em **v0.1.0**.

**Implementação planejada**

1. Definir a estrutura inicial do projeto web e a organização dos módulos. Evitar acoplar a engine às telas de Bíblia, liturgia e demais pilares do app.
2. Configurar Three.js, `Scene`, `Camera` e `Renderer`.
3. Renderizar uma cena mínima em tela cheia e adaptar tamanho da renderização à tela.
4. Preparar um mecanismo simples para observar FPS e desempenho desde o começo.
5. Estabelecer como serão carregados e liberados recursos gráficos, mesmo antes de existirem várias imagens.
6. Rodar um primeiro teste no navegador móvel e um teste básico em WebView. O teste completo de Flutter permanece no degrau 10.

**Entregável:** projeto web executável, organizado e com cena básica funcional; registro de como iniciar e testar.

**Testes:** abrir sem erros em desktop e celular; redimensionar; conferir que a cena renderiza e que há observação de desempenho. Verificar o teste básico em WebView quando houver contêiner disponível.

**Critério de saída do roadmap:** base limpa, leve, organizada e funcional nos ambientes em que a engine será usada.

**Não incluir agora:** panorama, avatar, caminhada ou construção do aplicativo Flutter completo.

## Degrau 2 — Primeiro ambiente 360° em P0

**Andamento:** concluído para o protótipo atual v0.2.0, usando a imagem sintética do Degrau 1 e FOV padrão de 90° em celular no retrato e 75° em paisagem ou desktop, conforme orientação do usuário. Ver [registro dos resultados](degrau-02-resultado.md). A origem sintética da imagem e a ausência de validação em aparelho físico estão registradas como limites do resultado.

**Objetivo:** validar a representação fotográfica em um único ponto de observação.

**Implementação planejada**

1. Preparar uma captura real 360° para o ponto **P0** e seu Main Cubemap.
2. Carregar esse cubemap na cena e configurar o posicionamento inicial da câmera.
3. Implementar rotação horizontal e vertical por mouse e toque.
4. Ajustar campo de visão (FOV), sensibilidade e limites de rotação conforme a experiência real.
5. Comparar resolução, compressão, tamanho transferido, nitidez e fluidez.
6. Testar como os blocos/níveis de qualidade do cubemap podem ser carregados sob demanda pelo campo de visão, sem escolher antecipadamente uma divisão definitiva.
7. Registrar orientação do panorama e horizonte para facilitar a conexão futura com P1.

**Entregável:** P0 navegável em 360°, ainda sem avatar nem caminhada.

**Testes:** olhar em todas as direções, inclusive para cima e para baixo; procurar costuras, borrões, inversões e travamentos; medir carregamento e fluidez no celular.

**Critério de saída do roadmap:** olhar em todas as direções com excelente qualidade visual, fluidez e baixo consumo de recursos.

**Questões para registrar:** resolução e formato vencedores, FOV escolhido, estratégia provisória de carregamento por campo de visão.

## Degrau 3 — Conexão espacial entre P0 e P1

**Andamento:** implementação v0.3.0 em validação com o novo P1 sintético. Ver [registro dos resultados](degrau-03-resultado.md). A troca direta foi testada no navegador integrado; o degrau aguarda avaliação do usuário.

**Objetivo:** provar a estrutura dos pontos e conexões antes de tentar uma caminhada realista.

**Implementação planejada**

1. Preparar um segundo Main Cubemap em **P1**.
2. Representar cada ponto por dados: identificador, panorama, orientação, posição relativa e ligações possíveis.
3. Representar as conexões P0 → P1 e P1 → P0, incluindo direção de saída e de chegada.
4. Implementar inicialmente uma troca direta entre pontos, assumidamente provisória.
5. Garantir que a direção em que a câmera termina um ponto faça sentido ao entrar no próximo.
6. Conferir a distância e a orientação das capturas para detectar problemas de registro espacial.

**Entregável:** navegação de ida e volta entre P0 e P1, mesmo sem efeito de caminhada.

**Testes:** transitar repetidamente em ambos os sentidos; verificar se frente, trás e lados mantêm coerência; detectar panoramas com eixo, altura ou horizonte diferentes.

**Critério de saída do roadmap:** estrutura de navegação espacial confiável, independentemente da animação de caminhada.

**Não concluir equivocadamente:** a troca direta é um instrumento de teste; ela será substituída no degrau 5.

## Degrau 4 — Controles virtuais no celular horizontal

**Andamento:** implementação v0.4.0 em validação. Joystick esquerdo, botão direito, seleção da rota por rumo e aviso em retrato foram testados no navegador integrado em viewports simuladas. Ver [registro dos resultados](degrau-04-resultado.md). O teste de multitouch e ergonomia em celular físico continua pendente.

**Objetivo:** validar os comandos principais antes de somar a transição fotográfica e o avatar.

**Implementação planejada**

1. Exibir o tour em orientação horizontal no celular.
2. Implementar **joystick à esquerda exclusivamente para controlar a câmera**.
3. Implementar **botão à direita exclusivamente para caminhar**.
4. Aceitar dois toques simultâneos, um em cada controle.
5. Ao caminhar, selecionar o percurso disponível na direção em que o usuário olha; não oferecer deslocamento irrestrito.
6. Indicar de forma compreensível quando há um caminho possível e quando não há.
7. Testar tamanho, posição, sensibilidade e resposta dos controles em telas e mãos diferentes.

**Entregável:** joystick e botão operando P0 ↔ P1 com entrada por multitouch.

**Testes:** girar e caminhar ao mesmo tempo; tocar fora dos controles; soltar um dedo antes do outro; solicitar caminhada quando não existe ligação na direção vista; verificar atraso e toques perdidos.

**Critério de saída do roadmap:** controles naturais, intuitivos e responsivos no celular.

**Nota de continuidade:** a regra especial para pedido de rotação **durante a caminhada animada** será implementada no degrau 7. Neste degrau, testar os controles em sua forma básica.

## Degrau 5 — Caminhada contínua entre P0 e P1

**Andamento:** preparação iniciada com as novas imagens fornecidas pelo usuário: P0 na entrada e P1 antes da mesa do altar. Os cubemaps foram substituídos e alinhados em 0°. Por solicitação do usuário, a caminhada e a geração das imagens direcionais ficam para a próxima etapa; a troca continua direta. Ver [registro da preparação](degrau-05-preparacao.md).

**Objetivo:** resolver o problema visual central da engine: substituir a troca direta por sensação de caminhada. A conversa identificou este como o degrau mais crítico.

**Material necessário:** Main Cubemaps em P0/P1 e **imagens direcionais nos dois sentidos**. As fotos devem cobrir a direção de deslocamento e a altura prevista da câmera em terceira pessoa. Percurso curto e controlado, inicialmente sem obstáculo cruzando a câmera.

**Implementação e experimentos planejados**

1. Definir um percurso P0 → P1 e seu retorno P1 → P0, com pontos de início e chegada claros.
2. Capturar ou selecionar fotos intermediárias voltadas para cada direção de caminhada. Não presumir que a imagem de ida resolve a volta.
3. Testar quantas imagens são necessárias e qual distância entre capturas evita saltos.
4. Testar resolução das imagens direcionais e tamanho total transferido.
5. Comparar transições e interpolações visuais. Zoom pode fazer parte da sensação de avanço, mas não deve ser tomado como solução suficiente sem teste de perspectiva e paralaxe.
6. Ajustar velocidade da caminhada e tempo de cada transição.
7. Pré-carregar o próximo recurso antes de precisar mostrá-lo, evitando espera no meio do percurso.
8. Integrar suavemente imagens direcionais e Main Cubemap de chegada.
9. Medir e observar a caminhada em aparelho móvel. Registrar problemas de geometria aparente, mudança de escala, horizonte e luminosidade.

**Entregável:** caminhada visual contínua de ida e volta, ainda sem o avatar final se isso ajudar a isolar o problema.

**Testes:** assistir ao percurso várias vezes nas duas direções; testar velocidades e distâncias; verificar se a chegada a P1 não parece teletransporte; observar se a transição parece só uma sequência de slides.

**Critério de saída do roadmap:** sensação de realmente caminhar pelo ambiente, e não de assistir a fotografias em sequência. Se o resultado não for satisfatório, ajustar captura e técnica antes de seguir.

**Parâmetros ainda abertos:** quantidade e resolução das fotos, distância entre pontos, FOV e técnica de interpolação. Devem ser determinados experimentalmente.

## Degrau 6 — Avatar em terceira pessoa

**Objetivo:** introduzir o elemento principal da experiência, preservando a caminhada validada no degrau 5.

**Implementação planejada**

1. Carregar um modelo 3D leve.
2. Preparar animações **Idle** (parado) e **Walk** (caminhando), com transição adequada entre estados.
3. Posicionar o avatar em relação à câmera e ao percurso.
4. Ajustar escala, altura, perspectiva e posição aparente dos pés no piso.
5. Sincronizar velocidade de deslocamento, animação das pernas e imagens direcionais.
6. Testar câmera acompanhando o avatar durante o trecho, que foi a preferência expressa. Se houver problema, comparar alternativa de câmera mais estável com transição coordenada na chegada.
7. Avaliar sombra e iluminação como refinamento visual. A conversa anterior aceitou começar sem sombra se ela pesar ou atrasar a prova da experiência.
8. Capturar panoramas na altura planejada para a câmera em terceira pessoa e medir os limites de deslocamento em relação ao centro da fotografia.

**Entregável:** avatar animado caminhando de P0 a P1 e retornando, com a cena fotográfica acompanhando de modo coerente.

**Testes:** observar pés deslizando, avatar flutuando, variação incoerente de tamanho, atravessamento do piso, diferença de iluminação e descompasso entre movimento do avatar e fundo.

**Critério de saída do roadmap:** o avatar parece pertencer ao ambiente, em vez de estar apenas sobreposto à fotografia.

**Limite técnico a validar:** uma foto panorâmica não recompõe sozinha a perspectiva correta quando a câmera se desloca fora do ponto de captura. Testar distância tolerável e onde serão necessárias mais imagens ou ajustes de transição.

## Degrau 7 — Câmera e avatar durante pedido de giro

**Objetivo:** fazer a limitação de olhar somente para frente durante a caminhada parecer um comportamento natural da experiência.

**Sequência definida na conversa**

1. O avatar começa a caminhar por um trecho permitido.
2. Se o usuário mover o joystick esquerdo, o **avatar vira levemente a cabeça** para a direção solicitada.
3. O corpo permanece voltado para o percurso.
4. A câmera continua acompanhando a caminhada e não mostra uma lateral para a qual não há captura adequada.
5. O comando de rotação fica pendente.
6. Ao chegar ao próximo Main Cubemap, o avatar para.
7. A câmera gira suavemente para a direção solicitada e, então, a observação 360° fica disponível.

**Implementação adicional a decidir no teste:** tratamento de vários pedidos de giro no mesmo trecho, cancelamento de pedido, limites verticais, velocidade do giro e comportamento quando a caminhada é interrompida. A conversa não fechou essas regras.

**Entregável:** fluxo completo de comando, confirmação pela cabeça, espera, chegada e giro.

**Testes:** pedir giro logo no início e perto do fim; repetir comando; verificar que cabeça, corpo e câmera não entram em estados contraditórios; confirmar que o usuário percebe que seu gesto foi recebido.

**Critério de saída do roadmap:** a limitação técnica das imagens direcionais não parece defeito nem comando ignorado.

## Degrau 8 — Expandir o ambiente para cinco pontos

**Objetivo:** provar que a engine funciona como sistema de tour, sem programar cada ligação individualmente.

**Implementação planejada**

1. Ampliar a cena de dois para **cinco pontos principais**.
2. Incluir mudanças de direção e tipos diferentes de conexão.
3. Armazenar pontos, ligações, fotos de ida/volta, orientação e duração em dados da cena.
4. Permitir percursos consecutivos e retornos.
5. Resolver escolha de direção quando há mais de uma ligação disponível.
6. Carregar dinamicamente recursos próximos e descarregar texturas/imagens que deixaram de ser necessárias.
7. Observar se há trechos que exigem captura ou ajuste específico e registrar a causa.

**Entregável:** percurso navegável com cinco pontos, caminhadas entre eles e pelo menos uma mudança de direção.

**Testes:** seguir rotas diferentes, voltar, repetir por vários minutos e observar memória e qualidade de cada ligação.

**Critério de saída do roadmap:** funcionamento independente da quantidade de pontos, sem codificação individual de cada percurso.

## Degrau 9 — Otimização e desempenho

**Objetivo:** aprofundar o trabalho de performance monitorado desde o degrau 1.

| Indicador | Objetivo inicial proposto na conversa |
| --- | --- |
| FPS | Idealmente 60; mínimo desejável de 30 estáveis |
| Carregamento inicial | Menor tempo possível; definir meta numérica após medição |
| Memória | Controlada e estável ao navegar por vários minutos |
| Texturas | Compressão otimizada com qualidade suficiente |
| Imagens direcionais | Carregadas sob demanda |
| Main Cubemaps | Pré-carregamento estratégico |
| Avatar | Modelo 3D de baixo custo gráfico |
| Rede | Funcionamento satisfatório em conexão móvel |
| Aquecimento | Mínimo possível |

**Implementação e medição planejadas**

1. Escolher celulares intermediários de referência e registrar navegador, sistema e condições de rede.
2. Medir FPS em observação 360°, caminhada, troca de ponto e sessão prolongada.
3. Medir dados transferidos, tempo até primeira imagem útil, tempo de refinamento do cubemap e latência ao entrar no próximo ponto.
4. Verificar crescimento de memória ao repetir rotas e corrigir descarte de geometrias, texturas, imagens e listeners.
5. Comparar formatos, compressão e níveis de detalhe das imagens.
6. Ajustar pré-carregamento e cache para evitar tanto esperas quanto consumo excessivo.
7. Revisar custo do avatar, animações, resolução interna de renderização e trabalho por frame.

**Entregável:** registro de medidas antes/depois e versão otimizada do tour de cinco pontos.

**Critério de saída do roadmap:** navegar durante vários minutos em celulares intermediários sem travamento, crescimento contínuo de memória ou perda significativa de desempenho.

**Nota:** 60 e 30 FPS são metas iniciais propostas, não resultados já atingidos.

## Degrau 10 — Integração com Flutter

**Objetivo:** consolidar a experiência dentro de um aplicativo Flutter mínimo, mantendo paridade com o navegador.

**Implementação e testes planejados**

1. Criar um app Flutter mínimo apenas para hospedar e testar a engine web.
2. Abrir a experiência em WebView no **Android** e no **iOS**.
3. Verificar comunicação **Flutter ↔ JavaScript** para entrada, saída e eventos necessários.
4. Fixar/testar orientação horizontal.
5. Confirmar joystick e botão com **toques simultâneos** nos dois sistemas.
6. Testar ciclo de vida: abrir, voltar, colocar em segundo plano, retomar e encerrar.
7. Medir memória, FPS e carregamento; comparar com a mesma página no navegador móvel.
8. Registrar diferenças entre Android, iOS e navegador e resolver as que afetarem funcionalidades essenciais.

**Entregável:** o mesmo tour de cinco pontos funcionando no navegador e no app Flutter mínimo.

**Critério de saída do roadmap:** mesmas funcionalidades essenciais e experiência de navegação equivalente nos dois ambientes.

## Degrau 11 — Protótipo final e revisão completa

**Objetivo:** demonstrar uma visita virtual pequena, completa e confiável. Confirmar cada item abaixo em dispositivo real e registrar evidência.

### Checklist original do protótipo

- [ ] Ambiente fotográfico real.
- [ ] Cinco pontos principais de captura 360°.
- [ ] Caminhada contínua entre os pontos.
- [ ] Imagens direcionais de ida e volta.
- [ ] Avatar animado em terceira pessoa.
- [ ] Câmera livre nos pontos principais.
- [ ] Joystick e botão de caminhada.
- [ ] Movimento inteligente da cabeça do avatar.
- [ ] Rotação pendente da câmera.
- [ ] Carregamento dinâmico de recursos.
- [ ] Funcionamento em navegador.
- [ ] Funcionamento dentro do Flutter.
- [ ] Performance satisfatória em celulares.

**Revisão final:** percorrer todas as rotas de ida e volta; repetir a experiência durante vários minutos; conferir orientação, toque simultâneo, qualidade das transições, memória e comportamento de retomada no app. Registrar problemas aceitos e problemas que impedem considerar o protótipo pronto.

## Fora do primeiro protótipo

Primeira pessoa, personalização de avatares, roupas, recompensas, gamificação, multiplayer e monetização ficam fora do primeiro protótipo. A arquitetura deve evitar bloqueá-los desnecessariamente. Os cinco pilares de conteúdo do aplicativo continuam na visão do produto, mas este roadmap desenvolve a engine do tour.

## Questões que o roadmap deixou deliberadamente abertas

- Distância ideal entre capturas e quantidade de fotos direcionais.
- Resolução, compressão, FOV e granularidade do cubemap.
- Técnica exata que dará sensação de caminhada e paralaxe.
- Comportamento exato ao interromper a caminhada entre pontos.
- Política de pedidos de giro repetidos enquanto o avatar caminha.
- Como representar degraus/piso para alinhar o avatar com a fotografia.
- Estratégia final de cache e pré-carregamento.
- Valores concretos de carregamento e memória aceitáveis no aparelho de referência.

Essas decisões devem nascer dos experimentos dos degraus correspondentes. Não tratar as sugestões técnicas deste arquivo como resultados já demonstrados.

## Ponto de partida efetivo

A conversa propôs iniciar em **Degrau 1 — Fundação da Engine**, versão inicial **v0.1.0**, somente com a base web e Three.js. O primeiro grande marco tecnológico será caminhar de P0 a P1 com avatar de maneira natural, fluida, realista e leve. A expansão para cinco pontos e a integração Flutter vêm depois de validar essa experiência central.
