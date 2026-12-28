import json
from flask_restful import Resource
from flask import Response, request
from . import lookup_service
from flask_jwt_extended import jwt_required
from wrappers import project_access

class LookupProjectDataApi(Resource):
    @jwt_required()
    @project_access.project_access_required()
    def get(self, project_id):
        resp = lookup_service.lookup_project_related_data(project_id, detail=request.args.get('detail') == 'true')
        return Response(json.dumps(resp), mimetype="application/json", status=200)

class LookupModelDataApi(Resource):
    @jwt_required()
    @project_access.project_access_required()
    def get(self, project_id, model_name):
        resp = lookup_service.lookup_model_related_data(project_id, model_name)
        return Response(json.dumps(resp), mimetype="application/json", status=200)
  