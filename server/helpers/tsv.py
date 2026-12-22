from io import StringIO
from werkzeug.exceptions import BadRequest
import csv


def generate_tsv_dict_reader(report):
    try:
        # utf-8-sig: Excel's "Unicode text" export starts with a BOM that would stick to the first header
        tsv_data = StringIO(report.read().decode('utf-8-sig'))
    except UnicodeDecodeError:
        raise BadRequest(description="The file is not valid UTF-8 text; export it as UTF-8 and try again")
    tsvreader = csv.DictReader(tsv_data, delimiter='\t')
        # Strip whitespace from all keys
    tsvreader.fieldnames = [key.strip() for key in tsvreader.fieldnames] if tsvreader.fieldnames else None

    return tsvreader
