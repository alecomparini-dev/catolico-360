import { HomeView } from './views/homeView.js'



class HomeViewController {
    
    #view;

    constructor() {
        this.load();
    }

    get html() { return this.#view }

    load() {
        this.#view = new HomeView().html
    }

}

export { HomeViewController }