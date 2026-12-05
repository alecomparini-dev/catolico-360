import { MeshBasicMaterialBuilder } from '../../../components/3D/material/meshBasicMaterial/meshBasicMaterialBuilder.js';
import { MeshBuilder } from '../../../components/3D/mesh/meshBuilder.js';
import { BufferGeometryBuilder } from '../../../components/3D/geometry/bufferGeometry/bufferGeometryBuilder.js';


class DelimitedObjectHelperBuilder {

    #delimitedObject;

    #id;
    #opacity;
    #backgroundColor;
    #bufferGeometry;
    #material;

    #points;

    constructor({points = []}) {
        this.#points = points;
        this.setBackgroundColor( '#FB0101')
    }

    get get() { return this.#delimitedObject; }
    

// BUILD AREA
    get build() { 
        this.#validate()
        this.#createBufferGeometry();
        this.#createMaterial();
        this.#createMesh();
        return this;
    }

//  SET PROPERTIES AREA
    setId = id => { this.#id = id; return this; }

    setOpacity = opacity => { this.#opacity = opacity; return this; }
    
    setBackgroundColor = hexColor => { this.#backgroundColor = hexColor; return this; }


//  PRIVATE AREA
    #validate = _ => {
        if (this.#points.length === 0)
            throw('Points must be defined');
    }

    #createBufferGeometry = _ => {
        this.#bufferGeometry = new BufferGeometryBuilder()
            .setPoints(this.#points)
            .build;
    }

    #createMaterial() {
        this.#material = new MeshBasicMaterialBuilder()
            .setBackgroundColor(this.#backgroundColor)
            .setOpacity(this.#opacity)
            .build;
    }

    #createMesh() {
        this.#delimitedObject = new MeshBuilder()
            .setId(this.#id)
            .setGeometry(this.#bufferGeometry.get)
            .setMaterial(this.#material.get)
            .build
            .get;
    }

}

export { DelimitedObjectHelperBuilder }