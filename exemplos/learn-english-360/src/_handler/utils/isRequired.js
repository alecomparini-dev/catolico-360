const isRequired = (field, value) => {
    if (value instanceof Array && value.length === 0)
        value = ''

    if(value === undefined || value === '')
        throw(`${field} must be defined!`);
}

export { isRequired }