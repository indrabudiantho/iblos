import type { PrismaClient } from '../generated/prisma/client.js';
import type { MenuTreeNodeDto } from '@iblos/shared';

export interface FlatMenuRecord {
  id: string;
  parentId: string | null;
  code: string;
  title: string;
  routePath: string | null;
  icon: string | null;
  sortOrder: number;
  requiredPermissionCodes: string[];
}

/**
 * Pure function that builds a permission-filtered sidebar menu tree.
 * Rules from docs/rbac.md:
 * - Leaf menu items (routePath !== null): visible if user holds at least one matching permission
 *   (or if menu_permissions has no rows for that menu).
 * - Parent folders (routePath === null): visible automatically if user has access to at least one
 *   active child item.
 */
export function buildFilteredMenuTree(
  flatMenus: FlatMenuRecord[],
  effectivePermissions: ReadonlySet<string>,
): MenuTreeNodeDto[] {
  const childrenByParent = new Map<string | null, FlatMenuRecord[]>();

  for (const item of flatMenus) {
    const bucket = childrenByParent.get(item.parentId) ?? [];
    bucket.push(item);
    childrenByParent.set(item.parentId, bucket);
  }

  for (const bucket of childrenByParent.values()) {
    bucket.sort((a, b) => a.sortOrder - b.sortOrder);
  }

  function buildNode(item: FlatMenuRecord): MenuTreeNodeDto | null {
    const rawChildren = childrenByParent.get(item.id) ?? [];
    const visibleChildren: MenuTreeNodeDto[] = [];

    for (const child of rawChildren) {
      const builtChild = buildNode(child);
      if (builtChild !== null) {
        visibleChildren.push(builtChild);
      }
    }

    const isFolder = item.routePath === null;

    if (isFolder) {
      if (visibleChildren.length === 0) {
        return null;
      }
    } else {
      const isPublicToAuthenticated = item.requiredPermissionCodes.length === 0;
      const hasPermission = item.requiredPermissionCodes.some((code) =>
        effectivePermissions.has(code),
      );
      if (!isPublicToAuthenticated && !hasPermission) {
        return null;
      }
    }

    return {
      id: item.id,
      parentId: item.parentId,
      code: item.code,
      title: item.title,
      routePath: item.routePath,
      icon: item.icon,
      sortOrder: item.sortOrder,
      children: visibleChildren,
    };
  }

  const roots = childrenByParent.get(null) ?? [];
  const tree: MenuTreeNodeDto[] = [];
  for (const root of roots) {
    const node = buildNode(root);
    if (node !== null) {
      tree.push(node);
    }
  }

  return tree;
}

export async function getUserMenus(
  db: PrismaClient,
  effectivePermissions: string[],
): Promise<MenuTreeNodeDto[]> {
  const menus = await db.menu.findMany({
    where: { isActive: true },
    include: {
      menuPermissions: {
        include: {
          permission: { select: { code: true } },
        },
      },
    },
    orderBy: { sortOrder: 'asc' },
  });

  const flatRecords: FlatMenuRecord[] = menus.map((m) => ({
    id: m.id,
    parentId: m.parentId,
    code: m.code,
    title: m.title,
    routePath: m.routePath,
    icon: m.icon,
    sortOrder: m.sortOrder,
    requiredPermissionCodes: m.menuPermissions.map((mp) => mp.permission.code),
  }));

  return buildFilteredMenuTree(flatRecords, new Set(effectivePermissions));
}
