# AGENTS.md — Católico 360

Este arquivo define as **regras arquiteturais obrigatórias** para qualquer agente de IA ou desenvolvedor trabalhando neste repositório.

## 1. Skills Obrigatórias

Antes de executar qualquer alteração no código, o agente **DEVE** ler e seguir as skills do workspace:

1. **Arquitetura e Qualidade de Código (OBRIGATÓRIA em toda feature, bugfix ou refatoração):**
   - Skill: `.agents/skills/clean-architecture-solid-dry/SKILL.md`
   - Referências:
     - `.agents/skills/clean-architecture-solid-dry/references/architecture-guide.md`
     - `.agents/skills/clean-architecture-solid-dry/references/solid-dry-checklist.md`
2. **Git e Versionamento de Branches (OBRIGATÓRIA ANTES de qualquer alteração):**
   - Skill: `.agents/skills/git-safety-and-workflow/SKILL.md`
   - **SEMPRE** que for iniciar uma `feature`, `fix`, correção, atualização, refatoração ou qualquer coisa nova, o agente **DEVE criar uma nova branch versionada** seguindo estritamente o padrão da skill `git-safety-and-workflow` (`feature/vX.Y.Z/short-description-in-english`) antes de aplicar ou commitar alterações.
   - **PROIBIDO** trabalhar ou commitar diretamente em `main`, `master` ou `develop`. Integração apenas via Pull Request (PR).

## 2. Regras Inegociáveis de Clean Architecture, SOLID e DRY

Toda nova funcionalidade ou modificação de código no **Católico 360** DEVE obedecer estritamente a:

### Regra de Dependência (Camadas)
```text
src/main ──▶ (Composition Root: único ponto de DI que conhece todas as camadas)
src/presentation ──▶ src/application ──▶ src/domain ──▶ src/shared
src/infrastructure ──▶ src/application ──▶ src/domain ──▶ src/shared
```

- **`src/domain/`**: 100% TypeScript puro. **PROIBIDO** importar `three`, DOM (`window`/`document`), Express, `application`, `infrastructure`, `presentation` ou `main`.
- **`src/application/`**: Orquestração de casos de uso (`use-cases/`), contratos (`ports/`) e `dtos/`. **PROIBIDO** importar `three`, DOM, `infrastructure`, `presentation` ou `main`.
- **`src/infrastructure/`**: Implementações concretas de `ports/` e `repositories/`. **Todo código Three.js fica isolado exclusivamente em `src/infrastructure/three/`**.
- **`src/presentation/`**: Views DOM, Controllers, Presenters, ViewModels e CSS. Controllers **não** contêm regra de negócio nem acessam Three.js diretamente — apenas invocam Use Cases.
- **`src/main/`**: Composition Root (`container.ts`, `bootstrap.ts`, `config/`). Única camada autorizada a instanciar adaptadores concretos e injetá-los via construtor.
- **`src/shared/`**: Utilitários puros e agnósticos (matemática, tipos utilitários como `Result<T, E>`). Sem regras de negócio e sem dependências externas.

### SOLID e DRY
- **SRP:** 1 arquivo/classe = 1 responsabilidade clara (1 Use Case por ação). Evite arquivos monolíticos.
- **OCP:** Prefira extensibilidade via interfaces/estratégias em vez de `if/else` ou `switch` crescentes.
- **LSP:** Implementações de `ports/` e `repositories/` devem ser 100% substituíveis.
- **ISP:** Contratos pequenos e específicos por capacidade.
- **DIP:** Dependências sempre injetadas via construtor usando interfaces.
- **DRY:** Nunca duplique cálculos geométricos, validações, constantes ou lógica de UI; extraia para `shared/`, `domain/services/` ou componentes de `presentation/views/`.

### Regra sobre Código Legado (`index.html` e `floor-pathfinder.js`)
- **É PROIBIDO** adicionar novas funcionalidades dentro do script monolítico de `index.html` ou em `floor-pathfinder.js`.
- Qualquer nova feature deve nascer diretamente em `src/` seguindo Clean Architecture.
- Ao precisar alterar lógica existente do legado, migre o módulo correspondente para `src/` (estratégia *Strangler Fig*) acompanhado de testes em `tests/`.

## 3. Checklist Obrigatório Antes de Finalizar Qualquer Tarefa

1. Uma nova branch versionada foi criada seguindo a skill `git-safety-and-workflow` (sem trabalhar/commitar em `main`, `master` ou `develop`)?
2. Todos os imports respeitam a Regra de Dependência?
3. `src/domain/` e `src/application/` estão 100% livres de `three` e DOM?
4. Nenhuma lógica foi duplicada (DRY) e cada arquivo tem responsabilidade única (SRP)?
5. Novos Use Cases e regras de domínio possuem testes unitários em `tests/unit/`?
6. `npm run typecheck` (`tsc --noEmit`) e `npm test` passam sem erros?
