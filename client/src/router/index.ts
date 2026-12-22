import { createRouter, createWebHistory, RouteRecordRaw } from 'vue-router'
import { isAuthenticated, isAdmin, hasProjectAccess, hasEditAccess } from './nav-guards'

const routes: Array<RouteRecordRaw> = [
  {
    path: '/:catchAll(.*)',
    redirect: { name: 'home' },
  },
  {
    name: 'login',
    path: '/login',
    props: {
      title: 'Login'
    },
    component: () => import('../pages/Login.vue')
  },
  {
    name: 'unauthorized',
    path: '/unauthorized',
    props: {
      title: 'You are unauthorized'
    },
    component: () => import('../pages/Unauthorized.vue')
  },
  {
    path: '/',
    component: () => import('../layouts/AppLayout.vue'),
    beforeEnter: [isAuthenticated],
    children: [
      {
        path: '',
        name: 'home',
        component: () => import('../pages/Home.vue')
      },
      {
        path: '/projects',
        name: 'projects',
        component: () => import('../pages/Projects.vue')
      },
      {
        path: '/project-form',
        beforeEnter: [hasEditAccess],
        name: 'project-form',
        component: () => import('../pages/ProjectForm.vue')
      },
      {  
        path: '/projects/:projectId',
        props: true,
        beforeEnter: [hasProjectAccess],
        name: 'project',
        component: () => import('../pages/Project.vue'),
      },
      {
        path: '/projects/:projectId/:modelName',
        beforeEnter: [hasProjectAccess],
        name: 'model',
        props: true,
        component: () => import('../layouts/ModelLayout.vue'),
        children: [
          {
            path: '',
            name: 'details',
            props: true,
            component: () => import('../pages/Model.vue'),
          },
          {
            path: 'records',
            name: 'records',
            props: true,
            component: () => import('../pages/Records.vue')
          },
          {
            path: 'records/edit',
            name: 'records-edit',
            props: true,
            component: () => import('../pages/RecordsLiveEdit.vue')
          },
          {
            path: 'protocols',
            name: 'protocols',
            props: route => ({
              ...route.params,
              type: 'protocols'
            }), 
            component: () => import('../pages/Links.vue')
          },
          {
            path: 'images',
            name: 'images',
            props: route => ({
              ...route.params,
              type: 'images'
            }), 
            component: () => import('../pages/Links.vue')
          },
          {
            path: 'upload/:type',
            name: 'link-upload',
            props: route => ({
              ...route.params,
            }), 
            component: () => import('../pages/LinkUpload.vue')
          }
        ]
      },
      {
        name: 'users',
        path: '/users',
        beforeEnter: [hasEditAccess],
        component: () => import('../pages/Users.vue')
      },
      {
        path: '/audit-logs',
        name: 'audit-logs',
        beforeEnter: [isAdmin],
        component: () => import('../pages/AuditLogs.vue')
      },
      {
        path: '/docs',
        name: 'docs',
        component: () => import('../pages/Documentation.vue'),
      },
    ]
  }
]


const router = createRouter({
  history: createWebHistory(import.meta.env.VITE_BASE_PATH ? import.meta.env.VITE_BASE_PATH : import.meta.env.BASE_URL),
  routes
})

export default router
