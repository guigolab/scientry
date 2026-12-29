from flask import Flask, abort, request
from config import BaseConfig
from rest import initialize_api
from rest.user.users_service import create_first_admin
from flask_jwt_extended import JWTManager
from werkzeug.exceptions import HTTPException
import mongoengine

import os


app = Flask(__name__)

app.config.from_object(BaseConfig)
app.config["JWT_TOKEN_LOCATION"] = ["cookies"]
# file uploads are capped: Flask answers 413 above this
app.config["MAX_CONTENT_LENGTH"] = int(os.getenv('MAX_UPLOAD_MB', 1024)) * 1024 * 1024


@app.before_request
def refuse_bad_requests():
    # Any other body is read into the memory as a whole, and Werkzeug 2.2 does not apply MAX_CONTENT_LENGTH to JSON.
    # 16 MB is the largest document MongoDB stores. A login gets far less: it needs no account, and 16 MB of JSON can
    # take 600 MB of memory
    # shortcut: a long text field inside an upload is not limited, Flask 3.1 (Python 3.9) can: MAX_FORM_MEMORY_SIZE
    is_upload = request.mimetype == 'multipart/form-data' and request.path.endswith(('/links', '/records/upload'))
    limit = 16 * 1024 if request.path == '/api/auth/login' else 16 * 1024 * 1024
    if not is_upload and (request.content_length or 0) > limit:
        abort(413)
    if b'%00' in request.query_string:  # no text holds this character, and MongoDB fails on a search for it
        abort(400)


@app.errorhandler(Exception)
def unexpected_error(error):
    # without this PROPAGATE_EXCEPTIONS, which the answers to a missing login need, closes the connection
    if isinstance(error, HTTPException):
        return error
    app.logger.exception("%s %s failed", request.method, request.path)
    return {"message": "Something went wrong on the server"}, 500


is_dev = os.getenv('FLASK_ENV') == 'development' or os.getenv('FLASK_DEBUG') == '1' or not os.getenv('FLASK_ENV')
# The websites call /api under their own address: no other site needs this cookie, and there is no CORS
app.config["JWT_COOKIE_SAMESITE"] = "Lax"
# Allow insecure cookies in dev mode (HTTP), secure in production (HTTPS)
app.config["JWT_COOKIE_SECURE"] = not is_dev

app.logger.info("Initializing MongoDB")
mongoengine.connect(**BaseConfig.MONGODB)

initialize_api(app)

jwt = JWTManager(app)

create_first_admin(BaseConfig.MONGODB['username'], BaseConfig.MONGODB['password'])
