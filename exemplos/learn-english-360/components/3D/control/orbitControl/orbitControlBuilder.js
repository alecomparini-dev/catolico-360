
import { Vector3, }  from '../../../../lib/three.js/three.module.min.js';
import { OrbitControls } from '../../../../lib/jsm/controls/OrbitControls.js';

class OrbitControlBuilder {

    #orbitControl;

    #camera;
    #positionCamera;
    #rendererDomElement;
    #damping;
    #rotateSpeed;
    #disableZoom;
    #navigation;

    constructor() { }

    
// BUILD AREA
    get build() { 
        this.#createOrbitControl();
        this.#configDamping();
        this.#configRotateSpeed();
        this.#configDisableZoom();
        this.#configNavigationHandCursor();
        return this.#orbitControl;  
    }


//  SET PROPERTIES AREA
    setCamera(camera) { this.#camera = camera; return this; }
    
    setRenderer({domElement}) { this.#rendererDomElement = domElement; return this; }
    
    setDamping(dampingFactor) { this.#damping = dampingFactor; return this; }
    
    setRotateSpeed(speed) { this.#rotateSpeed = speed; return this; }
    
    setDisableZoom() { this.#disableZoom = true; return this; }


//  PRIVATE AREA
    #createOrbitControl() {
        if (this.#camera === undefined || this.#rendererDomElement === undefined)
            throw('Camera and Renderer must be defined');

        this.#orbitControl = new OrbitControls(
            this.#camera, 
            this.#rendererDomElement
        ); 
    }

    #configDamping() {
        if ( !this.#damping)
            return;

        this.#orbitControl.enableDamping = true;
        this.#orbitControl.dampingFactor = this.#damping;
    } 
    
    #configRotateSpeed() {
        if (this.#rotateSpeed === undefined)
            this.#rotateSpeed = -0.20;

        this.#orbitControl.rotateSpeed = this.#rotateSpeed;
    }

    #configDisableZoom() {
        if (this.#disableZoom) 
             return this.#orbitControl.enableZoom = false;

        return this.#orbitControl.enableZoom = true;
    }

    #configNavigationHandCursor = _ => {
        window.addEventListener( 'mousedown', _ => {
            this.#navigation = true;
        }, true);

        window.addEventListener( 'mousemove', _ => {
            if (this.#navigation)
                document.querySelector('body').style.cursor = 'grabbing';
        }, true);

        window.addEventListener( 'mouseup', _ => {
            document.querySelector('body').style.cursor = 'default';
            this.#navigation = false;
        }, true);
    }

}

export { OrbitControlBuilder };