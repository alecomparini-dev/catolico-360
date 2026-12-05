import { Scene360Builder } from '../../../../../components/3D/scene360/scene360Builder.js';
import { DelimitedObjectBuilder } from '../../../../../components/3D/delimitedObject/delimitedObjectBuilder.js';
import { eventCoordinates } from '../../../../../components/html/_handler/utils/eventCoordinates.js';
import { EventBuilder } from '../../../../../components/html/event/eventBuilder.js';
import { RaycasterBuilder } from '../../../../../components/3D/raycaster/raycasterBuilder.js';

import * as DELIMITATIONS from '../delimitationsPoints/delimitations.js'
import { OrbitControls } from '../../../../../lib/jsm/controls/OrbitControls.js';
import * as THREE from 'three';


class HomeView {

    #scene360;
    points;
    geometry;
    material

    #delimitedObjects = {
        tableLying : null,
        table : null
    }
    
    constructor() {
        this.#createElements();

        this.points = [];
        this.geometry = new THREE.BufferGeometry();
        this.material = new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFE600'), side: THREE.DoubleSide });
    }

    get html() { return this.#scene360.get; }

    get scene360() { return this.#scene360; }


// PRIVATE AREA
    #createElements() {
        this.#createScene360();
        this.#createDelimitedObjects();
        this.#createRaycaster();
    }   

    #createScene360() {
        // this.#scene360 = new Scene360Builder('../../../../../assets/room/room.jpg')
        this.#scene360 = new Scene360Builder('../../../../../assets/room/room5.jpeg')
            .build;
    }

    #createDelimitedObjects() {
        this.#createTable()
    }

    #createTable() {
        this.#delimitedObjects.table = new DelimitedObjectBuilder({points: DELIMITATIONS.drawer})
            .setOpacity(0.5)
            .setId("table")
            .setBackgroundColor('#FF0000')
            .build;

        this.#scene360.scene.add(this.#delimitedObjects.table.get);
    }

    #createRaycaster() {
        new RaycasterBuilder(this.#scene360.scene, this.#scene360.camera)
            .setObject3D({
                object3D: this.#scene360.mesh,
                callback: (object) => {
                    const clickedPosition = object.point.toArray();
                    
                    const p = new THREE.Vector3(clickedPosition[0], clickedPosition[1], clickedPosition[2])
                    this.points.push(p);
                    
                    this.geometry.setFromPoints(this.points);
                    this.geometry.computeVertexNormals();
                
                    const mesh = new THREE.Mesh(this.geometry, this.material);
                    this.#scene360.scene.add(mesh);
            
                    var printPoints = "";
                    this.points.forEach(point => {
                        printPoints += `new Vector3(${point.x}, ${point.y}, ${point.z}),\n`
                    })

                    console.log(printPoints);
                }
            })
            .build
    }


}

export { HomeView }