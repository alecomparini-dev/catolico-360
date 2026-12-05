
export const eventCoordinates = event => {
    var coord = {x:0, y:0};

    var anyEvent = (event.changedTouches && event.changedTouches.length > 0) ? event.changedTouches[0] : event;
    
    coord.x = (anyEvent.clientX / window.innerWidth) * 2 - 1;
    
    coord.y = -(anyEvent.clientY / window.innerHeight) * 2 + 1;

    // console.log(coord.x);
    return coord;
}