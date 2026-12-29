from jsonschema import validators
from helpers.filter import EMPTY_VALUES
import json,re,yaml
try:
    from re import _parser as sre_parse  # Python 3.11 and later
except ImportError:
    import sre_parse


JSON_SCHEMA_PATH='/server/project-spec.json'

# the only keys a client may set when defining a model (everything else is server-owned)
MODEL_FIELDS=('name','description','fields','reference_model','inherit_reference_id','id_format')

def validate_yaml(data):
    try:
        return yaml.safe_load(data),None
    except yaml.YAMLError as e:
        return None, {'error': 'Failed to parse YAML', 'details': str(e)}

# keys owned by the server: a client can never set them on a record, and a model cannot define them
RESERVED_KEYS = {'project_id', 'model_name', 'item_id', 'created_by', 'created', 'id', 'pk', '_id', '_cls'}
# a model attribute may not use these either (EXACT case: attribute names are case-sensitive, 'Update' is fine):
# reference_id is set by the server; the rest would shadow a mongoengine document method or internal on every
# record (save, update... then raise "'str' object is not callable") or is a word of mongoengine itself (self, slice)
RESERVED_MODEL_KEYS = RESERVED_KEYS | {'reference_id', 'save', 'update', 'modify', 'delete', 'reload',
                                       'validate', 'clean', 'to_mongo', 'to_json', 'self', 'slice',
                                       '_data', '_fields', '_meta'}
FIELD_TYPES = ('text', 'number', 'date', 'select')

# characters that break URL paths (/projects/<id>/..., /users/<name>) or control characters
URL_UNSAFE_NAME = re.compile(r'[/\\?#%\x00-\x1f\x7f]')
MAX_NAME_LENGTH = 128
# a browser takes the dots out of an address: DELETE .../records/. arrives as .../records/, and that deletes them all
UNUSABLE_IDS = ('', '.', '..')

def name_error(label, value, extra_forbidden=''):
    """Why `value` cannot be used as a user/project/model name (None if it can). Only applied to NEW or CHANGED
    names: names already stored keep working. `extra_forbidden`: more characters to refuse (models: '.,$',
    because a '.' is the separator in TSV column paths and ',' in field lists)."""
    if not isinstance(value, str) or not value.strip():
        return f"{label} is mandatory"
    if value != value.strip():
        return f"{label} cannot start or end with a space"
    if value in UNUSABLE_IDS:
        return f"{label} cannot be {value}"
    if len(value) > MAX_NAME_LENGTH:
        return f"{label} cannot be longer than {MAX_NAME_LENGTH} characters"
    if URL_UNSAFE_NAME.search(value) or any(c in value for c in extra_forbidden):
        shown = ' '.join(['/', '\\', '?', '#', '%', *extra_forbidden])
        return f"{label} cannot contain {shown} or control characters"
    return None

MODEL_NAME_FORBIDDEN = '.,$'

def is_storable_key(key):
    """Can a record hold a value under this name? mongoengine reads the others as an operator or a path, and a name
    that starts with _ as one of its own: that value would be lost without an error."""
    return not key.startswith(('$', '_')) and '.' not in key and '__' not in key

def validate_model(model, legacy_keys=(), legacy_id=()):
    """Schema errors of one model definition.

    `legacy_keys`: keys already stored in this model; they are not re-flagged for the reserved-name and
    key-character rules (models saved before those rules existed stay editable). `legacy_id`: the same for keys of
    the stored id that hold several values. Duplicates, type, choices, regex and id_format are always checked.
    """
    errors = [f"{key} is required" for key in ('fields', 'id_format') if model.get(key) is None]
    fields, id_format = ([] if model.get(key) is None else model[key] for key in ('fields', 'id_format'))
    if not isinstance(fields, list) or not isinstance(id_format, list):
        return errors + ["fields and id_format must be lists"]
    seen = set()
    for field in fields:
        if not isinstance(field, dict) or not isinstance(field.get('key'), str) or not field['key'].strip():
            errors.append("every field needs a text key")
            continue
        key = field['key'].strip()
        if key.lower() == 'id' or (key in RESERVED_MODEL_KEYS and key not in legacy_keys):
            errors.append(f"{key} cannot be used as it is a reserved key")
        # a comma separates the columns of an export, and mongoengine reads a number as a position in a list
        elif key not in legacy_keys and (',' in key or key.isdigit() or not is_storable_key(key)):
            errors.append(f"{key} is not a valid key: it cannot start with $ or _, contain a dot, a comma or __, or be only digits")
        if key in seen:
            errors.append(f"{key} is defined more than once")
        seen.add(key)
        errors.extend(_field_errors(key, field))
    for id_field in id_format:
        field = next((f for f in fields if isinstance(f, dict) and id_field == f.get('key')), None)
        if field is None:
            errors.append(f"{id_field} not found")
        elif field.get('type') == 'select' and field.get('multi') and id_field not in legacy_id:
            # a form sends a list and a file a text: they would give the same record two ids
            errors.append(f"{id_field} holds several values and cannot be part of the id")
    return errors

def _field_errors(key, field):
    errors = []
    if field.get('type') is not None and field['type'] not in FIELD_TYPES:
        errors.append(f"{key}: unknown type {field['type']!r}, must be one of {', '.join(FIELD_TYPES)}")
    choices = field.get('choices')
    if choices is not None and (not isinstance(choices, list) or not all(isinstance(c, str) for c in choices)):
        errors.append(f"{key}: choices must be a list of texts")
    elif choices and any(',' in c for c in choices):
        errors.append(f"{key}: a choice cannot contain a comma")
    regex = field.get('regex')
    if regex:
        try:
            re.compile(regex)
            if can_freeze(sre_parse.parse(regex)):
                errors.append(f"{key}: the regex {regex!r} can run forever on some values, because a repeated group holds "
                              "a repeat with nothing mandatory next to it. Write for example ^[ACGT]+(-[ACGT]+)*$ "
                              "instead of ^([ACGT]+-?)+$")
        except (re.error, TypeError, OverflowError, RecursionError) as e:
            errors.append(f"{key}: invalid regex {regex!r}: {e}")
    return errors

REPEATS = (sre_parse.MAX_REPEAT, sre_parse.MIN_REPEAT)
MANY_ROUNDS = 6

def can_freeze(pattern):
    """True for a parsed regex like ^([ACGT]+-?)+$: there are 2^n ways to divide the same n letters over the rounds of
    the group, and `re` tries them all before it says no (one value then keeps a worker busy for hours).

    shortcut: only finds rounds without a mandatory part. (\\w+\\w)+ or (a|a)+, where the parts of a round match the same
    text, still pass; run the match in a process with a time limit when users do write such patterns.
    """
    return any((op in REPEATS and args[1] >= MANY_ROUNDS and _divides_freely(args[2]))
               or any(can_freeze(part) for part in _parts(args)) for op, args in pattern)

def _divides_freely(sequence):
    """Can one round of `sequence` match what several rounds match together?"""
    mandatory = [i for i, item in enumerate(sequence) if not _is_optional(*item)]
    if not mandatory and len(sequence) > 1:
        return True  # (a?b?)+
    for i, (op, args) in enumerate(sequence):
        if any(other != i for other in mandatory):
            continue  # the mandatory part next to it marks where a round ends
        if op in REPEATS and args[1] > 1 and args[0] != args[1]:
            return True  # (a+)+
        if any(_divides_freely(part) for part in _parts(args)):
            return True
    return False

def _is_optional(op, args):
    """Can this item of a parsed regex match nothing, wherever it stands? ($ matches nothing too, but only at the end)"""
    if op in REPEATS and args[0] == 0:
        return True
    ways = args[1] if op is sre_parse.BRANCH else [_parts(args)[0]] if op in (*REPEATS, sre_parse.SUBPATTERN) else []
    return any(all(_is_optional(*item) for item in way) for way in ways)

def _parts(args):
    """The sequences inside one item of a parsed regex (a group, a repeat, the branches of a|b...)."""
    if isinstance(args, sre_parse.SubPattern):
        return [args]
    return [part for arg in args for part in _parts(arg)] if isinstance(args, (list, tuple)) else []

def prepare_model(model):
    """Strip the attribute names of a valid model and make those of the id required, in place."""
    model['id_format'][:] = [key.strip() for key in model['id_format']]
    for field in model['fields']:
        field['key'] = field['key'].strip()
        if field['key'] in model['id_format']:
            field['required'] = True

def renamed_fields_errors(renamed_fields, stored_keys, new_keys):
    """Why the values under the old names cannot move to the new names ({old: new}): none may be lost or mixed."""
    if not isinstance(renamed_fields, dict) or not all(isinstance(new, str) for new in renamed_fields.values()):
        return ["renamed_fields must be an object with the old and the new name of each attribute"]
    errors = []
    seen = set()
    for old, new in renamed_fields.items():
        if old not in stored_keys:
            errors.append(f"{old} cannot be renamed: the model has no such attribute")
        elif old in new_keys:
            errors.append(f"{old} cannot be renamed to {new}: {old} is still one of the attributes")
        elif new not in new_keys:
            errors.append(f"{old} cannot be renamed to {new}: {new} is not one of the new attributes")
        elif new in stored_keys:
            errors.append(f"{old} cannot be renamed to {new}: {new} already has its own values")
        elif new in seen:
            errors.append(f"Only one attribute can be renamed to {new}")
        seen.add(new)
    return errors

def jsonschema_validation(project):
    errors_collection = []
    with open(JSON_SCHEMA_PATH, 'r') as file:
        data = json.load(file)   
        v = validators.Draft202012Validator(data)
        errors = v.iter_errors(project)
        for error in errors:
            errors_collection.append(f"{error.message} at {error.json_path}")
    return errors_collection

def validate_research_project_schema(content):
    """
    Validates the provided content for both jsonschema and model-specific validations.
    """
    errors = jsonschema_validation(content)
    schema_models = content.get('models') or []
    schema_models_names = [m.get('name') for m in schema_models]
    seen = set()
    for name in schema_models_names:
        if name and name in seen:
            errors.append(f"Model {name} is defined more than once")
        seen.add(name)
    references = {m.get('name'): m.get('reference_model') for m in schema_models}
    for model in schema_models:
        if not model.get('name'):
            errors.append('Model is missing the name')
        else:
            problem = name_error("Model name", model['name'], MODEL_NAME_FORBIDDEN)
            if problem:
                errors.append(problem)
        ref_model_name = model.get('reference_model')
        if ref_model_name and ref_model_name not in schema_models_names:
            errors.append(f"Model {model} refers to {ref_model_name} that doesn't exists in the schema")
        elif ref_model_name and reference_cycle(model.get('name'), references):
            errors.append(f"Model {model.get('name')} is part of a reference cycle")
        errors.extend(validate_model(model))
    return errors  

def reference_cycle(name, references):
    """True if following reference_model links from `name` comes back to `name`."""
    current = references.get(name)
    visited = set()
    while current and current not in visited:
        if current == name:
            return True
        visited.add(current)
        current = references.get(current)
    return False

def create_item_id(id_fields, data, reference_id=None, inherit_from_ref_id=False):
    local_parts = [str(data.get(attr)) for attr in id_fields if data.get(attr) not in EMPTY_VALUES]
    parts = []
    if inherit_from_ref_id and reference_id:
        parts.append(reference_id)

    parts.extend(local_parts)

    return '_'.join(parts)
    
def validate_required_fields(model, data):
    return [f.get('key') for f in model.fields if f.get('required') and data.get(f.get('key')) in EMPTY_VALUES]
