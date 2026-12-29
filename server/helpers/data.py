from bson.json_util import dumps, JSONOptions, DatetimeRepresentation
from mongoengine.queryset.visitor import Q
from mongoengine import BooleanField, ValidationError
from mongoengine.errors import InvalidQueryError
from db.models import ResearchItem
import csv
import re
from io import StringIO
from helpers.filter import to_number, validate_number
from werkzeug.exceptions import BadRequest

def dump_json(response_dict, indent=4):
    json_options = JSONOptions()
    json_options.datetime_representation = DatetimeRepresentation.ISO8601
    return dumps(response_dict, indent=indent, sort_keys=True, json_options=json_options)

def project_model_query(project_id, model_name):
    return dict(project_id=project_id,model_name=model_name)

# the Next.js client asks for up to 10000 rows (user/project/audit dropdowns); anything above is clamped
MAX_LIMIT = 10000

def get_pagination(args):
    try:
        limit, offset = int(args.pop('limit', 10)),  int(args.pop('offset', 0))
    except ValueError:
        raise BadRequest(description="limit and offset must be whole numbers")
    # limit 0 means "no limit" to MongoDB, and an offset below 0 or above 64 bits is an error: clamp both
    return max(1, min(limit, MAX_LIMIT)), max(0, min(offset, 2 ** 62))

def get_sort(args):
    column = args.pop('sort_column', None)
    if column and column.lstrip('+-').startswith('$'):
        raise BadRequest(description=f"Invalid sort_column: {column}")
    return column, args.pop('sort_order', None)

RANGE_OPERATORS = ('gte', 'lte', 'gt', 'lt', 'size')
LIST_OPERATORS = ('nin', 'all', 'in')
# the only "__operator" suffixes a query-string filter may use; anything else is a 400, not a Mongo feature
ALLOWED_OPERATORS = RANGE_OPERATORS + LIST_OPERATORS + (
    'ne', 'exact', 'iexact', 'exists', 'contains', 'icontains', 'startswith', 'istartswith', 'endswith', 'iendswith')

def check_filter_key(key):
    """`field` or `field__operator`; a field name cannot start with $ or contain . (nor be a "a__b" path), and
    mongoengine reads a number as a position in a list."""
    field, _, operator = key.partition('__')
    if not field or field.isdigit() or field.startswith('$') or '.' in field or (operator and operator not in ALLOWED_OPERATORS):
        raise BadRequest(description=f"Invalid filter: {key}")

def create_query(args, q_query, boolean_fields=(), declared_fields=()):
    """`boolean_fields`: names of the document's real boolean fields; only their "true"/"false" become booleans
    (a text attribute holding the word "true" is just text). `declared_fields`: the names that are no attribute of a model."""
    query = {}

    for key, value in args.items():
        check_filter_key(key)
        # Skip keys with empty values
        if not value:
            continue
        
        # the operator is the last "__" segment of the key
        field, _, operator = key.partition('__')
        operator = operator or None

        if operator == 'exists':
            value = value not in ('false', 'False', False)
        elif field in boolean_fields and value in ('true', 'false'):
            value = value == 'true'
        elif value == 'No Entry':
            value = None

        if operator in RANGE_OPERATORS:
            q_query = add_range_filter(key, value, q_query)

        # Handle list operators (mongoengine __in / __nin / __all). Check __nin before
        # relying solely on "__in" substring matching; comma-separated query values are split
        # the same way the Vue client and Next filter UI send them (D-23).
        elif operator in LIST_OPERATORS:
            if isinstance(value, str):
                result = [
                    None if part.strip() == "No Entry" else part.strip()
                    for part in value.split(",")
                ]
            elif isinstance(value, list):
                result = value
            else:
                result = [value]
            query[key] = result
        elif operator in (None, 'exact') and field not in declared_fields and isinstance(value, str) and validate_number(value):
            # a number attribute holds 10, a text attribute "10"
            q_query = Q(**{f"{field}__in": [value, to_number(value)]}) & (q_query or Q())
        else:
            query[key] = value

    return query, q_query

def add_range_filter(key, value, q_query):
    """Add range filtering to the query (e.g., __gte and __lte), and attempt to convert the value to a number or date."""
    # Attempt to convert value to a number (int or float)

    if isinstance(value, str) and validate_number(value):
        value = to_number(value)
    if key.endswith('__size') and not (isinstance(value, int) and value >= 0):
        raise BadRequest(description=f"{key} needs a whole number")
    # Create the filter for the query
    query_visitor = {f"{key}": value}
    if q_query:
        return Q(**query_visitor) & q_query
    return Q(**query_visitor)

def generate_response(format, fields, items, limit, offset, project_id=None, model_name=None):
    if format == 'tsv':
        return create_tsv(items.as_pymongo(), fields, project_id, model_name).encode('utf-8'), "text/tab-separated-values"
    elif format == 'jsonl':
        return generate_jsonlines(items.as_pymongo()), "application/jsonlines"
    else:
        total = items.count()
        items = fixed_order(items)
        response = dict(total=total, data=list(items.skip(offset).limit(limit).as_pymongo()))
        return dump_json(response), "application/json"

# "-80C", "+4 °C", "-1.5mm": a signed number with a short unit is data, and cannot carry a formula
SIGNED_QUANTITY = re.compile(r'[+-]\d+([.,]\d+)?\s?°?[A-Za-z%]{0,4}')

# without a letter or a digit it cannot be one: the strand "+", the genotype "+/-"
FORMULA = re.compile(r"'*[=+\-@\t\r].*[A-Za-z0-9]", re.DOTALL)

def spreadsheet_safe(text):
    """Excel/Sheets run a cell starting with = + - @ as a formula: prefix such text with ' (numbers, signed
    quantities and signs alone stay as they are). `from_spreadsheet` takes it off again, so a text of the user's own that begins with '=
    gets one more."""
    if FORMULA.match(text) and not validate_number(text) and not SIGNED_QUANTITY.fullmatch(text):
        return "'" + text
    return text

def from_spreadsheet(cell):
    """The text of an imported cell (None: the line was cut before it)."""
    text = (cell or '').strip()
    return text[1:] if text.startswith("'") and FORMULA.match(text) else text

def create_tsv(items, fields, project_id=None, model_name=None):
    """TSV with one column per field path (a list, or a text separated by commas). "field1" is a field of the item,
    "Model1.Model2.field2" one of its parent's parent; the item's own model name may stand in front."""
    if isinstance(fields, str):
        fields = [f.strip() for f in fields.split(',') if f.strip()]
    fields = fields or []
    paths = [path.split('.') for path in fields]
    paths = [path[1:] if path[0] == model_name and len(path) > 1 else path for path in paths]
    items = list(items)

    # (model, item id) -> record, {} when it does not exist: one query per model and level, not one per row
    parents = {}
    for *models, _ in paths:
        level = items
        for parent_model in models:
            ids = {record.get('reference_id') for record in level} - {None, ''}
            missing = [i for i in ids if (parent_model, i) not in parents]
            if missing:
                parents.update({(parent_model, i): {} for i in missing})
                parents.update({(parent_model, record['item_id']): record for record in ResearchItem.objects(
                    project_id=project_id, model_name=parent_model, item_id__in=missing).as_pymongo()})
            level = [parents[parent_model, i] for i in ids]

    writer_file = StringIO()
    tsv = csv.writer(writer_file, delimiter='\t')
    tsv.writerow(fields)
    for item in items:
        row = []
        for *models, key in paths:
            record = item
            for parent_model in models:
                record = parents.get((parent_model, record.get('reference_id')), {})
            value = record.get(key)
            if isinstance(value, list):
                value = ', '.join(str(v) for v in value)
            row.append(spreadsheet_safe('' if value is None else str(value)))
        tsv.writerow(row)
    return writer_file.getvalue()

def generate_jsonlines(pymongo_data):
    for item in pymongo_data:
        yield dump_json(item, indent=None) + "\n"  # one document per line

def query_documents(document_cls, args, q_query=None, sort_column=None, sort_order=None):
    """Shared tail of every list/stats endpoint: filters from the query string, optional sort.

    Returns (queryset, parsed_query).
    """
    booleans = [name for name, field in document_cls._fields.items() if isinstance(field, BooleanField)]
    query, q_query = create_query(args, q_query, booleans, document_cls._fields)
    items = document_cls.objects(**query)
    if q_query:
        items = items.filter(q_query)
    try:
        items._query  # mongoengine reads the filters when the query runs; read them here, where a bad one is a 400
    except (InvalidQueryError, ValidationError, TypeError, ValueError) as e:
        raise BadRequest(description=f"Invalid filter: {e}")
    if sort_column and sort_order:
        items = apply_sorting(items, sort_column, sort_order)
    return items, query

def apply_sorting(cursor, sort_column: str, sort_order: str):
    sort = f"-{sort_column}" if sort_order == 'desc' else sort_column
    return cursor.order_by(sort, 'id')  # equal values need a fixed order, or pages repeat and miss rows

def fixed_order(items, by='id'):
    """The same for a list that is read page by page without a chosen sort."""
    return items if items._ordering else items.order_by(by)
