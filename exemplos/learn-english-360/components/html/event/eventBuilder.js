import { EnumEvents } from './enumEventType.js';

class EventBuilder {
    #event;

    #domElement;
    #typeEvents;
    #callback;

    static Events = EnumEvents

    constructor({element=window} = {}) {
        this.#domElement = element
        this.#typeEvents = [];
    }

// BUILD AREA
    get build() { 
        this.#createEvent()
        return this; 
    }


//  SET PROPERTIES AREA
    setTypeEvent = (typeEvents = [EventBuilder.Events.CLICK]) => { this.#typeEvents = typeEvents; return this; }

    setCallback = (callback) => { this.#callback = callback; return this; }


//  PRIVATE AREA
    #validate() { 
        isRequired("TypeEvent", this.#typeEvents);
        isRequired("Callback", this.#callback);
    }

    #createEvent() {
        if (!Array.isArray(this.#typeEvents)) {
            throw('TypeEvents must be an array');
            return;
        }

        this.#typeEvents.forEach( event => {
            this.#domElement.addEventListener(event, ev => {this.#callback(ev)} );    
        })

    }
}

export { EventBuilder }

