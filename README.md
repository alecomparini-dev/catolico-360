# Católico 360

Projeto de aplicativo católico com foco principal em tours virtuais 360° de igrejas, santuários e lugares sagrados. O aplicativo também reúne conteúdo para conhecer, defender e viver a fé, além de recursos para descoberta e formação.

## Documentação

- [Visão do produto](docs/visao-do-produto.md)
- [Tour virtual 360°](docs/tour-virtual-360.md)
- [Plano detalhado do protótipo: 11 degraus](docs/plano-do-prototipo.md)
- [Proposta técnica do Degrau 1](docs/degrau-01-proposta.md)
- [Resultados parciais do Degrau 1](docs/degrau-01-resultado.md)
- [Acompanhamento dos degraus](ROADMAP.md)
- [Decisões arquiteturais](ARCHITECTURE.md)
- [Histórico de evoluções](CHANGELOG.md)
- [Texto original da conversa sobre o roadmap](docs/fontes/roadmap-original.txt)

Estes documentos consolidam as decisões expressas nas conversas do projeto no ChatGPT em 2 de dezembro de 2026. O roadmap detalhado foi revisado a partir do texto completo fornecido pelo usuário. Pontos que ainda exigem validação estão identificados como propostas, hipóteses ou questões abertas.

## Executar a engine (Degrau 1)

Requer Node.js e npm. Na pasta `engine/`:

Node.js executa o Vite durante o desenvolvimento; no navegador e na futura WebView, a engine usa apenas os arquivos web gerados.

```sh
npm ci
npm run dev
```

Abra o endereço local mostrado pelo Vite. Para verificar os tipos e gerar os arquivos estáticos, execute `npm run build`; a saída fica em `engine/dist/`. Para abrir a versão gerada, use `npm run preview`.

Para acessar o servidor de desenvolvimento pelo celular na mesma rede, execute `npm run dev -- --host 0.0.0.0` e abra no aparelho o endereço de rede mostrado pelo Vite. O Degrau 1 mostra uma cena geométrica simples. O panorama sintético em [`engine/assets/panoramas/`](engine/assets/panoramas/README.md) está reservado para o próximo degrau.
