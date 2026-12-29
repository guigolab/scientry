import json
from . import users_service
from flask_restful import Resource
from flask import Response, request
from flask_jwt_extended import jwt_required, unset_jwt_cookies
from wrappers import project_manager, admin
from helpers import data as data_helper
from helpers.user import get_current_user
from db.enums import Roles
from werkzeug.exceptions import Forbidden

class LoginApi(Resource):
    @jwt_required()
    def get(self):
        # from the database: the cookie only holds the name and the role at login
        db_user = get_current_user()
        current_user = dict(name=db_user.name, role=db_user.role.value, projects=list(db_user.projects), avatar=db_user.avatar)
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
        actor = get_current_user()
        if name:
            user = users_service.get_user(name, actor=actor)
            return Response(user.to_json(), mimetype="application/json", status=200)

        total, users = users_service.get_users(**{**request.args, 'actor': actor})
        data = [{**user, 'projects': users_service.visible_projects(user['name'], user.get('projects', []), actor)}
                for user in users.as_pymongo()]
        return Response(json.dumps(dict(total=total, data=data)), mimetype="application/json", status=200)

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
        total, data = users_service.get_related_projects(**{**request.args, 'name': name, 'actor': user})
        return Response(data_helper.dump_json(dict(total=total, data=data)), mimetype="application/json", status=200)
