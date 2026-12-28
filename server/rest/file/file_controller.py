from flask import request
from flask_restful import Resource
from . import file_service
from flask_jwt_extended import jwt_required
from wrappers import project_access
from helpers.user import get_current_user

class FileAPI(Resource):
    @jwt_required()
    def get(self, hash):
        return file_service.download_protocol(hash, get_current_user(), inline=request.args.get('inline') == 'true')

class ProjectFilesAPI(Resource):
    @jwt_required()
    @project_access.project_access_required()
    def get(self, project_id, model_name, type):
        return file_service.download_project_model_files(project_id, model_name, type)
