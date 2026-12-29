from helpers import data, files as file_helper, links as link_helper, user as user_helper
from db.enums import Actions, DocumentTypes, LinkType
from db.models import File, FileLink
from ..audit.audit_service import create_audit_log, create_audit_logs
from ..record.records_service import get_model
from mongoengine.errors import NotUniqueError
from mongoengine.queryset.visitor import Q
from werkzeug.exceptions import BadRequest, NotFound, Conflict, HTTPException, InternalServerError
from werkzeug.utils import secure_filename
import logging
import os

log = logging.getLogger(__name__)

FILE_FOLDER = os.getenv('FILES_FOLDER')
TSV_FIELDS = ['name', 'description', 'project_id', 'model_name', 'path']

def upload_links(project_id, model_name, files, metadata):
    """Save the files that were sent together: all of them, or none when one cannot be saved."""
    user = user_helper.get_current_user()
    get_model(project_id, model_name)
    if not files:
        raise BadRequest(description="No file was sent (they belong under the name files)")
    links = []
    try:
        for index, file in enumerate(files):
            name, description, type = link_helper.process_payload(metadata, index)
            if not all([name, type]):
                raise BadRequest(description="Name or type is/are missing")
            links.append(upload_link(project_id, model_name, file, name, type, user.name, description))
        create_audit_logs(
            dict(user=user.name, action=Actions.CREATE, document_type=DocumentTypes.FILE_LINK, document_id=link.hash,
                 project_id=project_id, new_object=link.to_mongo().to_dict())
            for link in links
        )
    except Exception as e:
        for link in links:
            link.delete()
            delete_unbound_file(link.hash)
        if isinstance(e, HTTPException):
            e.description = f"Error processing file {file.filename}: {e.description}"
            raise
        log.exception("Could not save %s for %s of %s", file.filename, model_name, project_id)
        raise InternalServerError(description=f"{file.filename} could not be saved")  # the reason can hold a path: only for the log

    return {"message": "Files uploaded"}


def parse_link_type(type):
    try:
        return LinkType(type)
    except ValueError:
        raise BadRequest(description=f"type must be one of {', '.join(t.value for t in LinkType)}")

def upload_link(project_id, model_name, file, name, type,username, description=None):
    """Store one file and link it to the model. Returns the link; its history entry is written by `upload_links`."""
    parse_link_type(type)  # before anything is written to disk
    already_exists = Conflict(description=f"A {type} with name {name} already exists in {model_name} of {project_id}")
    if FileLink.objects(**link_helper.create_link_query(project_id, model_name, name, type)).first():
        raise already_exists

    file_hash = file_helper.compute_file_hash(file)
    try:
        ext = save_link(file, file_hash, secure_filename(file.filename))
        return FileLink(
            hash=file_hash,
            name=name,
            description=description,
            created_by=username,
            extension=ext,
            model_name=model_name,
            project_id=project_id,
            type=type
        ).save()
    except Exception as e:
        delete_unbound_file(file_hash)
        if isinstance(e, NotUniqueError):
            raise already_exists  # somebody else took the name since we looked
        raise

def get_links(args):
    query = { **args}
    q_query = None
    filter = query.pop('filter', None)
    format = query.pop('format', 'json')

    if filter:
        q_query = Q(name__icontains=filter) | Q(description__icontains=filter)
    
    limit, offset = data.get_pagination(query)
    sort_column, sort_order = data.get_sort(query)

    cursor, _ = data.query_documents(FileLink, query, q_query, sort_column, sort_order)
    
    return data.generate_response(format, TSV_FIELDS, cursor, limit, offset)    

def get_project_model_links(project_id, model_name, args):
    query = {**args, **data.project_model_query(project_id, model_name)}
    return get_links(query)
    
def save_link(file, hash, filename):
    """Store the content of a file, once for each hash. Returns its extension."""
    ext = os.path.splitext(filename)[1].lower().lstrip(".")
    if File.objects(hash=hash).first():
        return ext

    storage_dir = os.path.join(FILE_FOLDER, hash[:2])
    os.makedirs(storage_dir, exist_ok=True)
    storage_path = os.path.join(storage_dir, f"{hash}.{ext}")
    try:
        file.save(storage_path)
        File(
            original_filename=filename,
            hash=hash,
            extension=ext,
            content_type=file.content_type,
            path=storage_path,
        ).save()
    except NotUniqueError:
        pass  # somebody else stored the same content since we looked
    except Exception:
        if os.path.exists(storage_path) and not File.objects(hash=hash).first():
            os.remove(storage_path)  # half written, and nobody else stored the same content meanwhile
        raise
    return ext

def delete_unbound_file(hash):
    """Remove a stored file that no link uses.

    shortcut: an upload of the same content that found the file but has not saved its link yet would lose it, lock per
    hash if that ever happens.
    """
    if FileLink.objects(hash=hash).count():
        return
    
    file_to_delete = File.objects(hash=hash).first()
    if not file_to_delete:
        return
    storage_path = file_to_delete.path
    try:

        # Step 1: Delete the file
        if os.path.isfile(storage_path):
            os.remove(storage_path)

        # Step 2: Delete parent dirs if empty 
        dir_path = os.path.dirname(storage_path)
        base_dir = os.path.abspath(FILE_FOLDER)  

        while os.path.abspath(dir_path).startswith(base_dir + os.sep):  # never the files folder itself
            try:
                os.rmdir(dir_path)  # removes dir only if empty
                dir_path = os.path.dirname(dir_path)  # go one level up
            except OSError:
                break  # Directory not empty or cannot be removed

        file_to_delete.delete()
    except Exception:
        log.exception("Could not delete the stored file %s", storage_path)

def delete_link(project_id, model_name, name, type):
    user = user_helper.get_current_user()
    link_to_delete = FileLink.objects(**link_helper.create_link_query(project_id, model_name, name, parse_link_type(type))).first()
    if not link_to_delete:
        raise NotFound(description=f"Link {name} not found for {model_name} of {project_id}")
    
    hash = link_to_delete.hash
    previous_state = link_to_delete.to_mongo().to_dict()
    link_to_delete.delete()
    create_audit_log(
        user=user.name,
        action=Actions.DELETE,
        document_type=DocumentTypes.FILE_LINK,
        document_id=hash,
        project_id=project_id,
        previous_object=previous_state
    )
    #handle protocol_storage
    delete_unbound_file(hash)

    return f"Protocol {name} successfully deleted"
