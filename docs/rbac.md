# Enterprise RBAC, Menu Navigation & Maker-Checker Database Schema

This document defines the complete PostgreSQL database schema for a **multi-tenant, multi-branch Role-Based Access Control (RBAC)** system with **permission-driven dynamic menus** and a **Maker-Checker (four-eyes) approval workflow**.

---

## 1. Entity-Relationship Overview

```
[tenants] ──< [branches] ──< [user_roles] >── [roles] ──< [role_permissions] >── [permissions]
                                  │                                                    │
                                  ▼                                                    ▼
                               [users]                                        [menu_permissions]
                                  │                                                    │
                                  ▼                                                    ▼
                         [approval_requests] ──< [approval_logs]                    [menus]
```

### Core Architectural Principles
1. **Decouple Menus from Roles:** Menus are mapped to `permissions`, not directly to `roles`. Backend middleware enforces `permissions.code`, while the frontend filters the `menus` tree using the user's effective permissions.
2. **Global Roles, Scoped Assignments:** `roles` and `permissions` remain global definitions. Organizational scope (`tenant_id`, `branch_id`) is attached to `user_roles` to avoid role explosion across branches.
3. **Centralized Maker-Checker Staging:** Unapproved changes to RBAC or Menu records are staged in `approval_requests` as structured JSON snapshots and applied transactionally upon Checker approval.

---

## 2. Organizational & Tenant Tables

Supports multi-tenant SaaS or holding structures as well as hierarchical branch networks (`HQ` → `REGION` → `BRANCH`).

```sql
CREATE TABLE tenants (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(64) NOT NULL UNIQUE,
    name        VARCHAR(128) NOT NULL,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE branches (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    parent_branch_id UUID REFERENCES branches(id), -- Supports HQ -> Region -> Branch hierarchy
    code             VARCHAR(32) NOT NULL,
    name             VARCHAR(128) NOT NULL,
    branch_type      VARCHAR(32) NOT NULL DEFAULT 'BRANCH'
                     CHECK (branch_type IN ('HQ', 'REGION', 'BRANCH')),
    is_active        BOOLEAN NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, code)
);
```

---

## 3. Core Identity & RBAC Tables

### `users`
Stores core user authentication and identity state.

```sql
CREATE TABLE users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email         VARCHAR(255) NOT NULL UNIQUE,
    full_name     VARCHAR(128) NOT NULL,
    password_hash TEXT NOT NULL,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### `roles` & `permissions`
Defines job roles and granular `resource:action` capabilities.

```sql
CREATE TABLE roles (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(64) NOT NULL UNIQUE,
    name        VARCHAR(128) NOT NULL,
    description TEXT,
    scope_level VARCHAR(16) NOT NULL DEFAULT 'BRANCH'
                CHECK (scope_level IN ('GLOBAL', 'TENANT', 'BRANCH')),
    is_system   BOOLEAN NOT NULL DEFAULT FALSE, -- Protects built-in roles from deletion
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE permissions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(128) NOT NULL UNIQUE, -- e.g., 'loan_application:approve'
    module      VARCHAR(64) NOT NULL,         -- e.g., 'Loan Origination'
    action      VARCHAR(32) NOT NULL,         -- e.g., 'read', 'create', 'approve'
    description TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE role_permissions (
    role_id       UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    granted_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (role_id, permission_id)
);
```

### `user_roles` (Scoped Role Assignments)
Assigns roles to users globally, per tenant (Head Office), or per specific branch. Partial unique indexes prevent duplicate assignments when `tenant_id` or `branch_id` is `NULL`.

```sql
CREATE TABLE user_roles (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id     UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    tenant_id   UUID REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id   UUID REFERENCES branches(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Enforce valid scope combinations
    CONSTRAINT chk_user_role_scope CHECK (
        (tenant_id IS NULL AND branch_id IS NULL) OR        -- System-wide superadmin
        (tenant_id IS NOT NULL AND branch_id IS NULL) OR    -- Tenant-wide / HQ role
        (tenant_id IS NOT NULL AND branch_id IS NOT NULL)   -- Branch-specific role
    )
);

-- Prevent duplicate assignments across nullable scope columns
CREATE UNIQUE INDEX uq_user_role_global
    ON user_roles (user_id, role_id)
    WHERE tenant_id IS NULL AND branch_id IS NULL;

CREATE UNIQUE INDEX uq_user_role_tenant
    ON user_roles (user_id, role_id, tenant_id)
    WHERE tenant_id IS NOT NULL AND branch_id IS NULL;

CREATE UNIQUE INDEX uq_user_role_branch
    ON user_roles (user_id, role_id, tenant_id, branch_id)
    WHERE tenant_id IS NOT NULL AND branch_id IS NOT NULL;
```

---

## 4. Dynamic Menu & Navigation Tables

Supports nested sidebar trees (`parent_id`) and unlocks menu visibility based on the user's effective permissions.

```sql
CREATE TABLE menus (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_id   UUID REFERENCES menus(id) ON DELETE CASCADE,
    code        VARCHAR(64) NOT NULL UNIQUE,
    title       VARCHAR(128) NOT NULL,
    route_path  VARCHAR(255),                 -- NULL for collapsible parent folders
    icon        VARCHAR(64),
    sort_order  INT NOT NULL DEFAULT 0,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE menu_permissions (
    menu_id       UUID NOT NULL REFERENCES menus(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (menu_id, permission_id)
);
```

### Menu Visibility Rules
* **Leaf Menu Items:** Visible if the user holds at least one matching `permission_id` in `menu_permissions` (or if `menu_permissions` has no rows for that menu, making it accessible to all authenticated users).
* **Parent Folders (`route_path IS NULL`):** Visible automatically if the user has access to at least one active child item.

---

## 5. Maker-Checker Approval Workflow Tables

Stages proposed mutations to `roles`, `role_permissions`, `user_roles`, `menus`, and `menu_permissions` before applying them to live tables.

```sql
CREATE TABLE approval_requests (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        UUID REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id        UUID REFERENCES branches(id) ON DELETE CASCADE,

    -- Target entity metadata
    module           VARCHAR(64) NOT NULL DEFAULT 'RBAC',
    entity_type      VARCHAR(64) NOT NULL, -- 'ROLE', 'ROLE_PERMISSIONS', 'USER_ROLE', 'MENU'
    entity_id        UUID,                 -- NULL for CREATE; target PK for UPDATE / DELETE
    action_type      VARCHAR(16) NOT NULL
                     CHECK (action_type IN ('CREATE', 'UPDATE', 'DELETE', 'BULK_SYNC')),

    -- State payloads for UI diff rendering & optimistic locking
    before_snapshot  JSONB,                -- Current DB state at submission time
    proposed_payload JSONB NOT NULL,       -- Target state & explicit delta to apply upon approval

    -- Workflow status & four-eyes enforcement
    status           VARCHAR(16) NOT NULL DEFAULT 'PENDING'
                     CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED')),
    maker_id         UUID NOT NULL REFERENCES users(id),
    maker_remarks    TEXT,
    submitted_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    checker_id       UUID REFERENCES users(id),
    checker_remarks  TEXT,
    reviewed_at      TIMESTAMPTZ,
    expires_at       TIMESTAMPTZ,

    -- Database-level guarantee: Maker cannot approve or reject their own request
    CONSTRAINT chk_maker_not_checker CHECK (checker_id IS NULL OR checker_id <> maker_id),
    CONSTRAINT chk_checker_required_on_review CHECK (
        (status IN ('APPROVED', 'REJECTED') AND checker_id IS NOT NULL AND reviewed_at IS NOT NULL) OR
        (status IN ('PENDING', 'CANCELLED', 'EXPIRED'))
    )
);

-- Prevent concurrent duplicate pending requests for the same target entity
CREATE UNIQUE INDEX uq_pending_entity_request
    ON approval_requests (entity_type, entity_id)
    WHERE status = 'PENDING' AND entity_id IS NOT NULL;

CREATE TABLE approval_logs (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id  UUID NOT NULL REFERENCES approval_requests(id) ON DELETE CASCADE,
    actor_id    UUID NOT NULL REFERENCES users(id),
    action      VARCHAR(16) NOT NULL
                CHECK (action IN ('SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED')),
    remarks     TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 6. Recommended Indexes for Runtime Performance

```sql
-- Fast resolution of user permissions per active branch/tenant
CREATE INDEX idx_user_roles_user_scope ON user_roles (user_id, tenant_id, branch_id);
CREATE INDEX idx_role_permissions_perm ON role_permissions (permission_id);

-- Fast sidebar tree traversal
CREATE INDEX idx_menus_parent_sort ON menus (parent_id, sort_order) WHERE is_active = TRUE;

-- Fast Checker inbox queries
CREATE INDEX idx_approval_requests_pending ON approval_requests (tenant_id, branch_id, status, submitted_at DESC)
    WHERE status = 'PENDING';
CREATE INDEX idx_approval_logs_request ON approval_logs (request_id, created_at ASC);
```