from db.enums import Roles
from db.models import ResearchItem,ResearchModel,ResearchProject,FileLink
from helpers import data as data_helper
from werkzeug.exceptions import BadRequest,NotFound
from mongoengine.queryset.visitor import Q
from ..record import records_service
from collections import Counter
import logging

log = logging.getLogger(__name__)

def lookup_data(user=None):
    """Global counts; for a non-admin `user` only those of the user's own active (non-archived) projects."""
    scope = {}
    projects = ResearchProject.objects
    if user is not None and user.role != Roles.ADMIN:
        projects = projects.filter(archived=False, project_id__in=list(user.projects))
        scope = {'project_id__in': list(projects.scalar('project_id'))}
    return dict(
        projects=projects.count(),
        models=ResearchModel.objects(**scope).count(),
        records=ResearchItem.objects(**scope).count(),
        images=FileLink.objects(type='images', **scope).count(),
        protocols=FileLink.objects(type='protocols', **scope).count(),
    )

NO_VALUE_KEY='No Entry'

def get_link_stats(field, imm_dict):
    items, _ = data_helper.query_documents(FileLink, {**imm_dict})
    return launch_pipeline(field, items)

def get_records_stats(field, imm_dict):
    items, _ = data_helper.query_documents(ResearchItem, {**imm_dict})
    return launch_pipeline(field, items)

def get_stats(project_id, model_name, field, immutable_dict):
    query = {**immutable_dict}
    project = ResearchProject.objects(project_id=project_id).first()
    if not project:
        raise NotFound(description=f"Project {project_id} not found")

    model = ResearchModel.objects(project_id=project_id, name=model_name).first()
    if not model:
        raise NotFound(description=f"Model {model_name} of {project_id} not found")
    filter = query.pop('filter',None)
    keyword = query.pop('q', None)

    q_query =Q(item_id__icontains=filter) if filter else None
    if keyword:
        keyword_q = records_service.keyword_query(model, keyword)
        q_query = keyword_q if q_query is None else q_query & keyword_q

    query = {**query, 'project_id':project_id, 'model_name':model_name}  

    items, _ = data_helper.query_documents(ResearchItem, query, q_query)
    return launch_pipeline(field, items)

def launch_pipeline(field, items):
    if not field or field.startswith('$'):
        raise BadRequest(description="Invalid field name")
    try:
        pipeline = [
            {
                "$project": {
                    "field_value": {
                        "$ifNull": [f"${field}", f"{NO_VALUE_KEY}"]
                    }
                }
            },
            {"$unwind": "$field_value"},
            {
                "$group": {
                    "_id": "$field_value",
                    "count": {"$sum": 1}
                }
            },
        ]

        counts = Counter()
        for doc in items.aggregate(pipeline):
            counts[str(doc["_id"])] += doc["count"]      # 5 and "5" (from an old import) are one value
        return data_helper.dump_json(counts)

    except Exception as e:
        log.exception("The values of %s could not be counted", field)
        raise BadRequest(description=str(e))

