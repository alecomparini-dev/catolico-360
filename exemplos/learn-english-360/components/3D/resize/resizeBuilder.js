
class ResizeBuilder {
    
    #camera;
    #renderer;

    constructor() {  }

// BUILD AREA
    get build() { 
        this.#validate();
        this.#addResize();
    }


//  SET PROPERTIES AREA
    setCamera = camera => { this.#camera = camera; return this; }

    setRenderer = renderer => { this.#renderer = renderer; return this; } 


//  PRIVATE AREA
    #validate = _ => {
        if (this.#camera === undefined || this.#renderer === undefined)
            throw('Camera and Renderer must be defined');
    }

    #addResize = _ => {
        window.addEventListener( 'resize', this.#onResize );
        window.addEventListener( 'orientationchange', this.#onResize );
    }

    #onResize = _ => {
        this.#camera.aspect = window.innerWidth / window.innerHeight;
        this.#camera.updateProjectionMatrix();
        this.#renderer.setSize( window.innerWidth, window.innerHeight );
    }

}

export { ResizeBuilder }