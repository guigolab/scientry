import json
from flask_restful import Resource
from flask import Response, request
from . import model_service
from flask_jwt_extended import jwt_required
from wrappers import project_access
from helpers import data as data_helper
from helpers.access import scope_args_to_user
from helpers.user import get_current_user

class ModelsApi(Resource):
    @jwt_required()
    def get(self):
        response, mimetype= model_service.get_models(scope_args_to_user(request.args, get_current_user()))
        return Response(response, mimetype=mimetype, status=200)
    
class ProjectModelsApi(Resource):
    @jwt_required()
    @project_access.project_access_required()
    def get(self, project_id):
        total, data = model_service.get_project_models(**{**request.args, 'project_id': project_id})
        json_resp = dict(total=total,data=data)
        return Response(data_helper.dump_json(json_resp), mimetype="application/json", status=200)
    
    @jwt_required()
    @project_access.project_edit_access_required()
    def post(self, project_id):
        data = request.json if request.is_json else request.form
        message = model_service.create_model(project_id, data)
        return Response(json.dumps(message), mimetype="application/json", status=201)
    
class EditModelFieldDescriptionApi(Resource):
    @jwt_required()
    @project_access.project_edit_access_required()
    def put(self, project_id, model_name, field_key):
        data = request.json if request.is_json else request.form
        resp = model_service.update_field_description(project_id,model_name,field_key, data)
        return Response(json.dumps(resp), mimetype="application/json", status=201)

class ProjectModelApi(Resource):
    @jwt_required()
    @project_access.project_access_required()
    def get(self, project_id, model_name):
        project = model_service.get_project_model(project_id, model_name)
        return Response(data_helper.dump_json(project.to_mongo().to_dict()), mimetype="application/json", status=200)
    
    @jwt_required()
    @project_access.project_edit_access_required()
    def delete(self, project_id, model_name):
        resp = model_service.delete_model(project_id, model_name)
        return Response(json.dumps(resp), mimetype="application/json", status=201)

    @jwt_required()
    @project_access.project_edit_access_required()
    def put(self, project_id, model_name):
        data = request.json if request.is_json else request.form
        resp = model_service.update_model(project_id, model_name, data)
        return Response(json.dumps(resp), mimetype="application/json", status=201)


class RelatedModelRecordCount(Resource):
    @jwt_required()
    @project_access.project_access_required()
    def get(self, project_id, model_name):
        resp = model_service.get_records_count_of_related_models(project_id, model_name)
        return Response(json.dumps(resp), mimetype="application/json", status=201)
