import json
from flask_restful import Resource
from flask import Response, request
from . import projects_service
from flask_jwt_extended import jwt_required
from wrappers import project_access, project_manager, admin
from helpers import data as data_helper
from helpers.user import get_current_user
from db.enums import Roles

class ResearchProjectsApi(Resource):
    @jwt_required()
    def get(self):
        user = get_current_user()
        # non-admins only see the projects they belong to
        project_ids = None if user.role == Roles.ADMIN else list(user.projects)
        total, data = projects_service.get_projects(**{**request.args, 'project_ids': project_ids})
        json_resp = dict(total=total,data=data)
        return Response(data_helper.dump_json(json_resp), mimetype="application/json", status=200)
    
    @jwt_required()
    @project_manager.project_manager_required()
    def post(self):
        format = 'yaml' if request.mimetype in ('application/x-yaml', 'application/yaml', 'text/yaml') else 'json'
        if format == 'yaml':
            data = request.get_data(as_text=True)
        else:
            data = request.json if request.is_json else request.form
        message = projects_service.create_project(data, format)
        return Response(json.dumps(message), mimetype="application/json", status=201)
    
class ResearchProjectApi(Resource):
    @jwt_required()
    @project_access.project_access_required()
    def get(self, project_id):
        project = projects_service.get_project(project_id)
        return Response(data_helper.dump_json(project.to_mongo().to_dict()), mimetype="application/json", status=200)

    @jwt_required()
    @project_access.project_edit_access_required()
    def put(self, project_id):
        data = request.json if request.is_json else request.form
        resp = projects_service.update_project(project_id, data)
        return Response(data_helper.dump_json(resp), mimetype="application/json", status=200)

    @jwt_required()
    @admin.admin_required()  # irreversible: admins only (project managers archive)
    def delete(self, project_id):
        resp = projects_service.delete_project(project_id)
        return Response(data_helper.dump_json(resp), mimetype="application/json", status=200)

class ArchiveResearchProjectApi(Resource):
    @jwt_required()
    @project_access.project_edit_access_required(allow_archived=True)
    def patch(self, project_id):
        resp = projects_service.archive_project(project_id)
        return Response(data_helper.dump_json(resp), mimetype="application/json", status=200)

class UnarchiveResearchProjectApi(Resource):
    @jwt_required()
    @project_access.project_edit_access_required(allow_archived=True)
    def patch(self, project_id):
        resp = projects_service.unarchive_project(project_id)
        return Response(data_helper.dump_json(resp), mimetype="application/json", status=200)

class ResearchProjectSchema(Resource):
    @jwt_required()
    @project_access.project_access_required()
    def get(self, project_id):
        response = projects_service.get_project_schema(project_id)
        return Response(data_helper.dump_json(response), mimetype="application/json", status=200)

