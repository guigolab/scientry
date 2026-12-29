# Graph Report - scientry  (2026-08-15)

## Corpus Check
- 275 files · ~193,419 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 2511 nodes · 4097 edges · 170 communities (149 shown, 21 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 68 edges (avg confidence: 0.64)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f0b114d0`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- cn
- index.ts
- page.tsx
- dependencies
- RecordDataTable.vue
- User Flow Refactor Plan
- Detailed UX Comparison
- ModelFormSidebar.vue
- types.ts
- Access Control
- RecordsLiveEdit.vue
- Models
- Model.vue
- useToast
- Home.vue
- page.tsx
- page.tsx
- Project.vue
- Environment Variables Explanation
- api.ts
- Links.vue
- User Flow Refactor - Summary & Next Steps
- dependencies
- models.py
- AuditLogs.vue
- DynamicFilterField.vue
- project-store.ts
- TSVImport.vue
- Users.vue
- ModelLayout.vue
- ../components/modals/TSVExportModal.vue
- ../components/modals/UserFormModal.vue
- API Endpoints
- page.tsx
- user-form-modal.tsx
- devDependencies
- ModelRelationshipGraph.vue
- ../components/modals/TSVImportModal.vue
- Records.vue
- Key Features
- ReferenceSelect.vue
- API Reference
- ../components/modals/ChartCreationModal.vue
- ../components/modals/RecordDetailsModal.vue
- global-store.ts
- RecordFormSidebar.vue
- AppLayout.vue
- ProjectForm.vue
- compilerOptions
- toastMessages.ts
- components.json
- data.py
- LinkDetailsCard.vue
- RecordForm.vue
- compilerOptions
- create_audit_log
- Laboratory Information Management System (LIMS) Documentation
- RecordHeaderCell.vue
- AuthService
- Getting Started
- card.tsx
- ResearchProject
- records_controller.py
- Components
- ResearchProjectService
- ModelSankeyDiagram.vue
- ../components/modals/ModelDeleteModal.vue
- ../components/modals/ProjectFormModal.vue
- LinkUpload.vue
- Projects.vue
- package.json
- upload_service.py
- model_controller.py
- RecordInputCell.vue
- ../components/modals/LinkFormModal.vue
- Resource
- NotFound
- users_controller.py
- http.js
- projects_controller.py
- README.md
- RecordDetails.vue
- useGlobalStore
- auth-context.tsx
- User Flow Diagram
- ModelTreeView.vue
- Project Creation and Versioning
- Records
- Filter Options
- layout.tsx
- Viewing Links
- Available Chart Types
- mock-data.ts
- errors.py
- SCIENTRY – Scientific Entry System 🧬📊
- audit_service.py
- stats_controller.py
- Upload Best Practices
- Record Management
- package.json
- devDependencies
- filter.py
- scripts
- schema.py
- routes.py
- ProjectModelLinksAPI
- handleSubmit
- LinkService
- Links
- Images
- Importing Records from TSV
- middleware.ts
- package.json
- HorizontalBarChart.vue
- Counter.vue
- applyFiltersToBackend
- validateSchema.ts
- Developer Guide
- index.md
- Common Issues
- Common Issues
- Understanding Records
- audit-diff.tsx
- model-sankey-diagram.tsx
- files.py
- file_controller.py
- stats_service.py
- Link Types
- Best Practices
- eslint.config.mjs
- loadRecordsLazy
- Unauthorized.vue
- Best Practices
- File Organization
- README.md
- configs.ts
- .uploadTSV
- BaseConfig
- vue-files-preview
- select-template.sh
- IdFormatPreviewCard.vue
- deleteModel
- deleteItem
- validateUsername
- loadRefOptions
- getUsers
- next.config.ts
- next-env.d.ts
- postcss.config.mjs
- mongo-init.sh

## God Nodes (most connected - your core abstractions)
1. `cn()` - 114 edges
2. `../components/modals/TSVImportModal.vue` - 37 edges
3. `../components/modals/UserFormModal.vue` - 34 edges
4. `../components/modals/TSVExportModal.vue` - 33 edges
5. `useToast()` - 31 edges
6. `../components/modals/LinkFormModal.vue` - 29 edges
7. `../components/modals/ChartCreationModal.vue` - 28 edges
8. `AuthService` - 27 edges
9. `../components/modals/ProjectFormModal.vue` - 26 edges
10. `Button()` - 26 edges

## Surprising Connections (you probably didn't know these)
- `delete_user()` --calls--> `NotFound`  [INFERRED]
  server/rest/user/users_service.py → server/errors.py
- `archiveProject()` --calls--> `catchError()`  [EXTRACTED]
  client/src/components/modals/ArchiveProjectModal.vue → client/src/composables/toastMessages.ts
- `handleShow()` --calls--> `catchError()`  [EXTRACTED]
  client/src/pages/Links.vue → client/src/composables/toastMessages.ts
- `getToast()` --calls--> `useToast()`  [EXTRACTED]
  client/src/stores/global-store.ts → client/src/services/primevue/toast.ts
- `getToast()` --calls--> `useToast()`  [EXTRACTED]
  client/src/stores/record-store.ts → client/src/services/primevue/toast.ts

## Import Cycles
- 3-file cycle: `client/src/http.js -> client/src/stores/global-store.ts -> client/src/services/clients/StatsService.js -> client/src/http.js`
- 3-file cycle: `client/src/http.js -> client/src/stores/global-store.ts -> client/src/services/clients/AuthService.js -> client/src/http.js`
- 5-file cycle: `client/src/http.js -> client/src/router/index.ts -> client/src/router/nav-guards.ts -> client/src/stores/global-store.ts -> client/src/services/clients/AuthService.js -> client/src/http.js`
- 5-file cycle: `client/src/http.js -> client/src/router/index.ts -> client/src/router/nav-guards.ts -> client/src/stores/global-store.ts -> client/src/services/clients/StatsService.js -> client/src/http.js`

## Communities (170 total, 21 thin omitted)

### Community 0 - "cn"
Cohesion: 0.07
Nodes (53): adminItems, navItems, Avatar(), AvatarFallback(), AvatarImage(), DropdownMenu(), DropdownMenuCheckboxItem(), DropdownMenuContent() (+45 more)

### Community 1 - "index.ts"
Cohesion: 0.06
Nodes (35): getIconClass(), props, clearValue(), debouncedEmit, emits, errorMessage, getIconClass(), handleInput() (+27 more)

### Community 2 - "page.tsx"
Cohesion: 0.11
Nodes (31): FilterState, CreateProjectDialog(), DebounceInputProps, initAttribute, initModel, ProjectSelectProps, Button(), buttonVariants (+23 more)

### Community 3 - "dependencies"
Cohesion: 0.04
Nodes (53): dependencies, autoprefixer, class-variance-authority, clsx, cmdk, d3, d3-sankey, date-fns (+45 more)

### Community 4 - "RecordDataTable.vue"
Cohesion: 0.04
Nodes (45): activeFilterChips, activeFilters, activeFiltersCount, availableFields, canDelete, dateFilterRange, deleteEnabled, editableColumns (+37 more)

### Community 5 - "User Flow Refactor Plan"
Cohesion: 0.04
Nodes (46): 1.1 Create UserDashboard.vue, 1.2 Update Router, 1.3 Update Login Redirect, 1. Login → User Dashboard, 2.1 Update ProjectDetails.vue, 2.2 Update Router, 2.3 Update Navigation, 2. Project Dashboard (+38 more)

### Community 6 - "Detailed UX Comparison"
Cohesion: 0.04
Nodes (45): 10. Power User Efficiency, 1. First Impression (After Login), 2. Project Discovery, 3. Model Information Access, 4. Task Completion Efficiency, 5. Role-Based Experience, 6. Information Architecture, 7. Cognitive Load (+37 more)

### Community 7 - "ModelFormSidebar.vue"
Cohesion: 0.05
Nodes (34): attributeTypes, availableAttributes, duplicatedRefModelIdFields, emitCleanAttributes(), existingModelsNames, getNameError(), handleTsvSelect(), importValues() (+26 more)

### Community 8 - "types.ts"
Cohesion: 0.05
Nodes (39): props, props, props, props, props, Actions, ColorThemes, ColumnSizes (+31 more)

### Community 9 - "Access Control"
Cohesion: 0.05
Nodes (41): Access Control, Access Control, Access Control in Practice, Admin Role, Best Practices, Creating Users, Creating Users, Data Manager Role (+33 more)

### Community 10 - "RecordsLiveEdit.vue"
Cohesion: 0.06
Nodes (32): ../components/modals/RecordDeleteModal.vue, count, idToDelete, { init }, loading, modelStore, props, recordStore (+24 more)

### Community 11 - "Models"
Cohesion: 0.05
Nodes (36): Attribute Types, Basic Model Structure, Benefits of Model Referencing, Best Practices, Cloning Process, Common Issues, Common Scenarios, Controlled Edit Mode (+28 more)

### Community 12 - "Model.vue"
Cohesion: 0.07
Nodes (29): createChart(), chartTypesMap, colors, getChartOptions(), processChartData(), toDate(), useDateChart(), ChartTypes (+21 more)

### Community 13 - "useToast"
Cohesion: 0.07
Nodes (27): archiveProject(), btnLabel, description, header, { init }, loading, projectStateText, projectStore (+19 more)

### Community 14 - "Home.vue"
Cohesion: 0.06
Nodes (21): auditLogs, auditStore, canCreateProject, globalStore, isAdmin, isDataManager, isLoading, isProjectManager (+13 more)

### Community 15 - "page.tsx"
Cohesion: 0.11
Nodes (26): ModelLayoutContent(), ModelLayoutProps, TODO: Implement save functionality - update model via API, TODO: Implement delete functionality, ModelDetailsPage(), RecordsPage(), MappedModel, ProjectDetailsPageContent() (+18 more)

### Community 16 - "page.tsx"
Cohesion: 0.14
Nodes (24): formatRole(), getRoleColor(), UsersPage(), AppSidebar(), DebounceInput(), QuickActions(), AlertDialogAction, AlertDialogCancel (+16 more)

### Community 17 - "Project.vue"
Cohesion: 0.06
Nodes (17): auditStore, globalStore, isArchived, mappedModels, modelStats, modelStore, projectDescription, projectName (+9 more)

### Community 18 - "Environment Variables Explanation"
Cohesion: 0.06
Nodes (30): 1. Build the Documentation, 1. Clone and Setup, 1. Server Setup, 2. Configure .env for Development, 2. Configure .env for Production, 3. Production Docker Compose Configuration, 3. Start Development Environment, 4. Development Features (+22 more)

### Community 19 - "api.ts"
Cohesion: 0.12
Nodes (28): NewProjectPageContent(), EditableRecord, RecordsEditModal(), Alert, AlertDescription, AlertTitle, alertVariants, AuditLogsResponse (+20 more)

### Community 20 - "Links.vue"
Cohesion: 0.07
Nodes (26): canManage, clearSearch(), debouncedSearch, deleteImage(), deleting, downloading, extension, gStore (+18 more)

### Community 21 - "User Flow Refactor - Summary & Next Steps"
Cohesion: 0.07
Nodes (29): 1. New User Dashboard (`/dashboard` or `/`), 2. Enhanced Project Dashboard (`/projects/:projectId/dashboard`), 3. Enhanced Model Dashboard (`/projects/:projectId/models/:modelName/dashboard`), API Endpoints, Code Patterns to Follow, Component Structure, Implementation Priority, Integration Tests (+21 more)

### Community 22 - "dependencies"
Cohesion: 0.07
Nodes (27): dependencies, @amcharts/amcharts5, @amcharts/amcharts5-geodata, axios, buffer, canvg, chart.js, chartjs-plugin-datalabels (+19 more)

### Community 23 - "models.py"
Cohesion: 0.21
Nodes (22): Enum, Actions, ChartSize, ChartType, DocumentTypes, LinkType, Model, Roles (+14 more)

### Community 24 - "AuditLogs.vue"
Cohesion: 0.08
Nodes (17): ../components/AuditDiff.vue, diff, DiffValue, props, AuditLog, AuditDiff, auditStore, columns (+9 more)

### Community 25 - "DynamicFilterField.vue"
Cohesion: 0.08
Nodes (19): componentType, emits, handleOpUpdate(), options, props, queryOperator, queryType, secondValue (+11 more)

### Community 26 - "project-store.ts"
Cohesion: 0.11
Nodes (17): { formRef, validate }, gStore, password, rules, username, initForm, useModelForm(), ModelFormMode (+9 more)

### Community 27 - "TSVImport.vue"
Cohesion: 0.09
Nodes (22): assignColumns(), behaviour, filteredOptions, { formRef, validate }, handleFileSelect(), { init }, initFields(), isLoading (+14 more)

### Community 28 - "Users.vue"
Cohesion: 0.08
Nodes (16): User, columns, ConfirmDeleteModal, gStore, idToDelete, initSearchForm, isLoading, offset (+8 more)

### Community 29 - "ModelLayout.vue"
Cohesion: 0.08
Nodes (20): editOverlay, fields, gStore, idFormat, isArchived, model, ModelDeleteModal, models (+12 more)

### Community 30 - "../components/modals/TSVExportModal.vue"
Cohesion: 0.10
Nodes (21): ../components/modals/TSVExportModal.vue, activeTabIndex, applyFilters, buildModelPath(), currentModelFieldCount, currentModelFields, downloadData(), initializeSelectedFields() (+13 more)

### Community 31 - "../components/modals/UserFormModal.vue"
Cohesion: 0.09
Nodes (22): ../components/modals/UserFormModal.vue, availableRoles, { formRef, validate }, gStore, handleError(), handleSearch(), { init }, isInputLoading (+14 more)

### Community 32 - "API Endpoints"
Cohesion: 0.08
Nodes (23): API Endpoints, API Endpoints, Audit, Auth, Choice Validation, Creating a Record with Dynamic Attributes, Data Types, Examples (+15 more)

### Community 33 - "page.tsx"
Cohesion: 0.17
Nodes (21): AuditLogsPage(), documentTypeOptions, formatDate(), getActionColor(), DashboardPage(), formatRole(), formatTimeAgo(), getActionColor() (+13 more)

### Community 34 - "user-form-modal.tsx"
Cohesion: 0.16
Nodes (16): UserFormModalProps, Dialog(), DialogContent(), DialogDescription(), DialogFooter(), DialogHeader(), DialogOverlay(), DialogTitle() (+8 more)

### Community 35 - "devDependencies"
Cohesion: 0.09
Nodes (23): devDependencies, autoprefixer, cesium, eslint, eslint-plugin-prettier, eslint-plugin-vue, @intlify/vite-plugin-vue-i18n, lint-staged (+15 more)

### Community 36 - "ModelRelationshipGraph.vue"
Cohesion: 0.11
Nodes (17): calculateLayout(), containerElement, createPath(), getBadgeX(), getBadgeY(), getNodeRadius(), handleResize(), height (+9 more)

### Community 37 - "../components/modals/TSVImportModal.vue"
Cohesion: 0.10
Nodes (22): ../components/modals/TSVImportModal.vue, assignColumns(), behaviour, filteredOptions, { formRef, validate }, handleFileSelect(), { init }, initFields() (+14 more)

### Community 38 - "Records.vue"
Cohesion: 0.09
Nodes (19): canManage, ChartCreationModal, detailsFields, detailsIDFields, fields, gStore, idFields, isArchived (+11 more)

### Community 39 - "Key Features"
Cohesion: 0.09
Nodes (22): [Access Control](/user-guide/access-control), Best Practices, Collaboration, 🔗 Data Linking, Data Organization, Data Quality, 📁 File Management, [File Management](/user-guide/file-management) (+14 more)

### Community 40 - "ReferenceSelect.vue"
Cohesion: 0.10
Nodes (14): CompleteEvent, getRecords(), handleComplete(), { init }, modelStore, noReferenceItems, props, recordStore (+6 more)

### Community 41 - "API Reference"
Cohesion: 0.10
Nodes (20): API Endpoints, API Reference, API Reference Sections, Authentication, Base URL, Data Models, [Developer Guide](/developer-guide), Files (+12 more)

### Community 42 - "../components/modals/ChartCreationModal.vue"
Cohesion: 0.11
Nodes (17): chartComponent, emits, props, ../components/modals/ChartCreationModal.vue, applyFilters, chartId, charts, chartType (+9 more)

### Community 43 - "../components/modals/RecordDetailsModal.vue"
Cohesion: 0.11
Nodes (13): emit, primaryDate, props, secondaryDate, ../components/modals/RecordDetailsModal.vue, attributes, defaultEntries, iconMap (+5 more)

### Community 44 - "global-store.ts"
Cohesion: 0.11
Nodes (16): ../components/modals/ConfirmDeleteModal.vue, emits, gStore, props, breadcrumbs, { currentPresetName }, globalStore, router (+8 more)

### Community 45 - "RecordFormSidebar.vue"
Cohesion: 0.12
Nodes (15): fieldRule(), fields, { formRef, validate }, getFieldError(), getFieldRules(), handleSubmit(), { init }, isFieldValid() (+7 more)

### Community 46 - "AppLayout.vue"
Cohesion: 0.10
Nodes (16): Breakpoints, useBreakpoints(), breadcrumbs, globalStore, hasHeaderActions, isAdmin, isProjectManager, navigationOptions (+8 more)

### Community 47 - "ProjectForm.vue"
Cohesion: 0.12
Nodes (15): confirm, handleName(), handleVersion(), { init }, isLoading, mergedId, models, modelStore (+7 more)

### Community 48 - "compilerOptions"
Cohesion: 0.10
Nodes (19): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+11 more)

### Community 49 - "toastMessages.ts"
Cohesion: 0.22
Nodes (15): handleSubmit(), catchError(), getToast(), showError(), showInfo(), showSuccess(), showToastMessage(), showWarning() (+7 more)

### Community 50 - "components.json"
Cohesion: 0.11
Nodes (18): aliases, components, hooks, lib, ui, utils, iconLibrary, registries (+10 more)

### Community 51 - "data.py"
Cohesion: 0.14
Nodes (14): add_range_filter(), create_query(), create_tsv(), create_tsv_new(), dump_json(), generate_jsonlines(), generate_response(), generate_tsv() (+6 more)

### Community 52 - "LinkDetailsCard.vue"
Cohesion: 0.13
Nodes (15): emits, fileName, formattedDate, gStore, isArchived, linkStore, projectStore, props (+7 more)

### Community 53 - "RecordForm.vue"
Cohesion: 0.14
Nodes (15): emit, fieldRule(), fields, { formRef, validate }, getFieldError(), getFieldRules(), handleSubmit(), { init } (+7 more)

### Community 54 - "compilerOptions"
Cohesion: 0.11
Nodes (17): compilerOptions, allowJs, esModuleInterop, jsx, lib, module, moduleResolution, noEmit (+9 more)

### Community 55 - "create_audit_log"
Cohesion: 0.20
Nodes (14): Actions, DocumentTypes, create_audit_log(), Create an audit log entry for a document operation.          Args:         user:, delete_items(), create_model(), delete_model(), delete_model_related_data() (+6 more)

### Community 56 - "Laboratory Information Management System (LIMS) Documentation"
Cohesion: 0.12
Nodes (16): Creating a New Project, Creating Custom Charts, Data Integrity and Validation, Data Management, Data Visualization, Defining Sample and Experiment Attributes, Exporting Data, Future Enhancements (+8 more)

### Community 57 - "RecordHeaderCell.vue"
Cohesion: 0.12
Nodes (12): debounceSearchFormUpdate, filterPanel, props, recordStore, sortIcons, sortStep, sortSteps, emit (+4 more)

### Community 59 - "Getting Started"
Cohesion: 0.12
Nodes (16): 1. Create Your First Project, 2. Define Your Data Models, 3. Add Your First Records, Access Control, Core Concepts, First Steps, Getting Started, Importing from TSV (+8 more)

### Community 60 - "card.tsx"
Cohesion: 0.27
Nodes (11): getCookie(), LoginPage(), ModelCardProps, ProjectCard(), Card(), CardAction(), CardContent(), CardDescription() (+3 more)

### Community 61 - "ResearchProject"
Cohesion: 0.18
Nodes (13): ResearchProject, archive_project(), convert_id_fields_to_required(), create_project(), get_project(), get_project_schema(), get_projects(), unarchive_project() (+5 more)

### Community 62 - "records_controller.py"
Cohesion: 0.12
Nodes (5): ItemByProjectModelApi, ItemsApi, ItemsByProjectModelApi, ModelByProjectStatsApi, RelatedItemsByProjectModelApi

### Community 63 - "Components"
Cohesion: 0.12
Nodes (15): 1. PageHeader, 2. StatCard, 3. NavigationCard, 4. TwoColumnLayout, 5. StatisticsGrid, 6. MainContent, Benefits, Components (+7 more)

### Community 65 - "ModelSankeyDiagram.vue"
Cohesion: 0.16
Nodes (14): containerRef, emit, FlowLink, FlowNode, handleResize(), height, links, ModelNode (+6 more)

### Community 66 - "../components/modals/ModelDeleteModal.vue"
Cohesion: 0.13
Nodes (15): ../components/modals/ModelDeleteModal.vue, confirmationText, hasAssociatedData, { init }, isConfirmed, loading, modelStore, projectStore (+7 more)

### Community 67 - "../components/modals/ProjectFormModal.vue"
Cohesion: 0.16
Nodes (14): ../components/modals/ProjectFormModal.vue, creating, debounceValidation(), form, handleNameChange(), handleVersionChange(), { init }, isFormValid (+6 more)

### Community 68 - "LinkUpload.vue"
Cohesion: 0.13
Nodes (12): files, { formRef, validate }, goBack(), imageSrc, { init }, linkStore, loading, modelStore (+4 more)

### Community 69 - "Projects.vue"
Cohesion: 0.13
Nodes (12): columns, globalStore, offset, ProjectFormModal, projects, projectStore, router, searchForm (+4 more)

### Community 70 - "package.json"
Cohesion: 0.13
Nodes (14): author, description, devDependencies, vitepress, keywords, license, main, name (+6 more)

### Community 71 - "upload_service.py"
Cohesion: 0.19
Nodes (11): create_tsv(), generate_tsv_dict_reader(), get_nested_value(), get_project(), process_records(), Validates that all required fields are present in the item., Validates required and ID fields against incoming mapped values., Retrieves the project by ID or raises a NotFound exception. (+3 more)

### Community 72 - "model_controller.py"
Cohesion: 0.13
Nodes (5): EditModelFieldDescriptionApi, ModelsApi, ProjectModelApi, ProjectModelsApi, RelatedModelRecordCount

### Community 73 - "RecordInputCell.vue"
Cohesion: 0.19
Nodes (9): debouncedUpdate, fieldRule(), getFieldRules(), { init }, isFieldValid(), isValidDate(), props, updateItem() (+1 more)

### Community 74 - "../components/modals/LinkFormModal.vue"
Cohesion: 0.14
Nodes (10): ../components/modals/LinkFormModal.vue, files, { formRef, validate }, { init }, isImage, linkStore, loading, modelStore (+2 more)

### Community 75 - "Resource"
Cohesion: 0.18
Nodes (6): Resource, AuditLogsAPI, DocumentAuditLogsAPI, ProjectAuditLogsAPI, LookupModelDataApi, LookupProjectDataApi

### Community 76 - "NotFound"
Cohesion: 0.30
Nodes (12): ResearchItem, NotFound, lookup_model_related_data(), lookup_project_related_data(), check_project_exists(), create_item(), delete_item(), get_item() (+4 more)

### Community 77 - "users_controller.py"
Cohesion: 0.14
Nodes (4): LoginApi, LogoutApi, UserProjectsApi, UsersApi

### Community 78 - "http.js"
Cohesion: 0.15
Nodes (6): base, download, submitInstance, uploadInstance, yaml, AuditService

### Community 79 - "projects_controller.py"
Cohesion: 0.15
Nodes (5): ArchiveResearchProjectApi, ResearchProjectApi, ResearchProjectsApi, ResearchProjectSchema, UnarchiveResearchProjectApi

### Community 80 - "README.md"
Cohesion: 0.17
Nodes (11): Awards, Browser Support, Can I hire you guys?, Contributing, Documentation, Features, Follow us, Installation (+3 more)

### Community 81 - "RecordDetails.vue"
Cohesion: 0.17
Nodes (8): attributes, defaultEntries, iconMap, props, recordEntries, recordId, recordStore, ResearchFilter

### Community 82 - "useGlobalStore"
Cohesion: 0.32
Nodes (9): app, router, routes, hasEditAccess(), hasProjectAccess(), isAdmin(), isAuthenticated(), isProjectManager() (+1 more)

### Community 83 - "auth-context.tsx"
Cohesion: 0.23
Nodes (6): AuthContext, AuthContextType, AuthProvider(), AuthState, checkUser(), User

### Community 84 - "User Flow Diagram"
Cohesion: 0.17
Nodes (11): Admin, Breadcrumb Navigation, Component Hierarchy, Data Manager, Key Navigation Points, Navigation Flow, Project Manager, Researcher (+3 more)

### Community 85 - "ModelTreeView.vue"
Cohesion: 0.20
Nodes (9): buildHierarchy(), cardsContainer, Model, props, route, svgRef, TreeNode, treeNodes (+1 more)

### Community 86 - "Project Creation and Versioning"
Cohesion: 0.18
Nodes (10): Benefits of Project Versioning, Example Workflow, Important Notes, Key Features, Overview, Project Creation and Versioning, Project Versioning System, Projects (+2 more)

### Community 87 - "Records"
Cohesion: 0.18
Nodes (10): Creating Records, Editing Records, Inline Editing, Key Features, Manual Record Creation, Overview, Records, Reference Field Handling (+2 more)

### Community 88 - "Filter Options"
Cohesion: 0.18
Nodes (11): Advanced Filtering, Date Filters, Field-Specific Search, Filter Options, Filter Presets, Filtering and Searching Records, Multiple Filters, Number Filters (+3 more)

### Community 89 - "layout.tsx"
Cohesion: 0.24
Nodes (8): _geist, _geistMono, metadata, getCookieValue(), setCookie(), SidebarStoreContext, SidebarStoreProvider(), SidebarStoreType

### Community 90 - "Viewing Links"
Cohesion: 0.20
Nodes (10): By Name, By Type, Downloading Files, File Access, File Details, File List View, File Organization, File Preview (+2 more)

### Community 91 - "Available Chart Types"
Cohesion: 0.20
Nodes (10): Available Chart Types, Bar Charts, Chart Interactions, Charts and Visualizations, Creating Charts, Doughnut Charts, Export Options, Interactive Features (+2 more)

### Community 92 - "mock-data.ts"
Cohesion: 0.20
Nodes (9): ProjectCardProps, mockModels, mockProjects, MockRecord, mockRecords, Model, ModelField, ModelReference (+1 more)

### Community 93 - "errors.py"
Cohesion: 0.31
Nodes (8): HTTPException, Forbidden, InternalServerError, RecordAlreadyExistError, SchemaValidationError, TaxonNotFoundError, Unauthorized, get_current_user()

### Community 94 - "SCIENTRY – Scientific Entry System 🧬📊"
Cohesion: 0.20
Nodes (9): 📬 Contact, 🤝 Contributing, 📄 Docs, 🚀 Features, 📦 Installation, SCIENTRY – Scientific Entry System 🧬📊, 🛠 Tech Stack (Tentative), 🔍 Use Cases (+1 more)

### Community 95 - "audit_service.py"
Cohesion: 0.31
Nodes (8): get_audit_logs(), get_document_audit_logs(), get_project_audit_logs(), get_links(), get_project_model_links(), save_link(), upload_link(), upload_links()

### Community 96 - "stats_controller.py"
Cohesion: 0.20
Nodes (4): LinkStatsApi, LookupApi, ModelStatsApi, RecordStatsApi

### Community 97 - "Upload Best Practices"
Cohesion: 0.22
Nodes (9): After Upload, Before Uploading, During Upload, File Requirements, Naming Conventions, Supported Formats, Upload Best Practices, Upload Process (+1 more)

### Community 98 - "Record Management"
Cohesion: 0.22
Nodes (9): Audit Trail, Data Export, Export Formats, Export Options, Record Actions, Record History, Record Management, Record Operations (+1 more)

### Community 99 - "package.json"
Cohesion: 0.22
Nodes (8): name, private, scripts, build, dev, lint, start, version

### Community 100 - "devDependencies"
Cohesion: 0.22
Nodes (9): devDependencies, postcss, tailwindcss, @tailwindcss/postcss, tw-animate-css, @types/node, @types/react, @types/react-dom (+1 more)

### Community 101 - "filter.py"
Cohesion: 0.42
Nodes (7): evaluate_choices(), evaluate_input(), evaluate_model_fields(), evaluate_range(), is_valid_date(), test_regex(), validate_number()

### Community 102 - "scripts"
Cohesion: 0.25
Nodes (8): scripts, build, build:ci, dev, format, lint, prelint, preview

### Community 103 - "schema.py"
Cohesion: 0.32
Nodes (4): jsonschema_validation(), Validates the provided content for both jsonschema and model-specific validation, validate_model(), validate_research_project_schema()

### Community 104 - "routes.py"
Cohesion: 0.32
Nodes (3): initialize_api(), initialize_routes(), TsvUploadApi

### Community 105 - "ProjectModelLinksAPI"
Cohesion: 0.25
Nodes (3): LinksAPI, ProjectModelLinkAPI, ProjectModelLinksAPI

### Community 106 - "handleSubmit"
Cohesion: 0.29
Nodes (6): closeModal(), handleSubmit(), resetForm(), trimValue(), confirmUseTemplate(), submitProject()

### Community 108 - "Links"
Cohesion: 0.29
Nodes (6): Deleting Links, Deletion Process, Key Features, Links, Overview, Summary

### Community 109 - "Images"
Cohesion: 0.29
Nodes (7): Image Best Practices, Image File Management, Images, Link Types in Detail, Protocol Best Practices, Protocol File Management, Protocols

### Community 110 - "Importing Records from TSV"
Cohesion: 0.29
Nodes (7): Example TSV File, File Requirements, Import Process, Import Results, Import Validation, Importing Records from TSV, TSV File Format

### Community 111 - "middleware.ts"
Cohesion: 0.33
Nodes (6): adminRoutes, config, editAccessRoutes, matchesRoute(), middleware(), publicRoutes

### Community 112 - "package.json"
Cohesion: 0.33
Nodes (5): lint-staged, ./src/**/*.{ts,js,vue}, name, private, version

### Community 113 - "HorizontalBarChart.vue"
Cohesion: 0.33
Nodes (4): props, horizontalBarOptions, props, TBarChartData

### Community 115 - "applyFiltersToBackend"
Cohesion: 0.33
Nodes (6): applyCustomFilter(), applyFiltersToBackend(), clearFilters(), closeFilterPanel(), removeFilter(), resetFilterForm()

### Community 116 - "validateSchema.ts"
Cohesion: 0.53
Nodes (5): validateFilter(), validateFilterType(), validateProjectModel(), validateSchemaForm(), ValidationError

### Community 117 - "Developer Guide"
Cohesion: 0.33
Nodes (5): API Endpoints Overview, Authentication, Complete Example, Developer Guide, Python Example

### Community 118 - "index.md"
Cohesion: 0.33
Nodes (5): 📬 Contact, Key Features, 🚀 Quick Start, 🛠 Tech Stack, Who Is It For?

### Community 119 - "Common Issues"
Cohesion: 0.33
Nodes (6): Access Issues, Common Issues, File Management Issues, Getting Help, Troubleshooting, Upload Problems

### Community 120 - "Common Issues"
Cohesion: 0.33
Nodes (6): Common Issues, Editing Issues, Filter Problems, Getting Help, Import Problems, Troubleshooting

### Community 121 - "Understanding Records"
Cohesion: 0.33
Nodes (6): Example Relationship, Parent-Child Relationships, Record Identifiers, Record Relationships, Record Structure, Understanding Records

### Community 122 - "audit-diff.tsx"
Cohesion: 0.47
Nodes (5): AuditDiff(), AuditDiffProps, compareValues(), DiffValue, formatValue()

### Community 123 - "model-sankey-diagram.tsx"
Cohesion: 0.33
Nodes (5): FlowLink, FlowNode, ModelNode, ModelSankeyDiagram(), ModelSankeyDiagramProps

### Community 124 - "files.py"
Cohesion: 0.60
Nodes (4): delete_file_entry(), read_file_map(), update_file_map(), write_file_map()

### Community 126 - "stats_service.py"
Cohesion: 0.53
Nodes (5): get_link_stats(), get_records_stats(), get_stats(), launch_pipeline(), lookup_data()

### Community 127 - "Link Types"
Cohesion: 0.40
Nodes (5): Images, Link Structure, Link Types, Protocols, Understanding Links

### Community 128 - "Best Practices"
Cohesion: 0.40
Nodes (5): Best Practices, Chart Creation, Data Entry, Filtering and Analysis, Importing Data

### Community 129 - "eslint.config.mjs"
Cohesion: 0.40
Nodes (4): compat, __dirname, eslintConfig, __filename

### Community 130 - "loadRecordsLazy"
Cohesion: 0.50
Nodes (4): isRangeLoaded(), loadRecordsLazy(), onGlobalSearch(), onSort()

### Community 132 - "Best Practices"
Cohesion: 0.50
Nodes (4): Best Practices, File Management, File Organization, Team Collaboration

### Community 133 - "File Organization"
Cohesion: 0.50
Nodes (4): File Maintenance, File Organization, Managing Links, Naming and Descriptions

### Community 134 - "README.md"
Cohesion: 0.50
Nodes (3): Deploy on Vercel, Getting Started, Learn More

## Knowledge Gaps
- **1227 isolated node(s):** `name`, `private`, `version`, `dev`, `build` (+1222 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `AuthService` connect `AuthService` to `RecordInputCell.vue`, `handleSubmit`, `.uploadTSV`, `RecordFormSidebar.vue`, `useToast`, `deleteModel`, `deleteItem`, `validateUsername`, `getUsers`, `../components/modals/UserFormModal.vue`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._
- **Why does `dependencies` connect `dependencies` to `package.json`, `vue-files-preview`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Why does `vue-files-preview` connect `vue-files-preview` to `dependencies`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **What connects `name`, `private`, `version` to the rest of the system?**
  _1243 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `cn` be split into smaller, more focused modules?**
  _Cohesion score 0.068997668997669 - nodes in this community are weakly interconnected._
- **Should `index.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05952380952380952 - nodes in this community are weakly interconnected._
- **Should `page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.10841750841750841 - nodes in this community are weakly interconnected._