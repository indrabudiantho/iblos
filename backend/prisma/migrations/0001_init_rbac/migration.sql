-- Migration: 0001_init_rbac
-- Source: docs/rbac.md (Enterprise RBAC, Dynamic Menu Navigation & Maker-Checker Schema)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Organizational & Tenant Tables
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
    parent_branch_id UUID REFERENCES branches(id),
    code             VARCHAR(32) NOT NULL,
    name             VARCHAR(128) NOT NULL,
    branch_type      VARCHAR(32) NOT NULL DEFAULT 'BRANCH'
                     CHECK (branch_type IN ('HQ', 'REGION', 'BRANCH')),
    is_active        BOOLEAN NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, code)
);

-- 2. Core Identity & RBAC Tables
CREATE TABLE users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email         VARCHAR(255) NOT NULL UNIQUE,
    full_name     VARCHAR(128) NOT NULL,
    password_hash TEXT NOT NULL,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE roles (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(64) NOT NULL UNIQUE,
    name        VARCHAR(128) NOT NULL,
    description TEXT,
    scope_level VARCHAR(16) NOT NULL DEFAULT 'BRANCH'
                CHECK (scope_level IN ('GLOBAL', 'TENANT', 'BRANCH')),
    is_system   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE permissions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(128) NOT NULL UNIQUE,
    module      VARCHAR(64) NOT NULL,
    action      VARCHAR(32) NOT NULL,
    description TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE role_permissions (
    role_id       UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    granted_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE user_roles (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id     UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    tenant_id   UUID REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id   UUID REFERENCES branches(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_user_role_scope CHECK (
        (tenant_id IS NULL AND branch_id IS NULL) OR
        (tenant_id IS NOT NULL AND branch_id IS NULL) OR
        (tenant_id IS NOT NULL AND branch_id IS NOT NULL)
    )
);

CREATE UNIQUE INDEX uq_user_role_global
    ON user_roles (user_id, role_id)
    WHERE tenant_id IS NULL AND branch_id IS NULL;

CREATE UNIQUE INDEX uq_user_role_tenant
    ON user_roles (user_id, role_id, tenant_id)
    WHERE tenant_id IS NOT NULL AND branch_id IS NULL;

CREATE UNIQUE INDEX uq_user_role_branch
    ON user_roles (user_id, role_id, tenant_id, branch_id)
    WHERE tenant_id IS NOT NULL AND branch_id IS NOT NULL;

-- 3. Dynamic Menu & Navigation Tables
CREATE TABLE menus (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    parent_id   UUID REFERENCES menus(id) ON DELETE CASCADE,
    code        VARCHAR(64) NOT NULL UNIQUE,
    title       VARCHAR(128) NOT NULL,
    route_path  VARCHAR(255),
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

-- 4. Maker-Checker Approval Workflow Tables
CREATE TABLE approval_requests (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        UUID REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id        UUID REFERENCES branches(id) ON DELETE CASCADE,
    module           VARCHAR(64) NOT NULL DEFAULT 'RBAC',
    entity_type      VARCHAR(64) NOT NULL,
    entity_id        UUID,
    action_type      VARCHAR(16) NOT NULL
                     CHECK (action_type IN ('CREATE', 'UPDATE', 'DELETE', 'BULK_SYNC')),
    before_snapshot  JSONB,
    proposed_payload JSONB NOT NULL,
    status           VARCHAR(16) NOT NULL DEFAULT 'PENDING'
                     CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED')),
    maker_id         UUID NOT NULL REFERENCES users(id),
    maker_remarks    TEXT,
    submitted_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    checker_id       UUID REFERENCES users(id),
    checker_remarks  TEXT,
    reviewed_at      TIMESTAMPTZ,
    expires_at       TIMESTAMPTZ,

    CONSTRAINT chk_maker_not_checker CHECK (checker_id IS NULL OR checker_id <> maker_id),
    CONSTRAINT chk_checker_required_on_review CHECK (
        (status IN ('APPROVED', 'REJECTED') AND checker_id IS NOT NULL AND reviewed_at IS NOT NULL) OR
        (status IN ('PENDING', 'CANCELLED', 'EXPIRED'))
    )
);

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

-- 5. Recommended Runtime Performance Indexes
CREATE INDEX idx_user_roles_user_scope ON user_roles (user_id, tenant_id, branch_id);
CREATE INDEX idx_role_permissions_perm ON role_permissions (permission_id);
CREATE INDEX idx_menus_parent_sort ON menus (parent_id, sort_order) WHERE is_active = TRUE;
CREATE INDEX idx_approval_requests_pending ON approval_requests (tenant_id, branch_id, status, submitted_at DESC)
    WHERE status = 'PENDING';
CREATE INDEX idx_approval_logs_request ON approval_logs (request_id, created_at ASC);
