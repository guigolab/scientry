import os

class BaseConfig(object):
    # arguments of mongoengine.connect, for the server and the tools
    MONGODB = dict(
        db=os.environ['DB_NAME'],
        host=os.environ['DB_HOST'],
        port=int(os.environ['DB_PORT']),
        username=os.environ['DB_USER'],
        password=os.environ['DB_PASS'],
    )
    JWT_SECRET_KEY = os.environ['JWT_SECRET_KEY']
    PROPAGATE_EXCEPTIONS = True
