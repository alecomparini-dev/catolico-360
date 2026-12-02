# Católico 360

Projeto de aplicativo católico com foco principal em tours virtuais 360° de igrejas, santuários e lugares sagrados. O aplicativo também reúne conteúdo para conhecer, defender e viver a fé, além de recursos para descoberta e formação.

## Documentação

- [Visão do produto](docs/visao-do-produto.md)
- [Tour virtual 360°](docs/tour-virtual-360.md)
- [Plano detalhado do protótipo: 11 degraus](docs/plano-do-prototipo.md)
- [Proposta técnica do Degrau 1](docs/degrau-01-proposta.md)
- [Resultados parciais do Degrau 1](docs/degrau-01-resultado.md)
- [Resultados parciais do Degrau 2: P0 em 360°](docs/degrau-02-resultado.md)
- [Resultados parciais do Degrau 3: ligação P0 ↔ P1](docs/degrau-03-resultado.md)
- [Acompanhamento dos degraus](ROADMAP.md)
- [Decisões arquiteturais](ARCHITECTURE.md)
- [Histórico de evoluções](CHANGELOG.md)
- [Texto original da conversa sobre o roadmap](docs/fontes/roadmap-original.txt)

Estes documentos consolidam as decisões expressas nas conversas do projeto no ChatGPT em 2 de dezembro de 2026. O roadmap detalhado foi revisado a partir do texto completo fornecido pelo usuário. Pontos que ainda exigem validação estão identificados como propostas, hipóteses ou questões abertas.

## Executar a engine (Degrau 3)

Requer Node.js e npm. Na pasta `engine/`:

Node.js executa o Vite durante o desenvolvimento; no navegador e na futura WebView, a engine usa apenas os arquivos web gerados.

```sh
npm ci
npm run dev
```

Abra o endereço local mostrado pelo Vite. Para verificar os tipos e gerar os arquivos estáticos, execute `npm run build`; a saída fica em `engine/dist/`. Para abrir a versão gerada, use `npm run preview`.

Para acessar o servidor de desenvolvimento pelo celular na mesma rede, execute `npm run dev -- --host 0.0.0.0` e abra no aparelho o endereço de rede mostrado pelo Vite. A página mostra **P0 e P1 navegáveis em 360°** com [panoramas sintéticos](engine/assets/panoramas/README.md). Use **Ir para P1/P0** para testar a troca direta nos dois sentidos; o rumo 0° aponta para o altar e 180° para a porta da nave. Arraste com mouse ou toque para olhar, use a roda do mouse para ajustar o FOV e abra **Ajustes do teste** para mudar FOV, sensibilidade e modo de carregamento. Em um celular, o FOV padrão é 90° em retrato e 75° em paisagem; na web, redimensione a janela para dimensões de telefone para simular essa troca. O padrão acompanha a orientação enquanto o FOV seguir automático; um ajuste manual fica preservado até **Restaurar vista do ponto**. A troca direta ainda não representa caminhada; veja os [limites do Degrau 3](docs/degrau-03-resultado.md).

Para regenerar as faces WebP a partir dos PNGs originais, instale Pillow no ambiente de desenvolvimento e execute `python3 tools/build_cubemap.py p0 p1` em `engine/`. As faces geradas já estão no projeto, então Pillow não é necessário para executar a engine.
