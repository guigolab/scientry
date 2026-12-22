from bson.json_util import dumps, JSONOptions, DatetimeRepresentation
from mongoengine.queryset.visitor import Q
from db.models import ResearchItem
import csv
from io import StringIO
from helpers.filter import validate_number

def dump_json(response_dict, indent=4):
    json_options = JSONOptions()
    json_options.datetime_representation = DatetimeRepresentation.ISO8601
    return dumps(response_dict, indent=indent, sort_keys=True, json_options=json_options)

def project_model_query(project_id, model_name):
    return dict(project_id=project_id,model_name=model_name)

# the Next.js client asks for up to 10000 rows (user/project/audit dropdowns); anything above is clamped
MAX_LIMIT = 10000

def get_pagination(args):
    limit, offset = int(args.pop('limit', 10)),  int(args.pop('offset', 0))
    # limit 0 means "no limit" to MongoDB and a negative offset is an error: clamp both
    return max(1, min(limit, MAX_LIMIT)), max(0, offset)

def get_sort(args):
    return args.pop('sort_column',None), args.pop('sort_order',None)

RANGE_OPERATORS = ('gte', 'lte', 'gt', 'lt', 'size')
LIST_OPERATORS = ('nin', 'all', 'in')

def create_query(args, q_query):
    query = {}

    for key, value in args.items():
        # Skip keys with empty values
        if not value:
            continue
        
        if value == 'false':
            value = False

        if value == 'true':
            value = True

        if value == 'No Entry' or ( '__exists' in key and value == False):
            value = None

        # Handle greater than/less than conditions
        # the operator is the last "__" segment of the key ("a__inner" is a field name, not "__in")
        operator = key.rsplit('__', 1)[-1] if '__' in key else None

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
        else:
            query[key] = value

    return query, q_query

def add_range_filter(key, value, q_query):
    """Add range filtering to the query (e.g., __gte and __lte), and attempt to convert the value to a number or date."""
    # Attempt to convert value to a number (int or float)

    if validate_number(value):
        value = float(value.replace(',', '.')) if '.' in value or ',' in value else int(value)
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
        response = dict(total=total, data=list(items.skip(offset).limit(limit).as_pymongo()))
        return dump_json(response), "application/json"

def create_tsv(items, fields, project_id=None, model_name=None):
    """
    Creates TSV from items with support for reference model fields using dot notation.
    
    Args:
        items: List of document dictionaries
        fields: Comma-separated string or list of field paths (e.g., "field1,Model1.Model2.field2")
        project_id: Project ID for looking up reference records
        model_name: Current model name
    """
    writer_file = StringIO()
    tsv = csv.writer(writer_file, delimiter='\t')
    
    # Parse fields - handle both string and list formats
    if isinstance(fields, str):
        field_list = [f.strip() for f in fields.split(',') if f.strip()]
    elif isinstance(fields, list):
        field_list = fields
    else:
        field_list = []
    
    # Build headers from field paths
    headers = []
    for field_path in field_list:
        # Use the full path as the header
        headers.append(field_path)
    
    tsv.writerow(headers)
    
    # Cache for reference records to avoid repeated lookups
    ref_record_cache = {}
    
    def get_nested_field_value(item, field_path, current_ref_id=None):
        """
        Resolve field value from a dot-separated path.
        Path format: Model1.Model2.Model3.field_name
        """
        parts = field_path.split('.')
        
        # If no dots, it's a direct field on current item
        if len(parts) == 1:
            value = item.get(parts[0], "")
            return value
        
        # Check if first part is a model name (reference field)
        # If path starts with current model name, skip it
        if parts[0] == model_name and len(parts) > 1:
            # Path like: CurrentModel.RefModel.field
            # Remove current model from path and continue
            return get_nested_field_value(item, '.'.join(parts[1:]), current_ref_id)
        
        # Otherwise, assume we need to follow references
        # The field should be in a reference model
        # Use reference_id to look up the reference record
        reference_id = item.get('reference_id') or current_ref_id
        
        if not reference_id:
            return ""
        
        # First part should be the reference model name
        ref_model_name = parts[0]
        remaining_path = '.'.join(parts[1:])
        
        # Look up reference record
        cache_key = f"{ref_model_name}:{reference_id}"
        if cache_key not in ref_record_cache:
            ref_item = ResearchItem.objects(
                project_id=project_id,
                model_name=ref_model_name,
                item_id=reference_id
            ).first()
            if ref_item:
                ref_record_cache[cache_key] = ref_item.to_mongo().to_dict()
            else:
                ref_record_cache[cache_key] = None
        
        ref_item_dict = ref_record_cache[cache_key]
        if not ref_item_dict:
            return ""
        
        # If there's still more path, recurse
        if remaining_path:
            return get_nested_field_value(ref_item_dict, remaining_path, ref_item_dict.get('reference_id'))
        else:
            # This shouldn't happen - path should end with field name
            return ""
    
    # Process each item
    for item in items:
        new_row = []
        
        for field_path in field_list:
            value = get_nested_field_value(item, field_path)
            
            # Format the value
            if isinstance(value, list):
                value = ', '.join(str(v) for v in value)
            elif value is None:
                value = ""
            
            new_row.append(str(value))
        
        tsv.writerow(new_row)
    
    return writer_file.getvalue()

def generate_jsonlines(pymongo_data):
    for item in pymongo_data:
        yield dump_json(item, indent=None) + "\n"  # one document per line

def query_documents(document_cls, args, q_query=None, sort_column=None, sort_order=None):
    """Shared tail of every list/stats endpoint: filters from the query string, optional sort.

    Returns (queryset, parsed_query).
    """
    query, q_query = create_query(args, q_query)
    items = document_cls.objects(**query)
    if q_query:
        items = items.filter(q_query)
    if sort_column and sort_order:
        items = apply_sorting(items, sort_column, sort_order)
    return items, query

def apply_sorting(cursor, sort_column: str, sort_order: str):
    sort = f"-{sort_column}" if sort_order == 'desc' else sort_column
    return cursor.order_by(sort)