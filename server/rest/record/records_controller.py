from flask_restful import Resource
from flask import Response, request
import json
from . import records_service
from flask_jwt_extended import jwt_required
from wrappers import project_access

class ItemsByProjectModelApi(Resource):
    @jwt_required()
    @project_access.project_access_required()
    def get(self, project_id, model_name):
        args = {**request.args, 'project_id': project_id, 'model_name': model_name}
        response, mimetype = records_service.get_items(args)
        return Response(response, mimetype=mimetype, status=200)
    
    @jwt_required()
    @project_access.project_data_edit_access_required()
    def post(self, project_id, model_name):
        data = request.json if request.is_json else request.form
        messages = records_service.create_item(project_id, model_name, data)
        return Response(json.dumps(messages), mimetype="application/json", status=201)
    
    @jwt_required()
    @project_access.project_data_edit_access_required()
    def delete(self, project_id, model_name):
        # {"item_ids": [...]} deletes only those records; ONLY a request with no body at all deletes every record of
        # the model, so a misspelled key or a list body is a 400 instead of wiping the table
        if request.get_data():
            body = request.get_json(silent=True)
            messages = records_service.delete_selected(project_id, model_name,
                                                       body.get('item_ids') if isinstance(body, dict) else None)
        else:
            messages = records_service.delete_items(project_id, model_name)
        return Response(json.dumps(messages), mimetype="application/json", status=201)
    
class ExportSelectedItemsApi(Resource):
    @jwt_required()
    @project_access.project_access_required(allow_archived=True)  # POST only because the id list is long; it reads
    def post(self, project_id, model_name):
        response, mimetype = records_service.export_selected(project_id, model_name, request.get_json(silent=True))
        return Response(response, mimetype=mimetype, status=200)

class RelatedItemsByProjectModelApi(Resource):
    @jwt_required()
    @project_access.project_access_required()
    def get(self, project_id, model_name, record_id):
        args = {**request.args, 'project_id': project_id, 'model_name': model_name, 'reference_id': record_id}
        response, mimetype = records_service.get_items(args)
        return Response(response, mimetype=mimetype, status=200)

class ItemByProjectModelApi(Resource):
    @jwt_required()
    @project_access.project_access_required()
    def get(self, project_id, model_name, record_id):
        item = records_service.get_item(project_id, model_name, record_id)
        return Response(item.to_json(), mimetype="application/json", status=200)

    @jwt_required()
    @project_access.project_data_edit_access_required()
    def put(self, project_id, model_name, record_id):
        data = request.json if request.is_json else request.form
        message = records_service.update_item(project_id,model_name, record_id, data)
        return Response(json.dumps(message), mimetype="application/json", status=201)
    
    @jwt_required()
    @project_access.project_data_edit_access_required()
    def delete(self, project_id,model_name, record_id):
        message = records_service.delete_item(project_id,model_name,record_id)
        return Response(json.dumps(message), mimetype="application/json", status=201)
