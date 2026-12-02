# Degrau 3 — Conexão espacial entre P0 e P1

**Data:** 02/12/2026  
**Versão:** v0.3.0  
**Estado:** implementado e testado no navegador integrado; aguardando avaliação do usuário para encerrar o degrau.

## Implementação

1. O panorama sintético P1 foi convertido em seis faces WebP de prévia e seis completas, seguindo o mesmo pipeline de P0.
2. `Tour.ts` registra P0 e P1 com identificador, panorama, orientação, posição relativa esquemática e ligações dirigidas. O rumo global 0° aponta para o altar e 180° para a porta da nave. P1 gira 180° para alinhar o seu panorama com esse referencial.
3. A ligação P0 → P1 registra saída e chegada em 0°; P1 → P0 registra saída e chegada em 180°. O botão **Ir para P1/P0** faz a troca direta de teste. A câmera chega com inclinação 0° e o rumo registrado; FOV e sensibilidade permanecem como estavam.
4. A prévia completa do destino é carregada antes de substituir a cena. Se falhar, a cena anterior permanece. Depois da troca, os recursos gráficos do ponto anterior são liberados.
5. O painel de ajustes continua disponível. **Restaurar vista do ponto** aponta para o altar em P0 e para a nave em P1, além de restaurar o FOV padrão do dispositivo.

## Evidência dos testes

- `npm run build` passou com verificação de tipos e geração dos arquivos estáticos.
- No navegador integrado, P0 abriu voltado para o altar. A ida exibiu P1 com o crucifixo à frente no rumo 0°. A volta exibiu P0 com a porta ao fundo no rumo 180°.
- Em viewport simulada de 844 × 390 px, P1 e os controles permaneceram visíveis. O indicador mostrou 844 × 390 px e cerca de 60 FPS nesse navegador e computador; esse número não representa desempenho de celular real.
- O indicador de recursos voltou a mostrar uma geometria e seis texturas após as trocas observadas, coerente com a liberação do panorama anterior.
- O comando de viagem foi ativado por teclado no navegador integrado. O teste de toque em aparelho físico ainda está pendente.

## Limites e decisões pendentes

- P0 e P1 são imagens sintéticas. A distância real, a altura de captura e o registro geométrico dos objetos não foram medidos. A posição `z = -1` de P1 é apenas uma unidade esquemática.
- A transição é uma troca direta planejada para este degrau. Caminhada visual pertence ao degrau 5; avatar pertence ao degrau 6.
- A rota atual atravessa a mesa do altar. O usuário propôs uma futura etapa de desvio de obstáculos para o avatar, mencionando o número 8. O roadmap atual usa o degrau 8 para expansão a cinco pontos; a sequência será revista quando essa nova etapa for definida.
- Testes de toque em celular real e WebView continuam pendentes. Não há aprovação do usuário para avançar ao degrau 4 registrada aqui.
