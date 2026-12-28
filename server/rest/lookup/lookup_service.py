from db.models import ResearchItem, ResearchModel, FileLink
from db.enums import LinkType
from helpers import data as data_helper

def count_by(queryset, group_field):
    """{value of group_field: number of documents} in a single aggregation instead of one count() per value."""
    pipeline = [{"$group": {"_id": f"${group_field}", "count": {"$sum": 1}}}]
    return {doc["_id"]: doc["count"] for doc in queryset.aggregate(pipeline)}

def lookup_project_related_data(project_id, detail=False):
    """{model: record count}; with `detail`: {model: {records, images, protocols, analysis}} for every model of the
    project in three aggregations (replaces one /models/<name>/lookup call per model)."""
    models = list(ResearchModel.objects(project_id=project_id).scalar('name'))
    counts = count_by(ResearchItem.objects(project_id=project_id), "model_name")
    if not detail:
        return {model: counts.get(model, 0) for model in models}
    link_counts = {}
    for doc in FileLink.objects(project_id=project_id).aggregate(
            [{"$group": {"_id": {"m": "$model_name", "t": "$type"}, "count": {"$sum": 1}}}]):
        link_counts[(doc["_id"]["m"], doc["_id"]["t"])] = doc["count"]
    return {model: {'records': counts.get(model, 0),
                    **{t.value: link_counts.get((model, t.value), 0) for t in LinkType}} for model in models}

def lookup_model_related_data(project_id, model_name):
    query = data_helper.project_model_query(project_id, model_name)
    link_counts = count_by(FileLink.objects(**query), "type")
    lookup_dict = {
        'records': ResearchItem.objects(**query).count()
    }
    for link_type in LinkType:
        lookup_dict[link_type.value] = link_counts.get(link_type.value, 0)
    return lookup_dict
