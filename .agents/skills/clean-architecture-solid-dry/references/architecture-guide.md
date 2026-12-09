# Guia de Arquitetura — Católico 360 (Clean Architecture)

Este documento detalha cada camada de `src/`, suas responsabilidades e como os recursos do **Católico 360** (esfera/cubemap 360°, demarcação de chão, NavMesh/pathfinding, avatar, espelho 3D, blocos oclusores, câmera e joysticks) devem ser organizados.

## Estrutura de Pastas

```text
src/
├── domain/                       # Camada 1 — Núcleo de Negócio (100% TS puro)
│   ├── entities/                 # Avatar, FloorPolygon, NavMesh, Mirror, OccluderBlock, PanoramaScene
│   ├── value-objects/            # Vector2D, Vector3D, CameraFov, WalkSpeed, ClearanceRadius, GeoDirection
│   ├── services/                 # Regras puras multi-entidade (NavMeshBuilder, AStarPathfinder, FunnelSmoother, ObstacleCollision2D)
│   ├── repositories/             # Interfaces de persistência/carregamento (ISceneConfigRepository, IPanoramaRepository)
│   ├── errors/                   # DomainError, InvalidPolygonError, UnreachableTargetError
│   └── events/                   # AvatarMovedEvent, FloorGeneratedEvent, InteractionModeChangedEvent
│
├── application/                  # Camada 2 — Casos de Uso e Contratos (Ports)
│   ├── use-cases/
│   │   ├── floor/                # AddFloorPointUseCase, GenerateFloorUseCase, ClearFloorUseCase
│   │   ├── navigation/           # BuildNavMeshUseCase, CalculateWalkPathUseCase, MoveAvatarStepUseCase
│   │   ├── avatar/               # ChangeAvatarModelUseCase, UpdateAvatarMetricsUseCase
│   │   ├── mirror/               # AddMirrorPointUseCase, GenerateMirrorUseCase
│   │   ├── occluder/             # AddOccluderBlockUseCase, UpdateOccluderBlockUseCase, RemoveOccluderBlockUseCase
│   │   └── camera/               # UpdateCameraFovUseCase, FollowAvatarCameraUseCase
│   ├── ports/                    # ISceneRendererPort, IAvatarLoaderPort, IInputPort, IClockPort, IEventBusPort
│   └── dtos/                     # Contratos de entrada/saída dos Use Cases (plain data objects)
│
├── infrastructure/               # Camada 3 — Adaptadores Externos (Three.js, Storage, Input)
│   ├── three/
│   │   ├── core/                 # SceneContext, RendererFactory, CameraAdapter, LightingSetup
│   │   ├── panorama/             # CubemapPanoramaAdapter, SpherePanoramaAdapter
│   │   ├── floor/                # FloorMeshAdapter, PendingMarkersAdapter
│   │   ├── avatar/               # GltfAvatarLoaderAdapter, AvatarAnimationAdapter
│   │   ├── mirror/               # ReflectorMirrorAdapter
│   │   ├── occluder/             # OccluderMeshAdapter
│   │   └── raycasting/           # ThreeRaycasterAdapter
│   ├── repositories/             # PredefinedSceneRepository, LocalStorageSceneRepository
│   ├── input/                    # KeyboardInputAdapter, PointerInputAdapter, VirtualJoystickAdapter
│   └── events/                   # InMemoryEventBus
│
├── presentation/                 # Camada 4 — UI / DOM / Controllers / Presenters
│   ├── controllers/              # FloorController, NavigationController, OccluderController, MirrorController
│   ├── presenters/               # StatusHudPresenter, OccluderListPresenter
│   ├── views/                    # ControlPanelView, JoystickView, HudStatusView
│   ├── state/                    # UiStateStore (apenas estado visual da UI)
│   └── styles/                   # CSS modularizado por componente
│
├── main/                         # Camada 5 — Composition Root (DI & Bootstrap)
│   ├── config/                   # sceneDefaults.ts, constants.ts
│   ├── container.ts              # Instanciação e injeção de todas as dependências
│   └── bootstrap.ts              # Inicialização da aplicação e loop de animação
│
└── shared/                       # Utilitários puros e agnósticos (DRY)
    ├── math/                     # clamp, lerp, shortestAngleDiff, geometry2d
    ├── types/                    # Result<T, E>, Disposable, Unsubscribe
    └── utils/                    # Guards e helpers puros sem estado
```

## Path Aliases (`tsconfig.json`)

Use sempre os aliases configurados para deixar explícito o sentido das dependências:

- `@domain/*` -> `src/domain/*`
- `@application/*` -> `src/application/*`
- `@infrastructure/*` -> `src/infrastructure/*`
- `@presentation/*` -> `src/presentation/*`
- `@main/*` -> `src/main/*`
- `@shared/*` -> `src/shared/*`

## Convenções de Nomenclatura

| Tipo | Padrão de Arquivo | Exemplo |
| :--- | :--- | :--- |
| Entidade | `PascalCase.ts` | `FloorPolygon.ts`, `OccluderBlock.ts` |
| Value Object | `PascalCase.ts` | `Vector2D.ts`, `CameraFov.ts` |
| Serviço de Domínio | `PascalCase.ts` | `AStarPathfinder.ts`, `ObstacleCollisionService.ts` |
| Caso de Uso | `<Verbo><Substantivo>UseCase.ts` | `GenerateFloorUseCase.ts`, `MoveAvatarStepUseCase.ts` |
| Port / Repositório | `I<Nome>Port.ts` / `I<Nome>Repository.ts` | `IAvatarLoaderPort.ts`, `ISceneConfigRepository.ts` |
| DTO | `<Nome>Dto.ts` | `WalkPathDto.ts`, `OccluderBlockDto.ts` |
| Adapter | `<Tecnologia><Nome>Adapter.ts` | `GltfAvatarLoaderAdapter.ts`, `FloorMeshAdapter.ts` |
| Controller / Presenter / View | `<Nome>Controller.ts`, `<Nome>Presenter.ts`, `<Nome>View.ts` | `FloorController.ts`, `ControlPanelView.ts` |
| Teste Unitário | `<ArquivoAlvo>.spec.ts` | `AStarPathfinder.spec.ts` |

## Estratégia de Migração do Legado (Strangler Fig)

O protótipo atual (`index.html` e `floor-pathfinder.js`) deve ser migrado **módulo por módulo**, sem quebrar o app em execução:

1. **Fase 1 (Núcleo Puro):** Migrar `floor-pathfinder.js` para `src/shared/math/` + `src/domain/entities/NavMesh.ts` + `src/domain/services/` com testes unitários.
2. **Fase 2 (Entidades e Dados Pré-definidos):** Extrair `PREDEFINED_FLOOR_POINTS`, `PREDEFINED_MIRROR_DIRS`, `PREDEFINED_OCCLUDER_BLOCKS` para `src/infrastructure/repositories/PredefinedSceneRepository.ts`.
3. **Fase 3 (Motor 3D):** Quebrar a lógica Three.js de `index.html` nos adaptadores em `src/infrastructure/three/*`.
4. **Fase 4 (Casos de Uso):** Criar os Use Cases em `src/application/use-cases/*` conectando Domain e Ports.
5. **Fase 5 (UI e Composition Root):** Extrair eventos DOM/sliders/joysticks para `src/presentation/*` e fazer o wiring em `src/main/container.ts`, deixando `index.html` apenas com marcação semântica limpa.
