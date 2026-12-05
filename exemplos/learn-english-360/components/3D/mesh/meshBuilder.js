import { Mesh }  from '../../../lib/three.js/three.module.min.js';

class MeshBuilder {

    #mesh;

    #id;
    #geometry;
    #material;

    constructor() {  }

    get get() { return this.#mesh; }

// BUILD AREA
    get build() { 
        this.#validate();
        this.#mesh = new Mesh(this.#geometry, this.#material);
        this.#mesh.userData.id = this.#id;
        return this;
     }


//  SET PROPERTIES AREA

    setId = id => { this.#id = id; return this; }

    setGeometry = geometry => { this.#geometry = geometry; return this; }

    setMaterial = material => { this.#material = material; return this; }


    //  PRIVATE AREA
    #validate = _ => {
        if (this.#geometry === undefined || this.#material === undefined)
            throw('Geometry and Material must be defined');
    }

}

export { MeshBuilder };