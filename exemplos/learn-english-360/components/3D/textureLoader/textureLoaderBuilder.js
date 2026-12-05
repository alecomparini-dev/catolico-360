import { TextureLoader, sRGBEncoding } from '../../../lib/three.js/three.module.min.js';

class TextureLoaderBuilder {

    #texture;

    constructor() {
        this.#texture = new TextureLoader();
    }

// BUILD AREA
    get build() { return this.#texture;  }


//  SET PROPERTIES AREA
    setPathTexture(path) {
        const texture = this.#texture;
        const load = texture.load(path)
        load.encoding = sRGBEncoding
        this.#texture = load;
        return this;
    }

}


export { TextureLoaderBuilder };