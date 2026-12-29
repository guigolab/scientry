# User Flow Refactor Plan

## Overview
This document outlines the refactoring plan to create a clear, hierarchical user flow: Login → User Dashboard → Project Dashboard → Model Dashboard.

## Current State Analysis

### Current Flow
1. **Login** → Redirects to `home` → Redirects to `projects` (Projects.vue)
2. **Projects Page** → Lists all projects → Click project → ProjectDetails.vue (empty component in router)
3. **Project Details** → Shows model relationships → Click model → ModelDetails.vue
4. **Model Details** → Shows attributes, charts → Separate routes for records/protocols/images

### Current Router Structure
- `/` → `home` → redirects to `projects`
- `/projects` → Projects.vue (list view)
- `/projects/:projectId` → ProjectLayout → ProjectDetails.vue (currently empty in router, but exists)
- `/projects/:projectId/:modelName` → ModelDetails.vue
- `/projects/:projectId/:modelName/records` → Records.vue
- `/projects/:projectId/:modelName/protocols` → Links.vue
- `/projects/:projectId/:modelName/images` → Links.vue

## Proposed New Flow

### 1. Login → User Dashboard
**Route:** `/dashboard` (or `/` after login)
**Component:** `UserDashboard.vue` (new)

**Features:**
- **Projects Section**
  - List of projects (role-based filtering)
  - Card/table view with project stats
  - "Create New Project" button (visible to admin/project_manager)
  - Click project card → Navigate to Project Dashboard

- **Audit Trail Logs** (if admin)
  - Recent activity feed
  - Link to full audit logs page
  - Quick filter by user/action type

- **Users Management** (if admin/project_manager)
  - List of users with their roles
  - Recent actions per user
  - Link to full users management page

- **Quick Stats**
  - Total projects count
  - Total models count
  - Recent activity summary

### 2. Project Dashboard
**Route:** `/projects/:projectId/dashboard`
**Component:** Enhanced `ProjectDetails.vue` (already exists, needs enhancement)

**Features:**
- **Model Relationships Graph** (already exists)
  - Visual representation of model relationships
  - Click on model node → Navigate to Model Dashboard

- **Quick Actions Section**
  - "Edit Models" button → Opens model editor
  - "Upload Protocols" button → Opens upload dialog
  - "Upload Images" button → Opens upload dialog
  - "View All Records" button → Shows aggregated records view

- **Project Statistics** (already exists)
  - Total models
  - Total records
  - Total protocols
  - Total images

- **Models List**
  - Grid/card view of all models
  - Each card shows:
    - Model name
    - Record count
    - Protocol count
    - Image count
    - Quick link to Model Dashboard

### 3. Model Dashboard
**Route:** `/projects/:projectId/models/:modelName/dashboard`
**Component:** Enhanced `ModelDetails.vue` (already exists, needs enhancement)

**Features:**
- **Model Details Section** (already exists)
  - Attributes list
  - Reference model info
  - Child models list
  - Data distribution charts

- **Records Table** (integrated)
  - Embedded DataTable showing records
  - Pagination, filtering, sorting
  - Quick edit actions
  - Link to full Records page for advanced editing

- **Uploaded Images Section**
  - Grid view of images
  - Thumbnail previews
  - Upload new images button
  - Link to full Images page

- **Uploaded Protocols Section**
  - List view of protocol files
  - File type icons
  - Download/view actions
  - Upload new protocols button
  - Link to full Protocols page

## Implementation Plan

### Phase 1: Create User Dashboard

#### 1.1 Create UserDashboard.vue
**Location:** `client/src/pages/UserDashboard.vue`

**Sections:**
- Projects grid/list
- Audit logs widget (if admin)
- Users widget (if admin/project_manager)
- Quick stats cards

#### 1.2 Update Router
**File:** `client/src/router/index.ts`

**Changes:**
```typescript
{
  path: '',
  name: 'home',
  // Change from redirect to component
  component: () => import('../pages/UserDashboard.vue')
}
```

#### 1.3 Update Login Redirect
**File:** `client/src/pages/Login.vue`

**Change:**
```typescript
await router.push({ name: 'home' }) // Already correct, but ensure it goes to dashboard
```

### Phase 2: Enhance Project Dashboard

#### 2.1 Update ProjectDetails.vue
**File:** `client/src/pages/ProjectDetails.vue`

**Enhancements:**
- Add "Quick Actions" section with buttons
- Add "Models List" section (grid/cards)
- Make model relationship graph nodes clickable
- Add navigation to model dashboard from model cards

#### 2.2 Update Router
**File:** `client/src/router/index.ts`

**Changes:**
```typescript
{
  path: '/projects/:projectId',
  // Add /dashboard route
  children: [
    {
      path: '',
      name: 'project-dashboard',
      component: () => import('../pages/ProjectDetails.vue')
    },
    // ... existing routes
  ]
}
```

#### 2.3 Update Navigation
- Update Projects.vue to navigate to `project-dashboard` instead of `project`
- Update breadcrumbs in AppLayout.vue

### Phase 3: Enhance Model Dashboard

#### 3.1 Update ModelDetails.vue
**File:** `client/src/pages/ModelDetails.vue`

**Enhancements:**
- Add "Records Table" section (embedded DataTable)
- Add "Uploaded Images" section (grid with thumbnails)
- Add "Uploaded Protocols" section (list with file info)
- Add quick action buttons for uploads
- Keep existing model details and charts

#### 3.2 Update Router
**File:** `client/src/router/index.ts` or `client/src/router/project.ts`

**Changes:**
```typescript
{
  path: ':modelName',
  children: [
    {
      path: '',
      name: 'model-dashboard',
      component: () => import('../pages/ModelDetails.vue')
    },
    // Keep existing routes for records, protocols, images
  ]
}
```

#### 3.3 Create/Update Components
- Create `RecordsTable.vue` component (reusable, can be embedded)
- Create `ImagesGrid.vue` component (reusable)
- Create `ProtocolsList.vue` component (reusable)

### Phase 4: Update Navigation & Breadcrumbs

#### 4.1 Update AppLayout.vue
**File:** `client/src/layouts/AppLayout.vue`

**Changes:**
- Update navigation options to include "Dashboard"
- Update breadcrumbs logic for new routes
- Update page header configurations

#### 4.2 Update Sidebar Navigation
- Add "Dashboard" as first item
- Keep "Projects" as secondary navigation
- Update active route detection

## Route Structure Summary

### New Route Structure
```
/ (or /dashboard)
  → UserDashboard.vue
    - Projects list
    - Audit logs (admin)
    - Users (admin/pm)
    - Quick stats

/projects/:projectId/dashboard
  → ProjectDetails.vue (enhanced)
    - Model relationships
    - Quick actions
    - Models list
    - Project stats

/projects/:projectId/models/:modelName/dashboard
  → ModelDetails.vue (enhanced)
    - Model details
    - Records table
    - Images grid
    - Protocols list

/projects/:projectId/models/:modelName/records
  → Records.vue (full page, advanced editing)

/projects/:projectId/models/:modelName/images
  → Links.vue (full page view)

/projects/:projectId/models/:modelName/protocols
  → Links.vue (full page view)
```

## Component Dependencies

### New Components Needed
1. **UserDashboard.vue** - Main dashboard page
2. **ProjectsGrid.vue** - Reusable projects grid/card component
3. **AuditLogsWidget.vue** - Compact audit logs widget
4. **UsersWidget.vue** - Compact users list widget
5. **QuickActions.vue** - Quick action buttons component
6. **ModelsGrid.vue** - Models grid/card component
7. **RecordsTable.vue** - Embedded records table
8. **ImagesGrid.vue** - Images grid with thumbnails
9. **ProtocolsList.vue** - Protocols list component

### Existing Components to Reuse
- `ModelRelationshipGraph.vue` - Already exists
- `StatCard.vue` - Already exists
- `DataTableCard.vue` - Already exists
- `PageToolbar.vue` - Already exists

## Data Fetching Strategy

### User Dashboard
- Fetch projects list (role-filtered)
- Fetch recent audit logs (if admin)
- Fetch users list (if admin/pm)
- Fetch aggregate stats

### Project Dashboard
- Fetch project schema (already exists)
- Fetch project stats (already exists)
- Fetch model stats for each model
- Fetch link stats (protocols/images)

### Model Dashboard
- Fetch model details (already exists)
- Fetch records (paginated)
- Fetch images (with thumbnails)
- Fetch protocols (with metadata)

## UI/UX Considerations

### Dashboard Layout
- Use card-based layout for better visual hierarchy
- Implement responsive grid system
- Add loading states for async data
- Add empty states for no data scenarios

### Navigation
- Clear breadcrumb navigation
- Back buttons where appropriate
- Consistent action button placement
- Visual indicators for current location

### Performance
- Lazy load heavy components (charts, images)
- Implement pagination for large datasets
- Use virtual scrolling for long lists
- Cache frequently accessed data

## Migration Strategy

### Step 1: Create User Dashboard (Non-breaking)
- Create new route alongside existing routes
- Update login redirect to new dashboard
- Keep old routes working for backward compatibility

### Step 2: Enhance Project Dashboard (Non-breaking)
- Enhance existing ProjectDetails.vue
- Add new features incrementally
- Keep existing functionality intact

### Step 3: Enhance Model Dashboard (Non-breaking)
- Enhance existing ModelDetails.vue
- Add new sections incrementally
- Keep existing routes working

### Step 4: Update Navigation (Breaking, but controlled)
- Update all navigation links
- Update breadcrumbs
- Test all navigation paths

### Step 5: Cleanup (Optional)
- Remove unused routes if any
- Consolidate duplicate components
- Update documentation

## Testing Checklist

- [ ] Login redirects to User Dashboard
- [ ] User Dashboard shows correct projects (role-based)
- [ ] User Dashboard shows audit logs (admin only)
- [ ] User Dashboard shows users (admin/pm only)
- [ ] Click project navigates to Project Dashboard
- [ ] Project Dashboard shows model relationships
- [ ] Project Dashboard quick actions work
- [ ] Click model navigates to Model Dashboard
- [ ] Model Dashboard shows records table
- [ ] Model Dashboard shows images grid
- [ ] Model Dashboard shows protocols list
- [ ] All existing routes still work
- [ ] Breadcrumbs are correct
- [ ] Navigation is consistent
- [ ] Mobile responsive
- [ ] Loading states work
- [ ] Error states handled

## Notes

- Keep existing functionality intact during refactor
- Use incremental enhancement approach
- Test each phase before moving to next
- Consider user feedback during development
- Document any breaking changes

