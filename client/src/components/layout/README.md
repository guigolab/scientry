# Layout Components

Reusable layout components extracted from common patterns across `AppLayout`, `ProjectLayout`, and `ModelLayout`.

## Components

### 1. PageHeader

A gradient header component with title, description, badges, and action buttons.

**Props:**
- `title: string` - Main heading text
- `description?: string` - Optional description text
- `badges?: Badge[]` - Optional array of badge objects

**Slots:**
- `badges` - Custom badge content
- `actions` - Action buttons area

**Example:**
```vue
<PageHeader
  title="Project Name"
  description="Project description"
  :badges="[
    { label: 'v1.0.0', color: 'info' },
    { label: 'Archived', color: 'warning', icon: 'fa-lock' }
  ]"
>
  <template #actions>
    <VaButton color="primary">New Model</VaButton>
  </template>
</PageHeader>
```

---

### 2. StatCard

A card component for displaying statistics with an icon, value, and label.

**Props:**
- `icon: string` - Icon name (e.g., 'fa-cube')
- `value: string | number` - The stat value to display
- `label: string` - Label for the stat
- `color?: string` - Optional icon color (default: 'primary')

**Example:**
```vue
<StatCard
  icon="fa-database"
  :value="125"
  label="Total Records"
  color="success"
/>
```

---

### 3. NavigationCard

A clickable navigation card with router-link support, used for switching between views.

**Props:**
- `to: RouteLocationRaw` - Router link destination
- `icon: string` - Icon name
- `title: string` - Card title
- `description: string` - Card description/count
- `active?: boolean` - Whether the card is active

**Example:**
```vue
<NavigationCard
  :to="{ name: 'records', params: { projectId, modelName } }"
  icon="fa-database"
  title="Records"
  description="View all records"
  :active="route.name === 'records'"
/>
```

---

### 4. TwoColumnLayout

A responsive two-column grid layout that automatically switches to single column on mobile.

**Props:**
- `leftColumnWidth?: string` - Width of left column ('280' or '320', default: '320')
- `gap?: string` - Gap between columns (not yet implemented)

**Slots:**
- `left` - Content for left column
- `right` - Content for right column

**Example:**
```vue
<TwoColumnLayout left-column-width="320">
  <template #left>
    <NavigationCard v-for="item in items" :key="item.id" v-bind="item" />
  </template>
  <template #right>
    <router-view />
  </template>
</TwoColumnLayout>
```

---

### 5. StatisticsGrid

A responsive grid for displaying multiple stat cards in a row.

**Slots:**
- Default slot for stat cards

**Example:**
```vue
<StatisticsGrid>
  <StatCard icon="fa-cube" :value="10" label="Models" />
  <StatCard icon="fa-database" :value="150" label="Records" />
  <StatCard icon="fa-file-text" :value="25" label="Protocols" />
  <StatCard icon="fa-image" :value="40" label="Images" />
</StatisticsGrid>
```

---

### 6. MainContent

A wrapper component for main content areas with consistent padding and responsive behavior.

**Props:**
- `fullWidth?: boolean` - Remove max-width constraint
- `noPadding?: boolean` - Remove padding

**Slots:**
- Default slot for content

**Example:**
```vue
<MainContent>
  <PageHeader title="Dashboard" />
  <StatisticsGrid>
    <!-- Stat cards -->
  </StatisticsGrid>
</MainContent>
```

---

## Usage in Layouts

### Refactoring ProjectLayout.vue

**Before:**
```vue
<div class="page-header mb-6">
  <div class="header-content">
    <div class="title-section">
      <h1 class="va-h1 mb-2">{{ projectName }}</h1>
      <p class="va-text-secondary">{{ description }}</p>
      <div class="badges-row mt-2">
        <VaChip color="info">v1.0</VaChip>
      </div>
    </div>
    <div class="action-buttons">
      <VaButton>New Model</VaButton>
    </div>
  </div>
</div>
```

**After:**
```vue
<PageHeader
  :title="projectName"
  :description="description"
  :badges="[{ label: 'v1.0', color: 'info' }]"
>
  <template #actions>
    <VaButton>New Model</VaButton>
  </template>
</PageHeader>
```

### Refactoring ModelLayout.vue

**Before:**
```vue
<div class="model-grid">
  <div class="toggle-column">
    <router-link
      v-for="opt in options"
      :key="opt.value"
      :to="{ name: opt.value }"
      class="toggle-stat-card"
      :class="{ active: isActive(opt.value) }"
    >
      <!-- Card content -->
    </router-link>
  </div>
  <div class="content-column">
    <router-view />
  </div>
</div>
```

**After:**
```vue
<TwoColumnLayout>
  <template #left>
    <NavigationCard
      v-for="opt in options"
      :key="opt.value"
      :to="{ name: opt.value }"
      :icon="opt.icon"
      :title="opt.label"
      :description="opt.description"
      :active="isActive(opt.value)"
    />
  </template>
  <template #right>
    <router-view />
  </template>
</TwoColumnLayout>
```

---

## Import

```typescript
// Import all components
import {
  PageHeader,
  StatCard,
  NavigationCard,
  TwoColumnLayout,
  StatisticsGrid,
  MainContent
} from '@/components/layout'

// Or import individually
import PageHeader from '@/components/layout/PageHeader.vue'
```

---

## Benefits

1. **DRY Principle**: Eliminates code duplication across layouts
2. **Consistency**: Ensures uniform styling and behavior
3. **Maintainability**: Changes in one place affect all layouts
4. **Responsive**: Built-in responsive behavior
5. **Reusability**: Can be used in new layouts or pages
6. **Type Safety**: Full TypeScript support with props validation

---

## Migration Guide

To refactor existing layouts to use these components:

1. Import the necessary components
2. Replace custom header sections with `<PageHeader>`
3. Replace stat card markup with `<StatCard>` wrapped in `<StatisticsGrid>`
4. Replace navigation/toggle cards with `<NavigationCard>`
5. Replace grid layouts with `<TwoColumnLayout>`
6. Wrap main content with `<MainContent>` for consistent padding
7. Remove redundant CSS that's now handled by the components
8. Test responsiveness on different screen sizes

---

## Future Enhancements

- Add animation props to components
- Add theme variants (dark, light, colored)
- Add loading states
- Add skeleton loaders
- Add more layout variants (three-column, sidebar, etc.)

