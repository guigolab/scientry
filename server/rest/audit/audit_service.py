from db.models import AuditLog
from db.enums import Actions, DocumentTypes
from helpers import data
from datetime import datetime, timezone
from mongoengine.errors import InvalidQueryError, ValidationError
from werkzeug.exceptions import BadRequest, HTTPException
import logging

log = logging.getLogger(__name__)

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
        query = {**args}
        limit, offset = data.get_pagination(query)
        sort_column, sort_order = data.get_sort(query)
        document_id = query.pop('document_id', None)
        for key in query:
            data.check_filter_key(key)
        for key in TIMESTAMP_FILTERS:
            value = query.pop(key, None)
            if value:  # an empty filter box means no filter
                query[key] = parse_timestamp(value)
        project_ids = query.pop('project_id__in', None)
        if project_ids:
            query['project_id__in'] = project_ids.split(',')

        logs = AuditLog.objects(**query)
        if document_id:
            logs = logs.filter(document_id__icontains=document_id)

        # an import writes its rows at almost the same time: only with the id every row is on one page and only one.
        # In the same direction, so that the (timestamp, id) index serves it
        sign = '-' if sort_order == 'desc' else ''
        logs = logs.order_by(sign + (sort_column or 'id'), sign + 'id')

        response = dict(total=logs.count(), data=list(logs.skip(offset).limit(limit).as_pymongo()))
        return data.dump_json(response), "application/json"

    except HTTPException:
        raise
    except (InvalidQueryError, ValidationError, ValueError) as e:  # an unknown filter, a text as limit
        raise BadRequest(description=str(e))
    except Exception as e:
        log.exception("The history could not be read")
        raise BadRequest(description=str(e))

def get_project_audit_logs(project_id, args):
    return get_audit_logs({**args, 'project_id': project_id})

def get_document_audit_logs(document_type, document_id, args):
    return get_audit_logs({**args, 'document_type': document_type, 'document_id': document_id})

def create_audit_log(user: str, action: Actions, document_type: DocumentTypes, 
                    document_id: str, project_id: str = None, previous_object: dict = None,
                    new_object: dict = None, changes: dict = None, metadata: dict = None):
    """
    Create an audit log entry for a document operation.
    
    Args:
        user: The user performing the action
        action: The type of action (CREATE, UPDATE, DELETE, etc.)
        document_type: The type of document being modified
        document_id: The ID of the document
        project_id: The project context (none for a user account: such entries are for admins only)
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
