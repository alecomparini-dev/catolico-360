import { SphereGeometry } from '../../../../lib/three.js/three.module.min.js';

class SphereGeometryBuilder {

    #sphereGeometry;

    #radius;
    #widthSegments;
    #heightSegments;
    #scale;

    constructor() {   }

    get get() { return this.#sphereGeometry; }


// BUILD AREA
    get build() { 
        this.#sphereGeometry = new SphereGeometry(this.#radius, 
            this.#widthSegments, 
            this.#heightSegments);
        
        if ( this.#scale !== undefined ) 
            this.#sphereGeometry.scale(this.#scale.x, this.#scale.y, this.#scale.z);
        
        return this;
    }


//  SET PROPERTIES AREA

    setRadius = radius => { this.#radius = radius ; return this;}

    setWidthSegments = width => { this.#widthSegments = width; return this;}
    
    setHeightSegments = height => { this.#heightSegments = height; return this;}

    setScale = (x, y, z) => {
        this.#scale = {x: x, y: y, z: z}; 
        return this;
    }

}

export { SphereGeometryBuilder }