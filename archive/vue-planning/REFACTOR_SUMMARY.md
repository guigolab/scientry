# User Flow Refactor - Summary & Next Steps

## Quick Overview

This refactor transforms the current flat navigation into a clear hierarchical dashboard structure:

**Current:** Login → Projects List → (empty project route) → Model Details  
**New:** Login → User Dashboard → Project Dashboard → Model Dashboard

## Key Changes

### 1. New User Dashboard (`/dashboard` or `/`)
- **Purpose:** Central hub after login
- **Shows:** Projects list, audit logs (admin), users (admin/pm), quick stats
- **Action:** Click project → Navigate to Project Dashboard

### 2. Enhanced Project Dashboard (`/projects/:projectId/dashboard`)
- **Purpose:** Project overview and management
- **Shows:** Model relationships graph, quick actions, models list, project stats
- **Action:** Click model → Navigate to Model Dashboard

### 3. Enhanced Model Dashboard (`/projects/:projectId/models/:modelName/dashboard`)
- **Purpose:** Complete model overview
- **Shows:** Model details, records table, images grid, protocols list
- **Action:** Links to full pages for detailed editing

## Implementation Priority

### Phase 1: User Dashboard (High Priority)
**Estimated Time:** 2-3 days

**Tasks:**
1. Create `UserDashboard.vue` component
2. Create `ProjectsGrid.vue` component (reusable)
3. Create `AuditLogsWidget.vue` component
4. Create `UsersWidget.vue` component
5. Update router to use UserDashboard for home route
6. Update Login.vue redirect (if needed)

**Files to Create:**
- `client/src/pages/UserDashboard.vue`
- `client/src/components/dashboard/ProjectsGrid.vue`
- `client/src/components/dashboard/AuditLogsWidget.vue`
- `client/src/components/dashboard/UsersWidget.vue`

**Files to Modify:**
- `client/src/router/index.ts` - Update home route
- `client/src/pages/Login.vue` - Verify redirect
- `client/src/layouts/AppLayout.vue` - Update navigation

### Phase 2: Project Dashboard Enhancement (Medium Priority)
**Estimated Time:** 2-3 days

**Tasks:**
1. Enhance `ProjectDetails.vue` with quick actions
2. Create `QuickActions.vue` component
3. Create `ModelsGrid.vue` component
4. Make model relationship graph nodes clickable
5. Update router to add `/dashboard` route

**Files to Create:**
- `client/src/components/project/QuickActions.vue`
- `client/src/components/project/ModelsGrid.vue`
- `client/src/components/project/ModelCard.vue`

**Files to Modify:**
- `client/src/pages/ProjectDetails.vue` - Add new sections
- `client/src/router/index.ts` - Add dashboard route
- `client/src/pages/Projects.vue` - Update navigation

### Phase 3: Model Dashboard Enhancement (Medium Priority)
**Estimated Time:** 3-4 days

**Tasks:**
1. Enhance `ModelDetails.vue` with embedded sections
2. Create `RecordsTable.vue` component (embedded version)
3. Create `ImagesGrid.vue` component
4. Create `ProtocolsList.vue` component
5. Update router structure

**Files to Create:**
- `client/src/components/model/RecordsTable.vue`
- `client/src/components/model/ImagesGrid.vue`
- `client/src/components/model/ProtocolsList.vue`

**Files to Modify:**
- `client/src/pages/ModelDetails.vue` - Add new sections
- `client/src/router/project.ts` - Update routes

### Phase 4: Navigation & Polish (Low Priority)
**Estimated Time:** 1-2 days

**Tasks:**
1. Update breadcrumbs throughout app
2. Update sidebar navigation
3. Add loading states
4. Add empty states
5. Test all navigation paths
6. Update documentation

**Files to Modify:**
- `client/src/layouts/AppLayout.vue` - Navigation updates
- All page components - Breadcrumb updates

## Recommended Starting Point

### Option A: Start with User Dashboard (Recommended)
**Pros:**
- Immediate visual impact
- Users see improvement right away
- Can be done independently
- Non-breaking change

**Cons:**
- Requires creating new components

### Option B: Start with Model Dashboard
**Pros:**
- Enhances existing functionality
- Can reuse existing components
- Less new code needed

**Cons:**
- Less visible to users initially
- More complex integration

## Code Patterns to Follow

### Component Structure
```vue
<template>
  <div class="dashboard-page">
    <PageHeader :title="..." :icon="..." />
    
    <!-- Stats Section -->
    <div class="stats-section">
      <StatCard v-for="stat in stats" :key="stat.id" ... />
    </div>
    
    <!-- Main Content -->
    <div class="content-section">
      <!-- Content here -->
    </div>
  </div>
</template>
```

### Route Definition
```typescript
{
  path: '/dashboard',
  name: 'dashboard',
  component: () => import('../pages/UserDashboard.vue'),
  beforeEnter: [isAuthenticated]
}
```

### Navigation Pattern
```typescript
// In component
const router = useRouter()
function navigateToProject(projectId: string) {
  router.push({ 
    name: 'project-dashboard', 
    params: { projectId } 
  })
}
```

## Testing Strategy

### Unit Tests
- Test component rendering
- Test data fetching
- Test navigation functions

### Integration Tests
- Test full user flow: Login → Dashboard → Project → Model
- Test role-based visibility
- Test navigation between pages

### Manual Testing Checklist
- [ ] Login redirects correctly
- [ ] Dashboard shows correct data
- [ ] Navigation works between all pages
- [ ] Role-based features show/hide correctly
- [ ] Mobile responsive
- [ ] Loading states work
- [ ] Error handling works

## Questions to Consider

1. **Should we keep the old routes?**
   - Recommendation: Yes, for backward compatibility
   - Can deprecate later

2. **What about existing bookmarks?**
   - Recommendation: Add redirects from old routes to new ones
   - Or keep both routes working

3. **How to handle deep links?**
   - Recommendation: Support both old and new URL patterns
   - Add redirects where needed

4. **Performance considerations?**
   - Lazy load heavy components
   - Implement pagination
   - Use virtual scrolling for long lists

## Resources Needed

### API Endpoints
- ✅ Projects list (already exists)
- ✅ Project stats (already exists)
- ✅ Model stats (already exists)
- ✅ Audit logs (already exists)
- ✅ Users list (already exists)
- ⚠️ May need: Recent audit logs endpoint (for widget)
- ⚠️ May need: User actions endpoint (for widget)

### Store Updates
- May need to add dashboard-specific state
- Consider caching dashboard data
- Update existing stores if needed

## Success Criteria

✅ Users can navigate: Login → Dashboard → Project → Model  
✅ All role-based features work correctly  
✅ Performance is acceptable (< 2s load time)  
✅ Mobile experience is good  
✅ No breaking changes to existing functionality  
✅ Code is maintainable and well-documented  

## Next Immediate Steps

1. **Review this plan** with team/stakeholders
2. **Decide on starting point** (recommend User Dashboard)
3. **Set up feature branch** for refactor
4. **Create UserDashboard.vue** skeleton
5. **Implement ProjectsGrid** component
6. **Test and iterate**

## Notes

- This is a non-breaking refactor - existing routes continue to work
- Can be implemented incrementally
- Each phase can be tested independently
- Rollback is easy if needed

