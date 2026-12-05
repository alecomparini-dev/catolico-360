import { EventBuilder } from '../../html/event/eventBuilder.js';
import { isRequired } from '../../../src/_handler/utils/isRequired.js';
import { eventCoordinates } from '../../html/_handler/utils/eventCoordinates.js';
import { Raycaster, Vector2 } from '../../../lib/three.js/three.module.min.js';



class RaycasterBuilder {
    #raycaster;

    #initCoord;

    #object3D;
    #scene;
    #camera;

    constructor(scene, camera) {
        this.#scene = scene;
        this.#camera = camera;
        if (!RaycasterBuilder.instance) {
            this.#raycaster = new Raycaster();
            this.#object3D = { };
            RaycasterBuilder.instance = this;
          } 

          return RaycasterBuilder.instance;
    }

    get get() { return this.#raycaster;}


// BUILD AREA
    get build() { 
        this.#validate();
        this.#createEvent();
        return this;  
    }


//  SET PROPERTIES AREA
    setObject3D = ({object3D, callback}) => { 
        this.#object3D[object3D.uuid] = callback;
        return this; 
    }


//  PUBLIC AREA
    removeAllEvents = _ => { 
        this.#object3D = {};
    }

    removeEvent = (object3D) => { 
        delete this.#object3D[object3D.uuid];
    }


//  PRIVATE AREA
    #validate() {
        isRequired("Scene", this.#scene);
        isRequired("Camera", this.#camera);
    }

    // PENSAR SE IRÁ ALGUM MOMENTO PRECISAR SER DIFERENTE DO CLICK PARA SABER SE O OBJETO FOI INTERCEPITADO
    #createEvent() {
        new EventBuilder(window)
            .setTypeEvent([EventBuilder.Events.MOUSEDOWN, EventBuilder.Events.TOUCHSTART])
            .setCallback( (ev) => { this.#initCoord = eventCoordinates(ev);} )
            .build

        new EventBuilder(window)
            .setTypeEvent([EventBuilder.Events.MOUSEUP, EventBuilder.Events.TOUCHEND])
            .setCallback( (ev) => { this.#handlerRaycaster(ev); } )
            .build
    }


    #handlerRaycaster(event) {
        let coord = eventCoordinates(event);

        var anyEvent = (event.touches && event.touches.length > 0) ? event.touches[0] : event;

        if (this.#isMoving(coord)) return;

        this.#raycaster.setFromCamera(coord, this.#camera);
        
        let intersectObjects = this.#raycaster.intersectObjects(this.#scene.children, false );

        if (this.#object3D[intersectObjects[0].object.uuid] === undefined) return 

        this.#object3D[intersectObjects[0].object.uuid](intersectObjects[0]);
    }

    #isMoving = coord  => {
        
        return Math.abs(this.#initCoord.x - coord.x) > 0.005 || Math.abs(this.#initCoord.y - coord.y) > 0.005
    }

    
}

export { RaycasterBuilder }