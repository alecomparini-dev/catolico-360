
class CreateElementBuilder  {
    
    #element;

    #style = [];
    #className = [];

    constructor(type) { 
        this.#createElement(type)
    }

// BUILD AREA
    get build() { return this.#element;  }


//  SET PROPERTIES AREA
    setId = id =>  {
        this.#element.setAttribute('id', id);
        return this;
    }
    
    setClassName = className => {
        this.#className.push(className)
        this.#element.setAttribute('className', this.#className.join(' '));
        return this;
    }
    
    setStyle = style => {
        this.#style.push(style)
        this.#element.setAttribute('style', this.#style.join(';'));
        return this;
    }
    
    setName = name => {
        this.#element.setAttribute('name', name);
        return this;
    }
    
    setHint = hint => {
        this.#element.setAttribute('hint', hint);
        return this;
    }
    
    setText = text => {
        this.#element.innerHTML = text;
        return this;
    }
    
    setMoreAttributes = customAttr => {
        customAttr.forEach( item => {
            this.#setAttribute(Object.keys(item)[0], Object.values(item)[0])
        })
    }


// PRIVATE AREA

    #createElement = type => {
        this.#element = document.createElement(type);
    }

    #setAttribute = (type, value) => {
        if(value === '')
            return ;

        const att = document.createAttribute(type);
        att.value = value;
        this.element.setAttributeNode(att);
        return this; 
    }



}

export { CreateElementBuilder }