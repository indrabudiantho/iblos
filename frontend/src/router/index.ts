import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import { useAuthStore } from '../stores/auth.store';
import LoginView from '../views/backoffice/LoginView.vue';
import RbacManagementView from '../views/backoffice/RbacManagementView.vue';
import UserManagementView from '../views/backoffice/UserManagementView.vue';
import PermissionManagementView from '../views/backoffice/PermissionManagementView.vue';
import MenuManagementView from '../views/backoffice/MenuManagementView.vue';
import OrganizationManagementView from '../views/backoffice/OrganizationManagementView.vue';
import ApprovalInboxView from '../views/backoffice/ApprovalInboxView.vue';
import P3miAgencyManagementView from '../views/backoffice/P3miAgencyManagementView.vue';
import ProductManagementView from '../views/backoffice/ProductManagementView.vue';
import InstallmentSimulatorView from '../views/backoffice/InstallmentSimulatorView.vue';
import KurPmiApplicationManagementView from '../views/backoffice/KurPmiApplicationManagementView.vue';
import MigrantDocumentManagementView from '../views/backoffice/MigrantDocumentManagementView.vue';
import PlacementCostManagementView from '../views/backoffice/PlacementCostManagementView.vue';
import ApplicantHomeView from '../views/applicant/ApplicantHomeView.vue';

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean;
    requiredPermission?: string;
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    redirect: '/backoffice/rbac',
  },
  {
    path: '/login',
    name: 'login',
    component: LoginView,
    meta: { requiresAuth: false },
  },
  {
    path: '/backoffice/rbac',
    name: 'backoffice-rbac',
    component: RbacManagementView,
    meta: { requiresAuth: true, requiredPermission: 'rbac_role:read' },
  },
  {
    path: '/backoffice/users',
    name: 'backoffice-users',
    component: UserManagementView,
    meta: { requiresAuth: true, requiredPermission: 'rbac_user_role:read' },
  },
  {
    path: '/backoffice/permissions',
    name: 'backoffice-permissions',
    component: PermissionManagementView,
    meta: { requiresAuth: true, requiredPermission: 'rbac_role:read' },
  },
  {
    path: '/backoffice/menus',
    name: 'backoffice-menus',
    component: MenuManagementView,
    meta: { requiresAuth: true, requiredPermission: 'menu:read' },
  },
  {
    path: '/backoffice/organizations',
    name: 'backoffice-organizations',
    component: OrganizationManagementView,
    meta: { requiresAuth: true, requiredPermission: 'rbac_role:read' },
  },
  {
    path: '/backoffice/approvals',
    name: 'backoffice-approvals',
    component: ApprovalInboxView,
    meta: { requiresAuth: true, requiredPermission: 'rbac_approval:read' },
  },
  {
    path: '/backoffice/products',
    name: 'backoffice-products',
    component: ProductManagementView,
    meta: { requiresAuth: true, requiredPermission: 'product:read' },
  },
  {
    path: '/backoffice/simulator',
    name: 'backoffice-simulator',
    component: InstallmentSimulatorView,
    meta: { requiresAuth: true, requiredPermission: 'product:read' },
  },
  {
    path: '/backoffice/p3mi-agencies',
    name: 'backoffice-p3mi-agencies',
    component: P3miAgencyManagementView,
    meta: { requiresAuth: true, requiredPermission: 'batch_application:read' },
  },
  {
    path: '/backoffice/kur-pmi/applications',
    name: 'backoffice-kur-pmi-applications',
    component: KurPmiApplicationManagementView,
    meta: { requiresAuth: true, requiredPermission: 'batch_application:read' },
  },
  {
    path: '/backoffice/kur-pmi/documents',
    name: 'backoffice-kur-pmi-documents',
    component: MigrantDocumentManagementView,
    meta: { requiresAuth: true, requiredPermission: 'batch_application:read' },
  },
  {
    path: '/backoffice/kur-pmi/cost-items',
    name: 'backoffice-kur-pmi-cost-items',
    component: PlacementCostManagementView,
    meta: { requiresAuth: true, requiredPermission: 'batch_application:read' },
  },
  {
    path: '/applicant',
    name: 'applicant-home',
    component: ApplicantHomeView,
    meta: { requiresAuth: true },
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();

  if (auth.token && !auth.profile) {
    await auth.fetchMe();
  }

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }

  if (to.meta.requiredPermission && !auth.hasPermission(to.meta.requiredPermission)) {
    return { name: 'applicant-home' };
  }

  return true;
});

export default router;
