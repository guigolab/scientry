from jsonschema import validators
import json,re,yaml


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
# record (save, update... then raise "'str' object is not callable")
RESERVED_MODEL_KEYS = RESERVED_KEYS | {'reference_id', 'save', 'update', 'modify', 'delete', 'reload',
                                       'validate', 'clean', 'to_mongo', '_data', '_fields', '_meta'}
FIELD_TYPES = ('text', 'number', 'date', 'select')

# characters that break URL paths (/projects/<id>/..., /users/<name>) or control characters
URL_UNSAFE_NAME = re.compile(r'[/\\?#%\x00-\x1f\x7f]')
MAX_NAME_LENGTH = 128

def name_error(label, value, extra_forbidden=''):
    """Why `value` cannot be used as a user/project/model name (None if it can). Only applied to NEW or CHANGED
    names: names already stored keep working. `extra_forbidden`: more characters to refuse (models: '.,$',
    because a '.' is the separator in TSV column paths and ',' in field lists)."""
    if not isinstance(value, str) or not value.strip():
        return f"{label} is mandatory"
    if value != value.strip():
        return f"{label} cannot start or end with a space"
    if len(value) > MAX_NAME_LENGTH:
        return f"{label} cannot be longer than {MAX_NAME_LENGTH} characters"
    if URL_UNSAFE_NAME.search(value) or any(c in value for c in extra_forbidden):
        shown = ' '.join(['/', '\\', '?', '#', '%', *extra_forbidden])
        return f"{label} cannot contain {shown} or control characters"
    return None

MODEL_NAME_FORBIDDEN = '.,$'

def validate_model(model, partial=False, legacy_keys=()):
    """Schema errors of one model definition. `partial`: only validate the keys present (updates).

    `legacy_keys`: keys already stored in this model; they are not re-flagged for the reserved-name and
    key-character rules (models saved before those rules existed stay editable). Duplicates, type, choices,
    regex and id_format are always checked.
    """
    errors = []
    if not partial:
        errors.extend(f"{key} is required" for key in ('fields', 'id_format') if model.get(key) is None)
    fields = model.get('fields') or []
    id_format = model.get('id_format') or []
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
        elif key not in legacy_keys and (key.startswith('$') or '.' in key or '__' in key):
            errors.append(f"{key} is not a valid key: it cannot start with $ nor contain . or __")
        if key in seen:
            errors.append(f"{key} is defined more than once")
        seen.add(key)
        errors.extend(_field_errors(key, field))
    for id_field in id_format:
        if not any(isinstance(f, dict) and id_field == f.get('key') for f in fields):
            errors.append(f"{id_field} not found")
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
        except (re.error, TypeError) as e:
            errors.append(f"{key}: invalid regex {regex!r}: {e}")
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
    local_parts = [str(data.get(attr)) for attr in id_fields if data.get(attr)]
    parts = []
    if inherit_from_ref_id and reference_id:
        parts.append(reference_id)

    parts.extend(local_parts)

    return '_'.join(parts)
    
def validate_required_fields(model, data):
    
    required_fields = [f.get('key') for f in model.fields if f.get('required')]

    missing_fields = [req_field for req_field in required_fields 
                  if req_field not in data or data[req_field] in [None, '', [], {}]]
    
    return missing_fields  