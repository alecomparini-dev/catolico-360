import { Scene } from '../../../lib/three.js/three.module.min.js';

class SceneBuilder {
    
    #scene;

    constructor() {
        this.#scene = new Scene();
    }

// BUILD AREA
    get build() { return this.#scene;  }


//  SET PROPERTIES AREA
    setComponent3D = component3D => {
        this.#scene.add(component3D)
        return this;
    }

}

export { SceneBuilder }