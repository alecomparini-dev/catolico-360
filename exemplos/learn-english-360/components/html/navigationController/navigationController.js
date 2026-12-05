

class NavigationController {

    #listViewController = [];

    constructor() { }

    push = viewController => {
        this.#listViewController.push(viewController)
        document.querySelector('body')?.append(viewController);
    }

    pop = _ => {
        document.querySelector('body')?.append(this.#listViewController.pop);
    }

    to = viewController => {
        document.querySelector('body')?.append(viewController);
    }
    
}

export { NavigationController };