"""READ-ONLY dry run: which stored models would the current model validation reject?

Run it against the PRODUCTION database before deploying a new server version, from the server directory,
with the same environment variables as the app (DB_NAME, DB_HOST, DB_PORT, DB_USER, DB_PASS):

    python tools/check_models.py

It runs `helpers.schema.validate_model` (full, non-partial) on every stored ResearchModel and prints, per
project and model, the errors it would give now (as for a clone or a new model: no key is grandfathered).
Editing an existing model keeps its stored keys exempt from the reserved-name/key-character rules, so such
lines only matter for clones. It never writes anything. Exit code 1 if any model has errors, else 0.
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
        mongoengine.connect(db=BaseConfig.MONGODB_DB, host=BaseConfig.MONGODB_HOST, port=BaseConfig.MONGODB_PORT,
                            username=BaseConfig.MONGODB_USERNAME, password=BaseConfig.MONGODB_PASSWORD)
    problems = check_models()
    for project_id, name, errors in problems:
        print(f"{project_id} / {name}")
        for error in errors:
            print(f"    - {error}")
    print(f"{len(problems)} model(s) with errors out of {ResearchModel.objects.count()}")
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main())
