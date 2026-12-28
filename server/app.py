from flask import Flask
from flask_cors import CORS
from config import BaseConfig
from rest import initialize_api
from db.models import User
from db.enums import Roles
from rest.user.users_service import hash_password
from flask_jwt_extended import JWTManager
from flask_mongoengine import MongoEngine
from tendo.singleton import SingleInstance

import os


app = Flask(__name__)

app.config.from_object(BaseConfig)
app.config["JWT_TOKEN_LOCATION"] = ["cookies"]
# every request body (file uploads included) is capped: Flask answers 413 above this
app.config["MAX_CONTENT_LENGTH"] = int(os.getenv('MAX_UPLOAD_MB', 1024)) * 1024 * 1024

# If true this will only allow the cookies that contain your JWTs to be sent
# over https. In production, this should always be set to True
is_dev = os.getenv('FLASK_ENV') == 'development' or os.getenv('FLASK_DEBUG') == '1' or not os.getenv('FLASK_ENV')
# In development, allow cross-site cookies without requiring HTTPS.
# In production we keep the stricter `None` + `Secure` pairing.
app.config["JWT_COOKIE_SAMESITE"] = "Lax" if is_dev else "None"
# Allow insecure cookies in dev mode (HTTP), secure in production (HTTPS)
app.config["JWT_COOKIE_SECURE"] = not is_dev
app.config['CORS_SUPPORTS_CREDENTIALS'] = True

db = MongoEngine()

app.logger.info("Initializing MongoDB")
db.init_app(app)

initialize_api(app)

# Configure CORS for local frontends in development (Vue Vite + Next.js).
# Production traffic is same-origin via the Next/nginx API proxy, so CORS is unused there.
if is_dev:
    CORS(app, origins=[
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:3000',
        'http://127.0.0.1:3000',
    ], supports_credentials=True)
else:
    CORS(app, supports_credentials=True)

jwt = JWTManager(app)

username = os.getenv('DB_USER')
password = os.getenv('DB_PASS')

#create root user if does not exist
try:
    FIRST_START = SingleInstance()
    user = User.objects(name = username).first()
    if not user:
        User(name = username, password = hash_password(password), role= Roles.ADMIN).save()
except:
    pass
