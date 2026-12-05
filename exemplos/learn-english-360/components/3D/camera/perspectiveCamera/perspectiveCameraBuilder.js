import { PerspectiveCamera } from '../../../../lib/three.js/three.module.min.js';

class PerspectiveCameraBuilder {
    #camera;

    #fieldOfView;
    #aspect;
    #near;
    #far;
    #position;

    constructor() {
        this.setPosition();
    }


// BUILD AREA
    get build() {
        this.#camera = new PerspectiveCamera( 
            this.#fieldOfView, 
            this.#aspect, 
            this.#near, 
            this.#far );        

        this.#configPositionCam();

        return this.#camera;
    }


//  SET PROPERTIES AREA
    setFieldOfView = fieldOfView => { this.#fieldOfView = fieldOfView; return this;}
    
    setAspect = aspect => { this.#aspect = aspect; return this; } 

    setNear = near => { this.#near = near; return this; } 

    setFar = far => { this.#far = far ; return this; } 

    setPosition = (position = {x: 1, y: 0, z: 1}) => { this.#position = position; return this; }


//  PRIVATE AREA
    #configPositionCam() {
        this.#camera.position.set(
            this.#position.x,
            this.#position.y, 
            this.#position.z
        );
    }
    
}

export { PerspectiveCameraBuilder }