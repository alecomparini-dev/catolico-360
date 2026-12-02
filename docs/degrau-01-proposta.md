# Degrau 1 — Proposta para a fundação da engine

**Estado em 02/12/2026:** a opção A foi aprovada pelo usuário e a base foi incorporada à `develop`. Os resultados dos testes e as pendências estão em [degrau-01-resultado.md](degrau-01-resultado.md).

O objetivo deste degrau é entregar a **Católico360 Engine v0.1.0** como projeto web independente, com uma cena Three.js simples em tela cheia, observação de FPS e ciclo de vida explícito. Panorama, avatar, caminhada e aplicativo Flutter ficam para os degraus previstos no [plano do protótipo](plano-do-prototipo.md).

## Escolha de tecnologia

| Opção | Consequência |
| --- | --- |
| **A — Recomendada: TypeScript + Vite + Three.js, sem framework de interface** | Tipos ajudam a definir módulos e dados do tour; o Vite gera arquivos estáticos para o navegador e para um futuro contêiner WebView. Acrescenta uma etapa de instalação e compilação. |
| **B — JavaScript com módulos nativos + Three.js** | Começa com menos ferramentas, mas exige resolver a distribuição da dependência e dos recursos para a WebView e oferece menos verificação dos contratos entre módulos. |

Usar **`WebGLRenderer`** é a proposta inicial para testar o caminho gráfico que será usado no celular. A compatibilidade real deve ser conferida nos aparelhos escolhidos; indisponibilidade de WebGL deve produzir uma mensagem compreensível na página. Não há necessidade de React, Flutter ou biblioteca de interface neste degrau.

## Organização proposta

```text
catolico-360/
├── docs/                         # decisões e resultados dos degraus
└── engine/                       # projeto web independente
    ├── index.html
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    └── src/
        ├── main.ts                # inicia e encerra a experiência
        ├── Engine.ts              # Scene, Camera, Renderer e ciclo de vida
        ├── createFoundationScene.ts
        ├── ResourceScope.ts       # registra e libera recursos gráficos
        ├── FpsMeter.ts            # amostragem simples de FPS
        └── style.css              # canvas em tela cheia e indicador
```

O `Engine` será responsável por iniciar/parar o loop, adaptar câmera e renderer ao tamanho do contêiner e encerrar listeners e recursos ao desmontar. O `ResourceScope` guardará geometrias, materiais e texturas que a cena criar, com liberação explícita por `dispose()`. Essa regra será usada também para os panoramas futuros. A cena temporária terá apenas geometria leve e movimento suficiente para confirmar que o loop e o ajuste de tela funcionam.

O indicador mostrará FPS medido durante uma janela curta, resolução de renderização e contagens básicas do renderer. Esses números serão instrumentos de observação, não uma promessa de desempenho. Proponho limitar inicialmente a densidade de pixels a **2×** para evitar que telas muito densas multipliquem excessivamente o trabalho da GPU; o valor poderá ser ajustado após medições em celular.

O build terá caminhos relativos para facilitar o teste dos arquivos estáticos em um contêiner. O modo exato de hospedagem dentro da WebView será decidido no teste, pois o comportamento de arquivos locais varia entre plataformas.

## Sequência de implementação aprovada

1. Criar o projeto web em `engine/` e fixar as versões das dependências no lockfile.
2. Montar `Scene`, `Camera` e `Renderer`, com canvas em tela cheia, ajuste de tamanho e mensagem para falha de WebGL.
3. Acrescentar indicador de FPS e propriedade explícita dos recursos gráficos.
4. Verificar tipos e build; abrir a cena no navegador desktop e em celular, registrar dispositivo, navegador, resolução, FPS observado e erros.
5. Fazer o teste básico em WebView se houver um contêiner disponível. Se não houver, registrar a limitação sem considerar esse ambiente validado.
6. Atualizar `README.md`, `ARCHITECTURE.md`, `CHANGELOG.md`, `ROADMAP.md` e o registro do degrau com os resultados efetivamente obtidos; consolidar a versão estável no Git.

Para planejar os testes, o ambiente de trabalho já detectou **Chrome no macOS** e um **iPhone físico conectado sem fio**. Isso confirma opções de teste, mas ainda não valida a renderização, o navegador do iPhone nem uma WebView. O simulador iOS não pôde ser consultado neste ambiente.

## Critério para concluir o degrau

A cena precisa abrir sem erro, ocupar a tela, reagir ao redimensionamento, exibir uma medição de FPS e liberar seus recursos ao encerrar. A verificação em navegador móvel é necessária. A verificação em WebView será registrada quando existir um contêiner adequado. Não atribuir números de FPS, compatibilidade ou ausência de vazamentos sem medi-los.

## Referências técnicas

- [Guia do Vite](https://vite.dev/guide/) e [suporte a TypeScript](https://vite.dev/guide/features)
- [Documentação do WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer)
- [Guia de liberação de recursos do Three.js](https://threejs.org/manual/pages/cleanup.html)
