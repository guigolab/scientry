from db.models import ResearchItem, ResearchModel, FileLink
from db.enums import LinkType
from helpers import data as data_helper

def count_by(queryset, group_field):
    """{value of group_field: number of documents} in a single aggregation instead of one count() per value."""
    pipeline = [{"$group": {"_id": f"${group_field}", "count": {"$sum": 1}}}]
    return {doc["_id"]: doc["count"] for doc in queryset.aggregate(pipeline)}

def lookup_project_related_data(project_id):
    models = ResearchModel.objects(project_id=project_id).scalar('name')
    counts = count_by(ResearchItem.objects(project_id=project_id), "model_name")
    return {model: counts.get(model, 0) for model in models}

def lookup_model_related_data(project_id, model_name):
    query = data_helper.project_model_query(project_id, model_name)
    link_counts = count_by(FileLink.objects(**query), "type")
    lookup_dict = {
        'records': ResearchItem.objects(**query).count()
    }
    for link_type in LinkType:
        lookup_dict[link_type.value] = link_counts.get(link_type.value, 0)
    return lookup_dict
