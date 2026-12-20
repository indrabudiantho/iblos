# System Architecture Specification: LOS

**Version:** 1.0.0  
**Target Domain:** Indonesian Banking, Multifinance & Digital Lending (OJK & UU PDP Compliant)  
**Tech Stack:** Vue 3 (TypeScript, Pinia, TailwindCSS) • Node.js (Fastify, TypeScript, Prisma, BullMQ) • PostgreSQL 16 • Redis 7

---

## 1. System Overview & Layered Architecture

The LOS is the process for lending approval that consist of many processes/activities (auto or human) like Leads, Deduplication Check, Dukcapil, AML (Anti Money Laundring), and Approval for an application to be fed to CBS (Core Banking System). It can also do collection and monitoring where the data is synchronized from CBS to LOS app.
```text
+-----------------------------------------------------------------------------------+
| 1. SETUP LAYER                                                          There are some setups for user (RBAC-Roled Access ControlBase ), matrixes for many of the activities  (Lead, Deduplication Check, Dukcapil, AML, Approval, and Collection)above.            
+-----------------------------------------------------------------------------------+
                                         |
+-----------------------------------------------------------------------------------+
| 2. LOS Business Process  
LAYER                    |
The Business flow is started from creating application and walk through all the activities above for approval. 
+--------------------------------------------------+  |
+-----------------------------------------------------------------------------------+
                                         |
+-----------------------------------------------------------------------------------+
| 3. LOS to CBS LAYER                                                    |
The final result of LOS is either an application will go or not go to be processed farther by CBS.
```
---



