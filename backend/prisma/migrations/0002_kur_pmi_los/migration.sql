-- Migration: 0002_kur_pmi_los
-- KUR PMI (Pre-Departure Loan) Originating System DDL

CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE');
CREATE TYPE "MaritalStatus" AS ENUM ('SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED');
CREATE TYPE "JobSector" AS ENUM ('FORMAL', 'INFORMAL');
CREATE TYPE "EmergencyRelation" AS ENUM ('SPOUSE', 'PARENT', 'SIBLING', 'CHILD');
CREATE TYPE "DocumentType" AS ENUM (
  'E_KTP',
  'KK',
  'MARRIAGE_CERT',
  'DIVORCE_CERT',
  'SPOUSE_DEATH_CERT',
  'SPOUSE_E_KTP',
  'NPWP',
  'PASSPORT',
  'WORK_VISA',
  'PLACEMENT_CONTRACT',
  'JOB_CONTRACT',
  'MEDICAL_CERT',
  'COMPETENCY_CERT',
  'BP3MI_RECOMMENDATION',
  'BPJS_TK_POLICY'
);
CREATE TYPE "VerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED');
CREATE TYPE "CostCategory" AS ENUM (
  'MEDICAL_CHECKUP',
  'TRAINING_CERTIFICATION',
  'PASSPORT_VISA',
  'AIRFARE_TICKET',
  'INSURANCE_BPJS',
  'AGENCY_SERVICE_FEE',
  'OTHER'
);
CREATE TYPE "LoanApplicationStatus" AS ENUM (
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW_SLIK',
  'RAC_APPROVED',
  'RAC_REJECTED',
  'DISBURSED'
);

CREATE TABLE p3mi_agencies (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  license_number VARCHAR(100) NOT NULL UNIQUE,
  company_name   VARCHAR(150) NOT NULL,
  is_blacklisted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE loan_applications (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_number     VARCHAR(50) NOT NULL UNIQUE,
  status                 "LoanApplicationStatus" NOT NULL DEFAULT 'DRAFT',
  requested_loan_amount  DECIMAL(15, 2) NOT NULL,
  requested_tenor_months INT NOT NULL,
  interest_rate_annual   DECIMAL(5, 2) NOT NULL DEFAULT 6.00,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE application_status_logs (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id UUID NOT NULL REFERENCES loan_applications(id) ON DELETE CASCADE,
  from_status         "LoanApplicationStatus",
  to_status           "LoanApplicationStatus" NOT NULL,
  actor_id            UUID,
  reason              TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_app_status_logs_app_time ON application_status_logs (loan_application_id, created_at);

CREATE TABLE cpmi_profiles (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id      UUID NOT NULL UNIQUE REFERENCES loan_applications(id) ON DELETE CASCADE,
  nik                      VARCHAR(16) NOT NULL UNIQUE,
  full_name                VARCHAR(150) NOT NULL,
  birth_place              VARCHAR(100) NOT NULL,
  birth_date               DATE NOT NULL,
  gender                   "Gender" NOT NULL,
  mother_maiden_name       VARCHAR(150) NOT NULL,
  kk_number                VARCHAR(16) NOT NULL,
  npwp                     VARCHAR(16),
  marital_status           "MaritalStatus" NOT NULL,
  spouse_nik               VARCHAR(16),
  spouse_name              VARCHAR(150),
  phone_number             VARCHAR(20) NOT NULL,
  ktp_address              TEXT NOT NULL,
  siskop2mi_id             VARCHAR(50) NOT NULL UNIQUE,
  bp3mi_rec_number         VARCHAR(100),
  bp3mi_rec_date           DATE,
  bpjs_tk_number           VARCHAR(30),
  p3mi_company_id          UUID NOT NULL REFERENCES p3mi_agencies(id),
  placement_contract_no    VARCHAR(100) NOT NULL,
  job_contract_no          VARCHAR(100) NOT NULL,
  destination_country      CHAR(2) NOT NULL,
  employer_name            VARCHAR(150) NOT NULL,
  job_sector               "JobSector" NOT NULL,
  job_role                 VARCHAR(100) NOT NULL,
  contract_duration_months INT NOT NULL,
  monthly_salary_foreign   DECIMAL(15, 2) NOT NULL,
  salary_currency          CHAR(3) NOT NULL,
  passport_number          VARCHAR(20) UNIQUE,
  passport_expiry_date     DATE,
  visa_number              VARCHAR(50),
  emergency_contact_name   VARCHAR(150) NOT NULL,
  emergency_contact_rel    "EmergencyRelation" NOT NULL,
  emergency_contact_phone  VARCHAR(20) NOT NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_cpmi_profiles_nik ON cpmi_profiles (nik);
CREATE INDEX idx_cpmi_profiles_siskop2mi_id ON cpmi_profiles (siskop2mi_id);
CREATE INDEX idx_cpmi_profiles_p3mi_company_id ON cpmi_profiles (p3mi_company_id);

CREATE TABLE cpmi_documents (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  migrant_worker_id   UUID NOT NULL REFERENCES cpmi_profiles(id) ON DELETE CASCADE,
  document_type       "DocumentType" NOT NULL,
  document_number     VARCHAR(100),
  file_url            TEXT NOT NULL,
  mime_type           VARCHAR(50) NOT NULL,
  file_size_bytes     INT NOT NULL,
  ocr_extracted_data  JSONB,
  verification_status "VerificationStatus" NOT NULL DEFAULT 'PENDING',
  rejection_reason    TEXT,
  verified_by         UUID,
  verified_at         TIMESTAMPTZ,
  expires_at          DATE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (migrant_worker_id, document_type)
);

CREATE INDEX idx_cpmi_documents_migrant_worker_id ON cpmi_documents (migrant_worker_id);

CREATE TABLE cpmi_cost_structures (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  migrant_worker_id UUID NOT NULL REFERENCES cpmi_profiles(id) ON DELETE CASCADE,
  category          "CostCategory" NOT NULL,
  description       VARCHAR(255) NOT NULL,
  amount_idr        DECIMAL(15, 2) NOT NULL,
  is_verified       BOOLEAN NOT NULL DEFAULT FALSE,
  receipt_doc_id    UUID,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_cpmi_cost_structures_migrant_worker_id ON cpmi_cost_structures (migrant_worker_id);
