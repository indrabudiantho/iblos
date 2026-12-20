# Workspace Guardrails & Coding Constraints: Loan Originating System (LOS)

Violating any rule in this file is a critical defect. Always enforce these constraints across `/shared`, `/backend`, and `/frontend`.

---

## 1. Financial Precision & Money Math (CRITICAL)
1. **Zero Floating-Point Types:**
   - NEVER use `Float` or `Double` in `backend/prisma/schema.prisma`. Always use `@db.Decimal(18, 2)` for currency amounts and `@db.Decimal(5, 2)` for percentages, interest rates, DSR, LTV, and biometric match scores.
   - NEVER use JavaScript `number`, `parseFloat()`, or native `+ - * /` operators on monetary values, installments, DSR, or LTV in `/backend` or `/frontend`.
   - Always use `Prisma.Decimal` / `decimal.js` (`Decimal.ROUND_HALF_UP`) for financial arithmetic, and serialize monetary fields as fixed-point strings (e.g., `"25000000.00"`) in JSON DTOs.
2. **Penny-Exact Amortization Reconciliation:**
   - In any repayment schedule generator, adjust the final installment's principal component by any 1-rupiah rounding remainder so `sum(principalComponent) === approvedPrincipal` and `remainingBalance === "0.00"` exactly.

---

## 2. State Machine & Transaction Atomicity
1. **Single Mutation Entry Point:**
   - NEVER update `loan_applications.current_status` directly via raw `prisma.loanApplication.update()` inside route handlers or adapters.
   - ALL status changes MUST go through `LoanStateMachineService.transition()`, which validates allowed directed edges and inserts a row into `application_status_logs` within the same `prisma.$transaction`.
2. **Mandatory Idempotency on Financial & Queue Mutations:**
   - Every Core Banking System (CBS) CIF creation, loan booking, and BI-FAST disbursement endpoint/job MUST require an `X-Idempotency-Key` (enforced via BullMQ `jobId` deduplication and the `UNIQUE` `idempotency_key` constraint in `disbursement_transactions`).
   - Duplicate requests with an already-settled `idempotency_key` must return the existing transaction record without re-executing account creation or fund transfer.

---

## 3. Security, RBAC & UU PDP (Personal Data Protection) Compliance
1. **Strict NIK & PII Isolation:**
   - NEVER store raw 16-digit Indonesian NIKs in plain text, place NIKs in URL paths/query parameters, or include raw NIKs in CSV/JSON compliance exports.
   - Store `nik_hash` (salted SHA-256) for indexing/deduplication and `nik_encrypted` (`AES-256-GCM`) for authorized adapter decryption only. Mask NIKs as `XXXXXX********XXXX` when rendering PDF contracts.
2. **Log & Webhook Redaction:**
   - Application loggers (Pino) MUST redact `nik`, `nik_encrypted`, `mother_maiden_name`, `phone_number`, base64 KTP/selfie images, passwords, and JWT tokens.
   - All incoming asynchronous webhooks (SLIK OJK bureau callbacks, PSrE e-Sign callbacks) MUST verify HMAC signatures (`X-Webhook-Signature`) before processing payloads.
3. **Zero Trust for Back-Office Identity:**
   - NEVER trust client-supplied `analystId` or `role` fields in request bodies. Extract `userId`, `role`, and `maxApprovalLimit` exclusively from the verified `HS256` JWT in `requireAuth` middleware, and enforce Delegated Approval Matrix (BWMK) limits server-side.

---

## 4. TypeScript, Backend & Frontend Style Mandates
1. **Strict TypeScript & Zod Validation:**
   - Keep `strict: true` enabled across all `tsconfig.json` files; `any` and `@ts-ignore` are prohibited.
   - Validate all external HTTP inputs, query params, and third-party adapter payloads using Zod schemas defined in `@myproject/shared`.
2. **Pure Decision Engine:**
   - `DecisionEngineService.evaluate()` must remain 100% pure and deterministic (zero database calls or network I/O inside evaluation logic) so every RAC rule version (`RAC_V2.0`) can be unit-tested in isolation.
3. **Vue 3 Composition API & Indonesian Formatting:**
   - Always use `<script setup lang="ts">` with typed `defineProps` / `defineEmits`; Options API is prohibited.
   - Always format Indonesian Rupiah via `Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 })` and display timestamps in `Asia/Jakarta` (`WIB`).