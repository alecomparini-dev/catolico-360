---
name: clean-architecture-solid-dry
description: >-
  Enforces Clean Architecture, SOLID, and DRY principles for the Católico 360
  TypeScript + Three.js project. Activate before creating any new feature,
  refactoring legacy code, fixing bugs, or reviewing architecture/code changes.
---

# Clean Architecture, SOLID & DRY — Católico 360

Use esta skill **obrigatoriamente** antes de criar qualquer funcionalidade nova, refatorar código legado (`index.html`, `floor-pathfinder.js`) ou alterar qualquer módulo em `src/`.

## 1. Regra de Dependência (Inviolável)

As dependências apontam **sempre para dentro** (nunca para fora):

```text
main (Composition Root)
  ├── presentation ──▶ application ──▶ domain ──▶ shared
  └── infrastructure ─▶ application ──▶ domain ──▶ shared
```

| Camada | Pode importar de | PROIBIDO importar de |
| :--- | :--- | :--- |
| `src/shared` | Apenas TypeScript puro | `domain`, `application`, `infrastructure`, `presentation`, `main`, `three`, DOM |
| `src/domain` | `domain`, `shared` | `application`, `infrastructure`, `presentation`, `main`, `three`, DOM, `window`/`document`, `express` |
| `src/application` | `application`, `domain`, `shared` | `infrastructure`, `presentation`, `main`, `three`, DOM, `window`/`document` |
| `src/infrastructure` | `infrastructure`, `application` (ports/DTOs), `domain`, `shared`, `three`, Browser APIs | `presentation`, `main` |
| `src/presentation` | `presentation`, `application` (use-cases/DTOs), `shared`, DOM | `infrastructure`, `three`, `main`, acesso direto a repositórios |
| `src/main` | Todas as camadas (apenas para DI / Composition Root) | Regras de negócio ou lógica de domínio |

> **Regra de Ouro Three.js:** Nenhum arquivo fora de `src/infrastructure/three/` pode importar `three`.

## 2. Fluxo Obrigatório para Qualquer Feature ou Alteração

Siga esta ordem de dentro para fora (Inside-Out):

1. **Domain (`src/domain/`):** Modele entidades, value objects, erros e serviços de domínio puros (sem Three.js, sem DOM).
2. **Application (`src/application/`):** Defina/reutilize `ports/` (interfaces) e `dtos/`, e implemente **1 Use Case por ação** em `use-cases/<feature>/`.
3. **Infrastructure (`src/infrastructure/`):** Implemente os adaptadores concretos (Three.js, loaders, input, repositórios) que satisfazem os `ports/`.
4. **Presentation (`src/presentation/`):** Crie/atualize `controllers/`, `presenters/`, `views/` e `styles/`. Controllers apenas traduzem eventos da UI para chamadas de Use Cases.
5. **Composition Root (`src/main/`):** Conecte as dependências em `container.ts` (injeção via construtor, nunca `new` de adapters dentro de Use Cases ou Controllers).
6. **Tests (`tests/`):** Escreva testes unitários para toda nova lógica em `domain/`, `application/` e `shared/`.

## 3. Regras Inegociáveis de SOLID e DRY

- **SRP:** Cada arquivo/classe/função tem **uma única responsabilidade**. Use Cases fazem uma ação (`GenerateFloorUseCase`, `CalculateWalkPathUseCase`). Evite arquivos "Deus" (> 300 linhas é sinal de alerta para dividir).
- **OCP:** Extensão via interfaces/estratégias (ex: novos modelos de avatar, novos tipos de obstáculo ou modos de interação) sem editar `if/else` gigantes.
- **LSP:** Toda implementação de um `Port` deve respeitar integralmente o contrato sem lançar exceções inesperadas ou quebrar invariantes.
- **ISP:** Interfaces pequenas e focadas (`IAvatarLoaderPort`, `ISceneRendererPort`, `IClockPort`) em vez de uma interface gigante `IEnginePort`.
- **DIP:** `domain` e `application` dependem apenas de abstrações (`ports/` e `repositories/`). Implementações concretas são injetadas em `src/main/container.ts`.
- **DRY:** Lógica repetida (cálculos vetoriais 2D/3D, validação de polígonos, formatação, manipulação de eventos) deve ser extraída para `shared/` (genérico puro) ou `domain/services/` (regra de negócio). **Nunca copie e cole blocos de lógica.**
- **Zero Código Novo no Legado:** Nunca adicione novas features dentro de `index.html` ou `floor-pathfinder.js`. Migre gradualmente os módulos tocados para `src/`.

## 4. Referências Detalhadas

Leia sob demanda quando precisar de exemplos concretos ou revisão profunda:

- Mapa completo de pastas, responsabilidades e exemplos do Católico 360: [architecture-guide.md](./references/architecture-guide.md)
- Checklist de revisão de código SOLID, DRY e Code Smells: [solid-dry-checklist.md](./references/solid-dry-checklist.md)

## 5. Validação Antes de Concluir

Antes de finalizar qualquer tarefa de código:

1. Verifique todos os `import` dos arquivos criados/alterados contra a tabela da **Regra de Dependência**.
2. Confirme que não há `three` nem `document`/`window` em `src/domain/` ou `src/application/`.
3. Confirme que não há código duplicado (DRY) nem classes/funções acumulando responsabilidades (SRP).
4. Execute a checagem de tipos (`npx tsc --noEmit`) e os testes unitários quando configurados.
