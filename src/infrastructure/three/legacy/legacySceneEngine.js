import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CubemapTextureCache } from '../panorama/CubemapTextureCache';
import { FloorVertexEditor } from '../floor/FloorVertexEditor';
import { ReflectionVertexEditor } from '../mirror/ReflectionVertexEditor';
import { SceneObjectRuntimeManager } from '../occluder/SceneObjectRuntimeManager';
import { InteractiveObjectRuntimeManager } from '../interaction/InteractiveObjectRuntimeManager';
import { SceneLightingManager } from '../lighting/SceneLightingManager';
import { VelarioRuntimeManager } from '../velario/VelarioRuntimeManager';
import { LocalStorageVotiveStandRepository } from '@infrastructure/repositories/LocalStorageVotiveStandRepository';
import {
	buildReflectionShapeGeometry,
	computeReflectionPlaneProjection,
} from '../mirror/reflectionGeometry';
import { CreateReflectionUseCase } from '@application/use-cases/mirror/CreateReflectionUseCase';
import { UpdateReflectionUseCase } from '@application/use-cases/mirror/UpdateReflectionUseCase';
import { RemoveReflectionUseCase } from '@application/use-cases/mirror/RemoveReflectionUseCase';
import {
	orientationFromCameraPose,
	resolveInitialCameraPose,
} from '@domain/services/CameraOrientationService';
import { computeFacingYawRad } from '@domain/services/InteractiveObjectApproachService';
import {
	buildNavMeshFromGeometryData,
	findEdgeSlideTarget,
	findNavPath,
	findNearestPointOnNavMesh,
	findTriangleAtXZ,
	resolveObstacleCollision2D,
} from '../../../../floor-pathfinder.js';

export function startLegacyScene( options = {} ) {
	const cubemapCache = new CubemapTextureCache( { maxEnvironments: 6 } );
	const isCoarsePointer = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
		? window.matchMedia( '(pointer: coarse)' ).matches
		: false;
	const MAX_PIXEL_RATIO = isCoarsePointer ? 1.5 : 2;
	const MIRROR_RT_SCALE = 0.5;
	const MIRROR_RT_MAX_SIZE = 1024;
	const MIRROR_RT_SAMPLES = isCoarsePointer ? 0 : 2;
	const WORLD_UP = new THREE.Vector3( 0, 1, 0 );
	const floorRayOrigin = new THREE.Vector3();
	const followTargetPos = new THREE.Vector3();
	const followCurrentDir = new THREE.Vector3();
	const followDesiredDir = new THREE.Vector3();
	let lastAppliedAvatarScale = - 1;
	let activeEnvironmentConfig = options.environment || null;
	const visualization = {
		showStudioMenu: true,
		showInfoBanner: false,
		showFloorFill: true,
		showFloorEdges: true,
		showWalkPath: true,
		showMirrorOutline: false,
		showOccluderPreview: false,
		initialInteractionMode: 'mark',
		allowModeSwitching: true,
		...( options.visualization || {} ),
	};

			// Cole aqui os pontos exportados quando quiser fixar o chão no código:
			const PREDEFINED_FLOOR_POINTS = [
				// Polígono 1 (28 vértices)
				[
					new THREE.Vector3(-172.95066922162096, -150, 563.5912002319616),
					new THREE.Vector3(-0.3904866588843189, -150, 290.53700632169785),
					new THREE.Vector3(18.571482554571478, -150, 312.00501636513667),
					new THREE.Vector3(33.21393926656166, -150, 357.5688289316303),
					new THREE.Vector3(45.80969996961184, -150, 338.63013563431656),
					new THREE.Vector3(45.053206497819474, -150, 268.5586115103368),
					new THREE.Vector3(6.0874138251742735, -150, 203.81431645369742),
					new THREE.Vector3(26.494262934746867, -150, 143.25907868673733),
					new THREE.Vector3(93.82991892951235, -150, 41.80085852207948),
					new THREE.Vector3(124.44959814639954, -150, 21.882282154488294),
					new THREE.Vector3(155.0970191630759, -150, 41.068314444342015),
					new THREE.Vector3(185.25595872636077, -150, 13.651832468915178),
					new THREE.Vector3(423.8596596683042, -150, 32.62139878343523),
					new THREE.Vector3(287.20581150529915, -150, -59.79450992808377),
					new THREE.Vector3(231.2510389897003, -150, -48.94997723804214),
					new THREE.Vector3(122.3839825878507, -150, -153.4246792778782),
					new THREE.Vector3(57.56359256430093, -150, -80.71175828558698),
					new THREE.Vector3(-107.08878668518092, -150, -220.01981021719052),
					new THREE.Vector3(-150.06728823770658, -150, -159.46375595791272),
					new THREE.Vector3(-19.029200650706667, -150, -61.79168074381407),
					new THREE.Vector3(-78.00296077645399, -150, 37.3005220629359),
					new THREE.Vector3(-111.67167714835408, -150, 66.3342509483489),
					new THREE.Vector3(-245.42921020096173, -150, 6.677973725347527),
					new THREE.Vector3(-275.5416841750114, -150, 46.45219325640854),
					new THREE.Vector3(-82.37509818231291, -150, 134.92459638943845),
					new THREE.Vector3(-123.09847000734699, -150, 207.7755710251909),
					new THREE.Vector3(-84.02374778605342, -150, 232.87952610990442),
					new THREE.Vector3(-200.42454044321363, -150, 553.2810755840104),
				],
			];

			// Cole aqui os pontos exportados do espelho quando quiser fixá-lo na cena:
			const PREDEFINED_MIRROR_DIRS = [
				{ x: 0.724854, y: 0.414312, z: 0.550393 },
				{ x: 0.422235, y: 0.354242, z: 0.834404 },
				{ x: 0.442032, y: -0.232229, z: 0.866417 },
				{ x: 0.685743, y: -0.254376, z: 0.681945 },
				{ x: 0.685635, y: -0.234866, z: 0.689016 },
				{ x: 0.680285, y: -0.218411, z: 0.699649 },
				{ x: 0.683411, y: -0.19989, z: 0.702135 },
				{ x: 0.682044, y: -0.188248, z: 0.706667 },
				{ x: 0.667845, y: -0.191324, z: 0.71929 },
				{ x: 0.660605, y: -0.183008, z: 0.728086 },
				{ x: 0.671436, y: -0.166016, z: 0.722227 },
				{ x: 0.682776, y: -0.156542, z: 0.713661 },
				{ x: 0.695306, y: -0.159846, z: 0.700714 },
				{ x: 0.702481, y: -0.158951, z: 0.693726 },
				{ x: 0.702625, y: -0.147585, z: 0.696087 },
				{ x: 0.682373, y: -0.146135, z: 0.716248 },
				{ x: 0.690084, y: -0.124616, z: 0.71292 },
				{ x: 0.706084, y: -0.123755, z: 0.69723 },
				{ x: 0.713767, y: -0.124501, z: 0.689229 },
				{ x: 0.724379, y: -0.11472, z: 0.67979 },
				{ x: 0.738222, y: -0.110484, z: 0.665448 },
				{ x: 0.750661, y: -0.101763, z: 0.652803 },
				{ x: 0.75111, y: -0.118376, z: 0.649477 },
				{ x: 0.761927, y: -0.130489, z: 0.634382 },
				{ x: 0.770653, y: -0.138244, z: 0.622079 },
				{ x: 0.76695, y: -0.158474, z: 0.621831 },
				{ x: 0.755797, y: -0.16185, z: 0.634489 },
				{ x: 0.756375, y: -0.188821, z: 0.626294 },
				{ x: 0.744758, y: -0.207821, z: 0.63415 },
				{ x: 0.728954, y: -0.205851, z: 0.652879 },
				{ x: 0.725062, y: -0.1872, z: 0.662752 },
				{ x: 0.722244, y: -0.175442, z: 0.669017 },
				{ x: 0.710149, y: -0.198373, z: 0.675527 },
				{ x: 0.70851, y: -0.220012, z: 0.670528 },
				{ x: 0.71171, y: -0.23879, z: 0.660642 },
				{ x: 0.725516, y: -0.217331, z: 0.652989 },
				{ x: 0.745706, y: -0.235562, z: 0.623244 },
				{ x: 0.776314, y: -0.232197, z: 0.586021 },
			];

			// Cole aqui os blocos 3D exportados quando quiser fixar objetos de oclusão na cena:
			const PREDEFINED_OCCLUDER_BLOCKS = [
				{
					name: 'Bloco 1',
					type: 'floor',
					height: 240,
					widthScale: 1,
					baseOffset: 0,
					offsetRadial: 0,
					offsetLateral: 0,
					points: [
						{ x: -84.842, y: -150, z: 232.659 },
						{ x: -93.683, y: -150, z: 255.453 },
						{ x: -136.094, y: -150, z: 231.874 },
						{ x: -122.701, y: -150, z: 207.406 },
					],
				},
				{
					name: 'Bloco 7',
					type: 'floor',
					height: 215,
					widthScale: 1,
					baseOffset: -10,
					offsetRadial: 10,
					offsetLateral: 0,
					points: [
						{ x: 184.728, y: -150, z: 13.845 },
						{ x: 199.968, y: -150, z: 15.998 },
						{ x: 170.925, y: -150, z: 64.877 },
						{ x: 147.666, y: -150, z: 53.789 },
					],
				},
				{
					name: 'Bloco 3',
					type: 'silhouette',
					distance: 230,
					thickness: 2,
					yawDeg: -16,
					pitchDeg: -15,
					dirs: [
						{ x: 0.1593, y: -0.537508, z: 0.828075 },
						{ x: 0.122627, y: -0.399113, z: 0.908665 },
						{ x: 0.055147, y: -0.36796, z: 0.928205 },
						{ x: 0.055645, y: -0.333494, z: 0.941108 },
						{ x: 0.123723, y: -0.308295, z: 0.943211 },
						{ x: 0.130103, y: -0.239442, z: 0.962154 },
						{ x: 0.194785, y: -0.220521, z: 0.955735 },
						{ x: 0.33618, y: -0.226089, z: 0.914257 },
						{ x: 0.387944, y: -0.23789, z: 0.890454 },
						{ x: 0.508932, y: -0.324951, z: 0.797117 },
						{ x: 0.384248, y: -0.445043, z: 0.808882 },
						{ x: 0.360346, y: -0.486856, z: 0.795689 },
						{ x: 0.162957, y: -0.417852, z: 0.893781 },
						{ x: 0.192465, y: -0.538017, z: 0.820667 },
					],
				},
				{
					name: 'Bloco 4',
					type: 'silhouette',
					distance: 200,
					thickness: 2,
					yawDeg: -4,
					pitchDeg: -16,
					dirs: [
						{ x: -0.224213, y: -0.632402, z: -0.741483 },
						{ x: -0.24124, y: -0.632763, z: -0.735809 },
						{ x: -0.258424, y: -0.616746, z: -0.743533 },
						{ x: -0.26293, y: -0.583985, z: -0.768004 },
						{ x: -0.261012, y: -0.551697, z: -0.792151 },
						{ x: -0.270365, y: -0.500108, z: -0.822675 },
						{ x: -0.242795, y: -0.486179, z: -0.839453 },
						{ x: -0.235997, y: -0.425526, z: -0.873632 },
						{ x: -0.226169, y: -0.399154, z: -0.888552 },
						{ x: -0.197852, y: -0.385703, z: -0.901159 },
						{ x: -0.13485, y: -0.372274, z: -0.918274 },
						{ x: -0.110761, y: -0.365955, z: -0.924018 },
						{ x: -0.077521, y: -0.24806, z: -0.965638 },
						{ x: -0.068744, y: -0.24725, z: -0.96651 },
						{ x: 0.145256, y: -0.28897, z: -0.946254 },
						{ x: 0.120843, y: -0.422519, z: -0.898262 },
						{ x: 0.121604, y: -0.434673, z: -0.892341 },
						{ x: 0.043973, y: -0.468699, z: -0.882263 },
						{ x: -0.115376, y: -0.419065, z: -0.900596 },
						{ x: -0.11303, y: -0.382002, z: -0.917223 },
						{ x: -0.188904, y: -0.402032, z: -0.895927 },
						{ x: -0.213707, y: -0.414222, z: -0.884731 },
						{ x: -0.231412, y: -0.47948, z: -0.846491 },
						{ x: -0.100838, y: -0.443592, z: -0.890538 },
						{ x: -0.087007, y: -0.443137, z: -0.892221 },
						{ x: 0.005583, y: -0.476105, z: -0.879371 },
						{ x: 0.087907, y: -0.505748, z: -0.858191 },
						{ x: 0.098588, y: -0.537985, z: -0.83717 },
						{ x: -0.061688, y: -0.647104, z: -0.759902 },
						{ x: -0.244048, y: -0.560562, z: -0.791335 },
						{ x: -0.248358, y: -0.580444, z: -0.775502 },
						{ x: -0.248429, y: -0.612543, z: -0.750383 },
					],
				},
			];

			const SPHERE_RADIUS = 500;
			const FLOOR_INSET_SCALE = 0.995;
			const DEFAULT_FLOOR_Y = -150;
			const MAX_FLOOR_RADIUS = 10000;
			const DRAG_THRESHOLD = 0.005;
			const MIN_FOV = 20;
			const MAX_FOV = 90;
			const DEFAULT_FOV = 80;

			let camera, controls, renderer, scene;
			let sphereMesh;

			// Geometria e objetos da demarcação de chão
			let floorGeometry;
			let floorMaterial;
			let floorMesh;
			let floorWireframe = null;
			let floorShadowMesh;
			let pendingMarkersGroup;
			let floorVertexEditor = null;
			let floorEditorFeedbackTimer = null;
			let pendingOutline = null;

			// Estado dos pontos demarcados
			let pendingPoints = [];
			let floorPolygons = []; // polígonos demarcados no chão (cada item é um array de Vector3 no plano horizontal)
			let floorNavMesh = null;
			const FLOOR_HORIZONTAL_PLANE = new THREE.Plane( new THREE.Vector3( 0, 1, 0 ), 0 );
			const FIRST_POINT_CLOSE_THRESHOLD = 14;

			// Raycaster (igual ao learn-english-360)
			const raycaster = new THREE.Raycaster();
			const pointerDownCoord = new THREE.Vector2();
			const pointerCurrentCoord = new THREE.Vector2();
			const floorRaycaster = new THREE.Raycaster();
			const DOWN_DIR = new THREE.Vector3( 0, - 1, 0 );

			// Avatar (Xbot.glb / RobotExpressive.glb / Soldier.glb)
			let avatarRoot;
			let avatarModel = null;
			let avatarNaturalHeight = 1;
			let avatarNaturalMinY = 0;
			let avatarNaturalRadius = 0.2;
			let avatarHeight = 175;
			let avatarPerspectiveCompPct = 15;
			let walkSpeed = 130;
			let cameraFollowHeightPct = 75;
			let avatarMixer = null;
			let idleAction = null;
			let walkAction = null;
			let avatarActions = {};
			let activeAction = null;
			let previousAction = null;
			let robotState = 'Idle';
			let isRobotExpressive = false;
			let currentAnimState = 'Idle';
			let walkTarget = null;
			let walkTargetRing = null;
			let walkPath = [];
			let walkPathLine = null;
			let walkPathMarkersGroup = null;
			let lastWalkMarkerCount = - 1;

			// Estado dos reflexos 3D (planos refletores transparentes sobre a foto 360°)
			const createReflectionUseCase = new CreateReflectionUseCase();
			const updateReflectionUseCase = new UpdateReflectionUseCase();
			const removeReflectionUseCase = new RemoveReflectionUseCase();
			let pendingMirrorDirs = [];
			let reflections = [];
			let selectedReflectionIndex = - 1;
			const reflectionRuntimes = [];
			let pendingMirrorMarkersGroup;
			let pendingMirrorOutline = null;
			let reflectionVertexEditor = null;
			let reflectionEditorFeedbackTimer = null;
			const MIRROR_MARKER_RADIUS = SPHERE_RADIUS * 0.985;

			// Estado dos blocos 3D de oclusão (objetos à frente do avatar)
			let sceneObjectManager = null;
			let interactiveObjectManager = null;
			let velarioManager = null;
			let pendingInteractionTarget = null;
			let targetArrivalFaceYaw = null;
			let lightingManager = null;
			let occluderCreateType = 'floor'; // kept for legacy references
			let pendingOccluderPoints = [];
			let occluderBlocks = [];
			let selectedOccluderIndex = - 1;
			let pendingOccluderMarkersGroup;
			let pendingOccluderOutline = null;
			let occluderGroup;
			let occluderCounter = 0;

			// Controles e modos
			let interactionMode = visualization.initialInteractionMode; // 'mark' | 'walk' | 'mirror' | 'occluder'
			const pressedKeys = new Set();
			const joystickInput = { x: 0, y: 0, active: false, pointerId: null };
			const cameraJoystickInput = { x: 0, y: 0, active: false, pointerId: null };
			const JOYSTICK_DEADZONE = 0.08;
			const CAMERA_JOYSTICK_YAW_SPEED = 1.0;
			const CAMERA_JOYSTICK_PITCH_SPEED = 0.65;
			const cameraSpherical = new THREE.Spherical();
			const cameraOffset = new THREE.Vector3();
			const clock = new THREE.Clock();
			const cameraForward = new THREE.Vector3();
			const cameraRight = new THREE.Vector3();
			const lockedCameraForward = new THREE.Vector3();
			const lockedCameraRight = new THREE.Vector3();
			const lockedWorldDir = new THREE.Vector3();
			const candidateMoveVector = new THREE.Vector3();
			const moveVector = new THREE.Vector3();
			let hasMovementReference = false;
			let lastMovementInputAngle = 0;
			let pendingInputAngle = 0;
			let cameraAvoidSide = 0;
			let pendingAngleHoldTime = 0;
			let isOrbitDragging = false;

			let ui = null;

			init();

			function init() {

				const container = document.getElementById( 'container' );

				renderer = new THREE.WebGLRenderer( { antialias: true, powerPreference: 'high-performance' } );
				renderer.setPixelRatio( Math.min( window.devicePixelRatio || 1, MAX_PIXEL_RATIO ) );
				renderer.setSize( window.innerWidth, window.innerHeight );
				renderer.shadowMap.enabled = true;
				renderer.shadowMap.type = THREE.PCFSoftShadowMap;
				renderer.setAnimationLoop( animate );
				container.appendChild( renderer.domElement );

				scene = new THREE.Scene();

				// Câmera e esfera idênticas ao Scene360Builder do exemplo
				camera = new THREE.PerspectiveCamera( DEFAULT_FOV, window.innerWidth / window.innerHeight, 1, 20000 );
				camera.position.set( 1, 0.6, - 1.2 );

				controls = new OrbitControls( camera, renderer.domElement );
				controls.target.set( 0, 0, 0 );
				controls.enableDamping = true;
				controls.dampingFactor = 0.05;
				controls.rotateSpeed = - 0.20;
				controls.enableZoom = false;
				controls.enablePan = false;
				controls.minPolarAngle = THREE.MathUtils.degToRad( 45 ); // limita inclinação máxima para baixo (~65°) evitando polo de 90°
				controls.addEventListener( 'start', () => { isOrbitDragging = true; } );
				controls.addEventListener( 'end', () => { isOrbitDragging = false; } );
				controls.update();

				setupLights();
				createFloorObjects();
				createFloorVertexEditor();
				createMirrorObjects();
				createReflectionVertexEditor();
				createOccluderObjects();
				createAvatarObjects();
				setupUi();
				setupEvents();

				if ( activeEnvironmentConfig ) {

					applyEnvironmentConfig( activeEnvironmentConfig );

				} else {

					createPanoramaSphere();

					if ( PREDEFINED_OCCLUDER_BLOCKS.length > 0 ) {

						loadOccluderBlocksFromData( PREDEFINED_OCCLUDER_BLOCKS );

					}

					if ( PREDEFINED_MIRROR_DIRS.length >= 3 ) {

						const res = createReflectionUseCase.execute( {
							reflections,
							dirs: PREDEFINED_MIRROR_DIRS.map( ( d ) => ( { x: d.x, y: d.y, z: d.z } ) ),
							options: {
								id: 'mirror-1',
								name: 'Reflexo 1',
								distance: 220,
								yawDeg: 7,
								opacity: 1.0,
							},
						} );
						if ( res.ok ) {

							reflections = res.value.reflections;
							selectedReflectionIndex = res.value.createdIndex;
							syncAllReflectionRuntimes();

						}

					}

					if ( PREDEFINED_FLOOR_POINTS.length > 0 ) {

						if ( Array.isArray( PREDEFINED_FLOOR_POINTS[ 0 ] ) ) {

							floorPolygons = PREDEFINED_FLOOR_POINTS
								.filter( ( poly ) => Array.isArray( poly ) && poly.length >= 3 )
								.map( ( poly ) => poly.map( ( p ) => p.clone() ) );

						} else if ( PREDEFINED_FLOOR_POINTS.length >= 3 ) {

							floorPolygons = [ PREDEFINED_FLOOR_POINTS.map( ( p ) => p.clone() ) ];

						}

						if ( floorPolygons.length > 0 ) {

							rebuildFloorGeometry( true );

						} else {

							updateUiStatus();

						}

					} else {

						updateUiStatus();

					}

				}

				loadAvatar( '/assets/models/Xbot.glb' );

			}

			function setupLights() {

				lightingManager = new SceneLightingManager( {
					scene,
					isStudio: Boolean( visualization.showStudioMenu ),
					getShadowMaterial: () => ( floorShadowMesh ? floorShadowMesh.material : null ),
				} );

			}

			function disposePanoramaSphere() {

				if ( ! sphereMesh ) return;

				scene.remove( sphereMesh );
				if ( sphereMesh.geometry ) sphereMesh.geometry.dispose();
				// Materiais e texturas do cubemap são gerenciados pelo CubemapTextureCache (LRU)
				sphereMesh = null;

			}

			function createPanoramaSphere( panoramaOverride = null, cacheBuster = null ) {

				disposePanoramaSphere();

				const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
				const envId = activeEnvironmentConfig && activeEnvironmentConfig.id ? activeEnvironmentConfig.id : 'sala';
				const panorama = panoramaOverride || ( activeEnvironmentConfig && activeEnvironmentConfig.panorama ) || null;
				const rawPath = panorama && panorama.path
					? panorama.path
					: `/environments/${ envId }/cubemap`;
				const cubemapBasePath = rawPath.replace( /\/+$/, '' );
				const cubemapFormat = panorama && panorama.format
					? panorama.format
					: 'webp';
				const panoramaRadius = panorama && panorama.sphereRadius
					? panorama.sphereRadius
					: SPHERE_RADIUS;

				const materials = cubemapCache.getOrLoad( {
					basePath: cubemapBasePath,
					format: cubemapFormat,
					anisotropy: maxAnisotropy,
					cacheBuster,
				} );

				const boxSize = panoramaRadius * 2;
				const boxGeometry = new THREE.BoxGeometry( boxSize, boxSize, boxSize );
				boxGeometry.scale( 1, 1, - 1 );

				sphereMesh = new THREE.Mesh( boxGeometry, materials );
				sphereMesh.renderOrder = - 1;
				scene.add( sphereMesh );

			}

			function syncStudioSlidersFromState() {

				if ( ! ui ) return;

				if ( ui.fovSlider ) {

					ui.fovSlider.value = String( Math.round( camera.fov ) );

				}
				if ( ui.fovValue ) {

					ui.fovValue.textContent = `${ Math.round( camera.fov ) }°`;

				}

				if ( ui.avatarHeightSlider ) ui.avatarHeightSlider.value = String( avatarHeight );
				if ( ui.avatarHeightValue ) ui.avatarHeightValue.textContent = String( avatarHeight );

				if ( ui.avatarPerspectiveSlider ) ui.avatarPerspectiveSlider.value = String( avatarPerspectiveCompPct );
				if ( ui.avatarPerspectiveValue ) ui.avatarPerspectiveValue.textContent = `${ avatarPerspectiveCompPct }%`;

				if ( ui.avatarSpeedSlider ) ui.avatarSpeedSlider.value = String( walkSpeed );
				if ( ui.avatarSpeedValue ) ui.avatarSpeedValue.textContent = String( walkSpeed );

				if ( ui.cameraFollowHeightSlider ) ui.cameraFollowHeightSlider.value = String( cameraFollowHeightPct );
				if ( ui.cameraFollowHeightValue ) ui.cameraFollowHeightValue.textContent = `${ cameraFollowHeightPct }%`;

				syncSelectedReflectionControls();

			}

			function applyEnvironmentConfig( env, cacheBuster = null ) {

				if ( ! env ) return;

				activeEnvironmentConfig = env;
				createPanoramaSphere( env.panorama, cacheBuster );
				if ( lightingManager ) {

					lightingManager.applyConfig( env.lighting );

				}

				// Camera (resolve from default spawn orientation, falling back to camera.initialPosition)
				const initialPose = resolveInitialCameraPose( env );
				camera.fov = THREE.MathUtils.clamp( initialPose.fov, MIN_FOV, MAX_FOV );
				camera.updateProjectionMatrix();
				camera.position.set(
					initialPose.position.x,
					initialPose.position.y,
					initialPose.position.z
				);
				controls.target.set(
					initialPose.target.x,
					initialPose.target.y,
					initialPose.target.z
				);
				controls.update();

				// Avatar calibration
				if ( env.avatarCalibration ) {

					if ( typeof env.avatarCalibration.height === 'number' ) avatarHeight = env.avatarCalibration.height;
					if ( typeof env.avatarCalibration.perspectiveCompPct === 'number' ) avatarPerspectiveCompPct = env.avatarCalibration.perspectiveCompPct;
					if ( typeof env.avatarCalibration.walkSpeed === 'number' ) walkSpeed = env.avatarCalibration.walkSpeed;
					if ( typeof env.avatarCalibration.cameraFollowHeightPct === 'number' ) cameraFollowHeightPct = env.avatarCalibration.cameraFollowHeightPct;

				}

				// Occluders
				clearAllOccluders();
				if ( Array.isArray( env.occluders ) && env.occluders.length > 0 ) {

					loadOccluderBlocksFromData( env.occluders );

				}

				// Interactive Objects
				pendingInteractionTarget = null;
				targetArrivalFaceYaw = null;
				if ( velarioManager && env && typeof env.id === 'string' ) {

					velarioManager.setEnvironmentId( env.id );

				}
				if ( interactiveObjectManager ) {

					interactiveObjectManager.setShowSubtleHighlight( env.showInteractionHighlights !== false );
					interactiveObjectManager.loadFromConfigs( Array.isArray( env.interactions ) ? env.interactions : [] );

				}

				// Reflexos (mirrors)
				pendingMirrorDirs = [];
				reflections = [];
				selectedReflectionIndex = - 1;
				clearPendingMirrorVisuals();
				disposeAllReflectionRuntimes();

				if ( Array.isArray( env.mirrors ) && env.mirrors.length > 0 ) {

					for ( let i = 0; i < env.mirrors.length; i ++ ) {

						const rawMirror = env.mirrors[ i ];
						if ( ! rawMirror || ! Array.isArray( rawMirror.dirs ) || rawMirror.dirs.length < 3 ) continue;

						const res = createReflectionUseCase.execute( {
							reflections,
							dirs: rawMirror.dirs.map( ( d ) => ( { x: d.x, y: d.y, z: d.z } ) ),
							options: {
								id: rawMirror.id || `reflection-${ i + 1 }`,
								name: rawMirror.name || `Reflexo ${ i + 1 }`,
								enabled: typeof rawMirror.enabled === 'boolean' ? rawMirror.enabled : true,
								distance: typeof rawMirror.distance === 'number' ? rawMirror.distance : 220,
								yawDeg: typeof rawMirror.yawDeg === 'number' ? rawMirror.yawDeg : 0,
								opacity: typeof rawMirror.opacity === 'number' ? rawMirror.opacity : 1.0,
							},
						} );

						if ( res.ok ) {

							reflections = res.value.reflections;

						}

					}

					if ( reflections.length > 0 ) {

						selectedReflectionIndex = 0;
						syncAllReflectionRuntimes();

					}

				}
				if ( reflectionVertexEditor ) {

					reflectionVertexEditor.setSelectedReflectionIndex( selectedReflectionIndex );
					reflectionVertexEditor.syncHandles();

				}

				// Floor
				pendingPoints = [];
				clearPendingVisuals();
				clearWalkNavigation();

				const rawPolygons = env.floor && Array.isArray( env.floor.polygons ) ? env.floor.polygons : [];
				floorPolygons = rawPolygons
					.filter( ( poly ) => Array.isArray( poly ) && poly.length >= 3 )
					.map( ( poly ) => poly.map( ( p ) => new THREE.Vector3( p.x, p.y, p.z ) ) );

				rebuildFloorGeometry( floorPolygons.length > 0 );

				// Position avatar at default spawn point if available
				if ( Array.isArray( env.spawnPoints ) && env.spawnPoints.length > 0 ) {

					const spawn = env.spawnPoints.find( ( s ) => s.id === 'default' ) || env.spawnPoints[ 0 ];
					if ( spawn && spawn.avatar && spawn.avatar.position ) {

						avatarRoot.position.set(
							spawn.avatar.position.x,
							spawn.avatar.position.y,
							spawn.avatar.position.z
						);
						if ( typeof spawn.avatar.yawDeg === 'number' ) {

							avatarRoot.rotation.y = THREE.MathUtils.degToRad( spawn.avatar.yawDeg );

						}

					}

				}

				syncStudioSlidersFromState();
				updateUiStatus();

			}

			function roundCoord( value, digits = 3 ) {

				const factor = Math.pow( 10, digits );
				return Math.round( value * factor ) / factor;

			}

			function captureEnvironmentSnapshot( baseEnv ) {

				const base = baseEnv || activeEnvironmentConfig;
				const floorY = floorPolygons.length > 0
					? floorPolygons[ 0 ][ 0 ].y
					: ( base && base.floor ? base.floor.y : DEFAULT_FLOOR_Y );

				const serializedPolygons = floorPolygons.map( ( poly ) =>
					poly.map( ( p ) => ( {
						x: roundCoord( p.x, 6 ),
						y: roundCoord( p.y, 6 ),
						z: roundCoord( p.z, 6 ),
					} ) )
				);

				const serializedMirrors = reflections
					.filter( ( r ) => Array.isArray( r.dirs ) && r.dirs.length >= 3 )
					.map( ( r, idx ) => ( {
						id: r.id || `reflection-${ idx + 1 }`,
						name: r.name || `Reflexo ${ idx + 1 }`,
						enabled: Boolean( r.enabled ),
						distance: r.distance,
						yawDeg: r.yawDeg,
						opacity: roundCoord( r.opacity, 3 ),
						dirs: r.dirs.map( ( d ) => ( {
							x: roundCoord( d.x, 6 ),
							y: roundCoord( d.y, 6 ),
							z: roundCoord( d.z, 6 ),
						} ) ),
					} ) );

				const serializedOccluders = sceneObjectManager
					? sceneObjectManager.serializeConfigs()
					: [];

				const serializedInteractions = interactiveObjectManager
					? interactiveObjectManager.serializeConfigs()
					: [];

				const baseSpawnPoints = base && Array.isArray( base.spawnPoints ) && base.spawnPoints.length > 0
					? base.spawnPoints
					: [ {
						id: 'default',
						label: 'Ponto Inicial',
						avatar: { position: { x: 0, y: floorY, z: 80 }, yawDeg: 0 },
						camera: { yawDeg: 0, pitchDeg: - 10, fov: Math.round( camera.fov ) },
					} ];

				const updatedSpawnPoints = baseSpawnPoints.map( ( sp ) => {

					if ( sp.id !== 'default' ) return sp;
					return {
						...sp,
						avatar: {
							position: {
								x: roundCoord( avatarRoot.position.x, 3 ),
								y: roundCoord( floorY, 3 ),
								z: roundCoord( avatarRoot.position.z, 3 ),
							},
							yawDeg: roundCoord( THREE.MathUtils.radToDeg( avatarRoot.rotation.y ), 2 ),
						},
						camera: {
							...sp.camera,
						},
					};

				} );

				return {
					...base,
					camera: {
						...base.camera,
					},
					lighting: lightingManager ? lightingManager.serializeConfig() : base.lighting,
					floor: {
						y: roundCoord( floorY, 3 ),
						polygons: serializedPolygons,
					},
					mirrors: serializedMirrors,
					occluders: serializedOccluders,
					interactions: serializedInteractions,
					showInteractionHighlights: interactiveObjectManager
						? interactiveObjectManager.getShowSubtleHighlight()
						: true,
					avatarCalibration: {
						height: avatarHeight,
						perspectiveCompPct: avatarPerspectiveCompPct,
						walkSpeed,
						cameraFollowHeightPct,
					},
					spawnPoints: updatedSpawnPoints,
				};

			}

			function createFloorObjects() {

				floorGeometry = new THREE.BufferGeometry();

				floorMaterial = new THREE.MeshBasicMaterial( {
					color: new THREE.Color( '#FFE600' ),
					side: THREE.DoubleSide,
					transparent: true,
					opacity: 0.45,
					depthWrite: false,
					polygonOffset: true,
					polygonOffsetFactor: - 1,
					polygonOffsetUnits: - 1,
				} );

				floorMesh = new THREE.Mesh( floorGeometry, floorMaterial );
				floorMesh.renderOrder = 1;
				scene.add( floorMesh );

				const shadowMaterial = new THREE.ShadowMaterial( {
					opacity: 0.4,
					side: THREE.DoubleSide,
					polygonOffset: true,
					polygonOffsetFactor: - 2,
					polygonOffsetUnits: - 2,
				} );
				floorShadowMesh = new THREE.Mesh( floorGeometry, shadowMaterial );
				floorShadowMesh.receiveShadow = true;
				floorShadowMesh.renderOrder = 2;
				scene.add( floorShadowMesh );

				pendingMarkersGroup = new THREE.Group();
				scene.add( pendingMarkersGroup );

				const ringGeo = new THREE.RingGeometry( 4, 8, 24 );
				ringGeo.rotateX( - Math.PI / 2 );
				const ringMat = new THREE.MeshBasicMaterial( {
					color: 0x00ffcc,
					side: THREE.DoubleSide,
					transparent: true,
					opacity: 0.9,
				} );
				walkTargetRing = new THREE.Mesh( ringGeo, ringMat );
				walkTargetRing.visible = false;
				walkTargetRing.renderOrder = 3;
				scene.add( walkTargetRing );

				const pathLineMat = new THREE.LineBasicMaterial( {
					color: 0x00ffcc,
					transparent: true,
					opacity: 0.92,
				} );
				walkPathLine = new THREE.Line( new THREE.BufferGeometry(), pathLineMat );
				walkPathLine.visible = false;
				walkPathLine.frustumCulled = false;
				walkPathLine.renderOrder = 3;
				scene.add( walkPathLine );

				walkPathMarkersGroup = new THREE.Group();
				scene.add( walkPathMarkersGroup );

			}

			function showFloorEditorFeedback( message ) {

				if ( ! ui || ! ui.floorEditorHint ) return;

				const defaultHint = 'Arraste pontos azuis/vermelhos para mover, puxe pontos verdes nas bordas para inserir, ou clique direito / Delete para remover.';
				ui.floorEditorHint.textContent = message;

				if ( floorEditorFeedbackTimer ) clearTimeout( floorEditorFeedbackTimer );
				floorEditorFeedbackTimer = setTimeout( () => {

					if ( ui && ui.floorEditorHint ) {

						ui.floorEditorHint.textContent = defaultHint;

					}

				}, 2600 );

			}

			function syncFloorPolygonSelect() {

				if ( ! ui || ! ui.floorPolygonSelect || ! ui.removeFloorPolygonBtn ) return;

				const select = ui.floorPolygonSelect;
				const selectedIdx = floorVertexEditor ? floorVertexEditor.getSelectedPolygonIndex() : - 1;

				select.innerHTML = '';

				if ( floorPolygons.length === 0 ) {

					const opt = document.createElement( 'option' );
					opt.value = '-1';
					opt.textContent = 'Nenhuma forma';
					select.appendChild( opt );
					select.disabled = true;
					ui.removeFloorPolygonBtn.disabled = true;
					return;

				}

				floorPolygons.forEach( ( poly, idx ) => {

					const opt = document.createElement( 'option' );
					opt.value = String( idx );
					opt.textContent = `Forma ${ idx + 1 } (${ poly.length } pts)`;
					select.appendChild( opt );

				} );

				const clampedIdx = selectedIdx >= 0 && selectedIdx < floorPolygons.length
					? selectedIdx
					: floorPolygons.length - 1;
				select.value = String( clampedIdx );
				select.disabled = false;
				ui.removeFloorPolygonBtn.disabled = false;

			}

			function createFloorVertexEditor() {

				if ( ! visualization.showStudioMenu ) return;

				floorVertexEditor = new FloorVertexEditor( {
					scene,
					camera,
					domElement: renderer.domElement,
					getFloorPolygons: () => floorPolygons,
					getPendingPoints: () => pendingPoints,
					projectToFloorPlane: ( ray ) => projectClickToFloorPlane( ray ),
					onPolygonsChanged: ( updatedPolygons, shouldRebuildNavMesh ) => {

						floorPolygons = updatedPolygons.map( ( poly ) =>
							poly.map( ( pt ) => new THREE.Vector3( pt.x, pt.y, pt.z ) )
						);
						rebuildFloorGeometry( false, shouldRebuildNavMesh );

					},
					onPendingPointsChanged: ( updatedPoints ) => {

						pendingPoints = updatedPoints.map( ( pt ) => new THREE.Vector3( pt.x, pt.y, pt.z ) );
						updatePendingOutline();
						updateUiStatus();

					},
					onClosePendingPolygon: () => {

						generateFloorFromPending();

					},
					onControlsEnabledChange: ( enabled ) => {

						controls.enabled = enabled;

					},
					onSelectionChange: () => {

						syncFloorPolygonSelect();

					},
					onFeedback: ( message ) => {

						showFloorEditorFeedback( message );

					},
				} );

			}

			function showReflectionEditorFeedback( message ) {

				if ( ! ui || ! ui.mirrorEditorHint ) return;
				ui.mirrorEditorHint.textContent = message;
				if ( reflectionEditorFeedbackTimer ) {

					clearTimeout( reflectionEditorFeedbackTimer );

				}
				reflectionEditorFeedbackTimer = setTimeout( () => {

					if ( ui && ui.mirrorEditorHint ) {

						ui.mirrorEditorHint.textContent = 'Arraste pontos ciano/laranja para mover, puxe pontos verdes nas bordas para inserir, ou clique direito / Delete para remover.';

					}
					reflectionEditorFeedbackTimer = null;

				}, 3200 );

			}

			function getSelectedReflection() {

				if ( selectedReflectionIndex < 0 || selectedReflectionIndex >= reflections.length ) {

					return null;

				}
				return reflections[ selectedReflectionIndex ];

			}

			function syncReflectionSelect() {

				if ( ! ui || ! ui.mirrorSelect ) return;

				const select = ui.mirrorSelect;
				select.innerHTML = '';

				if ( reflections.length === 0 ) {

					const opt = document.createElement( 'option' );
					opt.value = '-1';
					opt.textContent = 'Nenhum reflexo criado';
					select.appendChild( opt );
					select.disabled = true;
					if ( ui.removeMirrorBtn ) ui.removeMirrorBtn.disabled = true;
					return;

				}

				if ( selectedReflectionIndex < 0 || selectedReflectionIndex >= reflections.length ) {

					selectedReflectionIndex = reflections.length - 1;

				}

				reflections.forEach( ( ref, idx ) => {

					const opt = document.createElement( 'option' );
					opt.value = String( idx );
					const disabledTag = ref.enabled ? '' : ' [off]';
					opt.textContent = `${ idx + 1 }. ${ ref.name } (${ ref.dirs.length } pts)${ disabledTag }`;
					select.appendChild( opt );

				} );

				select.value = String( selectedReflectionIndex );
				select.disabled = false;
				if ( ui.removeMirrorBtn ) ui.removeMirrorBtn.disabled = false;

			}

			function syncSelectedReflectionControls() {

				if ( ! ui ) return;
				const selected = getSelectedReflection();
				const hasSelection = selected !== null;

				if ( ui.mirrorNameInput ) {

					ui.mirrorNameInput.disabled = ! hasSelection;
					if ( document.activeElement !== ui.mirrorNameInput ) {

						ui.mirrorNameInput.value = hasSelection ? selected.name : '';

					}

				}

				if ( ui.toggleMirror ) {

					ui.toggleMirror.disabled = ! hasSelection;
					ui.toggleMirror.checked = hasSelection ? Boolean( selected.enabled ) : false;

				}

				if ( ui.mirrorDistanceSlider ) {

					ui.mirrorDistanceSlider.disabled = ! hasSelection;
					const dist = hasSelection ? selected.distance : 220;
					ui.mirrorDistanceSlider.value = String( dist );
					if ( ui.mirrorDistanceValue ) ui.mirrorDistanceValue.textContent = String( dist );

				}

				if ( ui.mirrorYawSlider ) {

					ui.mirrorYawSlider.disabled = ! hasSelection;
					const yaw = hasSelection ? selected.yawDeg : 0;
					ui.mirrorYawSlider.value = String( yaw );
					if ( ui.mirrorYawValue ) ui.mirrorYawValue.textContent = `${ yaw }°`;

				}

				if ( ui.mirrorOpacitySlider ) {

					ui.mirrorOpacitySlider.disabled = ! hasSelection;
					const pct = hasSelection ? Math.round( selected.opacity * 100 ) : 100;
					ui.mirrorOpacitySlider.value = String( pct );
					if ( ui.mirrorOpacityValue ) ui.mirrorOpacityValue.textContent = `${ pct }%`;

				}

			}

			function projectRayToSphereDirection( ray ) {

				if ( ! sphereMesh ) return null;
				const tempRaycaster = new THREE.Raycaster();
				tempRaycaster.ray.copy( ray );
				const hits = tempRaycaster.intersectObject( sphereMesh, false );
				if ( hits.length === 0 ) return null;
				return hits[ 0 ].point.clone().normalize();

			}

			function createReflectionVertexEditor() {

				if ( ! visualization.showStudioMenu ) return;

				reflectionVertexEditor = new ReflectionVertexEditor( {
					scene,
					camera,
					domElement: renderer.domElement,
					markerRadius: MIRROR_MARKER_RADIUS,
					getReflections: () => reflections,
					getPendingDirs: () => pendingMirrorDirs,
					projectRayToDirection: ( ray ) => projectRayToSphereDirection( ray ),
					onReflectionsChanged: ( updatedReflections, isDragging = false ) => {

						reflections = updatedReflections;
						if ( reflections.length === 0 ) {

							selectedReflectionIndex = - 1;

						} else if ( selectedReflectionIndex < 0 || selectedReflectionIndex >= reflections.length ) {

							selectedReflectionIndex = reflections.length - 1;

						}
						syncAllReflectionRuntimes();
						if ( ! isDragging ) {

							syncReflectionSelect();
							syncSelectedReflectionControls();
							updateUiStatus();

						}

					},
					onPendingDirsChanged: ( updatedDirs ) => {

						pendingMirrorDirs = updatedDirs.map( ( d ) => new THREE.Vector3( d.x, d.y, d.z ).normalize() );
						rebuildPendingMirrorMarkers();
						updatePendingMirrorOutline();
						updateUiStatus();

					},
					onClosePendingReflection: () => {

						generateMirrorFromPending();

					},
					onControlsEnabledChange: ( enabled ) => {

						controls.enabled = enabled;

					},
					onSelectionChange: ( nextSelectedIdx ) => {

						selectedReflectionIndex = nextSelectedIdx;
						syncReflectionSelect();
						syncSelectedReflectionControls();
						updateUiStatus();

					},
					onFeedback: ( message ) => {

						showReflectionEditorFeedback( message );

					},
				} );

			}

			function createAvatarObjects() {

				avatarRoot = new THREE.Group();
				avatarRoot.visible = false;
				scene.add( avatarRoot );

			}

			function loadAvatar( url ) {

				const loader = new GLTFLoader();
				loader.load( url, ( gltf ) => {

					if ( avatarMixer ) {

						avatarMixer.stopAllAction();
						avatarMixer = null;

					}

					if ( avatarModel ) {

						avatarRoot.remove( avatarModel );
						avatarModel = null;

					}

					idleAction = null;
					walkAction = null;
					avatarActions = {};
					activeAction = null;
					previousAction = null;
					currentAnimState = 'Idle';
					isRobotExpressive = url.includes( 'RobotExpressive' );

					avatarModel = gltf.scene;
					lastAppliedAvatarScale = - 1;
					if ( url.includes( 'Soldier' ) ) {

						avatarModel.rotation.y = Math.PI;

					}
					avatarModel.traverse( ( obj ) => {

						if ( obj.isMesh ) {

							obj.castShadow = true;
							obj.receiveShadow = true;
							obj.renderOrder = 1;

						}

					} );

					if ( gltf.animations && gltf.animations.length > 0 ) {

						avatarMixer = new THREE.AnimationMixer( avatarModel );

						if ( isRobotExpressive ) {

							const emotes = [ 'Jump', 'Yes', 'No', 'Wave', 'Punch', 'ThumbsUp' ];
							const oneShotStates = [ 'Death', 'Sitting', 'Standing' ];

							for ( let i = 0; i < gltf.animations.length; i ++ ) {

								const clip = gltf.animations[ i ];
								const action = avatarMixer.clipAction( clip );
								avatarActions[ clip.name ] = action;

								if ( emotes.includes( clip.name ) || oneShotStates.includes( clip.name ) ) {

									action.clampWhenFinished = true;
									action.loop = THREE.LoopOnce;

								}

							}

							idleAction = avatarActions[ 'Idle' ] || avatarMixer.clipAction( gltf.animations[ 0 ] );
							walkAction = avatarActions[ 'Walking' ] || idleAction;
							activeAction = idleAction;
							if ( activeAction ) activeAction.play();
							robotState = 'Idle';

						} else {

							const idleClip = gltf.animations.find( ( c ) => c.name.toLowerCase() === 'idle' ) || gltf.animations[ 0 ];
							const walkClip = gltf.animations.find( ( c ) => c.name.toLowerCase() === 'walk' ) || gltf.animations[ 3 ] || gltf.animations[ 0 ];

							idleAction = avatarMixer.clipAction( idleClip );
							walkAction = avatarMixer.clipAction( walkClip );
							idleAction.play();
							walkAction.play();
							walkAction.setEffectiveWeight( 0 );

						}

						avatarMixer.update( 0 );

					}

					setupRobotControls( avatarModel );

					avatarModel.position.set( 0, 0, 0 );
					avatarModel.scale.setScalar( 1 );
					avatarModel.updateMatrixWorld( true );
					const box = new THREE.Box3().setFromObject( avatarModel );
					avatarNaturalHeight = Math.max( 0.001, box.max.y - box.min.y );
					avatarNaturalMinY = box.min.y;
					const naturalWidth = Math.max( 0.001, box.max.x - box.min.x );
					const naturalDepth = Math.max( 0.001, box.max.z - box.min.z );
					// SkinnedMesh bind-pose pode estar em T-pose (envergadura larga); limita ao raio real de ombros/braços caminhando
					const widthRatio = naturalWidth / avatarNaturalHeight;
					const measuredHalfWidth = widthRatio > 0.65
						? avatarNaturalHeight * 0.20
						: 0.5 * Math.max( naturalWidth, naturalDepth );
					avatarNaturalRadius = THREE.MathUtils.clamp(
						measuredHalfWidth,
						avatarNaturalHeight * 0.16,
						avatarNaturalHeight * 0.32
					);

					avatarRoot.add( avatarModel );
					applyAvatarHeight( avatarHeight );

					if ( floorPolygons.length > 0 && avatarRoot.position.lengthSq() === 0 ) {

						placeAvatarOnFloor();

					}

				} );

			}

			function fadeToAction( name, duration ) {

				const nextAction = avatarActions[ name ];
				if ( ! nextAction || nextAction === activeAction ) return;

				previousAction = activeAction;
				activeAction = nextAction;

				if ( previousAction ) {

					previousAction.fadeOut( duration );

				}

				activeAction
					.reset()
					.setEffectiveTimeScale( 1 )
					.setEffectiveWeight( 1 )
					.fadeIn( duration )
					.play();

			}

			function setupRobotControls( model ) {

				const robotControlsEl = document.getElementById( 'robot-controls' );
				const expressionsContainer = document.getElementById( 'robot-expressions-container' );
				const stateSelect = document.getElementById( 'robot-state-select' );

				if ( ! robotControlsEl || ! expressionsContainer ) return;

				if ( ! isRobotExpressive ) {

					robotControlsEl.style.display = 'none';
					expressionsContainer.innerHTML = '';
					return;

				}

				robotControlsEl.style.display = 'block';
				if ( stateSelect ) stateSelect.value = 'Idle';

				expressionsContainer.innerHTML = '';
				const face = model.getObjectByName( 'Head_4' );
				if ( face && face.morphTargetDictionary && face.morphTargetInfluences ) {

					const expressions = Object.keys( face.morphTargetDictionary );
					for ( let i = 0; i < expressions.length; i ++ ) {

						const exprName = expressions[ i ];
						const exprIndex = face.morphTargetDictionary[ exprName ];
						const row = document.createElement( 'div' );
						row.className = 'control-row';

						const label = document.createElement( 'label' );
						const nameSpan = document.createElement( 'span' );
						nameSpan.textContent = exprName;
						const valStrong = document.createElement( 'strong' );
						valStrong.textContent = '0.00';
						label.appendChild( nameSpan );
						label.appendChild( valStrong );

						const slider = document.createElement( 'input' );
						slider.type = 'range';
						slider.min = '0';
						slider.max = '1';
						slider.step = '0.01';
						slider.value = String( face.morphTargetInfluences[ exprIndex ] || 0 );
						slider.addEventListener( 'input', ( e ) => {

							const val = parseFloat( e.target.value );
							face.morphTargetInfluences[ exprIndex ] = val;
							valStrong.textContent = val.toFixed( 2 );

						} );

						row.appendChild( label );
						row.appendChild( slider );
						expressionsContainer.appendChild( row );

					}

				}

			}

			function getAvatarEffectiveHeight( refPos = avatarRoot.position ) {

				const dist = refPos.distanceTo( camera.position );
				const refDist = 250;
				const k = avatarPerspectiveCompPct / 100;
				const excessRatio = dist > 0.001 ? Math.max( 0, dist / refDist - 1 ) : 0;
				const distFactor = 1 + k * excessRatio;
				return avatarHeight * distFactor;

			}

			function getAvatarEffectiveRadius( refPos = avatarRoot.position ) {

				const effHeight = getAvatarEffectiveHeight( refPos );
				if ( ! avatarModel || avatarNaturalHeight <= 0.001 ) {

					return effHeight * 0.20;

				}

				const scale = effHeight / avatarNaturalHeight;
				return avatarNaturalRadius * scale;

			}

			const CAMERA_OBSTACLE_RADIUS = 2.5;

			function getCameraPassClearance( avatarRadius ) {

				// Passa bem próximo da câmera (folga segura para cabeça/ombros sem entrar na lente)
				return Math.max( 16, avatarRadius * 0.78 );

			}

			function isPointUnderCameraZone( point, floorY ) {

				const camRef = controls ? controls.target : ( camera ? camera.position : null );
				if ( ! camRef || ! point ) return false;

				const avatarEffHeight = getAvatarEffectiveHeight( point );
				const avatarMinY = floorY - 5;
				const avatarMaxY = floorY + avatarEffHeight + 5;
				if ( camRef.y < avatarMinY || camRef.y > avatarMaxY ) return false;

				const avatarRadius = getAvatarEffectiveRadius( point );
				const forbiddenRadius = CAMERA_OBSTACLE_RADIUS + getCameraPassClearance( avatarRadius );
				return Math.hypot( point.x - camRef.x, point.z - camRef.z ) < forbiddenRadius;

			}

			function createCameraObstaclePolygon( camX, camZ, clearance, radius = CAMERA_OBSTACLE_RADIUS, segments = 8 ) {

				const points = [];
				for ( let i = 0; i < segments; i ++ ) {

					const angle = ( i / segments ) * Math.PI * 2;
					points.push( {
						x: camX + Math.cos( angle ) * radius,
						z: camZ + Math.sin( angle ) * radius,
					} );

				}

				return { type: 'polygon', points, clearance };

			}

			function getCachedFloorBlockObstacle( block ) {

				if ( ! block._cachedFloorObstacle ) {

					block._cachedFloorObstacle = {
						type: 'polygon',
						points: getTransformedFloorBlockPoints(
							block.points,
							block.offsetRadial,
							block.offsetLateral,
							block.widthScale
						),
					};

				}
				return block._cachedFloorObstacle;

			}

			function getCachedSilhouetteObstacle( block, avatarMinY, avatarMaxY ) {

				const geom = block.mesh.geometry;
				if ( ! geom.boundingBox ) geom.computeBoundingBox();
				const bbox = geom.boundingBox;
				if ( bbox && ( bbox.max.y < avatarMinY || bbox.min.y > avatarMaxY ) ) return null;

				const bandKey = `${ Math.round( avatarMinY ) }|${ Math.round( avatarMaxY ) }`;
				if ( block._cachedSilhouetteBandKey === bandKey ) {

					return block._cachedSilhouetteObstacle;

				}

				const posAttr = geom.attributes.position;
				if ( ! posAttr || posAttr.count < 2 ) {

					block._cachedSilhouetteBandKey = bandKey;
					block._cachedSilhouetteObstacle = null;
					return null;

				}

				const allPts = [];
				const bandPts = [];
				for ( let i = 0; i < posAttr.count; i ++ ) {

					const vx = posAttr.getX( i );
					const vy = posAttr.getY( i );
					const vz = posAttr.getZ( i );
					allPts.push( { x: vx, z: vz } );
					if ( vy >= avatarMinY && vy <= avatarMaxY ) {

						bandPts.push( { x: vx, z: vz } );

					}

				}

				const sourcePts = bandPts.length >= 2 ? bandPts : allPts;
				if ( sourcePts.length < 2 ) {

					block._cachedSilhouetteBandKey = bandKey;
					block._cachedSilhouetteObstacle = null;
					return null;

				}

				let pA = sourcePts[ 0 ];
				let pB = sourcePts[ 1 ];
				let maxDistSq = - 1;
				for ( let i = 0; i < sourcePts.length; i ++ ) {

					for ( let j = i + 1; j < sourcePts.length; j ++ ) {

						const dx = sourcePts[ j ].x - sourcePts[ i ].x;
						const dz = sourcePts[ j ].z - sourcePts[ i ].z;
						const dSq = dx * dx + dz * dz;
						if ( dSq > maxDistSq ) {

							maxDistSq = dSq;
							pA = sourcePts[ i ];
							pB = sourcePts[ j ];

						}

					}

				}

				const obstacle = {
					type: 'segment',
					points: [ { x: pA.x, z: pA.z }, { x: pB.x, z: pB.z } ],
				};
				block._cachedSilhouetteBandKey = bandKey;
				block._cachedSilhouetteObstacle = obstacle;
				return obstacle;

			}

			function getOccluderObstaclesForPathfinding( floorY, avatarEffHeight, avatarRadius = 0 ) {

				const obstacles = [];
				const avatarMinY = floorY - 5;
				const avatarMaxY = floorY + avatarEffHeight + 5;

				// A câmera 360° também é um obstáculo físico na cena (evita o avatar atravessar a câmera)
				const camRef = controls ? controls.target : ( camera ? camera.position : null );
				if ( camRef && camRef.y >= avatarMinY && camRef.y <= avatarMaxY ) {

					const effAvatarRadius = avatarRadius > 0 ? avatarRadius : getAvatarEffectiveRadius( avatarRoot.position );
					const camClearance = getCameraPassClearance( effAvatarRadius );
					obstacles.push( createCameraObstaclePolygon( camRef.x, camRef.z, camClearance ) );

				}

				if ( sceneObjectManager ) {

					const objObstacles = sceneObjectManager.getObstaclesForPathfinding( avatarMinY, avatarMaxY );
					for ( const obs of objObstacles ) {

						obstacles.push( obs );

					}

				}

				if ( interactiveObjectManager ) {

					const interObstacles = interactiveObjectManager.getObstaclesForPathfinding( avatarMinY, avatarMaxY );
					for ( const obs of interObstacles ) {

						obstacles.push( obs );

					}

				}

				return obstacles;

			}

			function applyAvatarHeight( targetHeight ) {

				avatarHeight = targetHeight;
				if ( ! avatarModel ) return;

				const scale = getAvatarEffectiveHeight() / avatarNaturalHeight;
				if ( Math.abs( scale - lastAppliedAvatarScale ) < 1e-5 ) return;

				lastAppliedAvatarScale = scale;
				avatarModel.scale.setScalar( scale );
				avatarModel.position.y = - avatarNaturalMinY * scale;

			}

			function setAvatarAnimation( state ) {

				if ( isRobotExpressive ) {

					if ( currentAnimState === state ) return;
					currentAnimState = state;
					const targetName = state === 'Walk' ? 'Walking' : robotState;
					fadeToAction( targetName, 0.2 );
					return;

				}

				if ( ! idleAction || ! walkAction || currentAnimState === state ) return;

				currentAnimState = state;
				if ( state === 'Walk' ) {

					walkAction.reset();
					walkAction.setEffectiveWeight( 1 );
					idleAction.crossFadeTo( walkAction, 0.2, false );

				} else {

					idleAction.reset();
					idleAction.setEffectiveWeight( 1 );
					walkAction.crossFadeTo( idleAction, 0.2, false );

				}

			}

			function addPendingMarker( point ) {

				const markerGeo = new THREE.SphereGeometry( 3.2, 16, 16 );
				const markerMat = new THREE.MeshBasicMaterial( { color: 0xff3b30 } );
				const marker = new THREE.Mesh( markerGeo, markerMat );
				marker.position.copy( point );
				marker.renderOrder = 4;
				pendingMarkersGroup.add( marker );
				if ( floorVertexEditor ) floorVertexEditor.syncHandles();

			}

			function updatePendingOutline() {

				if ( pendingOutline ) {

					scene.remove( pendingOutline );
					pendingOutline.geometry.dispose();
					pendingOutline.material.dispose();
					pendingOutline = null;

				}

				if ( pendingPoints.length < 2 ) return;

				const linePoints = pendingPoints.length >= 3
					? [ ...pendingPoints, pendingPoints[ 0 ] ]
					: pendingPoints;

				const lineGeo = new THREE.BufferGeometry().setFromPoints( linePoints );
				const lineMat = new THREE.LineBasicMaterial( { color: 0xff3b30 } );
				pendingOutline = new THREE.Line( lineGeo, lineMat );
				pendingOutline.renderOrder = 4;
				scene.add( pendingOutline );

			}

			function clearPendingVisuals() {

				while ( pendingMarkersGroup.children.length > 0 ) {

					const child = pendingMarkersGroup.children.pop();
					child.geometry.dispose();
					child.material.dispose();

				}

				if ( pendingOutline ) {

					scene.remove( pendingOutline );
					pendingOutline.geometry.dispose();
					pendingOutline.material.dispose();
					pendingOutline = null;

				}

			}

			function projectClickToFloorPlane( ray ) {

				const floorY = floorPolygons.length > 0
					? floorPolygons[ 0 ][ 0 ].y
					: ( pendingPoints.length > 0
						? pendingPoints[ 0 ].y
						: ( occluderCreateType === 'floor' && pendingOccluderPoints.length > 0 ? pendingOccluderPoints[ 0 ].y : DEFAULT_FLOOR_Y ) );
				FLOOR_HORIZONTAL_PLANE.constant = - floorY;

				const target = new THREE.Vector3();
				const hitPlane = ray.intersectPlane( FLOOR_HORIZONTAL_PLANE, target );

				if ( ! hitPlane ) return null;

				// Limite amplo apenas para evitar coordenadas extremas próximas ao horizonte
				const horizLen = Math.hypot( target.x, target.z );

				if ( horizLen > MAX_FLOOR_RADIUS ) {

					const scale = MAX_FLOOR_RADIUS / horizLen;
					target.x *= scale;
					target.z *= scale;

				}

				target.y = floorY;
				return target;

			}

			function generateFloorFromPending() {

				if ( pendingPoints.length < 3 ) return;

				const floorY = floorPolygons.length > 0
					? floorPolygons[ 0 ][ 0 ].y
					: pendingPoints[ 0 ].y;
				const newPolygon = pendingPoints.map( ( p ) => new THREE.Vector3( p.x, floorY, p.z ) );
				floorPolygons.push( newPolygon );
				pendingPoints = [];
				clearPendingVisuals();
				rebuildFloorGeometry( floorPolygons.length === 1 );

			}

			function rebuildFloorGeometry( placeAvatar = false, rebuildNavMesh = true ) {

				if ( floorWireframe ) {

					scene.remove( floorWireframe );
					floorWireframe.geometry.dispose();
					floorWireframe.material.dispose();
					floorWireframe = null;

				}

				if ( floorGeometry ) {

					floorGeometry.dispose();

				}

				if ( floorPolygons.length > 0 ) {

					const floorY = floorPolygons[ 0 ][ 0 ].y;
					const shapes = floorPolygons.map( ( polygon ) => {

						const shape = new THREE.Shape();
						shape.moveTo( polygon[ 0 ].x, - polygon[ 0 ].z );

						for ( let i = 1; i < polygon.length; i ++ ) {

							shape.lineTo( polygon[ i ].x, - polygon[ i ].z );

						}

						shape.closePath();
						return shape;

					} );

					floorGeometry = new THREE.ShapeGeometry( shapes );
					floorGeometry.rotateX( - Math.PI / 2 );
					floorGeometry.translate( 0, floorY, 0 );
					floorGeometry.computeVertexNormals();
					floorGeometry.computeBoundingBox();
					floorGeometry.computeBoundingSphere();

					floorMesh.geometry = floorGeometry;
					floorShadowMesh.geometry = floorGeometry;

					const wireGeo = new THREE.WireframeGeometry( floorGeometry );
					const wireMat = new THREE.LineBasicMaterial( { color: 0x222222 } );
					floorWireframe = new THREE.LineSegments( wireGeo, wireMat );
					floorWireframe.visible = visualization.showStudioMenu && ui && ui.toggleEdges
						? ui.toggleEdges.checked
						: visualization.showFloorEdges;
					floorWireframe.renderOrder = 2;
					scene.add( floorWireframe );

					floorMesh.visible = visualization.showStudioMenu && ui && ui.toggleFill
						? ui.toggleFill.checked
						: visualization.showFloorFill;
					floorShadowMesh.visible = true;

					if ( rebuildNavMesh ) {

						const posAttr = floorGeometry.attributes.position;
						const indexAttr = floorGeometry.index;
						floorNavMesh = buildNavMeshFromGeometryData(
							posAttr.array,
							indexAttr ? indexAttr.array : null,
							floorY
						);

						clearWalkNavigation();

						if ( placeAvatar || ! avatarRoot.visible ) {

							placeAvatarOnFloor();

						}

					}

				} else {

					floorGeometry = new THREE.BufferGeometry();
					floorMesh.geometry = floorGeometry;
					floorShadowMesh.geometry = floorGeometry;
					floorMesh.visible = false;
					floorShadowMesh.visible = false;
					floorNavMesh = null;
					avatarRoot.visible = false;
					clearWalkNavigation();

				}

				if ( rebuildNavMesh ) {

					if ( floorVertexEditor ) floorVertexEditor.syncHandles();
					syncPointsOutput();
					updateUiStatus();

				}

			}

			function placeAvatarOnFloor() {

				if ( floorPolygons.length === 0 ) return;

				const firstPolygon = floorPolygons[ 0 ];
				const center = new THREE.Vector3();
				for ( const p of firstPolygon ) center.add( p );
				center.divideScalar( firstPolygon.length );

				let hit = findFloorHitAtXZ( center.x, center.z );

				if ( ! hit && floorGeometry && floorGeometry.attributes.position && floorGeometry.attributes.position.count >= 3 ) {

					// Fallback para polígono côncavo: centro do primeiro triângulo gerado pelo ShapeGeometry
					const pos = floorGeometry.attributes.position;
					const index = floorGeometry.index;
					const i0 = index ? index.getX( 0 ) : 0;
					const i1 = index ? index.getX( 1 ) : 1;
					const i2 = index ? index.getX( 2 ) : 2;
					const triCenter = new THREE.Vector3(
						( pos.getX( i0 ) + pos.getX( i1 ) + pos.getX( i2 ) ) / 3,
						( pos.getY( i0 ) + pos.getY( i1 ) + pos.getY( i2 ) ) / 3,
						( pos.getZ( i0 ) + pos.getZ( i1 ) + pos.getZ( i2 ) ) / 3
					);
					hit = findFloorHitAtXZ( triCenter.x, triCenter.z );

				}

				avatarRoot.position.copy( hit ? hit.point : center );
				avatarRoot.visible = ui && ui.toggleAvatar ? ui.toggleAvatar.checked : true;
				clearWalkNavigation();
				setAvatarAnimation( 'Idle' );

			}

			function clearWalkPathMarkers() {

				if ( ! walkPathMarkersGroup ) return;

				while ( walkPathMarkersGroup.children.length > 0 ) {

					const child = walkPathMarkersGroup.children.pop();
					child.geometry.dispose();
					child.material.dispose();

				}

				lastWalkMarkerCount = - 1;

			}

			function clearWalkNavigation() {

				walkTarget = null;
				walkPath = [];
				if ( walkTargetRing ) walkTargetRing.visible = false;
				if ( walkPathLine ) {

					walkPathLine.visible = false;
					walkPathLine.geometry.dispose();
					walkPathLine.geometry = new THREE.BufferGeometry();

				}
				clearWalkPathMarkers();

			}

			function updateWalkPathVisual() {

				if ( ! walkPathLine ) return;

				if ( ! visualization.showWalkPath || walkPath.length === 0 ) {

					walkPathLine.visible = false;
					clearWalkPathMarkers();
					return;

				}

				const lineYOffset = 1.3;
				const pts = [
					new THREE.Vector3( avatarRoot.position.x, avatarRoot.position.y + lineYOffset, avatarRoot.position.z ),
				];
				for ( let i = 0; i < walkPath.length; i ++ ) {

					pts.push( new THREE.Vector3( walkPath[ i ].x, walkPath[ i ].y + lineYOffset, walkPath[ i ].z ) );

				}

				walkPathLine.geometry.dispose();
				walkPathLine.geometry = new THREE.BufferGeometry().setFromPoints( pts );
				walkPathLine.visible = true;

				let markerCount = 0;
				for ( let i = 0; i < walkPath.length - 1; i ++ ) {

					if ( ! walkPath[ i ].isCurve ) markerCount ++;

				}

				if ( walkPathMarkersGroup && lastWalkMarkerCount !== markerCount ) {

					clearWalkPathMarkers();
					for ( let i = 0; i < walkPath.length - 1; i ++ ) {

						if ( walkPath[ i ].isCurve ) continue;

						const dotGeo = new THREE.SphereGeometry( 1.8, 12, 12 );
						const dotMat = new THREE.MeshBasicMaterial( { color: 0x00ffcc } );
						const dot = new THREE.Mesh( dotGeo, dotMat );
						dot.position.set( walkPath[ i ].x, walkPath[ i ].y + lineYOffset, walkPath[ i ].z );
						dot.renderOrder = 3;
						walkPathMarkersGroup.add( dot );

					}
					lastWalkMarkerCount = markerCount;

				}

			}

			function findFloorHitAtXZ( x, z ) {

				if ( floorPolygons.length === 0 ) return null;

				// Fast-path 2D usando NavMesh em memória (evita Raycaster 3D todo frame)
				if ( floorNavMesh ) {

					const tri = findTriangleAtXZ( floorNavMesh, x, z, 1e-2 );
					return tri ? { point: new THREE.Vector3( x, floorNavMesh.floorY, z ) } : null;

				}

				// Fallback 3D quando o NavMesh ainda não foi construído
				const wasVisible = floorMesh.visible;
				floorMesh.visible = true;
				floorRayOrigin.set( x, 1000, z );
				floorRaycaster.set( floorRayOrigin, DOWN_DIR );
				const hits = floorRaycaster.intersectObject( floorMesh, false );
				floorMesh.visible = wasVisible;

				return hits.length > 0 ? hits[ 0 ] : null;

			}

			function syncPointsOutput() {

				if ( ! ui || ! ui.pointsOutput ) return;

				let text = '';
				if ( floorPolygons.length > 0 ) {

					for ( let polyIdx = 0; polyIdx < floorPolygons.length; polyIdx ++ ) {

						const polygon = floorPolygons[ polyIdx ];
						text += `// Polígono ${ polyIdx + 1 } (${ polygon.length } vértices)\n[\n`;
						for ( let i = 0; i < polygon.length; i ++ ) {

							const p = polygon[ i ];
							text += `\tnew THREE.Vector3(${ p.x }, ${ p.y }, ${ p.z }),\n`;

						}

						text += '],\n';

					}

				}

				ui.pointsOutput.value = text;

				if ( text ) {

					console.log( 'Pontos do chão demarcado:\n' + text );

				}

			}

			function parsePointsFromText( raw ) {

				const regex = /Vector3\(\s*([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s*,\s*([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s*,\s*([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s*\)/g;
				const parsed = [];
				let match;

				while ( ( match = regex.exec( raw ) ) !== null ) {

					parsed.push( new THREE.Vector3(
						parseFloat( match[ 1 ] ),
						parseFloat( match[ 2 ] ),
						parseFloat( match[ 3 ] )
					) );

				}

				return parsed;

			}

			function parsePolygonsFromText( raw ) {

				const polygons = [];
				const groupRegex = /\[([^\[\]]+)\]/g;
				let groupMatch;

				while ( ( groupMatch = groupRegex.exec( raw ) ) !== null ) {

					const pts = parsePointsFromText( groupMatch[ 1 ] );
					if ( pts.length >= 3 ) {

						polygons.push( pts );

					}

				}

				if ( polygons.length === 0 ) {

					const flatPts = parsePointsFromText( raw );
					if ( flatPts.length >= 3 ) {

						polygons.push( flatPts );

					}

				}

				return polygons;

			}

			function updateUiStatus() {

				if ( ! ui || ! ui.markingStatus ) return;

				const triCount = floorGeometry && floorGeometry.index
					? Math.floor( floorGeometry.index.count / 3 )
					: ( floorGeometry && floorGeometry.attributes && floorGeometry.attributes.position
						? Math.floor( floorGeometry.attributes.position.count / 3 )
						: 0 );

				const totalVertices = floorPolygons.reduce( ( sum, poly ) => sum + poly.length, 0 );
				const floorSummary = floorPolygons.length > 0
					? `${ floorPolygons.length } ${ floorPolygons.length === 1 ? 'forma' : 'formas' }, ${ totalVertices } vértices (${ triCount } triângulos)`
					: 'não gerado';

				ui.markingStatus.textContent = `Pontos pendentes: ${ pendingPoints.length } | Chão: ${ floorSummary }`;

				if ( ui.generateFloorBtn ) {

					ui.generateFloorBtn.disabled = pendingPoints.length < 3;

				}

				if ( ui.generateMirrorBtn ) {

					ui.generateMirrorBtn.disabled = pendingMirrorDirs.length < 3;

				}

				if ( ui.copyMirrorPointsBtn ) {

					ui.copyMirrorPointsBtn.disabled = reflections.length === 0 && pendingMirrorDirs.length === 0;

				}

				if ( ui.modeMarkBtn ) {

					ui.modeMarkBtn.classList.toggle( 'is-active', interactionMode === 'mark' );

				}
				if ( ui.modeWalkBtn ) {

					ui.modeWalkBtn.classList.toggle( 'is-active', interactionMode === 'walk' );

				}
				if ( floorVertexEditor ) {

					const editorActive = Boolean( visualization.showStudioMenu && interactionMode === 'mark' );
					floorVertexEditor.setActive( editorActive );
					if ( pendingMarkersGroup ) {

						pendingMarkersGroup.visible = ! editorActive;

					}

				}
				syncFloorPolygonSelect();
				if ( reflectionVertexEditor ) {

					const reflectionEditorActive = Boolean( visualization.showStudioMenu && interactionMode === 'mirror' );
					reflectionVertexEditor.setActive( reflectionEditorActive );
					if ( pendingMirrorMarkersGroup ) {

						pendingMirrorMarkersGroup.visible = ! reflectionEditorActive;

					}

				}
				const outlineVisible = isReflectionOutlineVisible();
				for ( let i = 0; i < reflectionRuntimes.length; i ++ ) {

					if ( reflectionRuntimes[ i ] && reflectionRuntimes[ i ].outline ) {

						reflectionRuntimes[ i ].outline.visible = outlineVisible;

					}

				}
				syncReflectionSelect();
				syncSelectedReflectionControls();
				if ( ui.modeMirrorBtn ) {

					ui.modeMirrorBtn.classList.toggle( 'is-active', interactionMode === 'mirror' );

				}
				if ( sceneObjectManager ) {

					const objectEditorActive = Boolean( visualization.showStudioMenu && interactionMode === 'occluder' );
					sceneObjectManager.setActive( objectEditorActive );

				}

				if ( interactiveObjectManager ) {

					const interactionEditorActive = Boolean( visualization.showStudioMenu && interactionMode === 'interaction' );
					interactiveObjectManager.setActive( interactionEditorActive );
					if ( interactionMode !== 'walk' ) {

						interactiveObjectManager.setHoveredObjectId( null );

					}

				}

				if ( ui.modeOccluderBtn ) {

					ui.modeOccluderBtn.classList.toggle( 'is-active', interactionMode === 'occluder' );

				}

				if ( ui.mirrorStatus ) {

					const selected = getSelectedReflection();
					if ( pendingMirrorDirs.length > 0 ) {

						ui.mirrorStatus.textContent = `Cantos do novo reflexo marcados: ${ pendingMirrorDirs.length } (mín. 3, ideal 4) | Reflexos no ambiente: ${ reflections.length }.`;

					} else if ( selected ) {

						const activeCount = reflections.filter( ( r ) => r.enabled ).length;
						ui.mirrorStatus.textContent = `${ reflections.length } ${ reflections.length === 1 ? 'reflexo' : 'reflexos' } (${ activeCount } ${ activeCount === 1 ? 'ativo' : 'ativos' }) | Selecionado: ${ selected.name } (${ selected.dirs.length } pts).`;

					} else {

						ui.mirrorStatus.textContent = 'Selecione "Reflexo", clique os cantos na foto (mín. 3) e gere o plano refletor.';

					}

				}

			}

			function createMirrorObjects() {

				pendingMirrorMarkersGroup = new THREE.Group();
				scene.add( pendingMirrorMarkersGroup );

			}

			function createOccluderObjects() {

				occluderGroup = new THREE.Group();
				scene.add( occluderGroup );

				pendingOccluderMarkersGroup = new THREE.Group();
				scene.add( pendingOccluderMarkersGroup );

				const sharedObjectDeps = {
					scene,
					camera,
					controls,
					domElement: renderer.domElement,
					isStudio: Boolean( visualization.showStudioMenu ),
					initialPreviewEnabled: Boolean( visualization.showOccluderPreview ),
					markerRadius: MIRROR_MARKER_RADIUS,
					closeThreshold: FIRST_POINT_CLOSE_THRESHOLD,
					getFloorY: () => ( floorPolygons.length > 0 && floorPolygons[ 0 ].length > 0
						? floorPolygons[ 0 ][ 0 ].y
						: DEFAULT_FLOOR_Y ),
					getFloorPolygons2D: () => floorPolygons.map( ( poly ) => poly.map( ( p ) => ( { x: p.x, z: p.z } ) ) ),
					getAvatarState: () => ( avatarRoot && avatarRoot.visible
						? { pos: { x: avatarRoot.position.x, z: avatarRoot.position.z }, yawRad: avatarRoot.rotation.y }
						: null ),
					projectRayToFloor: ( ray ) => projectClickToFloorPlane( ray ),
					projectRayToDirection: ( ray ) => projectRayToSphereDirection( ray ),
					estimateSilhouetteDistance: ( dirs ) => estimateOccluderDistance( dirs ),
					onOrbitControlsEnabledChange: ( enabled ) => {

						if ( controls ) controls.enabled = enabled;

					},
				};

				sceneObjectManager = new SceneObjectRuntimeManager( sharedObjectDeps );
				interactiveObjectManager = new InteractiveObjectRuntimeManager( {
					...sharedObjectDeps,
					onInteractionArrive: options.onInteractionArrive,
					onInteractionLeave: options.onInteractionLeave,
				} );

				const votiveRepo = options.votiveStandRepository || new LocalStorageVotiveStandRepository();
				velarioManager = new VelarioRuntimeManager( {
					scene,
					repository: votiveRepo,
				} );
				if ( options.environment && typeof options.environment.id === 'string' ) {

					velarioManager.setEnvironmentId( options.environment.id );

				}
				interactiveObjectManager.subscribe( ( snap ) => {

					if ( velarioManager ) {

						velarioManager.syncFromInteractiveObjects( snap.objects );

					}

				} );

				if ( visualization.showStudioMenu ) {

					const minimapCard = document.getElementById( 'studio-minimap-card' );
					const minimapCanvas = document.getElementById( 'studio-minimap-canvas' );
					if ( minimapCard && minimapCanvas ) {

						sceneObjectManager.attachMinimap( minimapCard, minimapCanvas );
						interactiveObjectManager.attachMinimap( minimapCard, minimapCanvas );

					}

				}

			}

			function addPendingOccluderMarker( pointOrDir ) {

				const markerGeo = new THREE.SphereGeometry( 3.2, 16, 16 );
				const markerMat = new THREE.MeshBasicMaterial( { color: 0xff7a1a } );
				const marker = new THREE.Mesh( markerGeo, markerMat );
				if ( occluderCreateType === 'silhouette' ) {

					marker.position.copy( pointOrDir ).multiplyScalar( MIRROR_MARKER_RADIUS );

				} else {

					marker.position.copy( pointOrDir );
					marker.position.y += 2;

				}
				marker.renderOrder = 4;
				pendingOccluderMarkersGroup.add( marker );

			}

			function updatePendingOccluderOutline() {

				if ( pendingOccluderOutline ) {

					scene.remove( pendingOccluderOutline );
					pendingOccluderOutline.geometry.dispose();
					pendingOccluderOutline.material.dispose();
					pendingOccluderOutline = null;

				}

				if ( pendingOccluderPoints.length < 2 ) return;

				const linePoints = occluderCreateType === 'silhouette'
					? pendingOccluderPoints.map( ( d ) => d.clone().multiplyScalar( MIRROR_MARKER_RADIUS ) )
					: pendingOccluderPoints.map( ( p ) => new THREE.Vector3( p.x, p.y + 1.5, p.z ) );

				if ( pendingOccluderPoints.length >= 3 ) {

					linePoints.push( linePoints[ 0 ].clone() );

				}

				const lineGeo = new THREE.BufferGeometry().setFromPoints( linePoints );
				const lineMat = new THREE.LineBasicMaterial( { color: 0xff7a1a } );
				pendingOccluderOutline = new THREE.Line( lineGeo, lineMat );
				pendingOccluderOutline.renderOrder = 4;
				scene.add( pendingOccluderOutline );

			}

			function clearPendingOccluderVisuals() {

				while ( pendingOccluderMarkersGroup && pendingOccluderMarkersGroup.children.length > 0 ) {

					const child = pendingOccluderMarkersGroup.children.pop();
					child.geometry.dispose();
					child.material.dispose();

				}

				if ( pendingOccluderOutline ) {

					scene.remove( pendingOccluderOutline );
					pendingOccluderOutline.geometry.dispose();
					pendingOccluderOutline.material.dispose();
					pendingOccluderOutline = null;

				}

			}

			/**
			 * Computes the transformed XZ footprint of a floor-extruded occluder block,
			 * scaling lateral width around the centroid and translating along the viewer's
			 * radial (forward/back) and lateral (right/left) axes.
			 */
			function getTransformedFloorBlockPoints( points, offsetRadial = 0, offsetLateral = 0, widthScale = 1 ) {

				if ( ! Array.isArray( points ) || points.length === 0 ) return [];

				const radial = offsetRadial || 0;
				const lateral = offsetLateral || 0;
				const scaleW = typeof widthScale === 'number' && Number.isFinite( widthScale ) ? widthScale : 1;

				if ( radial === 0 && lateral === 0 && scaleW === 1 ) {

					return points.map( ( p ) => ( { x: p.x, z: p.z } ) );

				}

				let cx = 0;
				let cz = 0;
				for ( const p of points ) {

					cx += p.x;
					cz += p.z;

				}
				cx /= points.length;
				cz /= points.length;

				const radialDir = new THREE.Vector3( cx, 0, cz );
				if ( radialDir.lengthSq() > 1e-6 ) {

					radialDir.normalize();

				} else {

					radialDir.set( 0, 0, - 1 );

				}

				// Right vector on XZ plane from viewer at origin looking along radialDir: forward x up
				const rightDirX = - radialDir.z;
				const rightDirZ = radialDir.x;

				const shiftX = radialDir.x * radial + rightDirX * lateral;
				const shiftZ = radialDir.z * radial + rightDirZ * lateral;
				const scaleDelta = scaleW - 1;

				return points.map( ( p ) => {

					const dx = p.x - cx;
					const dz = p.z - cz;
					const projRight = dx * rightDirX + dz * rightDirZ;
					return {
						x: cx + dx + scaleDelta * projRight * rightDirX + shiftX,
						z: cz + dz + scaleDelta * projRight * rightDirZ + shiftZ,
					};

				} );

			}

			function buildOccluderBlockGeometry( block ) {

				if ( block.type === 'silhouette' ) {

					const dirs = block.dirs;
					const centerDir = new THREE.Vector3();
					for ( const d of dirs ) centerDir.add( d );
					if ( centerDir.lengthSq() < 1e-6 ) centerDir.set( 0, 0, - 1 );
					centerDir.normalize();

					const horizDir = new THREE.Vector3( centerDir.x, 0, centerDir.z );
					if ( horizDir.lengthSq() < 1e-6 ) horizDir.set( 0, 0, - 1 );
					horizDir.normalize();

					const planeNormal = horizDir.clone().negate();
					planeNormal.applyAxisAngle( new THREE.Vector3( 0, 1, 0 ), THREE.MathUtils.degToRad( block.yawDeg || 0 ) );
					planeNormal.normalize();

					const pitchAxis = new THREE.Vector3().crossVectors( new THREE.Vector3( 0, 1, 0 ), planeNormal );
					if ( pitchAxis.lengthSq() < 1e-6 ) pitchAxis.set( 1, 0, 0 );
					pitchAxis.normalize();
					planeNormal.applyAxisAngle( pitchAxis, THREE.MathUtils.degToRad( block.pitchDeg || 0 ) );
					planeNormal.normalize();

					const planePoint = centerDir.clone().multiplyScalar( block.distance );
					const planeConstant = planePoint.dot( planeNormal );

					const worldPoints = [];
					for ( const u of dirs ) {

						let denom = u.dot( planeNormal );
						if ( denom > - 0.05 ) denom = - 0.05;
						const t = planeConstant / denom;
						worldPoints.push( u.clone().multiplyScalar( Math.max( 10, t ) ) );

					}

					const zAxis = planeNormal.clone().normalize();
					const xAxis = new THREE.Vector3().crossVectors( new THREE.Vector3( 0, 1, 0 ), zAxis );
					if ( xAxis.lengthSq() < 1e-6 ) xAxis.set( 1, 0, 0 );
					xAxis.normalize();
					const yAxis = new THREE.Vector3().crossVectors( zAxis, xAxis ).normalize();
					const basisMatrix = new THREE.Matrix4().makeBasis( xAxis, yAxis, zAxis );
					const transformMatrix = new THREE.Matrix4().makeTranslation( planePoint.x, planePoint.y, planePoint.z ).multiply( basisMatrix );

					const shape = new THREE.Shape();
					for ( let i = 0; i < worldPoints.length; i ++ ) {

						const rel = worldPoints[ i ].clone().sub( planePoint );
						const lx = rel.dot( xAxis );
						const ly = rel.dot( yAxis );
						if ( i === 0 ) shape.moveTo( lx, ly );
						else shape.lineTo( lx, ly );

					}
					shape.closePath();

					const thickness = typeof block.thickness === 'number' ? Math.max( 0, block.thickness ) : 0;
					let geometry;
					if ( thickness > 0 ) {

						geometry = new THREE.ExtrudeGeometry( shape, {
							depth: thickness,
							bevelEnabled: false,
							curveSegments: 1,
						} );
						geometry.translate( 0, 0, - thickness );

					} else {

						geometry = new THREE.ShapeGeometry( shape );

					}
					geometry.applyMatrix4( transformMatrix );
					geometry.computeVertexNormals();
					geometry.computeBoundingBox();
					geometry.computeBoundingSphere();
					return geometry;

				}

				const points = block.points;
				const floorY = floorPolygons.length > 0 ? floorPolygons[ 0 ][ 0 ].y : points[ 0 ].y;
				const transformed = getTransformedFloorBlockPoints(
					points,
					block.offsetRadial,
					block.offsetLateral,
					block.widthScale
				);

				const shape = new THREE.Shape();
				shape.moveTo( transformed[ 0 ].x, - transformed[ 0 ].z );

				for ( let i = 1; i < transformed.length; i ++ ) {

					shape.lineTo( transformed[ i ].x, - transformed[ i ].z );

				}

				shape.closePath();

				const geometry = new THREE.ExtrudeGeometry( shape, {
					depth: Math.max( 1, block.height ),
					bevelEnabled: false,
					curveSegments: 1,
				} );
				geometry.rotateX( - Math.PI / 2 );
				geometry.translate( 0, floorY + block.baseOffset, 0 );
				geometry.computeVertexNormals();
				geometry.computeBoundingBox();
				geometry.computeBoundingSphere();
				return geometry;

			}

			function applyOccluderMaterialMode( block ) {

				const preview = visualization.showStudioMenu && ui && ui.toggleOccluderPreview
					? ui.toggleOccluderPreview.checked
					: visualization.showOccluderPreview;
				const enabled = ui && ui.toggleOccluderEnabled ? ui.toggleOccluderEnabled.checked : true;
				const isSelected = occluderBlocks[ selectedOccluderIndex ] === block;

				block.mesh.visible = enabled;
				block.wireframe.visible = enabled && preview;

				if ( preview ) {

					block.mesh.material.colorWrite = true;
					block.mesh.material.transparent = true;
					block.mesh.material.opacity = isSelected ? 0.48 : 0.28;
					block.mesh.material.depthWrite = true;
					block.mesh.material.color.setHex( isSelected ? 0xff7a1a : 0xff9f43 );
					block.mesh.renderOrder = 2;

				} else {

					block.mesh.material.colorWrite = false;
					block.mesh.material.transparent = false;
					block.mesh.material.opacity = 1;
					block.mesh.material.depthWrite = true;
					block.mesh.renderOrder = 0;

				}

				block.mesh.material.needsUpdate = true;

			}

			function refreshAllOccluderMaterials() {

				for ( const block of occluderBlocks ) {

					applyOccluderMaterialMode( block );

				}

			}

			function formatOccluderLabel( block ) {

				if ( block.type === 'silhouette' ) {

					return `${ block.name } (Silhueta, Dist: ${ block.distance }, Esp: ${ block.thickness || 0 }, Âng: ${ block.yawDeg }°, Incl: ${ block.pitchDeg || 0 }°)`;

				}

				const widthPct = Math.round( ( typeof block.widthScale === 'number' ? block.widthScale : 1 ) * 100 );
				return `${ block.name } (Chão, Alt: ${ block.height }, Larg: ${ widthPct }%, Lat: ${ block.offsetLateral || 0 }, Elev: ${ block.baseOffset || 0 }, Avanço: ${ block.offsetRadial || 0 })`;

			}

			function syncOccluderSelect() {

				if ( ! ui || ! ui.occluderSelect ) {

					refreshAllOccluderMaterials();
					return;

				}

				ui.occluderSelect.innerHTML = '';

				if ( occluderBlocks.length === 0 ) {

					const opt = document.createElement( 'option' );
					opt.value = '';
					opt.textContent = 'Nenhum bloco criado';
					ui.occluderSelect.appendChild( opt );
					selectedOccluderIndex = - 1;

				} else {

					if ( selectedOccluderIndex < 0 || selectedOccluderIndex >= occluderBlocks.length ) {

						selectedOccluderIndex = occluderBlocks.length - 1;

					}

					occluderBlocks.forEach( ( block, idx ) => {

						const opt = document.createElement( 'option' );
						opt.value = String( idx );
						opt.textContent = formatOccluderLabel( block );
						ui.occluderSelect.appendChild( opt );

					} );

					ui.occluderSelect.value = String( selectedOccluderIndex );

				}

				const hasSel = selectedOccluderIndex >= 0 && selectedOccluderIndex < occluderBlocks.length;
				const selBlock = hasSel ? occluderBlocks[ selectedOccluderIndex ] : null;
				const activeType = selBlock ? selBlock.type : occluderCreateType;

				if ( ui.occluderSilhouetteControls ) {

					ui.occluderSilhouetteControls.style.display = activeType === 'silhouette' ? 'block' : 'none';

				}

				if ( ui.occluderFloorControls ) {

					ui.occluderFloorControls.style.display = activeType === 'floor' ? 'block' : 'none';

				}

				if ( ui.occluderDistanceSlider ) {

					const isSil = hasSel && selBlock.type === 'silhouette';
					ui.occluderDistanceSlider.disabled = ! isSil;
					ui.occluderDistanceSlider.value = String( isSil ? selBlock.distance : 180 );
					ui.occluderDistanceValue.textContent = String( isSil ? selBlock.distance : 180 );

				}

				if ( ui.occluderYawSlider ) {

					const isSil = hasSel && selBlock.type === 'silhouette';
					ui.occluderYawSlider.disabled = ! isSil;
					ui.occluderYawSlider.value = String( isSil ? selBlock.yawDeg : 0 );
					ui.occluderYawValue.textContent = `${ isSil ? selBlock.yawDeg : 0 }°`;

				}

				if ( ui.occluderThicknessSlider ) {

					const isSil = hasSel && selBlock.type === 'silhouette';
					const thickness = isSil && typeof selBlock.thickness === 'number' ? selBlock.thickness : 0;
					ui.occluderThicknessSlider.disabled = ! isSil;
					ui.occluderThicknessSlider.value = String( thickness );
					ui.occluderThicknessValue.textContent = String( thickness );

				}

				if ( ui.occluderPitchSlider ) {

					const isSil = hasSel && selBlock.type === 'silhouette';
					const pitchDeg = isSil && typeof selBlock.pitchDeg === 'number' ? selBlock.pitchDeg : 0;
					ui.occluderPitchSlider.disabled = ! isSil;
					ui.occluderPitchSlider.value = String( pitchDeg );
					ui.occluderPitchValue.textContent = `${ pitchDeg }°`;

				}

				if ( ui.occluderHeightSlider ) {

					const isFloor = hasSel && selBlock.type === 'floor';
					ui.occluderHeightSlider.disabled = ! isFloor;
					ui.occluderHeightSlider.value = String( isFloor ? selBlock.height : 120 );
					ui.occluderHeightValue.textContent = String( isFloor ? selBlock.height : 120 );

				}

				if ( ui.occluderWidthSlider ) {

					const isFloor = hasSel && selBlock.type === 'floor';
					const widthPct = isFloor ? Math.round( ( typeof selBlock.widthScale === 'number' ? selBlock.widthScale : 1 ) * 100 ) : 100;
					ui.occluderWidthSlider.disabled = ! isFloor;
					ui.occluderWidthSlider.value = String( widthPct );
					ui.occluderWidthValue.textContent = `${ widthPct }%`;

				}

				if ( ui.occluderBaseSlider ) {

					const isFloor = hasSel && selBlock.type === 'floor';
					ui.occluderBaseSlider.disabled = ! isFloor;
					ui.occluderBaseSlider.value = String( isFloor ? selBlock.baseOffset : 0 );
					ui.occluderBaseValue.textContent = String( isFloor ? selBlock.baseOffset : 0 );

				}

				if ( ui.occluderOffsetSlider ) {

					const isFloor = hasSel && selBlock.type === 'floor';
					ui.occluderOffsetSlider.disabled = ! isFloor;
					ui.occluderOffsetSlider.value = String( isFloor ? ( selBlock.offsetRadial || 0 ) : 0 );
					ui.occluderOffsetValue.textContent = String( isFloor ? ( selBlock.offsetRadial || 0 ) : 0 );

				}

				if ( ui.occluderLateralSlider ) {

					const isFloor = hasSel && selBlock.type === 'floor';
					ui.occluderLateralSlider.disabled = ! isFloor;
					ui.occluderLateralSlider.value = String( isFloor ? ( selBlock.offsetLateral || 0 ) : 0 );
					ui.occluderLateralValue.textContent = String( isFloor ? ( selBlock.offsetLateral || 0 ) : 0 );

				}

				const moveBtns = [
					ui.occluderMoveUpBtn,
					ui.occluderMoveDownBtn,
					ui.occluderMoveFwdBtn,
					ui.occluderMoveBackBtn,
					ui.occluderMoveLeftBtn,
					ui.occluderMoveRightBtn,
					ui.occluderMoveResetBtn,
				];
				const isFloorSelected = hasSel && selBlock.type === 'floor';
				for ( const btn of moveBtns ) {

					if ( btn ) btn.disabled = ! isFloorSelected;

				}

				refreshAllOccluderMaterials();

			}

			function loadOccluderBlocksFromData( items ) {

				if ( sceneObjectManager ) {

					return sceneObjectManager.loadFromConfigs( items );

				}

				return 0;

			}

			function parseOccluderBlocksFromText( raw ) {

				const trimmed = raw.trim();
				if ( ! trimmed ) return [];

				try {

					const normalized = trimmed.replace( /,\s*([\]}])/g, '$1' );
					const parsed = JSON.parse( normalized );
					if ( Array.isArray( parsed ) ) return parsed;
					if ( parsed && typeof parsed === 'object' ) return [ parsed ];

				} catch {

					return [];

				}

				return [];

			}

			function addOccluderBlock( config ) {

				occluderCounter += 1;
				const block = {
					name: config.name || `Bloco ${ occluderCounter }`,
					type: config.type === 'silhouette' ? 'silhouette' : 'floor',
					points: config.points ? config.points.map( ( p ) => p.clone() ) : null,
					dirs: config.dirs ? config.dirs.map( ( d ) => d.clone() ) : null,
					height: typeof config.height === 'number' ? config.height : 120,
					widthScale: typeof config.widthScale === 'number' ? config.widthScale : 1,
					baseOffset: typeof config.baseOffset === 'number' ? config.baseOffset : 0,
					offsetRadial: typeof config.offsetRadial === 'number' ? config.offsetRadial : 0,
					offsetLateral: typeof config.offsetLateral === 'number' ? config.offsetLateral : 0,
					distance: typeof config.distance === 'number' ? config.distance : 180,
					thickness: typeof config.thickness === 'number' ? config.thickness : 0,
					yawDeg: typeof config.yawDeg === 'number' ? config.yawDeg : 0,
					pitchDeg: typeof config.pitchDeg === 'number' ? config.pitchDeg : 0,
					mesh: null,
					wireframe: null,
				};

				const geometry = buildOccluderBlockGeometry( block );
				const material = new THREE.MeshBasicMaterial( {
					color: 0xff7a1a,
					side: THREE.DoubleSide,
					transparent: true,
					opacity: 0.45,
					depthWrite: true,
				} );
				const mesh = new THREE.Mesh( geometry, material );

				const wireGeo = new THREE.EdgesGeometry( geometry );
				const wireMat = new THREE.LineBasicMaterial( { color: 0xffe0b2 } );
				const wireframe = new THREE.LineSegments( wireGeo, wireMat );
				wireframe.renderOrder = 3;

				occluderGroup.add( mesh );
				occluderGroup.add( wireframe );

				block.mesh = mesh;
				block.wireframe = wireframe;

				occluderBlocks.push( block );
				selectedOccluderIndex = occluderBlocks.length - 1;
				applyOccluderMaterialMode( block );
				syncOccluderSelect();
				updateUiStatus();
				return block;

			}

			function estimateOccluderDistance( dirs ) {

				const centerDir = new THREE.Vector3();
				for ( const d of dirs ) centerDir.add( d );
				if ( centerDir.lengthSq() < 1e-6 ) return 180;
				centerDir.normalize();

				const horizDir = new THREE.Vector3( centerDir.x, 0, centerDir.z );
				if ( horizDir.lengthSq() < 1e-6 ) return 180;
				horizDir.normalize();

				if ( floorPolygons.length > 0 ) {

					let minDist = Infinity;
					for ( const poly of floorPolygons ) {

						for ( const p of poly ) {

							const proj = p.x * horizDir.x + p.z * horizDir.z;
							if ( proj > 40 ) {

								const perp = Math.abs( p.x * - horizDir.z + p.z * horizDir.x );
								if ( perp < 180 && proj < minDist ) minDist = proj;

							}

						}

					}

					if ( Number.isFinite( minDist ) ) {

						return Math.round( THREE.MathUtils.clamp( minDist - 10, 40, 780 ) / 5 ) * 5;

					}

				}

				return 180;

			}

			function generateOccluderFromPending() {

				if ( pendingOccluderPoints.length < 3 ) return;

				const pts = pendingOccluderPoints.map( ( p ) => p.clone() );
				pendingOccluderPoints = [];
				clearPendingOccluderVisuals();

				if ( occluderCreateType === 'silhouette' ) {

					addOccluderBlock( {
						type: 'silhouette',
						dirs: pts,
						distance: estimateOccluderDistance( pts ),
						thickness: 0,
						yawDeg: 0,
						pitchDeg: 0,
					} );

				} else {

					addOccluderBlock( {
						type: 'floor',
						points: pts,
						height: 120,
						widthScale: 1,
						baseOffset: 0,
						offsetRadial: 0,
						offsetLateral: 0,
					} );

				}

			}

			function rebuildOccluderBlock( index ) {

				const block = occluderBlocks[ index ];
				if ( ! block ) return;

				const newGeo = buildOccluderBlockGeometry( block );
				block.mesh.geometry.dispose();
				block.mesh.geometry = newGeo;
				block._cachedFloorObstacle = null;
				block._cachedSilhouetteBandKey = null;
				block._cachedSilhouetteObstacle = null;

				block.wireframe.geometry.dispose();
				block.wireframe.geometry = new THREE.EdgesGeometry( newGeo );

				if ( ui && ui.occluderSelect && ui.occluderSelect.options[ index ] ) {

					ui.occluderSelect.options[ index ].textContent = formatOccluderLabel( block );

				}

			}

			function removeSelectedOccluder() {

				if ( selectedOccluderIndex < 0 || selectedOccluderIndex >= occluderBlocks.length ) return;

				const [ removed ] = occluderBlocks.splice( selectedOccluderIndex, 1 );
				occluderGroup.remove( removed.mesh );
				occluderGroup.remove( removed.wireframe );
				removed.mesh.geometry.dispose();
				removed.mesh.material.dispose();
				removed.wireframe.geometry.dispose();
				removed.wireframe.material.dispose();

				if ( occluderBlocks.length === 0 ) {

					selectedOccluderIndex = - 1;

				} else if ( selectedOccluderIndex >= occluderBlocks.length ) {

					selectedOccluderIndex = occluderBlocks.length - 1;

				}

				syncOccluderSelect();
				updateUiStatus();

			}

			function clearAllOccluders() {

				if ( sceneObjectManager ) {

					sceneObjectManager.clearAllObjects();

				}

				pendingOccluderPoints = [];
				clearPendingOccluderVisuals();
				selectedOccluderIndex = - 1;
				occluderCounter = 0;
				updateUiStatus();

			}

			function addPendingMirrorMarker( dir ) {

				const markerGeo = new THREE.SphereGeometry( 3.2, 16, 16 );
				const markerMat = new THREE.MeshBasicMaterial( { color: 0x00e5ff } );
				const marker = new THREE.Mesh( markerGeo, markerMat );
				marker.position.copy( dir ).multiplyScalar( MIRROR_MARKER_RADIUS );
				marker.renderOrder = 4;
				pendingMirrorMarkersGroup.add( marker );

			}

			function updatePendingMirrorOutline() {

				if ( pendingMirrorOutline ) {

					scene.remove( pendingMirrorOutline );
					pendingMirrorOutline.geometry.dispose();
					pendingMirrorOutline.material.dispose();
					pendingMirrorOutline = null;

				}

				if ( pendingMirrorDirs.length < 2 ) return;

				const pts = pendingMirrorDirs.map( ( d ) => d.clone().multiplyScalar( MIRROR_MARKER_RADIUS ) );
				const linePoints = pts.length >= 3 ? [ ...pts, pts[ 0 ] ] : pts;

				const lineGeo = new THREE.BufferGeometry().setFromPoints( linePoints );
				const lineMat = new THREE.LineBasicMaterial( { color: 0x00e5ff } );
				pendingMirrorOutline = new THREE.Line( lineGeo, lineMat );
				pendingMirrorOutline.renderOrder = 4;
				scene.add( pendingMirrorOutline );

			}

			function rebuildPendingMirrorMarkers() {

				while ( pendingMirrorMarkersGroup.children.length > 0 ) {

					const child = pendingMirrorMarkersGroup.children.pop();
					child.geometry.dispose();
					child.material.dispose();

				}
				for ( const dir of pendingMirrorDirs ) {

					addPendingMirrorMarker( dir );

				}

			}

			function clearPendingMirrorVisuals() {

				while ( pendingMirrorMarkersGroup.children.length > 0 ) {

					const child = pendingMirrorMarkersGroup.children.pop();
					child.geometry.dispose();
					child.material.dispose();

				}

				if ( pendingMirrorOutline ) {

					scene.remove( pendingMirrorOutline );
					pendingMirrorOutline.geometry.dispose();
					pendingMirrorOutline.material.dispose();
					pendingMirrorOutline = null;

				}

			}

			function disposeSingleReflectionRuntime( runtime ) {

				if ( ! runtime ) return;
				if ( runtime.outline ) {

					scene.remove( runtime.outline );
					runtime.outline.geometry.dispose();
					runtime.outline.material.dispose();
					runtime.outline = null;

				}
				if ( runtime.mesh ) {

					scene.remove( runtime.mesh );
					if ( runtime.mesh.geometry ) runtime.mesh.geometry.dispose();
					if ( runtime.mesh.dispose ) runtime.mesh.dispose();
					runtime.mesh = null;

				}

			}

			function disposeAllReflectionRuntimes() {

				while ( reflectionRuntimes.length > 0 ) {

					disposeSingleReflectionRuntime( reflectionRuntimes.pop() );

				}

			}

			function isReflectionOutlineVisible() {

				if ( visualization.showStudioMenu ) {

					if ( interactionMode !== 'mirror' ) return false;
					return ui && ui.toggleMirrorOutline ? ui.toggleMirrorOutline.checked : true;

				}
				return Boolean( visualization.showMirrorOutline );

			}

			function createMirrorReflectorMesh( geometry, initialOpacity = 1.0 ) {

				const mesh = new THREE.Mesh( geometry );
				mesh.renderOrder = 2;

				const reflectionCameras = new WeakMap();
				const reflectorPlane = new THREE.Plane();
				const normal = new THREE.Vector3();
				const reflectorWorldPosition = new THREE.Vector3();
				const cameraWorldPosition = new THREE.Vector3();
				const rotationMatrix = new THREE.Matrix4();
				const lookAtPosition = new THREE.Vector3( 0, 0, - 1 );
				const clipPlane = new THREE.Vector4();
				const view = new THREE.Vector3();
				const target = new THREE.Vector3();
				const q = new THREE.Vector4();
				const textureMatrix = new THREE.Matrix4();
				const prevClearColor = new THREE.Color();
				const hiddenObjectsBuffer = [];
				const prevVisibilityBuffer = [];

				const computeMirrorRenderTargetSize = () => {

					const dpr = renderer.getPixelRatio();
					const w = Math.min( MIRROR_RT_MAX_SIZE, Math.max( 256, Math.floor( window.innerWidth * dpr * MIRROR_RT_SCALE ) ) );
					const h = Math.min( MIRROR_RT_MAX_SIZE, Math.max( 256, Math.floor( window.innerHeight * dpr * MIRROR_RT_SCALE ) ) );
					return { w, h };

				};

				const initialSize = computeMirrorRenderTargetSize();
				const renderTarget = new THREE.WebGLRenderTarget( initialSize.w, initialSize.h, {
					samples: MIRROR_RT_SAMPLES,
					type: THREE.UnsignedByteType,
				} );

				const material = new THREE.ShaderMaterial( {
					uniforms: {
						tDiffuse: { value: renderTarget.texture },
						textureMatrix: { value: textureMatrix },
						opacity: { value: initialOpacity },
					},
					vertexShader: /* glsl */`
						uniform mat4 textureMatrix;
						varying vec4 vUv;

						#include <common>
						#include <logdepthbuf_pars_vertex>

						void main() {

							vUv = textureMatrix * vec4( position, 1.0 );
							gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

							#include <logdepthbuf_vertex>

						}
					`,
					fragmentShader: /* glsl */`
						uniform sampler2D tDiffuse;
						uniform float opacity;
						varying vec4 vUv;

						#include <logdepthbuf_pars_fragment>

						void main() {

							#include <logdepthbuf_fragment>

							vec4 base = texture2DProj( tDiffuse, vUv );
							if ( base.a < 0.01 ) discard;

							vec3 unpremul = base.rgb / base.a;
							gl_FragColor = vec4( unpremul, base.a * opacity );

							#include <tonemapping_fragment>
							#include <colorspace_fragment>

						}
					`,
					transparent: true,
					depthWrite: false,
					side: THREE.DoubleSide,
				} );

				mesh.material = material;

				mesh.getReflectionCamera = function ( cam ) {

					let reflectionCamera = reflectionCameras.get( cam );
					if ( reflectionCamera === undefined ) {

						reflectionCamera = cam.clone();
						reflectionCameras.set( cam, reflectionCamera );

					}
					return reflectionCamera;

				};

				mesh.resizeRenderTarget = function () {

					const { w, h } = computeMirrorRenderTargetSize();
					renderTarget.setSize( w, h );

				};

				mesh.dispose = function () {

					renderTarget.dispose();
					material.dispose();

				};

				mesh.onBeforeRender = function ( curRenderer, curScene, curCamera ) {

					const reflectionCamera = this.getReflectionCamera( curCamera );

					reflectorWorldPosition.setFromMatrixPosition( mesh.matrixWorld );
					cameraWorldPosition.setFromMatrixPosition( curCamera.matrixWorld );

					rotationMatrix.extractRotation( mesh.matrixWorld );
					normal.set( 0, 0, 1 );
					normal.applyMatrix4( rotationMatrix );

					view.subVectors( reflectorWorldPosition, cameraWorldPosition );
					if ( view.dot( normal ) > 0 ) return;

					view.reflect( normal ).negate();
					view.add( reflectorWorldPosition );

					rotationMatrix.extractRotation( curCamera.matrixWorld );
					lookAtPosition.set( 0, 0, - 1 );
					lookAtPosition.applyMatrix4( rotationMatrix );
					lookAtPosition.add( cameraWorldPosition );

					target.subVectors( reflectorWorldPosition, lookAtPosition );
					target.reflect( normal ).negate();
					target.add( reflectorWorldPosition );

					reflectionCamera.position.copy( view );
					reflectionCamera.up.set( 0, 1, 0 );
					reflectionCamera.up.applyMatrix4( rotationMatrix );
					reflectionCamera.up.reflect( normal );
					reflectionCamera.lookAt( target );
					reflectionCamera.far = curCamera.far;

					reflectionCamera.updateMatrixWorld();
					reflectionCamera.projectionMatrix.copy( curCamera.projectionMatrix );

					reflectionCamera.projectionMatrix.elements[ 8 ] *= - 1;
					reflectionCamera.projectionMatrix.elements[ 12 ] *= - 1;

					textureMatrix.set(
						0.5, 0.0, 0.0, 0.5,
						0.0, 0.5, 0.0, 0.5,
						0.0, 0.0, 0.5, 0.5,
						0.0, 0.0, 0.0, 1.0
					);
					textureMatrix.multiply( reflectionCamera.projectionMatrix );
					textureMatrix.multiply( reflectionCamera.matrixWorldInverse );
					textureMatrix.multiply( mesh.matrixWorld );

					reflectorPlane.setFromNormalAndCoplanarPoint( normal, reflectorWorldPosition );
					reflectorPlane.applyMatrix4( reflectionCamera.matrixWorldInverse );
					clipPlane.set( reflectorPlane.normal.x, reflectorPlane.normal.y, reflectorPlane.normal.z, reflectorPlane.constant );

					const projectionMatrix = reflectionCamera.projectionMatrix;
					q.x = ( Math.sign( clipPlane.x ) + projectionMatrix.elements[ 8 ] ) / projectionMatrix.elements[ 0 ];
					q.y = ( Math.sign( clipPlane.y ) + projectionMatrix.elements[ 9 ] ) / projectionMatrix.elements[ 5 ];
					q.z = - 1.0;
					q.w = ( 1.0 + projectionMatrix.elements[ 10 ] ) / projectionMatrix.elements[ 14 ];

					clipPlane.multiplyScalar( 2.0 / clipPlane.dot( q ) );
					projectionMatrix.elements[ 2 ] = clipPlane.x;
					projectionMatrix.elements[ 6 ] = clipPlane.y;
					projectionMatrix.elements[ 10 ] = clipPlane.z + 1.0 - 0.003;
					projectionMatrix.elements[ 14 ] = clipPlane.w;

					// Oculta a esfera 360° e os guias para refletir apenas o avatar e objetos 3D (sem alocar arrays por frame)
					hiddenObjectsBuffer.length = 0;
					prevVisibilityBuffer.length = 0;
					const hideCandidate = ( obj ) => {

						if ( obj ) {

							hiddenObjectsBuffer.push( obj );
							prevVisibilityBuffer.push( obj.visible );
							obj.visible = false;

						}

					};
					hideCandidate( sphereMesh );
					hideCandidate( floorMesh );
					hideCandidate( floorShadowMesh );
					hideCandidate( floorWireframe );
					hideCandidate( pendingMarkersGroup );
					hideCandidate( pendingOutline );
					hideCandidate( walkTargetRing );
					hideCandidate( walkPathLine );
					hideCandidate( walkPathMarkersGroup );
					hideCandidate( pendingMirrorMarkersGroup );
					hideCandidate( pendingMirrorOutline );
					if ( floorVertexEditor && floorVertexEditor.getRootGroup ) hideCandidate( floorVertexEditor.getRootGroup() );
					if ( reflectionVertexEditor && reflectionVertexEditor.getRootGroup ) hideCandidate( reflectionVertexEditor.getRootGroup() );
					if ( lightingManager && lightingManager.getHelpersGroup ) hideCandidate( lightingManager.getHelpersGroup() );
					for ( let r = 0; r < reflectionRuntimes.length; r ++ ) {

						hideCandidate( reflectionRuntimes[ r ].outline );
						if ( reflectionRuntimes[ r ].mesh && reflectionRuntimes[ r ].mesh !== mesh ) {

							hideCandidate( reflectionRuntimes[ r ].mesh );

						}

					}
					mesh.visible = false;

					const currentRenderTarget = curRenderer.getRenderTarget();
					const currentXrEnabled = curRenderer.xr.enabled;
					const currentShadowAutoUpdate = curRenderer.shadowMap.autoUpdate;

					curRenderer.getClearColor( prevClearColor );
					const prevClearAlpha = curRenderer.getClearAlpha();

					curRenderer.xr.enabled = false;
					curRenderer.shadowMap.autoUpdate = false;
					curRenderer.setClearColor( 0x000000, 0 );
					curRenderer.setRenderTarget( renderTarget );
					curRenderer.state.buffers.depth.setMask( true );
					curRenderer.clear();
					curRenderer.render( curScene, reflectionCamera );

					curRenderer.setClearColor( prevClearColor, prevClearAlpha );
					curRenderer.xr.enabled = currentXrEnabled;
					curRenderer.shadowMap.autoUpdate = currentShadowAutoUpdate;
					curRenderer.setRenderTarget( currentRenderTarget );

					const viewport = curCamera.viewport;
					if ( viewport !== undefined ) {

						curRenderer.state.viewport( viewport );

					}

					for ( let i = 0; i < hiddenObjectsBuffer.length; i ++ ) {

						hiddenObjectsBuffer[ i ].visible = prevVisibilityBuffer[ i ];

					}
					mesh.visible = true;

				};

				return mesh;

			}

			function estimateMirrorDistance( centerDir ) {

				const horizDir = new THREE.Vector3( centerDir.x, 0, centerDir.z );
				if ( horizDir.lengthSq() < 1e-6 ) return 280;
				horizDir.normalize();

				if ( floorPolygons.length > 0 ) {

					let maxProj = 0;
					for ( const poly of floorPolygons ) {

						for ( const p of poly ) {

							const proj = p.x * horizDir.x + p.z * horizDir.z;
							if ( proj > maxProj ) maxProj = proj;

						}

					}

					if ( maxProj > 40 ) {

						return Math.round( THREE.MathUtils.clamp( maxProj + 15, 80, 460 ) / 5 ) * 5;

					}

				}

				return 280;

			}

			function generateMirrorFromPending() {

				if ( pendingMirrorDirs.length < 3 ) return;

				const centerDir = new THREE.Vector3();
				for ( const d of pendingMirrorDirs ) centerDir.add( d );
				if ( centerDir.lengthSq() < 1e-6 ) centerDir.set( 0, 0, - 1 );
				centerDir.normalize();

				const estimatedDistance = estimateMirrorDistance( centerDir );
				const dirsInput = pendingMirrorDirs.map( ( d ) => ( { x: d.x, y: d.y, z: d.z } ) );

				const result = createReflectionUseCase.execute( {
					reflections,
					dirs: dirsInput,
					options: {
						distance: estimatedDistance,
						yawDeg: 0,
						opacity: 1.0,
						enabled: true,
					},
				} );

				if ( ! result.ok ) {

					showReflectionEditorFeedback( result.error.message );
					return;

				}

				reflections = result.value.reflections;
				selectedReflectionIndex = result.value.createdIndex;
				pendingMirrorDirs = [];
				clearPendingMirrorVisuals();

				syncAllReflectionRuntimes();
				if ( reflectionVertexEditor ) {

					reflectionVertexEditor.setSelectedReflectionIndex( selectedReflectionIndex );
					reflectionVertexEditor.syncHandles();

				}
				syncReflectionSelect();
				syncSelectedReflectionControls();
				updateUiStatus();
				showReflectionEditorFeedback( `${ result.value.created.name } criado! Ajuste os pontos ou marque outro reflexo.` );

			}

			function syncAllReflectionRuntimes() {

				const outlineVisible = isReflectionOutlineVisible();

				// Remove extra runtimes if reflections were deleted
				while ( reflectionRuntimes.length > reflections.length ) {

					disposeSingleReflectionRuntime( reflectionRuntimes.pop() );

				}

				for ( let i = 0; i < reflections.length; i ++ ) {

					const config = reflections[ i ];
					const projection = computeReflectionPlaneProjection( config );
					if ( ! projection ) continue;

					const mirrorGeo = buildReflectionShapeGeometry( projection );
					const outlinePts = [ ...projection.worldPoints, projection.worldPoints[ 0 ] ];

					let runtime = reflectionRuntimes[ i ];
					if ( ! runtime ) {

						const mesh = createMirrorReflectorMesh( mirrorGeo, config.opacity );
						scene.add( mesh );

						const outlineGeo = new THREE.BufferGeometry().setFromPoints( outlinePts );
						const outlineMat = new THREE.LineBasicMaterial( { color: 0x00e5ff } );
						const outline = new THREE.Line( outlineGeo, outlineMat );
						outline.renderOrder = 3;
						scene.add( outline );

						runtime = { id: config.id, mesh, outline };
						reflectionRuntimes[ i ] = runtime;

					} else {

						runtime.id = config.id;
						if ( runtime.mesh.geometry ) runtime.mesh.geometry.dispose();
						runtime.mesh.geometry = mirrorGeo;
						if ( runtime.mesh.material && runtime.mesh.material.uniforms.opacity ) {

							runtime.mesh.material.uniforms.opacity.value = config.opacity;

						}

						runtime.outline.geometry.dispose();
						runtime.outline.geometry = new THREE.BufferGeometry().setFromPoints( outlinePts );

					}

					runtime.mesh.position.copy( projection.planePoint );
					runtime.mesh.quaternion.setFromRotationMatrix( projection.basisMatrix );
					runtime.mesh.visible = Boolean( config.enabled );
					runtime.outline.visible = outlineVisible;

				}

			}

			function getNormalizedCoords( event ) {

				return {
					x: ( event.clientX / window.innerWidth ) * 2 - 1,
					y: - ( event.clientY / window.innerHeight ) * 2 + 1,
				};

			}

			function isMoving( coord ) {

				return Math.abs( pointerDownCoord.x - coord.x ) > DRAG_THRESHOLD
					|| Math.abs( pointerDownCoord.y - coord.y ) > DRAG_THRESHOLD;

			}

			function handleCanvasClick( coord ) {

				pointerCurrentCoord.set( coord.x, coord.y );
				raycaster.setFromCamera( pointerCurrentCoord, camera );

				if ( interactionMode === 'mark' ) {

					const hitPoint = projectClickToFloorPlane( raycaster.ray );
					if ( ! hitPoint ) return;

					// Se clicar perto do primeiro ponto com >= 3 pontos, fecha e gera o chão
					if ( pendingPoints.length >= 3 && hitPoint.distanceTo( pendingPoints[ 0 ] ) <= FIRST_POINT_CLOSE_THRESHOLD ) {

						generateFloorFromPending();
						return;

					}

					pendingPoints.push( hitPoint );
					addPendingMarker( hitPoint );
					updatePendingOutline();
					updateUiStatus();

				} else if ( interactionMode === 'mirror' ) {

					const hits = raycaster.intersectObject( sphereMesh, false );
					if ( hits.length === 0 ) return;

					const dir = hits[ 0 ].point.clone().normalize();

					if ( pendingMirrorDirs.length >= 3 ) {

						const firstPt = pendingMirrorDirs[ 0 ].clone().multiplyScalar( MIRROR_MARKER_RADIUS );
						const curPt = dir.clone().multiplyScalar( MIRROR_MARKER_RADIUS );
						if ( curPt.distanceTo( firstPt ) <= FIRST_POINT_CLOSE_THRESHOLD ) {

							generateMirrorFromPending();
							return;

						}

					}

					pendingMirrorDirs.push( dir );
					addPendingMirrorMarker( dir );
					updatePendingMirrorOutline();
					if ( reflectionVertexEditor ) reflectionVertexEditor.syncHandles();
					updateUiStatus();

				} else if ( interactionMode === 'occluder' ) {

					if ( sceneObjectManager ) {

						sceneObjectManager.handleCanvasClick( coord );

					}

				} else if ( interactionMode === 'interaction' ) {

					if ( interactiveObjectManager ) {

						interactiveObjectManager.handleCanvasClick( coord );

					}

				} else if ( interactionMode === 'walk' ) {

					if ( floorPolygons.length === 0 || ! floorNavMesh ) return;

					// 1. Check if the user clicked an Interactive Object (or individual 3D Velário candle) first
					if ( interactiveObjectManager ) {

						const pickedCandle = velarioManager ? velarioManager.pickCandleIn3D( raycaster ) : null;
						const pickedInteraction = interactiveObjectManager.pickInteractiveObject( raycaster );
						if ( pickedInteraction ) {

							const avatarPos2D = { x: avatarRoot.position.x, z: avatarRoot.position.z };
							const targetPoint3D = new THREE.Vector3(
								pickedInteraction.center.x,
								floorNavMesh.floorY,
								pickedInteraction.center.z
							);
							const midPos = avatarRoot.position.clone().lerp( targetPoint3D, 0.5 );
							const avatarEffHeight = getAvatarEffectiveHeight( midPos );
							const avatarRadius = Math.max(
								getAvatarEffectiveRadius( avatarRoot.position ),
								getAvatarEffectiveRadius( midPos )
							);
							const obstacleClearance = avatarRadius * 1.35;
							const obstacles = getOccluderObstaclesForPathfinding( floorNavMesh.floorY, avatarEffHeight, avatarRadius );
							const camRef = controls ? controls.target : ( camera ? camera.position : null );
							const camRadius = camRef ? CAMERA_OBSTACLE_RADIUS + getCameraPassClearance( avatarRadius ) : 0;

							const resolved = interactiveObjectManager.resolveApproachDestination(
								pickedInteraction,
								avatarPos2D,
								floorNavMesh,
								obstacles,
								obstacleClearance,
								camRef ? { x: camRef.x, z: camRef.z } : undefined,
								camRadius
							);

							if ( resolved ) {

								const faceYawRad = computeFacingYawRad( resolved.destination, resolved.faceTarget );
								interactiveObjectManager.setActiveTargetObjectId( pickedInteraction.config.id );

								if ( resolved.alreadyInRange ) {

									clearWalkNavigation();
									pendingInteractionTarget = null;
									targetArrivalFaceYaw = faceYawRad;
									interactiveObjectManager.emitArrivalEvent( pickedInteraction, {
										x: avatarRoot.position.x,
										y: avatarRoot.position.y,
										z: avatarRoot.position.z,
									} );
									if ( velarioManager && pickedCandle && pickedCandle.standId === pickedInteraction.config.id ) {

										velarioManager.emitCandlePickedIn3D( pickedCandle );

									}
									return;

								}

								const destVec = new THREE.Vector3(
									resolved.destination.x,
									floorNavMesh.floorY,
									resolved.destination.z
								);
								const path = findNavPath(
									floorNavMesh,
									avatarRoot.position,
									destVec,
									{
										goalFaceIndex: - 1,
										cornerInset: Math.max( 18.0, avatarRadius * 0.85 ),
										turnRadius: 48.0,
										obstacles,
										obstacleClearance,
									}
								);

								if ( path && path.length > 0 ) {

									targetArrivalFaceYaw = null;
									pendingInteractionTarget = {
										picked: pickedInteraction,
										faceYawRad,
										pickedCandle: pickedCandle && pickedCandle.standId === pickedInteraction.config.id
											? pickedCandle
											: null,
									};
									walkPath = path.map( ( p ) => {

										const v = new THREE.Vector3( p.x, p.y, p.z );
										v.isCurve = Boolean( p.isCurve );
										return v;

									} );
									walkTarget = walkPath[ walkPath.length - 1 ].clone();
									walkTargetRing.position.copy( walkTarget );
									walkTargetRing.position.y += 1.5;
									walkTargetRing.visible = true;
									updateWalkPathVisual();
									return;

								}

							}

						}

					}

					// Regular floor click cancels any pending interaction target
					pendingInteractionTarget = null;
					targetArrivalFaceYaw = null;
					if ( interactiveObjectManager ) {

						interactiveObjectManager.setActiveTargetObjectId( null );

					}

					const wasVisible = floorMesh.visible;
					floorMesh.visible = true;
					const hits = raycaster.intersectObject( floorMesh, false );
					floorMesh.visible = wasVisible;

					if ( hits.length > 0 ) {

						const hit = hits[ 0 ];
						if ( isPointUnderCameraZone( hit.point, floorNavMesh.floorY ) ) return;

						const midPos = avatarRoot.position.clone().lerp( hit.point, 0.5 );
						const avatarEffHeight = getAvatarEffectiveHeight( midPos );
						const avatarRadius = Math.max(
							getAvatarEffectiveRadius( avatarRoot.position ),
							getAvatarEffectiveRadius( midPos )
						);
						// Folga ("suspiro") = metade da largura do avatar + 35% de margem para braço e ombro
						const obstacleClearance = avatarRadius * 1.35;
						const obstacles = getOccluderObstaclesForPathfinding( floorNavMesh.floorY, avatarEffHeight, avatarRadius );
						const path = findNavPath(
							floorNavMesh,
							avatarRoot.position,
							hit.point,
							{
								goalFaceIndex: typeof hit.faceIndex === 'number' ? hit.faceIndex : - 1,
								cornerInset: Math.max( 18.0, avatarRadius * 0.85 ),
								turnRadius: 48.0,
								obstacles,
								obstacleClearance,
							}
						);

						if ( path && path.length > 0 ) {

							walkPath = path.map( ( p ) => {

								const v = new THREE.Vector3( p.x, p.y, p.z );
								v.isCurve = Boolean( p.isCurve );
								return v;

							} );
							walkTarget = walkPath[ walkPath.length - 1 ].clone();
							walkTargetRing.position.copy( walkTarget );
							walkTargetRing.position.y += 1.5;
							walkTargetRing.visible = true;
							updateWalkPathVisual();

						} else {

							clearWalkNavigation();

						}

					}

				}

			}

			function setupUi() {

				ui = {
					menuToggleBtn: document.getElementById( 'menu-toggle-btn' ),
					menuToggleIcon: document.getElementById( 'menu-toggle-icon' ),
					menuToggleLabel: document.getElementById( 'menu-toggle-label' ),
					controlPanel: document.getElementById( 'control-panel' ),
					joystickZone: document.getElementById( 'joystick-zone' ),
					joystickBase: document.getElementById( 'joystick-base' ),
					joystickStick: document.getElementById( 'joystick-stick' ),
					cameraJoystickZone: document.getElementById( 'camera-joystick-zone' ),
					cameraJoystickBase: document.getElementById( 'camera-joystick-base' ),
					cameraJoystickStick: document.getElementById( 'camera-joystick-stick' ),
					markingStatus: document.getElementById( 'marking-status' ),
					modeMarkBtn: document.getElementById( 'mode-mark-btn' ),
					modeWalkBtn: document.getElementById( 'mode-walk-btn' ),
					modeMirrorBtn: document.getElementById( 'mode-mirror-btn' ),
					modeOccluderBtn: document.getElementById( 'mode-occluder-btn' ),
					undoPointBtn: document.getElementById( 'undo-point-btn' ),
					generateFloorBtn: document.getElementById( 'generate-floor-btn' ),
					clearFloorBtn: document.getElementById( 'clear-floor-btn' ),
					floorPolygonSelect: document.getElementById( 'floor-polygon-select' ),
					removeFloorPolygonBtn: document.getElementById( 'remove-floor-polygon-btn' ),
					floorEditorHint: document.getElementById( 'floor-editor-hint' ),
					occluderStatus: document.getElementById( 'occluder-status' ),
					occluderTypeSelect: document.getElementById( 'occluder-type-select' ),
					occluderSilhouetteControls: document.getElementById( 'occluder-silhouette-controls' ),
					occluderFloorControls: document.getElementById( 'occluder-floor-controls' ),
					undoOccluderBtn: document.getElementById( 'undo-occluder-btn' ),
					generateOccluderBtn: document.getElementById( 'generate-occluder-btn' ),
					removeOccluderBtn: document.getElementById( 'remove-occluder-btn' ),
					clearOccludersBtn: document.getElementById( 'clear-occluders-btn' ),
					copyOccludersBtn: document.getElementById( 'copy-occluders-btn' ),
					occluderSelect: document.getElementById( 'occluder-select' ),
					occluderDistanceSlider: document.getElementById( 'occluder-distance-slider' ),
					occluderDistanceValue: document.getElementById( 'occluder-distance-value' ),
					occluderThicknessSlider: document.getElementById( 'occluder-thickness-slider' ),
					occluderThicknessValue: document.getElementById( 'occluder-thickness-value' ),
					occluderYawSlider: document.getElementById( 'occluder-yaw-slider' ),
					occluderYawValue: document.getElementById( 'occluder-yaw-value' ),
					occluderPitchSlider: document.getElementById( 'occluder-pitch-slider' ),
					occluderPitchValue: document.getElementById( 'occluder-pitch-value' ),
					occluderHeightSlider: document.getElementById( 'occluder-height-slider' ),
					occluderHeightValue: document.getElementById( 'occluder-height-value' ),
					occluderWidthSlider: document.getElementById( 'occluder-width-slider' ),
					occluderWidthValue: document.getElementById( 'occluder-width-value' ),
					occluderBaseSlider: document.getElementById( 'occluder-base-slider' ),
					occluderBaseValue: document.getElementById( 'occluder-base-value' ),
					occluderOffsetSlider: document.getElementById( 'occluder-offset-slider' ),
					occluderOffsetValue: document.getElementById( 'occluder-offset-value' ),
					occluderLateralSlider: document.getElementById( 'occluder-lateral-slider' ),
					occluderLateralValue: document.getElementById( 'occluder-lateral-value' ),
					occluderMoveUpBtn: document.getElementById( 'occluder-move-up-btn' ),
					occluderMoveDownBtn: document.getElementById( 'occluder-move-down-btn' ),
					occluderMoveFwdBtn: document.getElementById( 'occluder-move-fwd-btn' ),
					occluderMoveBackBtn: document.getElementById( 'occluder-move-back-btn' ),
					occluderMoveLeftBtn: document.getElementById( 'occluder-move-left-btn' ),
					occluderMoveRightBtn: document.getElementById( 'occluder-move-right-btn' ),
					occluderMoveResetBtn: document.getElementById( 'occluder-move-reset-btn' ),
					toggleOccluderPreview: document.getElementById( 'toggle-occluder-preview' ),
					toggleOccluderEnabled: document.getElementById( 'toggle-occluder-enabled' ),
					mirrorStatus: document.getElementById( 'mirror-status' ),
					mirrorSelect: document.getElementById( 'mirror-select' ),
					mirrorNameInput: document.getElementById( 'mirror-name-input' ),
					mirrorEditorHint: document.getElementById( 'mirror-editor-hint' ),
					undoMirrorBtn: document.getElementById( 'undo-mirror-btn' ),
					generateMirrorBtn: document.getElementById( 'generate-mirror-btn' ),
					removeMirrorBtn: document.getElementById( 'remove-mirror-btn' ),
					clearMirrorBtn: document.getElementById( 'clear-mirror-btn' ),
					copyMirrorPointsBtn: document.getElementById( 'copy-mirror-points-btn' ),
					toggleMirror: document.getElementById( 'toggle-mirror' ),
					toggleMirrorOutline: document.getElementById( 'toggle-mirror-outline' ),
					mirrorDistanceSlider: document.getElementById( 'mirror-distance-slider' ),
					mirrorDistanceValue: document.getElementById( 'mirror-distance-value' ),
					mirrorYawSlider: document.getElementById( 'mirror-yaw-slider' ),
					mirrorYawValue: document.getElementById( 'mirror-yaw-value' ),
					mirrorOpacitySlider: document.getElementById( 'mirror-opacity-slider' ),
					mirrorOpacityValue: document.getElementById( 'mirror-opacity-value' ),
					toggleFill: document.getElementById( 'toggle-floor-fill' ),
					toggleEdges: document.getElementById( 'toggle-floor-edges' ),
					toggleAvatar: document.getElementById( 'toggle-avatar' ),
					fovSlider: document.getElementById( 'fov-slider' ),
					fovValue: document.getElementById( 'fov-value' ),
					avatarHeightSlider: document.getElementById( 'avatar-height-slider' ),
					avatarHeightValue: document.getElementById( 'avatar-height-value' ),
					avatarPerspectiveSlider: document.getElementById( 'avatar-perspective-slider' ),
					avatarPerspectiveValue: document.getElementById( 'avatar-perspective-value' ),
					avatarSpeedSlider: document.getElementById( 'avatar-speed-slider' ),
					avatarSpeedValue: document.getElementById( 'avatar-speed-value' ),
					cameraFollowHeightSlider: document.getElementById( 'camera-follow-height-slider' ),
					cameraFollowHeightValue: document.getElementById( 'camera-follow-height-value' ),
					plotTargetSelect: document.getElementById( 'plot-target-select' ),
					pointsOutput: document.getElementById( 'points-output' ),
					copyPointsBtn: document.getElementById( 'copy-points-btn' ),
					applyPointsBtn: document.getElementById( 'apply-points-btn' ),
				};

				setupJoystick();

				if ( ! visualization.showStudioMenu || ! ui.controlPanel ) {

					return;

				}

				if ( ui.menuToggleBtn ) {

					const setMenuOpen = ( isOpen ) => {

						ui.controlPanel.classList.toggle( 'is-collapsed', ! isOpen );
						ui.menuToggleBtn.classList.toggle( 'is-open', isOpen );
						ui.menuToggleBtn.setAttribute( 'aria-expanded', String( isOpen ) );
						if ( ui.menuToggleIcon ) ui.menuToggleIcon.innerHTML = isOpen ? '&#10005;' : '&#9776;';
						if ( ui.menuToggleLabel ) ui.menuToggleLabel.textContent = isOpen ? 'Fechar' : 'Menu';

					};

					ui.menuToggleBtn.addEventListener( 'click', ( e ) => {

						e.stopPropagation();
						const isCurrentlyOpen = ! ui.controlPanel.classList.contains( 'is-collapsed' );
						setMenuOpen( ! isCurrentlyOpen );

					} );

				}

				if ( ui.modeMarkBtn ) {

					ui.modeMarkBtn.addEventListener( 'click', () => {

						interactionMode = 'mark';
						updateUiStatus();

					} );

				}

				if ( ui.modeWalkBtn ) {

					ui.modeWalkBtn.addEventListener( 'click', () => {

						interactionMode = 'walk';
						updateUiStatus();

					} );

				}

				if ( ui.modeMirrorBtn ) {

					ui.modeMirrorBtn.addEventListener( 'click', () => {

						interactionMode = 'mirror';
						updateUiStatus();

					} );

				}

				if ( ui.modeOccluderBtn ) {

					ui.modeOccluderBtn.addEventListener( 'click', () => {

						interactionMode = 'occluder';
						updateUiStatus();

					} );

				}

				if ( ui.undoOccluderBtn ) {

					ui.undoOccluderBtn.addEventListener( 'click', () => {

						if ( pendingOccluderPoints.length === 0 ) return;
						pendingOccluderPoints.pop();
						const lastMarker = pendingOccluderMarkersGroup.children.pop();
						if ( lastMarker ) {

							lastMarker.geometry.dispose();
							lastMarker.material.dispose();

						}
						updatePendingOccluderOutline();
						updateUiStatus();

					} );

				}

				if ( ui.generateOccluderBtn ) {

					ui.generateOccluderBtn.addEventListener( 'click', () => {

						generateOccluderFromPending();

					} );

				}

				if ( ui.removeOccluderBtn ) {

					ui.removeOccluderBtn.addEventListener( 'click', () => {

						removeSelectedOccluder();

					} );

				}

				if ( ui.clearOccludersBtn ) {

					ui.clearOccludersBtn.addEventListener( 'click', () => {

						clearAllOccluders();

					} );

				}

				if ( ui.copyOccludersBtn ) {

					ui.copyOccludersBtn.addEventListener( 'click', async () => {

						if ( occluderBlocks.length === 0 ) return;

						const payload = occluderBlocks.map( ( block ) => {

							if ( block.type === 'silhouette' ) {

								return {
									name: block.name,
									type: 'silhouette',
									distance: block.distance,
									thickness: typeof block.thickness === 'number' ? block.thickness : 0,
									yawDeg: block.yawDeg,
									pitchDeg: typeof block.pitchDeg === 'number' ? block.pitchDeg : 0,
									dirs: block.dirs.map( ( d ) => ( {
										x: Number( d.x.toFixed( 6 ) ),
										y: Number( d.y.toFixed( 6 ) ),
										z: Number( d.z.toFixed( 6 ) ),
									} ) ),
								};

							}

							return {
								name: block.name,
								type: 'floor',
								height: block.height,
								widthScale: typeof block.widthScale === 'number' ? block.widthScale : 1,
								baseOffset: block.baseOffset,
								offsetRadial: block.offsetRadial || 0,
								offsetLateral: block.offsetLateral || 0,
								points: block.points.map( ( p ) => ( {
									x: Number( p.x.toFixed( 3 ) ),
									y: Number( p.y.toFixed( 3 ) ),
									z: Number( p.z.toFixed( 3 ) ),
								} ) ),
							};

						} );
						const text = JSON.stringify( payload, null, 2 );

						try {

							await navigator.clipboard.writeText( text );

						} catch {

							const temp = document.createElement( 'textarea' );
							temp.value = text;
							temp.style.position = 'fixed';
							temp.style.opacity = '0';
							document.body.appendChild( temp );
							temp.select();
							document.execCommand( 'copy' );
							document.body.removeChild( temp );

						}

						const orig = ui.copyOccludersBtn.textContent;
						ui.copyOccludersBtn.textContent = 'Copiado!';
						setTimeout( () => {

							ui.copyOccludersBtn.textContent = orig;

						}, 1400 );

					} );

				}

				// Legacy occluder UI listeners superseded by StudioObjectsPanelView + SceneObjectRuntimeManager

				if ( ui.undoMirrorBtn ) {

					ui.undoMirrorBtn.addEventListener( 'click', () => {

						if ( pendingMirrorDirs.length === 0 ) return;
						pendingMirrorDirs.pop();
						const lastMarker = pendingMirrorMarkersGroup.children.pop();
						if ( lastMarker ) {

							lastMarker.geometry.dispose();
							lastMarker.material.dispose();

						}
						updatePendingMirrorOutline();
						if ( reflectionVertexEditor ) reflectionVertexEditor.syncHandles();
						updateUiStatus();

					} );

				}

				if ( ui.generateMirrorBtn ) {

					ui.generateMirrorBtn.addEventListener( 'click', () => {

						generateMirrorFromPending();

					} );

				}

				if ( ui.removeMirrorBtn ) {

					ui.removeMirrorBtn.addEventListener( 'click', () => {

						if ( selectedReflectionIndex < 0 || selectedReflectionIndex >= reflections.length ) return;
						if ( reflectionVertexEditor ) {

							reflectionVertexEditor.removeReflection( selectedReflectionIndex );
							return;

						}
						const res = removeReflectionUseCase.execute( {
							reflections,
							reflectionIndex: selectedReflectionIndex,
						} );
						if ( ! res.ok ) return;
						reflections = res.value;
						selectedReflectionIndex = reflections.length === 0
							? - 1
							: Math.min( selectedReflectionIndex, reflections.length - 1 );
						syncAllReflectionRuntimes();
						syncReflectionSelect();
						syncSelectedReflectionControls();
						updateUiStatus();

					} );

				}

				if ( ui.clearMirrorBtn ) {

					ui.clearMirrorBtn.addEventListener( 'click', () => {

						pendingMirrorDirs = [];
						reflections = [];
						selectedReflectionIndex = - 1;
						clearPendingMirrorVisuals();
						disposeAllReflectionRuntimes();
						if ( reflectionVertexEditor ) {

							reflectionVertexEditor.setSelectedReflectionIndex( - 1 );
							reflectionVertexEditor.syncHandles();

						}
						syncReflectionSelect();
						syncSelectedReflectionControls();
						updateUiStatus();

					} );

				}

				if ( ui.mirrorSelect ) {

					ui.mirrorSelect.addEventListener( 'change', ( e ) => {

						const idx = parseInt( e.target.value, 10 );
						if ( Number.isNaN( idx ) || idx < 0 || idx >= reflections.length ) return;
						selectedReflectionIndex = idx;
						if ( reflectionVertexEditor ) {

							reflectionVertexEditor.setSelectedReflectionIndex( idx );

						}
						syncSelectedReflectionControls();
						updateUiStatus();

					} );

				}

				if ( ui.mirrorNameInput ) {

					ui.mirrorNameInput.addEventListener( 'input', ( e ) => {

						if ( selectedReflectionIndex < 0 || selectedReflectionIndex >= reflections.length ) return;
						const nextName = e.target.value;
						if ( ! nextName.trim() ) return;
						const res = updateReflectionUseCase.execute( {
							reflections,
							reflectionIndex: selectedReflectionIndex,
							patch: { name: nextName },
						} );
						if ( ! res.ok ) return;
						reflections = res.value;
						syncReflectionSelect();
						updateUiStatus();

					} );

					ui.mirrorNameInput.addEventListener( 'blur', () => {

						const selected = getSelectedReflection();
						if ( selected && ! ui.mirrorNameInput.value.trim() ) {

							ui.mirrorNameInput.value = selected.name;

						}

					} );

				}

				if ( ui.copyMirrorPointsBtn ) {

					ui.copyMirrorPointsBtn.addEventListener( 'click', async () => {

						const selected = getSelectedReflection();
						const dirs = selected ? selected.dirs : pendingMirrorDirs;
						if ( dirs.length === 0 ) return;

						const payload = {
							name: selected ? selected.name : 'Reflexo',
							dirs: dirs.map( ( d ) => ( {
								x: Number( d.x.toFixed( 6 ) ),
								y: Number( d.y.toFixed( 6 ) ),
								z: Number( d.z.toFixed( 6 ) ),
							} ) ),
							distance: selected ? selected.distance : 220,
							yawDeg: selected ? selected.yawDeg : 0,
							opacity: selected ? selected.opacity : 1.0,
						};
						const text = JSON.stringify( payload, null, 2 );

						try {

							await navigator.clipboard.writeText( text );

						} catch {

							const temp = document.createElement( 'textarea' );
							temp.value = text;
							temp.style.position = 'fixed';
							temp.style.opacity = '0';
							document.body.appendChild( temp );
							temp.select();
							document.execCommand( 'copy' );
							document.body.removeChild( temp );

						}

						const orig = ui.copyMirrorPointsBtn.textContent;
						ui.copyMirrorPointsBtn.textContent = 'Copiado!';
						setTimeout( () => {

							ui.copyMirrorPointsBtn.textContent = orig;

						}, 1400 );

					} );

				}

				if ( ui.toggleMirror ) {

					ui.toggleMirror.addEventListener( 'change', ( e ) => {

						if ( selectedReflectionIndex < 0 || selectedReflectionIndex >= reflections.length ) return;
						const res = updateReflectionUseCase.execute( {
							reflections,
							reflectionIndex: selectedReflectionIndex,
							patch: { enabled: e.target.checked },
						} );
						if ( ! res.ok ) return;
						reflections = res.value;
						syncAllReflectionRuntimes();
						syncReflectionSelect();
						updateUiStatus();

					} );

				}

				if ( ui.toggleMirrorOutline ) {

					ui.toggleMirrorOutline.addEventListener( 'change', ( e ) => {

						const visible = e.target.checked;
						for ( const runtime of reflectionRuntimes ) {

							if ( runtime.outline ) runtime.outline.visible = visible;

						}

					} );

				}

				if ( ui.mirrorDistanceSlider ) {

					ui.mirrorDistanceSlider.addEventListener( 'input', ( e ) => {

						if ( selectedReflectionIndex < 0 || selectedReflectionIndex >= reflections.length ) return;
						const distance = parseFloat( e.target.value );
						ui.mirrorDistanceValue.textContent = String( distance );
						const res = updateReflectionUseCase.execute( {
							reflections,
							reflectionIndex: selectedReflectionIndex,
							patch: { distance },
						} );
						if ( ! res.ok ) return;
						reflections = res.value;
						syncAllReflectionRuntimes();
						if ( reflectionVertexEditor ) reflectionVertexEditor.syncHandles();

					} );

				}

				if ( ui.mirrorYawSlider ) {

					ui.mirrorYawSlider.addEventListener( 'input', ( e ) => {

						if ( selectedReflectionIndex < 0 || selectedReflectionIndex >= reflections.length ) return;
						const yawDeg = parseFloat( e.target.value );
						ui.mirrorYawValue.textContent = `${ yawDeg }°`;
						const res = updateReflectionUseCase.execute( {
							reflections,
							reflectionIndex: selectedReflectionIndex,
							patch: { yawDeg },
						} );
						if ( ! res.ok ) return;
						reflections = res.value;
						syncAllReflectionRuntimes();
						if ( reflectionVertexEditor ) reflectionVertexEditor.syncHandles();

					} );

				}

				if ( ui.mirrorOpacitySlider ) {

					ui.mirrorOpacitySlider.addEventListener( 'input', ( e ) => {

						if ( selectedReflectionIndex < 0 || selectedReflectionIndex >= reflections.length ) return;
						const pct = parseFloat( e.target.value );
						const opacity = pct / 100;
						ui.mirrorOpacityValue.textContent = `${ pct }%`;
						const res = updateReflectionUseCase.execute( {
							reflections,
							reflectionIndex: selectedReflectionIndex,
							patch: { opacity },
						} );
						if ( ! res.ok ) return;
						reflections = res.value;
						syncAllReflectionRuntimes();

					} );

				}

				const avatarModelSelect = document.getElementById( 'avatar-model-select' );
				if ( avatarModelSelect ) {

					avatarModelSelect.addEventListener( 'change', ( e ) => {

						loadAvatar( e.target.value );

					} );

				}

				const robotStateSelect = document.getElementById( 'robot-state-select' );
				if ( robotStateSelect ) {

					robotStateSelect.addEventListener( 'change', ( e ) => {

						if ( ! isRobotExpressive ) return;
						robotState = e.target.value;
						fadeToAction( robotState, 0.5 );

					} );

				}

				document.querySelectorAll( '.robot-emote-btn' ).forEach( ( btn ) => {

					btn.addEventListener( 'click', () => {

						if ( ! isRobotExpressive || ! avatarMixer ) return;
						const emoteName = btn.getAttribute( 'data-emote' );
						if ( ! emoteName ) return;

						fadeToAction( emoteName, 0.2 );

						const restoreState = () => {

							avatarMixer.removeEventListener( 'finished', restoreState );
							fadeToAction( robotState, 0.2 );

						};

						avatarMixer.addEventListener( 'finished', restoreState );

					} );

				} );

				ui.undoPointBtn.addEventListener( 'click', () => {

					if ( pendingPoints.length === 0 ) return;
					pendingPoints.pop();
					const lastMarker = pendingMarkersGroup.children.pop();
					if ( lastMarker ) {

						lastMarker.geometry.dispose();
						lastMarker.material.dispose();

					}
					updatePendingOutline();
					if ( floorVertexEditor ) floorVertexEditor.syncHandles();
					updateUiStatus();

				} );

				ui.generateFloorBtn.addEventListener( 'click', () => {

					generateFloorFromPending();

				} );

				ui.clearFloorBtn.addEventListener( 'click', () => {

					pendingPoints = [];
					floorPolygons = [];
					clearPendingVisuals();
					rebuildFloorGeometry( false );

				} );

				if ( ui.floorPolygonSelect ) {

					ui.floorPolygonSelect.addEventListener( 'change', ( e ) => {

						const idx = parseInt( e.target.value, 10 );
						if ( floorVertexEditor && ! Number.isNaN( idx ) ) {

							floorVertexEditor.setSelectedPolygonIndex( idx );

						}

					} );

				}

				if ( ui.removeFloorPolygonBtn ) {

					ui.removeFloorPolygonBtn.addEventListener( 'click', () => {

						if ( ! floorVertexEditor ) return;
						const idx = ui.floorPolygonSelect
							? parseInt( ui.floorPolygonSelect.value, 10 )
							: floorVertexEditor.getSelectedPolygonIndex();
						if ( ! Number.isNaN( idx ) && idx >= 0 ) {

							floorVertexEditor.removePolygon( idx );

						}

					} );

				}

				ui.toggleFill.addEventListener( 'change', ( e ) => {

					if ( floorPolygons.length > 0 ) {

						floorMesh.visible = e.target.checked;

					}

				} );

				ui.toggleEdges.addEventListener( 'change', ( e ) => {

					if ( floorWireframe ) {

						floorWireframe.visible = e.target.checked;

					}

				} );

				ui.toggleAvatar.addEventListener( 'change', ( e ) => {

					if ( floorPolygons.length > 0 ) {

						avatarRoot.visible = e.target.checked;

					}

				} );

				ui.fovSlider.addEventListener( 'input', ( e ) => {

					setCameraFov( MIN_FOV + MAX_FOV - parseFloat( e.target.value ) );

				} );

				ui.avatarHeightSlider.addEventListener( 'input', ( e ) => {

					const val = parseFloat( e.target.value );
					applyAvatarHeight( val );
					ui.avatarHeightValue.textContent = String( val );

				} );

				ui.avatarPerspectiveSlider.addEventListener( 'input', ( e ) => {

					avatarPerspectiveCompPct = parseFloat( e.target.value );
					ui.avatarPerspectiveValue.textContent = `${ avatarPerspectiveCompPct }%`;
					applyAvatarHeight( avatarHeight );

				} );

				ui.avatarSpeedSlider.addEventListener( 'input', ( e ) => {

					walkSpeed = parseFloat( e.target.value );
					ui.avatarSpeedValue.textContent = String( walkSpeed );

				} );

				ui.cameraFollowHeightSlider.addEventListener( 'input', ( e ) => {

					cameraFollowHeightPct = parseFloat( e.target.value );
					ui.cameraFollowHeightValue.textContent = `${ cameraFollowHeightPct }%`;

				} );

				if ( ui.copyPointsBtn && ui.pointsOutput ) {

					ui.copyPointsBtn.addEventListener( 'click', async () => {

						const text = ui.pointsOutput.value.trim();
						if ( ! text ) return;

						try {

							await navigator.clipboard.writeText( text );
							const orig = ui.copyPointsBtn.textContent;
							ui.copyPointsBtn.textContent = 'Copiado!';
							setTimeout( () => {

								ui.copyPointsBtn.textContent = orig;

							}, 1400 );

						} catch {

							ui.pointsOutput.select();

						}

					} );

				}

				if ( ui.plotTargetSelect && ui.pointsOutput ) {

					ui.plotTargetSelect.addEventListener( 'change', () => {

						ui.pointsOutput.placeholder = ui.plotTargetSelect.value === 'occluders'
							? 'Cole aqui o JSON dos Blocos 3D e clique em Plotar Colados...'
							: 'Clique nos pontos do chão e clique em Gerar Chão (ou Enter)...';

					} );

				}

				if ( ui.applyPointsBtn && ui.pointsOutput ) {

					ui.applyPointsBtn.addEventListener( 'click', () => {

						const target = ui.plotTargetSelect ? ui.plotTargetSelect.value : 'floor';

						if ( target === 'occluders' ) {

							const items = parseOccluderBlocksFromText( ui.pointsOutput.value );
							if ( items.length === 0 ) return;

							clearAllOccluders();
							loadOccluderBlocksFromData( items );
							return;

						}

						const parsedPolygons = parsePolygonsFromText( ui.pointsOutput.value );
						if ( parsedPolygons.length === 0 ) return;

						const floorY = parsedPolygons[ 0 ][ 0 ].y;
						floorPolygons = parsedPolygons.map( ( poly ) =>
							poly.map( ( p ) => new THREE.Vector3( p.x, floorY, p.z ) )
						);
						pendingPoints = [];
						clearPendingVisuals();
						rebuildFloorGeometry( true );

					} );

				}

			}

			function bindVirtualJoystick( zone, base, stick, inputState ) {

				if ( ! zone || ! base || ! stick ) return;

				const updateStickFromPointer = ( clientX, clientY ) => {

					const rect = base.getBoundingClientRect();
					const centerX = rect.left + rect.width / 2;
					const centerY = rect.top + rect.height / 2;
					const maxRadius = Math.max( 1, ( rect.width - stick.offsetWidth ) / 2 );

					let dx = clientX - centerX;
					let dy = clientY - centerY;
					const dist = Math.hypot( dx, dy );

					if ( dist > maxRadius ) {

						dx = ( dx / dist ) * maxRadius;
						dy = ( dy / dist ) * maxRadius;

					}

					stick.style.transform = `translate3d(${ dx }px, ${ dy }px, 0)`;
					inputState.x = dx / maxRadius;
					inputState.y = - dy / maxRadius; // cima = positivo

				};

				const resetJoystick = () => {

					inputState.active = false;
					inputState.pointerId = null;
					inputState.x = 0;
					inputState.y = 0;
					zone.classList.remove( 'is-active' );
					stick.style.transform = 'translate3d(0px, 0px, 0px)';

				};

				zone.addEventListener( 'pointerdown', ( event ) => {

					event.preventDefault();
					event.stopPropagation();
					if ( inputState.pointerId !== null ) return;

					inputState.active = true;
					inputState.pointerId = event.pointerId;
					zone.classList.add( 'is-active' );
					zone.setPointerCapture( event.pointerId );
					updateStickFromPointer( event.clientX, event.clientY );

				} );

				zone.addEventListener( 'pointermove', ( event ) => {

					if ( ! inputState.active || event.pointerId !== inputState.pointerId ) return;
					event.preventDefault();
					event.stopPropagation();
					updateStickFromPointer( event.clientX, event.clientY );

				} );

				const handlePointerEnd = ( event ) => {

					if ( event.pointerId !== inputState.pointerId ) return;
					event.stopPropagation();
					if ( zone.hasPointerCapture( event.pointerId ) ) {

						zone.releasePointerCapture( event.pointerId );

					}
					resetJoystick();

				};

				zone.addEventListener( 'pointerup', handlePointerEnd );
				zone.addEventListener( 'pointercancel', handlePointerEnd );
				window.addEventListener( 'blur', resetJoystick );

			}

			function setupJoystick() {

				if ( ! ui ) return;
				bindVirtualJoystick( ui.joystickZone, ui.joystickBase, ui.joystickStick, joystickInput );
				bindVirtualJoystick( ui.cameraJoystickZone, ui.cameraJoystickBase, ui.cameraJoystickStick, cameraJoystickInput );

			}

			function setCameraFov( fov ) {

				const clamped = THREE.MathUtils.clamp( fov, MIN_FOV, MAX_FOV );
				camera.fov = clamped;
				camera.updateProjectionMatrix();

				if ( ui && ui.fovSlider && ui.fovValue ) {

					ui.fovSlider.value = String( Math.round( MIN_FOV + MAX_FOV - clamped ) );
					ui.fovValue.textContent = `${ Math.round( clamped ) }°`;

				}

			}

			function setupEvents() {

				renderer.domElement.addEventListener( 'pointerdown', ( event ) => {

					if ( floorVertexEditor && floorVertexEditor.handlePointerDown( event ) ) {

						event.stopImmediatePropagation();
						return;

					}

					if ( reflectionVertexEditor && reflectionVertexEditor.handlePointerDown( event ) ) {

						event.stopImmediatePropagation();
						return;

					}

					if ( sceneObjectManager && sceneObjectManager.handlePointerDown( event ) ) {

						event.stopImmediatePropagation();
						return;

					}

					if ( interactiveObjectManager && interactiveObjectManager.handlePointerDown( event ) ) {

						event.stopImmediatePropagation();
						return;

					}

					const coord = getNormalizedCoords( event );
					pointerDownCoord.set( coord.x, coord.y );

				}, { capture: true } );

				renderer.domElement.addEventListener( 'pointermove', ( event ) => {

					if ( floorVertexEditor && floorVertexEditor.handlePointerMove( event ) ) {

						event.stopImmediatePropagation();
						return;

					}

					if ( reflectionVertexEditor && reflectionVertexEditor.handlePointerMove( event ) ) {

						event.stopImmediatePropagation();
						return;

					}

					if ( sceneObjectManager && sceneObjectManager.handlePointerMove( event ) ) {

						event.stopImmediatePropagation();
						return;

					}

					if ( interactiveObjectManager && interactiveObjectManager.handlePointerMove( event ) ) {

						event.stopImmediatePropagation();
						return;

					}

					// Desktop hover highlight & pointer cursor for Interactive Objects in walk mode
					if ( interactiveObjectManager && interactionMode === 'walk' && event.pointerType !== 'touch' ) {

						const hoverCoord = getNormalizedCoords( event );
						raycaster.setFromCamera( hoverCoord, camera );
						const hoveredCandle = velarioManager ? velarioManager.setHoveredCandleFromRay( raycaster ) : false;
						const hoveredObj = interactiveObjectManager.pickInteractiveObject( raycaster );
						interactiveObjectManager.setHoveredObjectId( hoveredObj ? hoveredObj.config.id : null );
						renderer.domElement.style.cursor = ( hoveredObj || hoveredCandle ) ? 'pointer' : '';

					}

				}, { capture: true } );

				renderer.domElement.addEventListener( 'pointerup', ( event ) => {

					if ( floorVertexEditor && floorVertexEditor.handlePointerUp( event ) ) {

						event.stopImmediatePropagation();
						return;

					}

					if ( reflectionVertexEditor && reflectionVertexEditor.handlePointerUp( event ) ) {

						event.stopImmediatePropagation();
						return;

					}

					if ( sceneObjectManager && sceneObjectManager.handlePointerUp( event ) ) {

						event.stopImmediatePropagation();
						return;

					}

					if ( interactiveObjectManager && interactiveObjectManager.handlePointerUp( event ) ) {

						event.stopImmediatePropagation();
						return;

					}

					if ( event.button !== 0 && event.pointerType === 'mouse' ) return;
					const coord = getNormalizedCoords( event );
					if ( isMoving( coord ) ) return;
					handleCanvasClick( coord );

				}, { capture: true } );

				renderer.domElement.addEventListener( 'pointercancel', () => {

					if ( floorVertexEditor ) {

						floorVertexEditor.handlePointerCancel();

					}

					if ( reflectionVertexEditor ) {

						reflectionVertexEditor.handlePointerCancel();

					}

					if ( sceneObjectManager ) {

						sceneObjectManager.handlePointerCancel();

					}

					if ( interactiveObjectManager ) {

						interactiveObjectManager.handlePointerCancel();

					}

				} );

				renderer.domElement.addEventListener( 'contextmenu', ( event ) => {

					if ( floorVertexEditor && floorVertexEditor.handleContextMenu( event ) ) {

						return;

					}

					if ( reflectionVertexEditor && reflectionVertexEditor.handleContextMenu( event ) ) {

						return;

					}

					if ( sceneObjectManager ) {

						sceneObjectManager.handleContextMenu( event );

					}

					if ( interactiveObjectManager ) {

						interactiveObjectManager.handleContextMenu( event );

					}

				} );

				renderer.domElement.addEventListener( 'wheel', ( event ) => {

					if ( ( sceneObjectManager && sceneObjectManager.isFree3DCamera() ) ||
						( interactiveObjectManager && interactiveObjectManager.isFree3DCamera() ) ) return;
					event.preventDefault();
					setCameraFov( camera.fov + event.deltaY * 0.03 );

				}, { passive: false } );

				window.addEventListener( 'keydown', ( event ) => {

					if ( ui && ui.pointsOutput && document.activeElement === ui.pointsOutput ) return;

					const activeTag = document.activeElement ? document.activeElement.tagName : '';
					if ( activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT' ) return;

					if ( floorVertexEditor && floorVertexEditor.handleKeyDown( event ) ) {

						return;

					}

					if ( reflectionVertexEditor && reflectionVertexEditor.handleKeyDown( event ) ) {

						return;

					}

					if ( sceneObjectManager && sceneObjectManager.handleKeyDown( event ) ) {

						return;

					}

					if ( interactiveObjectManager && interactiveObjectManager.handleKeyDown( event ) ) {

						return;

					}

					if ( event.code === 'Enter' && interactionMode === 'mark' && pendingPoints.length >= 3 ) {

						event.preventDefault();
						generateFloorFromPending();
						return;

					}

					if ( event.code === 'Enter' && interactionMode === 'mirror' && pendingMirrorDirs.length >= 3 ) {

						event.preventDefault();
						generateMirrorFromPending();
						return;

					}

					pressedKeys.add( event.code );

				} );

				window.addEventListener( 'keyup', ( event ) => {

					pressedKeys.delete( event.code );

				} );

				window.addEventListener( 'resize', onWindowResize );

			}

			function onWindowResize() {

				camera.aspect = window.innerWidth / window.innerHeight;
				camera.updateProjectionMatrix();
				renderer.setSize( window.innerWidth, window.innerHeight );
				for ( const runtime of reflectionRuntimes ) {

					if ( runtime.mesh && runtime.mesh.resizeRenderTarget ) {

						runtime.mesh.resizeRenderTarget();

					}

				}

			}

			function updateAvatarMovement( delta ) {

				if ( ! avatarRoot.visible || floorPolygons.length === 0 ) {

					setAvatarAnimation( 'Idle' );
					return;

				}

				// Movimento por teclado (WASD / Setas) + Joystick virtual
				let forwardInput = 0;
				let rightInput = 0;

				if ( pressedKeys.has( 'KeyW' ) || pressedKeys.has( 'ArrowUp' ) ) forwardInput += 1;
				if ( pressedKeys.has( 'KeyS' ) || pressedKeys.has( 'ArrowDown' ) ) forwardInput -= 1;
				if ( pressedKeys.has( 'KeyD' ) || pressedKeys.has( 'ArrowRight' ) ) rightInput += 1;
				if ( pressedKeys.has( 'KeyA' ) || pressedKeys.has( 'ArrowLeft' ) ) rightInput -= 1;

				const joyMagnitude = Math.hypot( joystickInput.x, joystickInput.y );
				if ( joyMagnitude > JOYSTICK_DEADZONE ) {

					forwardInput += joystickInput.y;
					rightInput += joystickInput.x;

				}

				const inputMagnitude = Math.min( 1, Math.hypot( forwardInput, rightInput ) );
				let speedScale = 1;

				moveVector.set( 0, 0, 0 );

				if ( inputMagnitude > JOYSTICK_DEADZONE ) {

					speedScale = inputMagnitude;
					clearWalkNavigation();
					pendingInteractionTarget = null;
					targetArrivalFaceYaw = null;
					if ( interactiveObjectManager ) {

						interactiveObjectManager.setActiveTargetObjectId( null );

					}

					camera.getWorldDirection( cameraForward );
					cameraForward.y = 0;
					if ( cameraForward.lengthSq() < 1e-6 ) cameraForward.set( 0, 0, 1 );
					cameraForward.normalize();
					cameraRight.crossVectors( cameraForward, WORLD_UP ).normalize();

					const inputAngle = Math.atan2( rightInput, forwardInput );
					const angleDiff = getShortestAngleDiff( inputAngle, lastMovementInputAngle );
					let holdLockedDirection = false;

					if ( ! hasMovementReference || isOrbitDragging || isCameraJoystickActive() ) {

						syncMovementReference( inputAngle );

					} else {

						const cameraFlipped = lockedCameraForward.dot( cameraForward ) < 0;

						if ( cameraFlipped ) {

							lockedWorldDir
								.set( 0, 0, 0 )
								.addScaledVector( lockedCameraForward, Math.cos( lastMovementInputAngle ) )
								.addScaledVector( lockedCameraRight, Math.sin( lastMovementInputAngle ) )
								.normalize();

							candidateMoveVector
								.set( 0, 0, 0 )
								.addScaledVector( cameraForward, forwardInput )
								.addScaledVector( cameraRight, rightInput )
								.normalize();

							if ( candidateMoveVector.dot( lockedWorldDir ) > 0.7 ) {

								syncMovementReference( inputAngle );

							} else if ( angleDiff > 0.45 ) {

								if ( getShortestAngleDiff( inputAngle, pendingInputAngle ) < 0.15 ) {

									pendingAngleHoldTime += delta;

								} else {

									pendingInputAngle = inputAngle;
									pendingAngleHoldTime = 0;

								}

								if ( pendingAngleHoldTime >= 0.25 ) {

									syncMovementReference( inputAngle );

								} else {

									holdLockedDirection = true;

								}

							} else {

								pendingAngleHoldTime = 0;

							}

						} else if ( angleDiff > 0.45 ) {

							syncMovementReference( inputAngle );

						}

					}

					if ( holdLockedDirection ) {

						moveVector.copy( lockedWorldDir );

					} else {

						moveVector
							.addScaledVector( lockedCameraForward, forwardInput )
							.addScaledVector( lockedCameraRight, rightInput )
							.normalize();

					}

				} else if ( walkPath.length > 0 ) {

					hasMovementReference = false;
					pendingAngleHoldTime = 0;

					let remainingStep = walkSpeed * delta;
					let curX = avatarRoot.position.x;
					let curY = avatarRoot.position.y;
					let curZ = avatarRoot.position.z;
					let lastMoveDx = 0;
					let lastMoveDz = 0;
					let moved = false;

					while ( walkPath.length > 0 && remainingStep > 1e-5 ) {

						const wp = walkPath[ 0 ];
						const dx = wp.x - curX;
						const dz = wp.z - curZ;
						const distXZ = Math.hypot( dx, dz );

						if ( distXZ <= remainingStep ) {

							const wpHit = findFloorHitAtXZ( wp.x, wp.z );
							if ( wpHit ) {

								curX = wpHit.point.x;
								curY = wpHit.point.y;
								curZ = wpHit.point.z;

							} else {

								curX = wp.x;
								curY = wp.y;
								curZ = wp.z;

							}

							if ( distXZ > 1e-4 ) {

								lastMoveDx = dx;
								lastMoveDz = dz;
								moved = true;

							}

							remainingStep -= distXZ;
							walkPath.shift();

						} else {

							const dirX = dx / distXZ;
							const dirZ = dz / distXZ;
							let candX = curX + dirX * remainingStep;
							let candZ = curZ + dirZ * remainingStep;

							let hit = findFloorHitAtXZ( candX, candZ );
							if ( ! hit && floorNavMesh ) {

								const nearest = findNearestPointOnNavMesh( floorNavMesh, candX, candZ );
								const maxBridgeDist = ( floorNavMesh.maxGapDistance || 24 ) * 0.6;
								if ( nearest && nearest.distSq <= maxBridgeDist * maxBridgeDist ) {

									hit = { point: new THREE.Vector3( candX, floorNavMesh.floorY, candZ ) };

								}

							}

							if ( hit ) {

								lastMoveDx = hit.point.x - curX;
								lastMoveDz = hit.point.z - curZ;
								curX = hit.point.x;
								curY = hit.point.y;
								curZ = hit.point.z;
								moved = true;
								remainingStep = 0;

							} else {

								clearWalkNavigation();
								setAvatarAnimation( 'Idle' );
								return;

							}

						}

					}

					avatarRoot.position.set( curX, curY, curZ );

					if ( moved && ( lastMoveDx * lastMoveDx + lastMoveDz * lastMoveDz > 1e-6 ) ) {

						const targetYaw = Math.atan2( lastMoveDx, lastMoveDz );
						let diff = targetYaw - avatarRoot.rotation.y;
						while ( diff > Math.PI ) diff -= Math.PI * 2;
						while ( diff < - Math.PI ) diff += Math.PI * 2;
						avatarRoot.rotation.y += diff * ( 1 - Math.exp( - 8 * delta ) );

					}

					if ( walkPath.length === 0 ) {

						const arrivedInteraction = pendingInteractionTarget;
						pendingInteractionTarget = null;
						clearWalkNavigation();
						setAvatarAnimation( 'Idle' );
						followAvatarWithCamera( delta );

						if ( arrivedInteraction ) {

							targetArrivalFaceYaw = computeFacingYawRad(
								{ x: avatarRoot.position.x, z: avatarRoot.position.z },
								{ x: arrivedInteraction.picked.center.x, z: arrivedInteraction.picked.center.z }
							);
							if ( interactiveObjectManager ) {

								interactiveObjectManager.emitArrivalEvent( arrivedInteraction.picked, {
									x: avatarRoot.position.x,
									y: avatarRoot.position.y,
									z: avatarRoot.position.z,
								} );

							}
							if ( velarioManager && arrivedInteraction.pickedCandle ) {

								velarioManager.emitCandlePickedIn3D( arrivedInteraction.pickedCandle );

							}

						}

					} else {

						updateWalkPathVisual();
						setAvatarAnimation( 'Walk' );
						followAvatarWithCamera( delta );

					}
					return;

				} else {

					hasMovementReference = false;
					pendingAngleHoldTime = 0;
					cameraAvoidSide = 0;
					if ( targetArrivalFaceYaw !== null ) {

						let diff = targetArrivalFaceYaw - avatarRoot.rotation.y;
						while ( diff > Math.PI ) diff -= Math.PI * 2;
						while ( diff < - Math.PI ) diff += Math.PI * 2;
						if ( Math.abs( diff ) < 0.015 ) {

							avatarRoot.rotation.y = targetArrivalFaceYaw;
							targetArrivalFaceYaw = null;

						} else {

							avatarRoot.rotation.y += diff * ( 1 - Math.exp( - 10 * delta ) );

						}

					}
					setAvatarAnimation( 'Idle' );
					return;

				}

				const step = walkSpeed * speedScale * delta;
				const curX = avatarRoot.position.x;
				const curZ = avatarRoot.position.z;
				const floorY = floorNavMesh ? floorNavMesh.floorY : avatarRoot.position.y;
				const avatarEffHeight = getAvatarEffectiveHeight( avatarRoot.position );
				const avatarRadius = getAvatarEffectiveRadius( avatarRoot.position );
				const obstacleClearance = Math.max( 10, avatarRadius * 1.15 );
				const obstacles = getOccluderObstaclesForPathfinding( floorY, avatarEffHeight, avatarRadius );

				const steeredDir = applySmoothCameraSteering(
					curX,
					curZ,
					moveVector.x,
					moveVector.z,
					floorY,
					avatarEffHeight,
					avatarRadius
				);
				const rawNextX = curX + steeredDir.x * step;
				const rawNextZ = curZ + steeredDir.z * step;
				const resolved = resolveObstacleCollision2D( curX, curZ, rawNextX, rawNextZ, obstacles, obstacleClearance );
				const nextX = resolved.x;
				const nextZ = resolved.z;

				// Só move se o ponto continuar em cima da geometria demarcada (com ponte para pequenas frestas e deslize na borda)
				let hit = findFloorHitAtXZ( nextX, nextZ );

				if ( ! hit && floorNavMesh && floorNavMesh.maxGapDistance > 0 ) {

					const probeStep = 4;
					for ( let d = step + probeStep; d <= step + floorNavMesh.maxGapDistance; d += probeStep ) {

						const probeX = curX + moveVector.x * d;
						const probeZ = curZ + moveVector.z * d;
						if ( findTriangleAtXZ( floorNavMesh, probeX, probeZ, 1e-2 ) ) {

							hit = { point: new THREE.Vector3( nextX, floorNavMesh.floorY, nextZ ) };
							break;

						}

					}

				}

				if ( ! hit && floorNavMesh ) {

					const slid = findEdgeSlideTarget( floorNavMesh, curX, curZ, nextX - curX, nextZ - curZ );
					if ( slid ) {

						const slidResolved = resolveObstacleCollision2D( curX, curZ, slid.x, slid.z, obstacles, obstacleClearance );
						if ( ! slidResolved.collided || Math.hypot( slidResolved.x - curX, slidResolved.z - curZ ) > 1e-3 ) {

							hit = findFloorHitAtXZ( slidResolved.x, slidResolved.z );

						}

					}

				}

				if ( ! hit ) {

					const fallbackX = resolveObstacleCollision2D( curX, curZ, nextX, curZ, obstacles, obstacleClearance );
					if ( ! fallbackX.collided ) hit = findFloorHitAtXZ( fallbackX.x, fallbackX.z );

				}
				if ( ! hit ) {

					const fallbackZ = resolveObstacleCollision2D( curX, curZ, curX, nextZ, obstacles, obstacleClearance );
					if ( ! fallbackZ.collided ) hit = findFloorHitAtXZ( fallbackZ.x, fallbackZ.z );

				}

				const nextPoint = hit ? hit.point : null;

				if ( nextPoint && ( Math.hypot( nextPoint.x - curX, nextPoint.z - curZ ) > 1e-4 ) ) {

					const movedDx = nextPoint.x - curX;
					const movedDz = nextPoint.z - curZ;
					avatarRoot.position.copy( nextPoint );

					if ( movedDx * movedDx + movedDz * movedDz > 1e-4 ) {

						const targetYaw = Math.atan2( movedDx, movedDz );
						let diff = targetYaw - avatarRoot.rotation.y;
						while ( diff > Math.PI ) diff -= Math.PI * 2;
						while ( diff < - Math.PI ) diff += Math.PI * 2;
						avatarRoot.rotation.y += diff * ( 1 - Math.exp( - 8 * delta ) );

					}

					setAvatarAnimation( 'Walk' );
					followAvatarWithCamera( delta );

				} else {

					setAvatarAnimation( 'Idle' );

				}

			}

			function applySmoothCameraSteering( curX, curZ, dirX, dirZ, floorY, avatarEffHeight, avatarRadius ) {

				const camRef = controls ? controls.target : ( camera ? camera.position : null );
				if ( ! camRef ) {

					cameraAvoidSide = 0;
					return { x: dirX, z: dirZ };

				}

				const avatarMinY = floorY - 5;
				const avatarMaxY = floorY + avatarEffHeight + 5;
				if ( camRef.y < avatarMinY || camRef.y > avatarMaxY ) {

					cameraAvoidSide = 0;
					return { x: dirX, z: dirZ };

				}

				const passRadius = CAMERA_OBSTACLE_RADIUS + getCameraPassClearance( avatarRadius );
				const lookAheadDist = passRadius * 4.0;

				const toCamX = camRef.x - curX;
				const toCamZ = camRef.z - curZ;
				const distToCam = Math.hypot( toCamX, toCamZ );

				if ( distToCam < 1e-4 || distToCam > lookAheadDist ) {

					cameraAvoidSide = 0;
					return { x: dirX, z: dirZ };

				}

				// Projeção da câmera ao longo da direção desejada pelo joystick
				const forwardDist = toCamX * dirX + toCamZ * dirZ;
				if ( forwardDist <= 0 ) {

					// Já passou da câmera (ou está se afastando): retoma suavemente a direção normal
					cameraAvoidSide = 0;
					return { x: dirX, z: dirZ };

				}

				// Distância lateral da reta de movimento até o centro da câmera
				const rightX = - dirZ;
				const rightZ = dirX;
				const signedLat = toCamX * rightX + toCamZ * rightZ;
				const absLat = Math.abs( signedLat );

				// Zona de influência lateral um pouco maior que passRadius para iniciar a curva cedo
				const triggerLat = passRadius * 1.35;
				if ( absLat >= triggerLat ) {

					cameraAvoidSide = 0;
					return { x: dirX, z: dirZ };

				}

				// Escolhe o lado do desvio e mantém consistente para evitar oscilação esquerda/direita
				if ( cameraAvoidSide === 0 ) {

					if ( absLat > 2.5 ) {

						cameraAvoidSide = signedLat > 0 ? - 1 : 1;

					} else {

						const testDist = passRadius * 1.15;
						const leftOk = Boolean( findFloorHitAtXZ( camRef.x - rightX * testDist, camRef.z - rightZ * testDist ) );
						const rightOk = Boolean( findFloorHitAtXZ( camRef.x + rightX * testDist, camRef.z + rightZ * testDist ) );
						if ( rightOk && ! leftOk ) {

							cameraAvoidSide = 1;

						} else if ( leftOk && ! rightOk ) {

							cameraAvoidSide = - 1;

						} else {

							cameraAvoidSide = signedLat >= 0 ? - 1 : 1;

						}

					}

				}

				const ux = toCamX / distToCam;
				const uz = toCamZ / distToCam;
				let px = - uz;
				let pz = ux;
				if ( px * ( rightX * cameraAvoidSide ) + pz * ( rightZ * cameraAvoidSide ) < 0 ) {

					px = - px;
					pz = - pz;

				}

				// Direção tangente ao círculo seguro (passRadius) ao redor da câmera
				let tanX;
				let tanZ;
				if ( distToCam > passRadius + 0.5 ) {

					const sinA = Math.min( 0.999, ( passRadius * 1.04 ) / distToCam );
					const cosA = Math.sqrt( Math.max( 0, 1 - sinA * sinA ) );
					tanX = ux * cosA + px * sinA;
					tanZ = uz * cosA + pz * sinA;

				} else {

					tanX = px * 0.96 - ux * 0.28;
					tanZ = pz * 0.96 - uz * 0.28;
					const tLen = Math.hypot( tanX, tanZ ) || 1;
					tanX /= tLen;
					tanZ /= tLen;

				}

				// Só curva se o vetor atual estiver apontando mais para dentro da câmera do que a tangente
				const currentDotCam = dirX * ux + dirZ * uz;
				const tangentDotCam = tanX * ux + tanZ * uz;
				if ( currentDotCam <= tangentDotCam ) {

					return { x: dirX, z: dirZ };

				}

				const distNorm = Math.max( 0, Math.min( 1, ( lookAheadDist - forwardDist ) / Math.max( 1, lookAheadDist - passRadius ) ) );
				const distWeight = distNorm * distNorm * ( 3 - 2 * distNorm );
				const latNorm = Math.max( 0, Math.min( 1, 1 - absLat / triggerLat ) );
				const latWeight = Math.min( 1, latNorm * 1.35 );
				const blend = Math.max( distWeight * latWeight, distToCam < passRadius * 1.25 ? 0.85 : 0 );

				const outX = dirX * ( 1 - blend ) + tanX * blend;
				const outZ = dirZ * ( 1 - blend ) + tanZ * blend;
				const outLen = Math.hypot( outX, outZ );
				if ( outLen < 1e-5 ) return { x: tanX, z: tanZ };

				return { x: outX / outLen, z: outZ / outLen };

			}

			function getShortestAngleDiff( a, b ) {

				let diff = Math.abs( a - b );
				if ( diff > Math.PI ) diff = Math.PI * 2 - diff;
				return diff;

			}

			function syncMovementReference( inputAngle ) {

				lockedCameraForward.copy( cameraForward );
				lockedCameraRight.copy( cameraRight );
				hasMovementReference = true;
				lastMovementInputAngle = inputAngle;
				pendingInputAngle = inputAngle;
				pendingAngleHoldTime = 0;

			}

			function clampDirectionPitch( dir, fallbackDir, maxDownY ) {

				if ( dir.y >= - maxDownY ) return;

				dir.y = - maxDownY;
				const targetHoriz = Math.sqrt( Math.max( 0, 1 - maxDownY * maxDownY ) );
				let horizLen = Math.hypot( dir.x, dir.z );

				if ( horizLen < 1e-5 ) {

					dir.x = fallbackDir.x;
					dir.z = fallbackDir.z;
					horizLen = Math.hypot( dir.x, dir.z );

				}

				if ( horizLen > 1e-5 ) {

					const scale = targetHoriz / horizLen;
					dir.x *= scale;
					dir.z *= scale;

				} else {

					dir.x = 0;
					dir.z = targetHoriz;

				}

			}

			function isCameraJoystickActive() {

				return cameraJoystickInput.active || Math.hypot( cameraJoystickInput.x, cameraJoystickInput.y ) > JOYSTICK_DEADZONE;

			}

			function updateCameraFromJoystick( delta ) {

				const joyMagnitude = Math.hypot( cameraJoystickInput.x, cameraJoystickInput.y );
				if ( joyMagnitude <= JOYSTICK_DEADZONE ) return;

				const normalizedMag = Math.min( 1, ( joyMagnitude - JOYSTICK_DEADZONE ) / ( 1 - JOYSTICK_DEADZONE ) );
				const scale = normalizedMag / joyMagnitude;
				const inputX = cameraJoystickInput.x * scale;
				const inputY = cameraJoystickInput.y * scale;

				cameraOffset.copy( camera.position ).sub( controls.target );
				const radius = Math.max( 0.001, cameraOffset.length() );
				cameraSpherical.setFromVector3( cameraOffset );

				cameraSpherical.theta -= inputX * CAMERA_JOYSTICK_YAW_SPEED * delta;
				cameraSpherical.phi += inputY * CAMERA_JOYSTICK_PITCH_SPEED * delta;

				const minPhi = controls.minPolarAngle;
				const maxPhi = Math.min( controls.maxPolarAngle, Math.PI - 0.05 );
				cameraSpherical.phi = THREE.MathUtils.clamp( cameraSpherical.phi, minPhi, maxPhi );
				cameraSpherical.radius = radius;

				cameraOffset.setFromSpherical( cameraSpherical );
				camera.position.copy( controls.target ).add( cameraOffset );

			}

			function followAvatarWithCamera( delta ) {

				if ( isCameraJoystickActive() ) return;
				if ( ( sceneObjectManager && sceneObjectManager.isFree3DCamera() ) ||
					( interactiveObjectManager && interactiveObjectManager.isFree3DCamera() ) ) return;

				const effectiveHeight = getAvatarEffectiveHeight();
				followTargetPos.set(
					avatarRoot.position.x,
					avatarRoot.position.y + effectiveHeight * ( cameraFollowHeightPct / 100 ),
					avatarRoot.position.z
				);
				const radius = Math.max( 0.001, camera.position.distanceTo( controls.target ) );
				followCurrentDir.copy( controls.target ).sub( camera.position ).normalize();
				followDesiredDir.copy( followTargetPos ).sub( controls.target ).normalize();
				const maxDownY = Math.cos( controls.minPolarAngle );

				clampDirectionPitch( followDesiredDir, followCurrentDir, maxDownY );
				followCurrentDir.lerp( followDesiredDir, Math.min( 1, delta * 8 ) ).normalize();
				clampDirectionPitch( followCurrentDir, followDesiredDir, maxDownY );

				camera.position.copy( controls.target ).addScaledVector( followCurrentDir, - radius );

			}

			function animate() {

				const delta = Math.min( clock.getDelta(), 0.1 );

				updateAvatarMovement( delta );
				updateCameraFromJoystick( delta );
				if ( avatarRoot.visible ) applyAvatarHeight( avatarHeight );
				if ( avatarMixer ) avatarMixer.update( delta );

				controls.update();
				if ( floorVertexEditor ) floorVertexEditor.updateHandleScales();
				if ( reflectionVertexEditor ) reflectionVertexEditor.updateHandleScales();
				if ( sceneObjectManager ) sceneObjectManager.onFrameUpdate();
				if ( interactiveObjectManager ) {

					const avatarPos2D = avatarRoot && avatarRoot.visible
						? { x: avatarRoot.position.x, z: avatarRoot.position.z }
						: null;
					interactiveObjectManager.updateRuntimeVisuals( avatarPos2D, delta, interactionMode === 'walk' );

				}
				if ( velarioManager ) {

					velarioManager.update( delta );

				}
				renderer.render( scene, camera );

			}

			return {
				loadEnvironment( env, cacheBuster ) {

					applyEnvironmentConfig( env, cacheBuster );

				},
				reloadPanorama( panorama, cacheBuster ) {

					if ( activeEnvironmentConfig ) {

						activeEnvironmentConfig = { ...activeEnvironmentConfig, panorama };

					}
					createPanoramaSphere( panorama, cacheBuster );

				},
				captureEnvironmentSnapshot( baseEnv ) {

					return captureEnvironmentSnapshot( baseEnv );

				},
				captureCameraOrientation() {

					return orientationFromCameraPose(
						{ x: camera.position.x, y: camera.position.y, z: camera.position.z },
						{ x: controls.target.x, y: controls.target.y, z: controls.target.z },
						Math.round( camera.fov )
					);

				},
				setInteractionMode( mode ) {

					if ( mode !== 'mark' && mode !== 'walk' && mode !== 'mirror' && mode !== 'occluder' && mode !== 'interaction' ) {

						return;

					}
					interactionMode = mode;
					if ( interactionMode !== 'walk' ) {

						renderer.domElement.style.cursor = '';

					}
					updateUiStatus();

				},
				getObjectsPort() {

					return sceneObjectManager;

				},
				getInteractionsPort() {

					return interactiveObjectManager;

				},
				getLightingPort() {

					return lightingManager;

				},
				getVotiveStandPort() {

					return velarioManager;

				},
			};
}
