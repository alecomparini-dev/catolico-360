import { EnumSpeedZoom } from './enum/enumSpeedZoom.js';

import { MathUtils } from '../../../lib/three.js/three.module.min.js';

class ZoomBuilder {
    
    static enumSpeedZoom = EnumSpeedZoom;

    #pinchStartDistance;

    #camera;
    #enumSpeedZoom;
    #minZoom;
    #maxZoom;
    #enableZoom;

    constructor() { 
        this.#configure();
    }

// BUILD AREA
    get build() {   
        this.#validate();
        this.#configZoom();
        return this;
     }


//  SET PROPERTIES AREA
    setCamera(camera) { this.#camera = camera; return this;}
    
    setEnumSpeedZoom({enumSpeedZoom = ZoomBuilder.enumSpeedZoom.MEDIUM}) { this.#enumSpeedZoom = enumSpeedZoom; return this;}
    
    setMaxZoom(max) { this.#maxZoom = Math.abs(max - 99); return this;}

    setMinZoom(min) { this.#minZoom = (99 - min); return this;}
    
    setEnableZoom(enable) { this.#enableZoom = enable; return this;}


//  PRIVATE AREA
    #configure() {
        this.setMaxZoom(0).setMinZoom(0);
    }

    #validate = _ => {
        if (this.#camera === undefined)
            throw('Camera must be defined');            
    }

    #configZoom = _ => {
        if(this.#enableZoom){
            window.addEventListener('wheel', ev => {this.#addZoom(ev)}, true);
            window.addEventListener('touchstart', ev => { this.#handleTouchStart(ev); }, true);
            window.addEventListener('touchmove', ev => { this.#handleTouchMove(ev); }, true);
        } else {
            window.removeEventListener('wheel', ev => { this.#addZoom(ev)}, true);
            window.removeEventListener('touchstart', ev => { this.#handleTouchStart(ev); }, true);
            window.removeEventListener('touchmove', ev => { this.#handleTouchMove(ev); }, true);
        }
    }

    #addZoom = event => {
        this.#clamp(event.deltaY);
    }

    #handleTouchStart = event => {
        if (event.touches.length === 2) {
            this.#pinchStartDistance = this.#calculatePinchDistance(event.touches[0], event.touches[1]);
        }
    }

    #handleTouchMove = event => {
        if (event.touches.length === 2) {
            const pinchDistance = this.#calculatePinchDistance(event.touches[0], event.touches[1]);
            const pinchDelta = this.#pinchStartDistance - pinchDistance ;
            this.#clamp(pinchDelta);
        }
    }

    #calculatePinchDistance = (touch1, touch2) => {
        const dx = touch1.clientX - touch2.clientX;
        const dy = touch1.clientY - touch2.clientY;
        return Math.sqrt(dx * dx + dy * dy);
    }

    #clamp = delta => {
        const camera = this.#camera;
        // const fov = camera.fov + (delta * this.#enumSpeedZoom);
        const fov = camera.fov + (delta * 0.005);
        camera.fov = Math.min(this.#minZoom, Math.max( this.#maxZoom, fov ) )
        camera.updateProjectionMatrix();
        return
    }

    
}

export { ZoomBuilder }
