# Project Context & Blueprint: Loan Originating System (LOS)

## 1. Project Identity & Domain Overview
This repository (`IBLOS`) is an enterprise **Loan Originating System** built for Pre Departure Loan (PDL). 

### End-to-End Scoring Steps
`Batch application` -> `Verification and RAC` -> `Disbursement request` -> `Akad and disbursement` -> `Repayment and collection` 

### LOS Glossary
* **Batch application:** Accept Excel or form intake, validate the template, dedupe on NIK, create one application per CPMI under a batch id
* **Verification and RAC:** Call SLIK, validate NIK against KTP, run RAC, return pass and fail list to the partner with reasons
* **Disbursement request:** Check the document set is complete, block the request if any item is missing
* **Akad and disbursement:** Generate PK (Perjanjian Kredit) and schedule, capture akad evidence, compute net disbursement, instruct the CBS
* **Repayment and collection:** Match incoming VA payments, age the account, accrue collection fee, escalate by DPD

---

## 2. Monorepo Structure & Reference Docs
Always consult `@docs/ARCHITECTURE.md` for the full PostgreSQL DDL, API integration sequence, and RAC rule thresholds, and `@.antigravity/rules.md` for non-negotiable financial and security guardrails.

```text
IBLOS/
├── .antigravity/
│   └── rules.md                 # Strict financial, state-machine, and UU PDP guardrails
├── GEMINI.md                    # This file: project architecture, map, and CLI workflows
├── docs/
│   └── ARCHITECTURE.md          # Complete PostgreSQL DDL, ERD, API sequence, and RAC spec
├── shared/                      # @myproject/shared: Zod schemas, DTOs, status enums, BWMK limits
├── backend/                     # Node.js + Fastify + TypeScript + Prisma + BullMQ + PDFKit
│   ├── prisma/
│   │   ├── schema.prisma        # PostgreSQL 16 schema (UUID PKs, Decimal(18,2), JSONB)
│   │   └── seed.ts              # Deterministic test fixtures (Scenarios A–E + RBAC staff)
│   ├── src/
│   │   ├── adapters/            # Vendor boundaries 
│   │   ├── queues/              # Redis + BullMQ persistent workers & DLQ handlers
│   │   ├── services/            # StateMachine, DecisionEngine, Amortization, ContractPdf, Disbursement
│   │   ├── middleware/          # JWT authentication & RBAC preHandlers
│   │   └── routes/              # Fastify REST controllers & HMAC-verified webhooks
│   └── tests/                   # Vitest unit & integration test suites
└── frontend/                    # Vue 3 (<script setup lang="ts">) + Vite + Pinia + TailwindCSS
    └── src/
        ├── views/applicant/     # Customer loan simulator, intake wizard, PDF preview & tracker
        └── views/backoffice/    # Analyst/Committee queue, workbench, compliance exports & DLQ monitor