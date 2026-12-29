"""READ-ONLY dry run: which stored models would the current model validation reject?

Run it after a new server version has started:

    docker exec lims_server python tools/check_models.py

It runs `helpers.schema.validate_model` on every stored ResearchModel and prints, per
project and model, the errors it would give now (as for a clone or a new model: no key is grandfathered).
Such a model still works and can be edited. The exceptions, and what to do: docs/deployment.md, "First start".
It never writes anything. Exit code 1 if any model has errors, else 0.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from db.models import ResearchModel  # noqa: E402
from helpers import schema  # noqa: E402


def check_models():
    """[(project_id, model name, [errors])] for every stored model that fails validation. Read only."""
    problems = []
    for model in ResearchModel.objects.order_by('project_id', 'name'):
        errors = schema.validate_model({'fields': list(model.fields), 'id_format': list(model.id_format)})
        name_problem = schema.name_error("Model name", model.name, schema.MODEL_NAME_FORBIDDEN)  # blocks cloning
        if name_problem:
            errors.append(name_problem)
        if errors:
            problems.append((model.project_id, model.name, errors))
    return problems


def main(connect=True):
    if connect:
        import mongoengine
        from config import BaseConfig
        mongoengine.connect(**BaseConfig.MONGODB)
    problems = check_models()
    for project_id, name, errors in problems:
        print(f"{project_id} / {name}")
        for error in errors:
            print(f"    - {error}")
    print(f"{len(problems)} model(s) with errors out of {ResearchModel.objects.count()}")
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main())
