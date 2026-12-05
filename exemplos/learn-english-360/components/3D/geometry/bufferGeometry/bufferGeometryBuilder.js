import { BufferGeometry } from '../../../../lib/three.js/three.module.min.js';

class BufferGeometryBuilder {

    #bufferGeometry;

    #points;

    constructor() {   }

    get get() { return this.#bufferGeometry; }
    
// BUILD AREA
    get build() { 
        this.#validate()
        const geometry = new BufferGeometry();
        geometry.setFromPoints(this.#points);
        geometry.computeVertexNormals();
        this.#bufferGeometry = geometry;
        return this;
    }


//  SET PROPERTIES AREA
    setPoints = (points) => { this.#points = points; return this; }


//  PRIVATE AREA
    #validate = _ => {
        if (this.#points === undefined )
            throw('Points must be defined');
    }


}

export { BufferGeometryBuilder }