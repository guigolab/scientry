# SCIENTRY – Scientific Entry System 🧬📊

**SCIENTRY** is a flexible, spreadsheet-inspired data management system designed to help researchers manage experimental data with structure, traceability, and collaboration in mind. Whether you're migrating from traditional spreadsheets or setting up a new project from scratch, SCIENTRY provides a user-friendly and robust environment to manage complex scientific datasets, protocols, and visualizations.

---

## 🚀 Features

- **Project-Based Organization**  
  Create project containers that hold one or more *models* (like spreadsheets).

- **Flexible Data Models**  
  Each model:
  - Defines its own **attributes** (column-like fields) with types:  
    `text`, `number`, `select`, or `date`.
  - Contains **records** (rows) with validation rules tied to attribute types.
  - Supports **foreign key–like links** between models.
  - Stores related **protocol files** (e.g., SOPs, PDFs, DOCs) and **image files**.

- **Spreadsheet-Like Usability**  
  - Inline table editing of records  
  - Validation at entry based on attribute types

- **Powerful Role-Based Access Control**  
  - `Admin`: Full permissions  
  - `Project Manager`: Full access within assigned projects  
  - `Data Manager`: Create/update data for assigned models  
  - `Researcher`: Read-only access

- **Visual Reporting and Export**  
  - Download charts and reports per model  
  - Visualize distributions and summaries directly in the app

---

## 🔍 Use Cases

- Replace error-prone spreadsheets with structured and validated data entry
- Manage lab protocols and experimental files per dataset
- Coordinate multi-user collaboration with defined roles
- Maintain links between datasets via model references
- Generate quick visual insights and downloadable reports

---

## 🧑‍🔬 Who Is It For?

- Research labs and institutions
- Bioinformatics and life science teams
- Environmental monitoring projects
- Any group needing structured scientific data management

---



## 📦 Installation

With Docker installed, clone this repository, write the [`.env` file](https://guigolab.github.io/scientry/deployment#settings-env) and run:

```bash
docker compose -f docker-compose-DEV.yml up -d --build
```

The website is then at `http://localhost:3000`. The [deployment guide](https://guigolab.github.io/scientry/deployment) explains the settings and production.

---


## 🛠 Tech Stack

- Backend: Python (Flask)
- Frontend: Next.js (React)
- Database: MongoDB

## 📄 Docs

Extensive documentation can be found [here](https://guigolab.github.io/scientry/)

---

## 🤝 Contributing

Contributions, feature suggestions, and feedback are welcome!  
Please open an issue or submit a pull request.

---

## 📬 Contact

Developer: [Emilio Righi]  
Email: [emilio.righi@crg.eu]  
Lab: Roderic Guigó Lab – CRG Barcelona

---

