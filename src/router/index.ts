import { createRouter, createWebHistory } from 'vue-router';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'landing',
      component: () => import('@/views/LandingPage.vue')
    },
    {
      path: '/editor',
      name: 'editor',
      component: () => import('@/views/EditorView.vue')
    },
    {
      path: '/me',
      name: 'me-hub',
      component: () => import('@/views/MeHub.vue')
    },
    {
      path: '/me/plugins',
      name: 'plugins',
      component: () => import('@/views/PluginsPage.vue')
    }
  ]
});

export default router;
