from jsonschema import validators
import json,yaml


JSON_SCHEMA_PATH='/server/project-spec.json'

# the only keys a client may set when defining a model (everything else is server-owned)
MODEL_FIELDS=('name','description','fields','reference_model','inherit_reference_id','id_format')

def validate_yaml(data):
    try:
        return yaml.safe_load(data),None
    except yaml.YAMLError as e:
        return None, {'error': 'Failed to parse YAML', 'details': str(e)}

def validate_model(model, partial=False):
    """Schema errors of one model definition. `partial`: only validate the keys present (updates)."""
    errors = []
    if not partial:
        errors.extend(f"{key} is required" for key in ('fields', 'id_format') if model.get(key) is None)
    fields = model.get('fields') or []
    id_format = model.get('id_format') or []
    ## check if field is using id 
    for field in fields:
        if not isinstance(field, dict) or not isinstance(field.get('key'), str):
            errors.append("every field needs a text key")
            continue
        key_to_test = field.get('key').lower().strip()
        if 'id' == key_to_test:
            errors.append(f"{key_to_test} cannot be used as it is a reserved key")
    for id_field in id_format:
        if not any(isinstance(f, dict) and id_field == f.get('key') for f in fields):
            errors.append(f"{id_field} not found")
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
        ref_model_name = model.get('reference_model')
        if ref_model_name and ref_model_name not in schema_models_names:
            errors.append(f"Model {model} refers to {ref_model_name} that doesn't exists in the schema")
        elif ref_model_name and _reference_cycle(model.get('name'), references):
            errors.append(f"Model {model.get('name')} is part of a reference cycle")
        errors.extend(validate_model(model))
    return errors  

def _reference_cycle(name, references):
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