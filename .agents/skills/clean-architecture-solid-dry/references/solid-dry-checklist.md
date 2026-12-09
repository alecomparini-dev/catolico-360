# Checklist Prático — SOLID, DRY & Code Smells (Católico 360)

Use este checklist ao escrever ou revisar qualquer PR/alteração.

## S — Single Responsibility Principle (SRP)
- [ ] Cada classe/módulo tem **um único motivo para mudar**?
- [ ] A função/método faz apenas uma coisa clara e tem tamanho enxuto (idealmente < 40 linhas)?
- [ ] O arquivo tem tamanho controlado (alerta > 250–300 linhas)?
- [ ] Lógica de renderização Three.js está separada de matemática/regra de negócio e separada de manipulação DOM?

## O — Open/Closed Principle (OCP)
- [ ] Para adicionar um novo modelo de avatar, novo modo de interação ou novo tipo de obstáculo, consigo **estender** (nova classe/estratégia) em vez de editar `switch/if-else` espalhados?

## L — Liskov Substitution Principle (LSP)
- [ ] Qualquer implementação de um `Port` (ex: `LocalStorageSceneRepository` vs `PredefinedSceneRepository`, ou um Mock em teste) pode substituir outra sem quebrar o chamador?

## I — Interface Segregation Principle (ISP)
- [ ] As interfaces em `src/application/ports/` são pequenas e coesas?
- [ ] Nenhum adaptador precisa implementar métodos vazios ou lançar `NotImplementedError`?

## D — Dependency Inversion Principle (DIP)
- [ ] Use Cases e Domain recebem dependências via **construtor** tipadas por **interface**?
- [ ] Existe algum `new ConcreteAdapter()` escondido fora de `src/main/`? (Se sim, mover para `src/main/container.ts`.)

## DRY — Don't Repeat Yourself
- [ ] Há fórmulas 2D/3D, projeções de raio, normalizações de ângulo ou cálculos de colisão repetidos? -> Extrair para `src/shared/math/` ou `src/domain/services/`.
- [ ] Há código repetido de criação de sliders, listeners DOM ou botões de modo? -> Criar componente/helper reutilizável em `src/presentation/views/`.
- [ ] Constantes mágicas (`500`, `-150`, `0.08`, `1e-4`) estão centralizadas em `src/main/config/` ou no Value Object/Domain Service correspondente?

## Anti-Patterns Proibidos no Católico 360
- **Vazamento de Three.js:** Passar `THREE.Vector3`, `THREE.Mesh` ou `THREE.Scene` como parâmetro de método em `domain/` ou `application/`. Use `Vector3D` / `Vector2D` de `domain/value-objects/`.
- **Estado Global Mutável:** Variáveis globais soltas no módulo (`let avatarRoot`, `let floorMesh`, `let currentMode`) fora de uma classe/store encapsulada.
- **Controller Gordo:** Event listener de botão/slider fazendo cálculo geométrico ou chamando Three.js diretamente.
- **God Utils:** Jogar regras de negócio dentro de `src/shared/utils/`. Se conhece conceitos do app (avatar, chão, espelho, oclusor), pertence a `src/domain/`.
