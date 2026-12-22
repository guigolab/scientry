from db.models import File, FileLink
from werkzeug.exceptions import NotFound, Forbidden, BadRequest
from db.enums import Roles, LinkType
from flask import send_file
import os
import zipfile
import tempfile


def download_protocol(hash, user=None):
    """`user`: when given, must be an admin or a member of a project that links this file."""
    protocol = File.objects(hash=hash).first()
    if not protocol:
        raise NotFound(description=f"{hash} not found!")
    if user is not None and user.role != Roles.ADMIN and not FileLink.objects(hash=hash, project_id__in=user.projects).first():
        raise Forbidden(description="You don't have access to this file")
    file_path = protocol.path
    if not os.path.exists(file_path):
        raise NotFound(description=f"File {hash} not found!")

    return send_file(file_path, as_attachment=True)

def download_project_model_files(project_id, model_name, type):
    # Get all file links for the project and model
    try:
        link_type = LinkType(type)
    except ValueError:
        raise BadRequest(description=f"type must be one of {', '.join(t.value for t in LinkType)}")
    links = list(FileLink.objects(project_id=project_id, model_name=model_name, type=link_type))
    if not links:
        raise NotFound(description=f"No files found for project {project_id} and model {model_name}")
    files = {f.hash: f for f in File.objects(hash__in=[link.hash for link in links])}
    
    # Spooled: small zips stay in memory, big ones spill to a temp file that is deleted when the response closes
    zip_file = tempfile.SpooledTemporaryFile(max_size=64 * 1024 * 1024)
    with zipfile.ZipFile(zip_file, 'w', zipfile.ZIP_DEFLATED) as zipf:
        for link in links:
            file = files.get(link.hash)
            if file and os.path.exists(file.path):
                # Use the link name and extension for the file in the zip
                zipf.write(file.path, f"{link.name}.{link.extension}" if link.extension else link.name)
    zip_file.seek(0)

    # Return the zip file
    return send_file(
        zip_file,
        mimetype='application/zip',
        as_attachment=True,
        download_name=f"{project_id}_{model_name}_{type}_files.zip"
    )
