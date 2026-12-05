import { WebGLRenderer }  from '../../../lib/three.js/three.module.min.js';

class WebGLRendererBuilder {

    #renderer;

    constructor() {
        this.#renderer = new WebGLRenderer();
    }

    get get() { return this.#renderer;}
    
    get domElement() { return this.#renderer.domElement;}

    
// BUILD AREA
    get build() { return this; }


//  SET PROPERTIES AREA
    setPixelRatio = ratio => {
        this.#renderer.setPixelRatio(ratio);
        return this;
    }

    setSize = ({width, height}) => {
        this.#renderer.setSize(width, height);
        return this;
    }

}

export { WebGLRendererBuilder };