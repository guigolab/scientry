import math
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
            try:
                if regex and not test_regex(regex, value):
                    evaluation_errors.append(f"{value} of {filter_key} does not match {regex}")
            except re.error as e:  # a stored pattern that is not valid Python regex: say so instead of a 500
                evaluation_errors.append(f"The regex {regex} of {filter_key} is invalid ({e}); fix the model")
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
        values = value
    elif value in choices:
        return errors
    else:
        #check for comma separeted values (empty items are ignored, as when the value is stored)
        values = value.split(',')
    for v in values:
        if v.strip() and v.strip() not in choices:
            errors.append(f"{v} is not in {','.join(choices)}")
    return errors

def normalize_values(fields, data):
    """Store form and import values the same way (call after validation, in place): a multi-select given as
    "a, b" becomes ["a", "b"], a number given as the text "12" becomes 12. Anything else is left alone."""
    for field in fields:
        value = data.get(field.get('key'))
        if not isinstance(value, str) or not value.strip():
            continue
        if field.get('type') == 'select' and field.get('multi'):
            data[field['key']] = [v.strip() for v in value.split(',') if v.strip()]
        elif field.get('type') == 'number' and validate_number(value):
            text = value.strip()
            number = float(text)
            if math.isfinite(number):
                coerced = int(text) if text.lstrip('+-').isdigit() else number
                # only when the text round-trips ("007" or "2.50" would lose digits, so they stay text)
                # (and only what MongoDB can store: a 20-digit barcode is above 2**63 and stays text)
                if str(coerced) == text and abs(coerced) < 2 ** 63:
                    data[field['key']] = coerced
    return data
