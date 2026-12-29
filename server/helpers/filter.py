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
        # "nan" and "inf" are none, and JSON cannot hold them; Python also reads "1_000"
        return math.isfinite(float(number)) and '_' not in str(number)
    except (ValueError, TypeError, OverflowError):
        return False

def to_number(text):
    """The number in a text that `validate_number` accepts; whole numbers stay whole as far as MongoDB can store them."""
    number = float(text)
    return int(text) if abs(number) < 2 ** 63 and text.strip().lstrip('+-').isdigit() else number

EMPTY_VALUES = (None, '', [], {})

def is_text_or_number(value):
    return isinstance(value, (str, int, float)) and not isinstance(value, bool)

def evaluate_model_fields(fields, data):
    evaluation_errors = []
    for field in fields:
        filter_type = field.get('type')
        filter_key = field.get('key')
        value = data.get(filter_key)
        if value in EMPTY_VALUES:
            continue
        several = filter_type == 'select' and field.get('multi')
        values = value if several and isinstance(value, list) else [value]
        if not all(is_text_or_number(v) for v in values):
            evaluation_errors.append(f"{filter_key} must be {'a list of texts' if several else 'one text or number'}")
        elif filter_type == 'select':
            evaluation_errors.extend(evaluate_choices(field.get('choices') or [], value, several))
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

def evaluate_choices(choices, value, multi=True):
    if value in choices:
        return []
    #check for comma separeted values (empty items are ignored, as when the value is stored)
    values = value if isinstance(value, list) else str(value).split(',') if multi else [value]
    only_one = '' if multi else ' (one value only)'
    return [f"{v} is not in {','.join(map(str, choices))}{only_one}" for v in values
            if str(v).strip() and str(v).strip() not in choices]

def normalize_values(fields, data, id_format=()):
    """Store form and import values the same way (call after validation, in place): a multi-select given as
    "a, b" becomes ["a", "b"], a number given as the text "12" becomes 12, a date gets its zeros ("2024-1-5" becomes
    "2024-01-05", dates are compared as text) and a number given for a text becomes its text.

    A date of the `id_format` stays as typed, like in the id: with zeros, an export would not find its record again.
    shortcut: 2024-1-5 and 2024-01-05 are two ids; give the id the zeros too once no stored id has a date without them."""
    for field in fields:
        key, field_type = field.get('key'), field.get('type')
        value = data.get(key)
        if value in EMPTY_VALUES:
            continue
        if field_type == 'select' and field.get('multi'):
            values = value if isinstance(value, list) else str(value).split(',')
            data[key] = [str(v).strip() for v in values if str(v).strip()]
        elif field_type == 'date' and key not in id_format and is_valid_date(value):
            data[key] = datetime.strptime(value, "%Y-%m-%d").date().isoformat()
        elif field_type == 'number' and isinstance(value, str) and validate_number(value):
            number = to_number(value)
            # only when the text round-trips ("007" or "2.50" would lose digits, so they stay text)
            # (and only below 2**63, what MongoDB can store: a 20-digit barcode stays text)
            if str(number) == value.strip() and abs(number) < 2 ** 63:
                data[key] = number
        elif field_type != 'number' and is_text_or_number(value):
            data[key] = str(value)
    return data
