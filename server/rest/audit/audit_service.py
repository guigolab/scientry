from db.models import AuditLog
from db.enums import Actions, DocumentTypes
from helpers import data
from datetime import datetime, timezone
from mongoengine.queryset.visitor import Q
from werkzeug.exceptions import BadRequest

TIMESTAMP_FILTERS = ('timestamp__gte', 'timestamp__lte', 'timestamp__gt', 'timestamp__lt')

def parse_timestamp(value):
    """ISO 8601 text ("2026-12-21", "2026-12-21 10:00", "2026-12-21T10:00:00.000Z") -> naive UTC datetime.

    Python 3.7 fromisoformat rejects a trailing Z, so it is rewritten as +00:00 first.
    """
    try:
        parsed = datetime.fromisoformat(value.strip().replace('Z', '+00:00'))
    except (ValueError, AttributeError):
        raise BadRequest(description=f"{value!r} is not a valid ISO 8601 date")
    return parsed.astimezone(timezone.utc).replace(tzinfo=None) if parsed.tzinfo else parsed

def get_audit_logs(args):
    try:
        query_args = dict(**args)
        for key in TIMESTAMP_FILTERS:
            if key in query_args:
                value = query_args.pop(key)
                if value:  # an empty filter box means no filter
                    query_args[key] = parse_timestamp(value)
        for key in query_args:
            if key not in ('limit', 'offset', 'sort_column', 'sort_order', 'document_id'):
                data.check_filter_key(key)
        project_ids = query_args.pop('project_id__in', None)
        if project_ids:
            project_ids = project_ids.split(',')
            query_args['project_id__in'] = project_ids
        document_id = query_args.pop('document_id', None)
        limit, offset = data.get_pagination(query_args)
        sort_column, sort_order = data.get_sort(query_args)

        q_query = None
        if document_id:
            q_query = Q(document_id__icontains=document_id)

        logs = AuditLog.objects(**query_args)
        
        if q_query:
            logs = logs.filter(q_query)

        if sort_column and sort_order:
            sort = '-' + sort_column if sort_order == 'desc' else sort_column
            logs = logs.order_by(sort)

        total = logs.count()
        response = dict(total=total, data=list(logs.skip(offset).limit(limit).as_pymongo()))
        return data.dump_json(response), "application/json"

    except BadRequest:
        raise
    except Exception as e:
        print(e)
        raise BadRequest(description=str(e))

def get_project_audit_logs(project_id, args):
    # Create a mutable copy of args
    query_args = dict(args)
    query_args['project_id'] = project_id
    return get_audit_logs(query_args)

def get_document_audit_logs(document_type, document_id, args):
    # Create a mutable copy of args
    query_args = dict(args)
    query_args['document_type'] = document_type
    query_args['document_id'] = document_id
    return get_audit_logs(query_args)

def create_audit_log(user: str, action: Actions, document_type: DocumentTypes, 
                    document_id: str, project_id: str, previous_object: dict = None, 
                    new_object: dict = None, changes: dict = None, metadata: dict = None):
    """
    Create an audit log entry for a document operation.
    
    Args:
        user: The user performing the action
        action: The type of action (CREATE, UPDATE, DELETE, etc.)
        document_type: The type of document being modified
        document_id: The ID of the document
        project_id: The project context
        previous_object: The previous state of the document (for updates/deletes)
        new_object: The new state of the document (for creates/updates)
        changes: Specific changes made (for updates)
        metadata: Additional context about the operation
    """
    audit_log = AuditLog(
        user=user,
        action=action,
        document_type=document_type,
        document_id=document_id,
        project_id=project_id,
        previous_object=previous_object,
        new_object=new_object,
        changes=changes,
        metadata=metadata,
        timestamp=datetime.now()
    )
    audit_log.save()
    return audit_log 

def create_audit_logs(entries, chunk_size=1000):
    """Bulk version of create_audit_log: `entries` is an iterable of create_audit_log kwargs.

    One audit row per entry (same content as create_audit_log) but written with insert_many in chunks.
    """
    chunk = []
    for entry in entries:
        chunk.append(AuditLog(timestamp=datetime.now(), **entry))
        if len(chunk) >= chunk_size:
            AuditLog.objects.insert(chunk)
            chunk = []
    if chunk:
        AuditLog.objects.insert(chunk)
