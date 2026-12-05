import { Color, MeshBasicMaterial, DoubleSide }  from '../../../../lib/three.js/three.module.min.js';

class MeshBasicMaterialBuilder {

    #material;

    constructor() {
        this.#material = new MeshBasicMaterial();
    }

    get get() { return this.#material;  }

// BUILD AREA
    get build() { return this;  }


//  SET PROPERTIES AREA
    setMapTexture = texture => {
        this.#material.map = texture;
        return this;
    }

    setBackgroundColor = hexColor => {
        this.#material.color = new Color(hexColor);
        this.#material.side = DoubleSide;
        return this;
    }

    setOpacity = opacity => { 
        this.#material.transparent = true;
        this.#material.opacity = opacity;
        return this;
    }

}

export { MeshBasicMaterialBuilder };