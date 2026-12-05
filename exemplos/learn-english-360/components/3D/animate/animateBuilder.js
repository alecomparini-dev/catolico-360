import { PerspectiveCamera } from '../../../../lib/three.js/three.module.min.js';

class AnimateBuilder {
    
    #scene;
    #camera;
    #renderer;
    #control;
    
    constructor() { }

// BUILD AREA
    get build() {
        this.#validate();
        this.#animate();
    }


//  SET PROPERTIES AREA
    setScene = scene => { this.#scene = scene; return this; }
    
    setCamera = camera => { this.#camera = camera; return this; }

    setRenderer = renderer => { this.#renderer = renderer; return this; } 

    setOrbitControl = control => { this.#control = control; return this; }


//  PRIVATE AREA
    #validate = _ => {
        if (this.#camera === undefined || this.#renderer === undefined || this.#scene === undefined)
            throw('Camera, Renderer and Scene must be defined');
    }

    #animate = _ => {
        requestAnimationFrame(this.#animate);
        
        if (this.#control.enableDamping)
            this.#control.update();
        
        this.#renderer.render(this.#scene, this.#camera);
    }
}

export { AnimateBuilder }