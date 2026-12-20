-- CreateEnum
CREATE TYPE "ProductVersionStatus" AS ENUM ('DRAFT', 'PENDING_COMPLIANCE', 'ACTIVE', 'SUPERSEDED', 'INACTIVE');

-- CreateEnum
CREATE TYPE "PlafondMode" AS ENUM ('RANGE', 'FIXED_TIERS');

-- CreateEnum
CREATE TYPE "InterestCalculationMethod" AS ENUM ('FLAT_MONTHLY', 'EFFECTIVE_ANNUM');

-- CreateEnum
CREATE TYPE "CorporateGuaranteeType" AS ENUM ('FULL_P3MI_AVALIS', 'REFERRAL_ONLY', 'PENDING_CONFIRM', 'NONE');

-- CreateEnum
CREATE TYPE "InsurancePricingMode" AS ENUM ('NONE', 'AGE_BANDED_TABLE', 'FLAT_PERCENTAGE');

-- DropForeignKey
ALTER TABLE "application_status_logs" DROP CONSTRAINT "application_status_logs_loan_application_id_fkey";

-- DropForeignKey
ALTER TABLE "approval_logs" DROP CONSTRAINT "approval_logs_actor_id_fkey";

-- DropForeignKey
ALTER TABLE "approval_logs" DROP CONSTRAINT "approval_logs_request_id_fkey";

-- DropForeignKey
ALTER TABLE "approval_requests" DROP CONSTRAINT "approval_requests_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "approval_requests" DROP CONSTRAINT "approval_requests_checker_id_fkey";

-- DropForeignKey
ALTER TABLE "approval_requests" DROP CONSTRAINT "approval_requests_maker_id_fkey";

-- DropForeignKey
ALTER TABLE "approval_requests" DROP CONSTRAINT "approval_requests_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "branches" DROP CONSTRAINT "branches_parent_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "branches" DROP CONSTRAINT "branches_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "cpmi_cost_structures" DROP CONSTRAINT "cpmi_cost_structures_migrant_worker_id_fkey";

-- DropForeignKey
ALTER TABLE "cpmi_documents" DROP CONSTRAINT "cpmi_documents_migrant_worker_id_fkey";

-- DropForeignKey
ALTER TABLE "cpmi_profiles" DROP CONSTRAINT "cpmi_profiles_loan_application_id_fkey";

-- DropForeignKey
ALTER TABLE "cpmi_profiles" DROP CONSTRAINT "cpmi_profiles_p3mi_company_id_fkey";

-- DropForeignKey
ALTER TABLE "menu_permissions" DROP CONSTRAINT "menu_permissions_menu_id_fkey";

-- DropForeignKey
ALTER TABLE "menu_permissions" DROP CONSTRAINT "menu_permissions_permission_id_fkey";

-- DropForeignKey
ALTER TABLE "menus" DROP CONSTRAINT "menus_parent_id_fkey";

-- DropForeignKey
ALTER TABLE "role_permissions" DROP CONSTRAINT "role_permissions_permission_id_fkey";

-- DropForeignKey
ALTER TABLE "role_permissions" DROP CONSTRAINT "role_permissions_role_id_fkey";

-- DropForeignKey
ALTER TABLE "user_roles" DROP CONSTRAINT "user_roles_branch_id_fkey";

-- DropForeignKey
ALTER TABLE "user_roles" DROP CONSTRAINT "user_roles_role_id_fkey";

-- DropForeignKey
ALTER TABLE "user_roles" DROP CONSTRAINT "user_roles_tenant_id_fkey";

-- DropForeignKey
ALTER TABLE "user_roles" DROP CONSTRAINT "user_roles_user_id_fkey";

-- AlterTable
ALTER TABLE "application_status_logs" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "branches" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "cpmi_cost_structures" ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "cpmi_documents" ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "cpmi_profiles" ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "loan_applications" ADD COLUMN     "product_version_id" UUID,
ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "requested_loan_amount" SET DATA TYPE DECIMAL(18,2),
ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "menus" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "p3mi_agencies" ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "roles" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "tenants" ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "users" ALTER COLUMN "updated_at" DROP DEFAULT;

-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(128) NOT NULL,
    "destination_country" CHAR(2) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_versions" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "status" "ProductVersionStatus" NOT NULL DEFAULT 'DRAFT',
    "effective_from" TIMESTAMPTZ NOT NULL,
    "effective_to" TIMESTAMPTZ,
    "plafond_mode" "PlafondMode" NOT NULL DEFAULT 'RANGE',
    "min_plafond" DECIMAL(18,2) NOT NULL,
    "max_plafond" DECIMAL(18,2) NOT NULL,
    "reference_plafond" DECIMAL(18,2),
    "total_tenor_months" INTEGER NOT NULL,
    "grace_period_months" INTEGER NOT NULL DEFAULT 0,
    "principal_instalments" INTEGER NOT NULL,
    "interest_method" "InterestCalculationMethod" NOT NULL DEFAULT 'FLAT_MONTHLY',
    "interest_rate_monthly" DECIMAL(5,2) NOT NULL,
    "interest_rate_annual" DECIMAL(5,2) NOT NULL,
    "admin_fee_pct" DECIMAL(5,2) NOT NULL,
    "provisi_amount" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "insurance_pricing_mode" "InsurancePricingMode" NOT NULL DEFAULT 'NONE',
    "insurance_flat_amount" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "insurance_schedule" JSONB,
    "instalment_currency" CHAR(3) NOT NULL DEFAULT 'IDR',
    "settlement_currency" CHAR(3) NOT NULL DEFAULT 'IDR',
    "requires_fx_convert" BOOLEAN NOT NULL DEFAULT false,
    "guarantee_type" "CorporateGuaranteeType" NOT NULL DEFAULT 'NONE',
    "guarantee_coverage_pct" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "avalis_trigger_dpd" INTEGER,
    "partner_collection_fee_idr" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
    "partner_collection_payee" VARCHAR(32),
    "late_penalty_daily_pct" DECIMAL(5,2),
    "late_penalty_monthly_pct" DECIMAL(5,2),
    "late_penalty_policy_ref" VARCHAR(64),
    "approved_by_id" UUID,
    "approved_at" TIMESTAMPTZ,
    "compliance_remarks" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "product_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_plafond_tiers" (
    "id" UUID NOT NULL,
    "product_version_id" UUID NOT NULL,
    "plafond_amount" DECIMAL(18,2) NOT NULL,
    "cashback_amount" DECIMAL(18,2) NOT NULL DEFAULT 0.00,

    CONSTRAINT "product_plafond_tiers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "products_code_key" ON "products"("code");

-- CreateIndex
CREATE INDEX "idx_products_country_active" ON "products"("destination_country", "is_active");

-- CreateIndex
CREATE INDEX "idx_product_versions_lookup" ON "product_versions"("product_id", "status", "effective_from");

-- CreateIndex
CREATE UNIQUE INDEX "product_versions_product_id_version_number_key" ON "product_versions"("product_id", "version_number");

-- CreateIndex
CREATE UNIQUE INDEX "product_plafond_tiers_product_version_id_plafond_amount_key" ON "product_plafond_tiers"("product_version_id", "plafond_amount");

-- CreateIndex
CREATE INDEX "idx_loan_applications_product_version" ON "loan_applications"("product_version_id");

-- AddForeignKey
ALTER TABLE "branches" ADD CONSTRAINT "branches_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "branches" ADD CONSTRAINT "branches_parent_branch_id_fkey" FOREIGN KEY ("parent_branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menus" ADD CONSTRAINT "menus_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "menus"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_permissions" ADD CONSTRAINT "menu_permissions_menu_id_fkey" FOREIGN KEY ("menu_id") REFERENCES "menus"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_permissions" ADD CONSTRAINT "menu_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_maker_id_fkey" FOREIGN KEY ("maker_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_checker_id_fkey" FOREIGN KEY ("checker_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_logs" ADD CONSTRAINT "approval_logs_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "approval_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_logs" ADD CONSTRAINT "approval_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_applications" ADD CONSTRAINT "loan_applications_product_version_id_fkey" FOREIGN KEY ("product_version_id") REFERENCES "product_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "application_status_logs" ADD CONSTRAINT "application_status_logs_loan_application_id_fkey" FOREIGN KEY ("loan_application_id") REFERENCES "loan_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cpmi_profiles" ADD CONSTRAINT "cpmi_profiles_loan_application_id_fkey" FOREIGN KEY ("loan_application_id") REFERENCES "loan_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cpmi_profiles" ADD CONSTRAINT "cpmi_profiles_p3mi_company_id_fkey" FOREIGN KEY ("p3mi_company_id") REFERENCES "p3mi_agencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cpmi_documents" ADD CONSTRAINT "cpmi_documents_migrant_worker_id_fkey" FOREIGN KEY ("migrant_worker_id") REFERENCES "cpmi_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cpmi_cost_structures" ADD CONSTRAINT "cpmi_cost_structures_migrant_worker_id_fkey" FOREIGN KEY ("migrant_worker_id") REFERENCES "cpmi_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_versions" ADD CONSTRAINT "product_versions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_plafond_tiers" ADD CONSTRAINT "product_plafond_tiers_product_version_id_fkey" FOREIGN KEY ("product_version_id") REFERENCES "product_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "idx_cpmi_cost_structures_migrant_worker_id" RENAME TO "cpmi_cost_structures_migrant_worker_id_idx";

-- RenameIndex
ALTER INDEX "idx_cpmi_documents_migrant_worker_id" RENAME TO "cpmi_documents_migrant_worker_id_idx";

-- RenameIndex
ALTER INDEX "idx_cpmi_profiles_nik" RENAME TO "cpmi_profiles_nik_idx";

-- RenameIndex
ALTER INDEX "idx_cpmi_profiles_p3mi_company_id" RENAME TO "cpmi_profiles_p3mi_company_id_idx";

-- RenameIndex
ALTER INDEX "idx_cpmi_profiles_siskop2mi_id" RENAME TO "cpmi_profiles_siskop2mi_id_idx";
