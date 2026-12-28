import json
from . import users_service
from flask_restful import Resource
from flask import Response, request
from flask_jwt_extended import jwt_required, unset_jwt_cookies, get_jwt_identity
from wrappers import project_manager, admin
from helpers.user import get_current_user
from db.enums import Roles
from werkzeug.exceptions import Forbidden

class LoginApi(Resource):
    @jwt_required()
    def get(self):
        current_user = dict(get_jwt_identity())
        # the token identity is a snapshot: role/projects must reflect the DB
        db_user = get_current_user()
        current_user.update(role=db_user.role.value, projects=list(db_user.projects))
        return Response(json.dumps(current_user),mimetype="application/json",status= 200)

    def post(self):
        payload = request.json if request.is_json else request.form
        return  users_service.login_user(payload)

class LogoutApi(Resource):
    @jwt_required()
    def get(self):
        response = Response(json.dumps({"msg":"Logout succesfull"}), mimetype="application/json", status=200)
        unset_jwt_cookies(response)
        return response

class UsersApi(Resource):

    @jwt_required()
    @project_manager.project_manager_required()
    def get(self, name=None):
        if name:
            user = users_service.get_user(name, actor=get_current_user())
            return Response(user.to_json(), mimetype="application/json", status=200)
        
        total, data = users_service.get_users(**{**request.args, 'actor': get_current_user()})
        json_resp = dict(total=total,data=list(data.as_pymongo()))
        return Response(json.dumps(json_resp), mimetype="application/json", status=200)

    @jwt_required()
    @project_manager.project_manager_required()
    def post(self):
        data = request.json if request.is_json else request.form
        message, status = users_service.create_user(data, actor=get_current_user())
        return Response(json.dumps(message), mimetype="application/json", status=status)
    
    @jwt_required()
    @project_manager.project_manager_required()
    def put(self,name):
        data = request.json if request.is_json else request.form
        message, status = users_service.update_user(name,data, actor=get_current_user())
        return Response(json.dumps(message), mimetype="application/json", status=status)

    @jwt_required()
    @admin.admin_required()
    def delete(self,name):
        message, status = users_service.delete_user(name, actor=get_current_user())
        return Response(json.dumps(message), mimetype="application/json", status=status)

class UserPasswordApi(Resource):
    @jwt_required()
    def put(self, name):
        data = request.json if request.is_json else request.form
        message, status = users_service.change_password(name, data, get_current_user())
        return Response(json.dumps(message), mimetype="application/json", status=status)

class UserProjectsApi(Resource):
    @jwt_required()
    def get(self, name):
        user = get_current_user()
        if user.name != name and user.role not in (Roles.ADMIN, Roles.PROJECTS_MANAGER):
            raise Forbidden(description="You can only list your own projects")
        total, data = users_service.get_related_projects(name, **request.args)
        json_resp = dict(total=total,data=data)
        return Response(json.dumps(json_resp), mimetype="application/json", status=200)
