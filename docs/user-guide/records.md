# Records

This page contains detailed information about managing records in SCIENTRY.

## Overview

Records are the actual data entries in SCIENTRY that follow the structure defined by your models. Each record contains values for the attributes defined in its model and can be linked to records in other models through reference relationships.

### Key Features

- Create and manage data records
- Import records from TSV files
- Edit records inline
- Filter and search records
- Generate charts and visualizations
- Export records as a TSV file
- Link records across models

## Understanding Records

### Record Structure

Each record in SCIENTRY contains:

1. **System Fields** (automatically managed):
   - **item_id**: Unique identifier for the record
   - **model_name**: The model this record belongs to
   - **project_id**: The project containing this record
   - **reference_id**: Link to a parent record (if applicable)
   - **created_by**: User who created the record
   - **created**: Timestamp of creation

2. **Dynamic Fields** (defined by your model):
   - All the attributes you defined in your model
   - Values that match the field types (text, number, date, select)

### Record Relationships

Records can be linked together through model relationships:

#### Parent-Child Relationships

When a model references another model, records in the child model can link to records in the parent model:

- **Reference Field**: The `reference_id` field contains the `item_id` of the parent record
- **Validation**: The system ensures the referenced record exists
- **Inheritance**: If ID inheritance is enabled, the child record's ID includes the parent's ID

#### Example Relationship

```
Sample Model (Parent):
- item_id: "S001"
- sample_name: "Blood Sample A"
- collection_date: "2024-01-15"

Experiment Model (Child):
- item_id: "S001_E001"  (inherited from Sample)
- reference_id: "S001"  (links to Sample record)
- experiment_type: "PCR"
- temperature: 25.5
```

### Record Identifiers

Record identifiers are constructed based on your model's ID format:

- **Single Field**: If your model uses one field for ID (e.g., "sample_id")
- **Multiple Fields**: If your model combines multiple fields (e.g., "sample_id" + "collection_date"). Write such a date the same way everywhere, with zeros: `2024-01-05` and `2024-1-5` are two different records, and the date filter and the sorting do not read the second one as a date
- **Inherited IDs**: If the model references another model with ID inheritance enabled

## Creating Records

### Manual Record Creation

1. **Navigate to Records**: Go to your model's Records tab
2. **Add Record**: Click the "Add Record" button
3. **Fill Fields**: Enter values for all required fields and any optional fields
4. **Reference Validation**: If the model references another model:
   - Enter a valid `reference_id` that exists in the parent model
   - The system will validate the reference before saving
5. **Save**: Click "Save" to create the record

### Required vs Optional Fields

- **Required Fields**: Must have values
- **Optional Fields**: Can be left empty
- **ID Fields**: Fields used in the record identifier are automatically required

### Reference Field Handling

When creating records in a model that references another model:

1. **Reference Required**: You must provide a valid `reference_id`
2. **Validation**: The system checks that the referenced record exists
3. **Choose from the list**: Click the field and type a part of the ID to find the record
4. **Error Handling**: Invalid references will show an error message

## Importing Records from TSV

### TSV File Format

TSV (Tab-Separated Values) files are a convenient way to import multiple records at once.

#### File Requirements

- **Format**: Tab-separated values (not comma-separated)
- **Headers**: First row should contain column names, column names must be mapped to the model's attribute definition, use the auto-assign button for faster mapping
- **Encoding**: UTF-8 encoding recommended

#### Example TSV File

```
sample_id	collection_date	location	temperature	notes
S001	2024-01-15	Lab A	25.5	First batch
S002	2024-01-16	Lab B	24.8	Second batch
S003	2024-01-17	Lab A	26.1	Third batch
```

### Import Process

1. **Prepare File**: Create your TSV file with headers matching model fields
2. **Upload**: Click "Import" above the records
3. **File Selection**: Choose your TSV file
4. **Column Mapping**: Map TSV columns to model fields:
   - **Auto-mapping**: System attempts to match column names to field names
   - **Manual mapping**: You can manually select which column maps to which field
   - **Skip columns**: You can skip columns that don't correspond to model fields
5. **Reference Mapping**: If your model references another model:
   - Map the reference column to the appropriate parent model field
   - Ensure reference values exist in the parent model
6. **Existing Records**: Choose what happens with records that already exist: skip them, or update them with the values of the file
7. **Review**: Check the summary. It warns about possible problems in the first rows
8. **Import**: Click "Upload" to import the records

### Import Validation

The system validates imported data for:

- **Required Fields**: All required fields must have values
- **Data Types**: Values must match field types (text, number, date)
- **References**: Reference IDs must exist in parent models
- **Format**: Date fields must be in correct format

### Import Results

After import, you'll see:

- **Created**: Number of new records
- **Skipped**: Number of rows whose record already existed and was left as it was
- **Updated**: Number of existing records that got the values of the file
- **Repeated**: Number of rows that were ignored because the same record came earlier in the file

The first wrong row stops the import, and a message names the row and the problem. The rows before it are already saved. Correct the file and import it again: choose "Skip" to leave the saved rows as they are.

## Editing Records

### Inline Editing

Click the edit icon next to a record to change it in a form. "Save changes" saves only the fields you changed, so you do not undo what somebody else changed in the meantime.

To change many records, click "Edit in grid":

1. **Existing Records**: Every change is saved automatically. Type dates like `2024-01-15`. The mark at the end of a row is green when everything in it is saved
2. **New Records**: Click "Add Record", fill in the row and press the check mark to save it

### Numbers

A number is stored as a number if no digit gets lost. `007`, `2.50` or a very long barcode is kept exactly as you typed it, as text. Number filters such as "greater than" do not find these values.

## Filtering and Searching Records

The search box above the table finds a text in the record ID and in every text, select and date attribute.

"Add Filter" looks at one attribute:

| Attribute | Rules |
|---|---|
| Text | Contains, Equals, Starts with, Ends with. Each of them also exists as "case-sensitive" |
| Number | Equals, Greater than, Greater than or equal, Less than, Less than or equal |
| Date | A start date, an end date, or both |
| Select | Is any of, Is none of, Contains all of |
| Parent record | The records that belong to this parent |

- With several filters, a record must match all of them.
- Click a filter above the table to change it, or its cross to remove it.
- The filters are part of the page address. Copy the address to share the view, or bookmark it to keep it.

## Charts

"Chart" above the table makes a chart of one attribute:

1. Choose the attribute and the type: bars, a pie or a doughnut. A date is always shown as a monthly trend
2. Choose whether the chart uses the active filters or all records
3. Click "Generate Chart". You can make several charts and compare them

"Download" saves a chart as a PNG picture. The details page of a model shows the same charts without a filter.

## Managing Records

- **View**: Opens one record with all its values and a link to its parent record
- **Edit**: See [Editing Records](#editing-records)
- **Delete**: One record, the ticked records, or all records of the model. The records of the models below that belong to them are deleted too: the question names them. This cannot be undone

### Data Export

"Export" saves the records as a TSV file (tab-separated values). You choose the columns, also from the parent records, and whether the active filters apply. Tick some records to export only those.

A text that starts with `=`, `+`, `-` or `@` gets a `'` in front, so that a spreadsheet does not run it as a formula. The import takes it off again. Numbers, amounts such as `-80C` and signs alone such as `+` or `+/-` stay as they are.

### History

The "Activity" tab of a project shows who created, changed or deleted a record, and when. "View Changes" shows the old and the new values.

## Troubleshooting

| Problem | What to check |
|---|---|
| The import stops | The message names the row. Is the file UTF-8 and separated by tabs? Do the parent records exist? |
| An attribute cannot be edited | The attributes of the record ID are fixed: create a new record and delete the old one |
| A filter finds nothing | Is another filter still active? "Greater than" does not find numbers that are kept as text, see [Numbers](#numbers) |
| "Couldn't load the records" | The server did not answer. "Try again" asks once more |

If this does not help, contact your system administrator.
