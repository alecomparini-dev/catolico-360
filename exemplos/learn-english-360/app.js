import { NavigationController } from './components/html/navigationController/navigationController.js';
import { HomeViewController } from './src/detail/ui/home/homeViewController.js';


class APP {

    constructor() {    }
    
    start() {
        let nav = new NavigationController()
        
        let home = new HomeViewController();
        
        nav.push(home.html)
    }
    
}


const app = new APP();

app.start()