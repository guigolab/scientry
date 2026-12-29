# Schema Reference

This page describes the data that the SCIENTRY API sends and receives. The addresses are in the [API Reference](/developer-guide/api-reference).

## OpenAPI Schemas

The data types, written in the notation of OpenAPI 3.0:

```yaml
components:
  schemas:
    Project:
      type: "object"
      properties:
        project_id:
          type: "string"
          description: "Name and version joined with _. Made by the server"
        name:
          type: "string"
        description:
          type: "string"
        version:
          type: "string"
        archived:
          type: "boolean"
        created_by:
          type: "string"

    Model:
      type: "object"
      properties:
        name:
          type: "string"
        description:
          type: "string"
        reference_model:
          type: "string"
        project_id:
          type: "string"
        inherit_reference_id:
          type: "boolean"
          description: "Put the id of the parent record in front of the record id"
        id_format:
          type: "array"
          description: "Keys of the attributes that make the record id, joined with _"
          items:
            type: "string"
        fields:
          type: "array"
          items:
            $ref: "#/components/schemas/Filter"

    Record:
      type: "object"
      properties:
        item_id:
          type: "string"
        model_name:
          type: "string"
        project_id:
          type: "string"
        reference_id:
          type: "string"
        created_by:
          type: "string"
      additionalProperties:
        oneOf:
          - type: "string"
          - type: "number"
          - type: "string"
            format: "date"
          - type: "array"
            items:
              type: "string"
      description: "Record object with dynamic attributes based on Filter schema. Additional properties can be added where the key is the Field name and the value matches the Field type."

    FileLink:
      type: "object"
      properties:
        name:
          type: "string"
        description:
          type: "string"
        type:
          type: "string"
          enum:
            - "images"
            - "protocols"
            - "analysis"
        created_by:
          type: "string"
        project_id:
          type: "string"
        model_name:
          type: "string"
        extension:
          type: "string"
        hash:
          type: "string"
          description: "For /files/{hash}/download"

    Filter:
      type: "object"
      required: ["key", "type", "required"]
      properties:
        key:
          type: "string"
        required:
          type: "boolean"
        multi:
          type: "boolean"
        regex:
          type: "string"
        choices:
          type: "array"
          items:
            type: "string"
        description:
          type: "string"
        type:
          type: "string"
          enum:
            - "text"
            - "number"
            - "date"
            - "select"
```

## Data Types

### Field Types

The following field types are supported in SCIENTRY:

- **text**: String values
- **number**: Numeric values
- **date**: Date values (ISO 8601 format)
- **select**: Choice from predefined options

### Record Dynamic Attributes

Records support dynamic attributes based on the Filter schema. Each additional property in a record must:

1. Have a key that corresponds to a Filter's `key` field
2. Have a value that matches the Filter's `type` field

## Validation Rules

### Required Fields
Fields marked as `required: true` must have values when creating or updating records.

### Multi-Value Fields
Fields with `multi: true` can accept multiple values (arrays).

### Regular Expression Validation
Fields with a `regex` pattern will validate input against that pattern.

### Choice Validation
Fields of type `select` must have values that match one of the predefined `choices`.

## Examples

### Creating a Record

Send the attributes of the model and, if the model refers to another one, the id of the parent record:

```json
{
  "reference_id": "REF_001",
  "sample_id": "SAMPLE_001",
  "collection_date": "2024-01-15",
  "temperature": 25.5,
  "location": "Lab A"
}
```

- `sample_id` belongs to a Filter with `key: "sample_id"` and `type: "text"`
- `collection_date` belongs to a Filter with `key: "collection_date"` and `type: "date"`
- `temperature` belongs to a Filter with `key: "temperature"` and `type: "number"`
- `location` belongs to a Filter with `key: "location"` and `type: "text"`

The server adds `item_id`, `project_id`, `model_name`, `created_by` and `created`. It ignores these five when you send them.
