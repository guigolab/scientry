
from flask_restful import Resource
from flask import Response, request
from . import stats_service
import json
from flask_jwt_extended import jwt_required
from wrappers import project_access
from helpers.access import scope_args_to_user
from helpers.user import get_current_user

class LookupApi(Resource):
    @jwt_required()
    def get(self):
        response = stats_service.lookup_data(get_current_user())
        return Response(json.dumps(response), mimetype="application/json", status=200)
        
class ModelStatsApi(Resource):
    @jwt_required()
    @project_access.project_access_required()
    def get(self, project_id, model_name, field):
        response = stats_service.get_stats(project_id, model_name,field, request.args)
        return Response(response, mimetype="application/json", status=200)
        
class RecordStatsApi(Resource):
    @jwt_required()
    def get(self, field):
        response = stats_service.get_records_stats(field, scope_args_to_user(request.args, get_current_user()))
        return Response(response, mimetype="application/json", status=200)
    
class LinkStatsApi(Resource):
    @jwt_required()
    def get(self, field):
        response = stats_service.get_link_stats(field, scope_args_to_user(request.args, get_current_user()))
        return Response(response, mimetype="application/json", status=200)
