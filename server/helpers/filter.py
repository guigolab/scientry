import re
from datetime import datetime

def is_valid_date(date: str) -> bool:

    try:
        # Validate using datetime to catch invalid days (e.g., Feb 30)
        datetime.strptime(date, "%Y-%m-%d")
        return True
    except (ValueError, TypeError):
        return False

def test_regex(pattern, value):
    regex = re.compile(pattern)
    if validate_number(value):
        return regex.fullmatch(str(value))
    return regex.search(str(value))

    
def validate_number(number):
    try:
        float(number)
        return True
    except (ValueError, TypeError):
        return False   

def evaluate_model_fields(fields, data):
    evaluation_errors = []
    for field in fields:
        filter_type = field.get('type')
        filter_key = field.get('key')
        value = data.get(filter_key)
        if not value:
            continue
        if filter_type == 'select':
            evaluation_errors.extend(evaluate_choices(field.get('choices',[]), value))
        else:
            regex = field.get('regex')
            if(regex and not test_regex(regex, value)):
                evaluation_errors.append(f"{value} of {filter_key} does not match {regex}")
            evaluation_errors.extend(evaluate_input(filter_type, field, value))    
    return evaluation_errors

def evaluate_input(input_type, field, value):
    errors = []
    if input_type == 'date' and not is_valid_date(value):
        errors.append(f"{field['key']} is not a valid date should be of ISO 8601 Format: YYYY-MM-DD")
    elif input_type == 'number' and not validate_number(value):
        errors.append(f"{field['key']} is not a valid number")
    return errors

def evaluate_choices(choices, value):
    errors= []
    if (isinstance(value, list)):
        for v in value:
            if v.strip() not in choices:
                errors.append(f"{v} is not in {','.join(choices)}")
    else:
        #check for comma separeted values
        value = value.split(',')
        for v in value:
            if v.strip() not in choices:
                errors.append(f"{v} is not in {','.join(choices)}")
    return errors
