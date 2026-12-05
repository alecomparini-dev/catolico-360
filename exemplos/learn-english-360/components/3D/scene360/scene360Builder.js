import { CreateElementBuilder } from '../../../components/html/createElement/createElementBuilder.js';
import { MeshBasicMaterialBuilder } from '../../../components/3D/material/meshBasicMaterial/meshBasicMaterialBuilder.js';
import { MeshBuilder } from '../../../components/3D/mesh/meshBuilder.js';
import { PerspectiveCameraBuilder } from '../../../components/3D/camera/perspectiveCamera/perspectiveCameraBuilder.js';
import { SceneBuilder } from '../../../components/3D/scene/sceneBuilder.js';
import { SphereGeometryBuilder } from '../../../components/3D/geometry/sphere/sphereGeometryBuilder.js';
import { TextureLoaderBuilder } from '../../../components/3D/textureLoader/textureLoaderBuilder.js';
import { WebGLRendererBuilder } from '../../../components/3D/webGLRenderer/webGLRendererBuilder.js';
import { OrbitControlBuilder } from '../../../components/3D/control/orbitControl/orbitControlBuilder.js';
import { AnimateBuilder } from '../../../components/3D/animate/animateBuilder.js';
import { ZoomBuilder } from '../../../components/3D/zoom/zoomBuilder.js';
import { ResizeBuilder } from '../../../components/3D/resize/resizeBuilder.js';
import { EventBuilder } from '../../../components/html/event/eventBuilder.js';


class Scene360Builder {
    
    #container;
    #scene;
    #texture;
    #geometry;
    #material;
    #mesh;
    #camera;
    #renderer;
    #controls;
    #zoom;

// INITIALIZERS
    #pathTexture;

    constructor(pathTexture) {
        this.#pathTexture = pathTexture;
    }

    get get() { return this.#renderer.build.domElement }
    

//  GET PROPERTIES AREA
    get scene() { return this.#scene }
    get geometry() { return this.#geometry }
    get texture() { return this.#texture }
    get material() { return this.#material }
    get mesh() { return this.#mesh.get }
    get camera() {  return this.#camera; }
    get renderer() { return this.#renderer }
    get controls() { return this.#controls }
    get zoom() { return this.#zoom }


// BUILD AREA
    get build() {
        this.#validate();
        this.#configElements();
        return this;
    }


//  PRIVATE AREA
    #validate = _ => {
        if (this.#pathTexture === undefined)
            throw('PathTexture must be defined');
    }

    #configElements() {
        this.#createSphereGeometry();
        this.#createCamera();
        this.#createTexture();
        this.#createMeshBasicMaterial();
        this.#createMesh();
        this.#createScene();
        this.#createRenderer();
        this.#createOrbitControls();
        this.#createAnimate();
        this.#createZoom();
        this.#createResize();
    }   

    #createSphereGeometry() {
        this.#geometry = new SphereGeometryBuilder()
            .setRadius(500)
            .setWidthSegments(60)
            .setHeightSegments(40)
            .setScale(1,1,-1)
            .build;
    }

    #createCamera() {
        this.#camera = new PerspectiveCameraBuilder()
            .setFieldOfView(50)
            .setAspect(window.innerWidth / window.innerHeight)
            .setNear(1)
            .setFar(1100)
            .setPosition({x: 1, y: 0.6, z: -1.2})
            .build;
    }

    #createTexture() {
        this.#texture = new TextureLoaderBuilder() 
            .setPathTexture(this.#pathTexture)
            .build;
    }

    #createMeshBasicMaterial() {
        this.#material = new MeshBasicMaterialBuilder()
            .setMapTexture(this.#texture)
            // .setBackgroundColor('#717069')
            .build;
    }

    #createMesh() {
        this.#mesh = new MeshBuilder()
            .setGeometry(this.#geometry.get)
            .setMaterial(this.#material.get)
            .build;
    }

    #createScene() {
        this.#scene = new SceneBuilder()
            .setComponent3D(this.#mesh.get)
            .build;     
    }

    #createRenderer() {
        this.#renderer = new WebGLRendererBuilder()
            .setPixelRatio(window.devicePixelRatio)
            .setSize({ width: window.innerWidth, height: window.innerHeight })
            .build;
    }

    #createOrbitControls() {
        this.#controls = new OrbitControlBuilder()
            .setCamera(this.#camera)
            .setRenderer(this.#renderer.get)
            .setDamping(0.05) // da pra fazer em slowmotiong 0.001
            .setRotateSpeed(-0.20)
            .setDisableZoom()
            .build
    }

    #createAnimate() {
        new AnimateBuilder()
            .setScene(this.#scene)
            .setCamera(this.#camera)
            .setRenderer(this.#renderer.get)
            .setOrbitControl(this.#controls)
            .build;
    }

    #createZoom() {
        this.#zoom = new ZoomBuilder()
            .setCamera(this.#camera)
            .setEnableZoom(true)
            .setMaxZoom(90)
            .setMinZoom(0) 
            .setEnumSpeedZoom(ZoomBuilder.enumSpeedZoom.MEDIUM)
            .build;
    }

    #createResize() {
        new ResizeBuilder()
            .setCamera(this.#camera)
            .setRenderer(this.#renderer.get)
            .build;
    }

}

export { Scene360Builder }