# User Flow Diagram

## Navigation Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                         LOGIN PAGE                              │
│                      (/login)                                   │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    USER DASHBOARD                               │
│                    (/ or /dashboard)                            │
│                                                                 │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐         │
│  │   Projects   │  │ Audit Logs   │  │    Users     │         │
│  │   (List)     │  │  (Widget)    │  │  (Widget)    │         │
│  │              │  │  (Admin)     │  │ (Admin/PM)   │         │
│  │ [Card 1] ───┼──┼──────────────┼──┼──────────────┘         │
│  │ [Card 2]     │  │              │  │                        │
│  │ [Card 3]     │  │              │  │                        │
│  │              │  │              │  │                        │
│  │ [+ New]      │  └──────────────┘  └────────────────────┘   │
│  └──────────────┘                                               │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             │ Click Project
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                   PROJECT DASHBOARD                             │
│            (/projects/:projectId/dashboard)                     │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Quick Stats Cards                            │  │
│  │  [Models] [Records] [Protocols] [Images]                 │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Quick Actions                                │  │
│  │  [Edit Models] [Upload Protocols] [Upload Images]        │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │         Model Relationships Graph                         │  │
│  │                                                           │  │
│  │      [Model A] ──→ [Model B] ──→ [Model C]              │  │
│  │         │              │              │                   │  │
│  │         └──────────────┴──────────────┘                  │  │
│  │                                                           │  │
│  │  (Click node to navigate to Model Dashboard)             │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Models List (Grid/Cards)                     │  │
│  │  ┌──────┐  ┌──────┐  ┌──────┐                           │  │
│  │  │Model │  │Model │  │Model │                           │  │
│  │  │  A   │  │  B   │  │  C   │                           │  │
│  │  │Stats │  │Stats │  │Stats │                           │  │
│  │  └──┬───┘  └──┬───┘  └──┬───┘                           │  │
│  │     │         │         │                                │  │
│  │     └─────────┴─────────┘                                │  │
│  │              (Click to navigate)                          │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             │ Click Model
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    MODEL DASHBOARD                              │
│      (/projects/:projectId/models/:modelName/dashboard)         │
│                                                                 │
│  ┌──────────────────────┐  ┌─────────────────────────────────┐ │
│  │   Model Details      │  │      Data Distribution          │ │
│  │                      │  │         Charts                   │ │
│  │  • Attributes        │  │                                 │ │
│  │  • Reference Model   │  │  [Interactive Chart]            │ │
│  │  • Child Models      │  │                                 │ │
│  └──────────────────────┘  └─────────────────────────────────┘ │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │              Records Table                                │  │
│  │  ┌──────┬──────┬──────┬──────┐                          │  │
│  │  │ Col1 │ Col2 │ Col3 │ Col4 │                          │  │
│  │  ├──────┼──────┼──────┼──────┤                          │  │
│  │  │ Data │ Data │ Data │ Data │                          │  │
│  │  │ ...  │ ...  │ ...  │ ...  │                          │  │
│  │  └──────┴──────┴──────┴──────┘                          │  │
│  │  [View All Records] → Full Records Page                  │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────┐  ┌─────────────────────────────────┐ │
│  │   Uploaded Images    │  │   Uploaded Protocols            │ │
│  │                      │  │                                 │ │
│  │  [📷] [📷] [📷]      │  │  • protocol1.pdf               │ │
│  │  [📷] [📷] [📷]      │  │  • protocol2.docx              │ │
│  │                      │  │  • protocol3.pdf               │ │
│  │  [+ Upload]          │  │                                 │ │
│  │  [View All] →        │  │  [+ Upload]                    │ │
│  │    Images Page       │  │  [View All] →                  │ │
│  │                      │  │    Protocols Page               │ │
│  └──────────────────────┘  └─────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

## Route Hierarchy

```
/
├── /login (auth)
├── /dashboard (or /) → UserDashboard
│   ├── Projects List
│   ├── Audit Logs Widget (Admin)
│   └── Users Widget (Admin/PM)
│
├── /projects/:projectId/dashboard → ProjectDashboard
│   ├── Model Relationships
│   ├── Quick Actions
│   └── Models List
│
└── /projects/:projectId/models/:modelName/dashboard → ModelDashboard
    ├── Model Details
    ├── Records Table
    ├── Images Grid
    └── Protocols List
    │
    ├── /records → Full Records Page
    ├── /images → Full Images Page
    └── /protocols → Full Protocols Page
```

## Component Hierarchy

```
UserDashboard.vue
├── ProjectsGrid.vue
│   └── ProjectCard.vue
├── AuditLogsWidget.vue (conditional)
└── UsersWidget.vue (conditional)

ProjectDashboard.vue (ProjectDetails.vue enhanced)
├── StatCard.vue (x4)
├── QuickActions.vue
├── ModelRelationshipGraph.vue
└── ModelsGrid.vue
    └── ModelCard.vue

ModelDashboard.vue (ModelDetails.vue enhanced)
├── ModelDetailsSection.vue
│   ├── AttributesList.vue
│   ├── ReferenceModelCard.vue
│   └── ChildModelsCard.vue
├── DataDistributionChart.vue
├── RecordsTable.vue (embedded)
├── ImagesGrid.vue
└── ProtocolsList.vue
```

## User Roles & Permissions

### Admin
- ✅ View all projects
- ✅ View audit logs
- ✅ Manage users
- ✅ Create projects
- ✅ Edit all projects/models

### Project Manager
- ✅ View assigned projects
- ✅ View users (limited)
- ❌ View audit logs
- ✅ Create projects
- ✅ Edit assigned projects/models

### Data Manager
- ✅ View assigned projects
- ❌ View users
- ❌ View audit logs
- ❌ Create projects
- ✅ Edit records in assigned models

### Researcher
- ✅ View assigned projects
- ❌ View users
- ❌ View audit logs
- ❌ Create projects
- ❌ Edit (read-only)

## Key Navigation Points

1. **Login** → Always redirects to User Dashboard
2. **User Dashboard** → Central hub, shows projects list
3. **Project Dashboard** → Project overview, model relationships
4. **Model Dashboard** → Model details, records, files
5. **Full Pages** → Detailed views (Records, Images, Protocols)

## Breadcrumb Navigation

```
Dashboard > Projects > [Project Name] > [Model Name]
```

Or:

```
Home > [Project Name] > [Model Name]
```

