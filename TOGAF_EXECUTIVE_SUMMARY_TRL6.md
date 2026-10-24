# Fixit — TOGAF Abstraction, Executive Summary and TRL 6 Position

## Elevator pitch

Fixit is an AI-enabled, multi-tenant furniture-care platform for repair, assembly and fitted installation. It turns a client's guided photos and plain-language description into a structured work brief, job card, site-verification checklist and draft bill of materials. A verified artisan physically checks the work, corrects and prices the materials, adds labour, warranty and payment terms, and sends an accountable quotation to the client. Once accepted, the quotation becomes an evidence-backed job with milestones; completion produces a linked invoice and updates the artisan's double-entry financial records. Fixit therefore does more than connect demand and supply: it gives clients confidence, gives artisans a governed workflow and credible financial history, and gives platform operators auditable control. Artisans can export IFRS-aligned management reports for accountants and funding applications, while human approval remains mandatory wherever AI advice could affect scope, measurements, safety, fixings, supplier selection or expenditure.

**One-line proposition:** Fixit converts “snap it and we will fix, assemble or install it” into a trusted, traceable journey from a furniture need to completed work, paid invoice and finance-ready artisan records.

## Executive summary

Fixit addresses two connected market failures. Clients often struggle to describe furniture damage or installation conditions, compare quotations and verify that agreed work has been completed. This includes clients who have already purchased kitchen units, bedroom cupboards, flat-pack furniture or other components but still need competent assembly and installation. Artisans often manage estimates, jobs, evidence, invoices and accounts through disconnected messages and spreadsheets, limiting operational control and access to finance.

The platform creates a shared digital record without confusing the responsibilities of the parties. The client initiates demand and remains responsible for approving the brief, selecting an artisan and accepting expenditure. AI accelerates interpretation and administration but does not make commercial decisions. The artisan remains professionally responsible for physical inspection, verified measurements, assembly or repair method, substrate and fixing decisions, safety, materials, pricing and delivery. The platform governs identity, permissions, workflow, auditability and financial posting. Platform administrators operate a separate control plane and cannot be treated as members of a tenant merely because they hold an administrative role.

The commercial result is a defensible transaction and data platform for the furniture-care economy. Fixit can earn marketplace and workflow revenue while accumulating consented, tenant-isolated operational data that improves matching, risk controls, service quality and the financeability of artisan businesses.

## TOGAF abstraction

TOGAF is used here as an executive abstraction across Business, Data, Application and Technology Architecture, with security and governance spanning all four domains. This keeps the investment proposition linked to the capabilities and controls required to deliver it.

### 1. Architecture vision

**Vision:** Become the trusted operating system for repairing, maintaining, assembling and installing all types of furniture in South Africa, connecting clients and verified artisans through an AI-assisted but human-approved transaction lifecycle.

**Target outcomes:**

- Reduce the effort and ambiguity involved in creating a repair, assembly or installation request.
- Give clients transparent scope, cost, terms, progress evidence and invoices.
- Give artisans a professional system of record from enquiry through accounting.
- Build reliable financial histories that support accountant review and funding applications.
- Protect every tenant through explicit identity, role, data and audit boundaries.
- Allow the platform to scale without delegating commercial, safety or expenditure decisions to AI.

### 2. Business architecture

The primary value stream is:

> Discover need → capture furniture and site context → structure work brief → artisan physical validation → price and quote → client acceptance → execute and evidence work → invoice and settle → report financial performance

| Capability | Business outcome | Accountable human |
| --- | --- | --- |
| AI-assisted intake | Guided furniture, component and room photos become a consistent work brief, draft job card, site checklist and draft bill of materials | Client approves the brief; artisan physically validates technical assumptions |
| Artisan discovery and verification | Clients engage an appropriate, verified service provider | Client selects; platform governs verification |
| Quotation management | Scope, materials, labour, VAT, warranty, timeline and payment terms are explicit | Artisan issues; client accepts or declines |
| Job orchestration | Accepted scope becomes milestones, checklists and evidence requirements | Artisan performs; client reviews progress |
| Invoice and ledger integration | Completion creates a linked invoice and posts the business event into double-entry records | Artisan owns the transaction; accountant reviews reports |
| Management reporting | Revenue, expenses, receivables, VAT, margin and financial position become visible and exportable | Artisan approves release to accountant or funder |
| Platform assurance | Access, cases, security events, configuration and high-risk actions are governed | Seven-tier administration model with separation of duties |

### 3. Data architecture

Supabase Authentication is the authoritative identity source. PostgreSQL stores the authoritative business record, with row-level security enforcing tenant isolation.

The principal information objects are:

- Identity, profile, tenant, membership and platform-administrator assignment.
- Client request, reference image metadata, AI run, assumptions and human approval.
- Artisan profile, skills, verification status and service context.
- Repair, assembly or installation project; site context; job card; bill of materials; and bill-of-material items.
- Quotation, line items, exclusions, warranty, timeline and payment terms.
- Job, milestones, checklists, evidence, variations and completion.
- Invoice, payment, expense, ledger account, journal and journal entries.
- Security event, audit record, administrative case, approval and configuration version.

Data ownership follows the transaction. Tenant data remains isolated; cross-tenant access occurs only through explicit marketplace relationships and governed workflows. AI outputs are stored as drafts with model and prompt provenance, not as unquestionable facts. Financial statements are described as **IFRS-aligned management accounts** and remain subject to accountant review rather than being represented as audited or automatically IFRS-compliant statements.

### 4. Application architecture

| Experience or service | Purpose |
| --- | --- |
| Public acquisition experience | Explains the value proposition and converts client and artisan sign-ups |
| Client workspace | Creates requests, reviews AI drafts, accepts quotations, follows evidence and receives invoices |
| Artisan production desk | Reviews job cards, edits and prices bills of materials, issues quotations, completes milestones and invoices work |
| Marketplace | Connects demand with verified artisan supply while preserving tenant boundaries |
| AI orchestration service | Uses multimodal analysis and Structured Outputs to create schema-valid drafts and explanations |
| Job and commercial services | Maintain the authoritative state transitions from brief to quote, job, completion and invoice |
| Finance workspace | Presents job margins and management accounts and exports PDF/CSV evidence packs |
| Access and security consoles | Operate RBAC, audit, SIEM-oriented telemetry and controlled administrative actions |
| Administrative portal | Manages support cases, verification, risk decisions, platform configuration and executive oversight |

### 5. Technology architecture

- **Experience layer:** React 19, TypeScript, Vite and responsive CSS.
- **Integration layer:** Axios calling authenticated, same-origin APIs.
- **Service layer:** Node.js functions deployed through Vercel.
- **Identity and data layer:** Supabase Auth, PostgreSQL and row-level security.
- **Intelligence layer:** OpenAI multimodal Responses API and Structured Outputs, invoked only on the server.
- **Security layer:** bearer-token validation, RBAC, tenant RLS, request controls, Vercel WAF capabilities, correlation IDs, audit records and SIEM-ready security events.
- **Delivery layer:** GitHub source control, automated builds and Vercel deployment.

### 6. Governance and transition architecture

The governing design principle is **AI drafts; humans decide**. A model may interpret an image, propose a scope, identify questions, draft a bill of materials, explain an invoice or summarise progress. It may not diagnose hidden damage as fact, guarantee structural safety, invent exact measurements, set a price, select an artisan, accept a quote, approve expenditure or certify accounting compliance.

High-risk platform actions require explicit role permissions, reasons, auditable records and, where configured, dual control. This enables progressive transition from controlled pilot to scaled operations without weakening tenant isolation or human accountability.

## Personas and interactions

### Commercial personas

| Persona | Primary objective | Interaction with Fixit | Interaction with other personas |
| --- | --- | --- | --- |
| Client / tenant user | Get furniture repaired, assembled or installed with less ambiguity and risk | Uploads guided photos of the furniture, purchased units and relevant room; describes the need; reviews the AI-generated brief; compares and accepts a quotation; follows milestones and receives the invoice | Chooses and contracts with the artisan; approves scope, variations and expenditure; reviews evidence |
| Artisan / artisan tenant | Win work, deliver professionally and build a credible business record | Maintains a verified profile; conducts the physical site/product check; validates measurements and the job card; edits and prices the bill of materials; issues the quote; records progress, evidence, expenses and completion; exports financial reports | Clarifies scope with the client; remains responsible for technical decisions, fixings, pricing, safety and workmanship |
| AI assistant | Reduce administrative effort and make complex information understandable | Produces constrained, traceable drafts and explanations from authorised context | Advises both parties but cannot approve, select, contract, spend or certify |
| Accountant or bookkeeper | Review and finalise reliable accounts and statutory outputs | Receives artisan-authorised PDF/CSV management reports and transaction detail | Advises the artisan and makes professional accounting adjustments outside or through future governed workflows |
| Bank or funder | Assess affordability, trading history and funding risk | Receives a consented reporting pack from the artisan | Makes an independent credit decision; receives no automatic access to tenant data |

### Platform administration personas — separate from tenants

Holding an administrative tier does not make a person a client or artisan and does not grant unrestricted access to tenant records. Tenant membership and platform administration are separate assignments.

| Administrative tier | Core purpose | Typical interaction boundary |
| --- | --- | --- |
| Tier 1 | Front-line support and triage | Handles low-risk enquiries and gathers evidence; cannot perform high-risk access or financial actions |
| Tier 2 | Operational resolution | Resolves escalated workflow and verification cases within delegated permissions |
| Tier 3 | Specialist intervention | Investigates complex technical, security or data-integrity cases with enhanced audit requirements |
| Manager | Operational approval and service oversight | Manages queues, SLAs, escalations and selected dual-control approvals |
| Executive | Enterprise performance and risk oversight | Views aggregated commercial, operational and risk indicators; does not administer routine tenant transactions |
| Auditor | Independent assurance | Receives read-oriented access to evidence, events, decisions and configuration history; does not operate the business process |
| Super admin | Restricted platform stewardship | Manages the highest-risk configuration and access controls through logged, least-privilege and preferably dual-controlled actions |

### Interaction model

```mermaid
sequenceDiagram
    participant C as Client
    participant F as Fixit platform
    participant AI as AI assistant
    participant A as Verified artisan
    participant L as Finance ledger
    participant X as Accountant / funder
    participant P as Admin control plane

    C->>F: Guided furniture, component and room photos + need
    F->>AI: Authorised multimodal analysis
    AI-->>F: Draft brief, job card and unpriced BOM
    F-->>C: Present draft, uncertainty and questions
    C->>F: Review and approve for artisan engagement
    F->>A: Structured opportunity
    A->>F: Survey site, verify units, edit BOM, price and approve quote
    F-->>C: Official quotation and terms
    C->>F: Accept quotation
    F-->>A: Job, milestones and evidence checklist
    A->>F: Progress evidence and completion
    F->>L: Invoice and double-entry posting
    F-->>C: Completion record and invoice
    A->>F: Request financial report export
    F-->>X: Artisan-authorised PDF/CSV pack
    P-->>F: Govern access, risk, audit and configuration
```

## TRL 6 position under the UCT framework

UCT describes TRLs as a maturity scale from initiated research at TRL 1 to technology that has been commercialised and in the market at TRL 9. Its software-specific table places an integrated model containing the major elements of need at TRL 5. At **TRL 6**, software requires no specialist intervention from programmers or developers, includes a basic graphical interface and, where required, follows relevant programming standards. Installation and evaluation in the actual goal environment, including demonstrated client use, appear at **TRL 7**. See the [UCT Technology Readiness Levels page](https://uct.ac.za/rci/technology-readiness-levels) and its [official TRL flyer](https://uct.ac.za/sites/default/files/media/documents/uct_ac_za/190/Technology%20Readiness%20Levels%20Flyer.pdf).

### Assessment

**Fixit is architecturally and functionally positioned as a TRL 6 candidate.** The repository contains an integrated web application rather than a concept or isolated proof of concept. Its graphical experiences cover authenticated users, tenant separation, AI-assisted workflows, marketplace records, quotations, jobs, invoices, double-entry finance, management reporting, security telemetry and administrative governance. The current implementation also distinguishes repair, assembly, installation and combined work; supports guided multi-photo analysis; and produces an installation-specific site-verification checklist.

The source architecture is consistent with the UCT software TRL 6 threshold, but the claim must remain version-specific. The current migrations and application release must be deployed, tested and shown to complete the critical journeys through the GUI without routine programmer intervention. A field pilot with representative clients is stronger evidence than the minimum TRL 6 condition and deliberately begins collecting evidence toward UCT software TRL 7.

### Business-plan wording

Use this wording once the documented pilot and independent evidence review have been completed:

> **Fixit has demonstrated Technology Readiness Level 6 under the University of Cape Town software framework. The assessed platform version provides an integrated graphical workflow that client, artisan and operational users can execute without programmer intervention. In a controlled field pilot, the platform also supported real furniture repair, assembly and installation journeys—from guided photo intake and artisan-approved bills of materials through quotation, work evidence, invoicing and artisan financial records. This client-use evidence contributes toward the subsequent UCT software readiness level; broader repeatability and commercial-scale validation remain future-stage objectives.**

Until that pilot evidence is signed off, use the more precise formulation:

> **Fixit is a TRL 6 candidate: the integrated platform and graphical workflows have been implemented and are being prepared for version-specific testing without programmer intervention. A controlled field pilot is planned to substantiate TRL 6 and generate evidence toward TRL 7.**

Do not describe the platform as “TRL 6 certified” unless UCT or another authorised assessor has formally certified it.

### Minimum TRL 6 substantiation pack

1. Deploy the assessed application, API and database migrations and record the source commit, environment, configuration, AI schema and prompt version.
2. Demonstrate every critical role journey through the GUI using normal onboarding and support materials, without a programmer operating or repairing the transaction.
3. Complete at least one traceable workflow: guided photos → AI draft → artisan site validation → artisan-priced BOM and quotation → client acceptance → milestones and evidence → completion → invoice → balanced ledger → PDF/CSV financial export.
4. Record pass/fail results, defects, usability feedback, security/audit events and every programmer intervention; a rescued scenario only counts after a clean retest.
5. Demonstrate tenant isolation and the separation of client/artisan roles from all seven administrative tiers.
6. Retain pseudonymised screenshots, correlation IDs, test scripts, participant acceptance and a signed evidence-to-TRL assessment.
7. Document limitations: AI uncertainty, artisan inspection responsibility, management-account status, small pilot sample and deferred functions.

## Proposed Fixit–Sehlahlana cupboard assembly and installation pilot

### Executive purpose

Fixit proposes a controlled 12-week field pilot with **Sehlahlana Trading & Projects cc** in which representative clients use Fixit to arrange the assembly and installation of kitchen units, bedroom cupboards and other purchased furniture. The pilot expands Fixit from furniture repair and maintenance into a broader furniture-care platform covering repair, assembly and fitted installation.

The end-to-end pilot journey is:

> Partner referral → guided room and product photos → AI-generated work brief, job card, site checklist and draft BOM → artisan site validation → priced quotation → client approval → evidence-backed installation → snag resolution and handover → invoice → artisan ledger and management reporting

Sehlahlana publicly describes residential building, renovation, installation and project-coordination capabilities, making it a plausible field context. Its public website does **not** specifically state that it sells or installs kitchen or bedroom cupboards. The cupboard programme, customer pipeline and commercial relationship must therefore be confirmed directly before either organisation presents the pilot as agreed. See [Sehlahlana Trading & Projects](https://sehlahlanatrading.co.za/) and its [services page](https://sehlahlanatrading.co.za/services.html).

### Pilot objectives

1. Demonstrate that the deployed Fixit application can be operated through its GUI without routine programmer intervention, substantiating the UCT software TRL 6 condition.
2. Generate real-client evidence relevant to UCT software TRL 7.
3. Validate `repair`, `assembly`, `installation` and `repair_and_installation` service journeys.
4. Test guided multi-photo capture of kitchen units, bedroom cupboards, components, room conditions and access routes.
5. Measure whether AI produces useful, schema-valid briefs, job cards, site checks and draft BOMs.
6. Confirm that artisans correct the AI output, verify dimensions and conditions, price the BOM and retain responsibility for the installation method and safety.
7. Confirm that clients approve scope, variations and expenditure.
8. Validate quote-to-job-to-invoice traceability, balanced ledger postings and management-report exports.
9. Verify tenant isolation, RBAC, auditability and separation of tenant users from all seven administrative tiers.
10. Produce a version-specific, independently reviewable TRL evidence pack.

### Scope

Included:

- Kitchen base, wall and tall-unit assembly and installation.
- Bedroom wardrobes, fitted cupboards and freestanding cupboards.
- Assembly-only furniture already purchased by a client.
- Other-room furniture installation within participating artisans' verified competence.
- Room-overview, wall-elevation, access-route, delivered-component, product-label, progress and completion photos.
- Site surveys, verified measurements, product instructions, supplied-part checks, access restrictions and installation-risk checks.
- Draft BOMs for hardware, anchors, fasteners, fillers, trims, sealants, shims, protection materials and approved additions.
- Artisan quotations, client approvals, variations, milestones, evidence, snagging, handover and invoicing.
- Artisan job costing, ledger posting and PDF/CSV management-account exports.

Excluded unless separately authorised:

- Manufacture of bespoke cabinetry.
- Structural alterations or design certification.
- Electrical, plumbing or gas work by persons not authorised for those trades.
- Work where the supporting structure or concealed services cannot be safely assessed.
- Autonomous AI measurements, fixing selection, safety decisions, pricing or expenditure approval.
- Any claim that platform-generated management accounts are audited statements.
- Statistical proof of national product-market fit.

### Assumptions requiring written partner confirmation

- Sehlahlana agrees to participate and can introduce eligible clients.
- The product supplier, order documentation, component lists and installation instructions can be provided to the client and assigned artisan.
- The parties agree whether units are supplied by Sehlahlana, a third party or another channel.
- Geography, client volumes and the kitchen/bedroom/assembly mix are viable.
- Responsibility for delivery, component completeness, scheduling and site readiness is explicit.
- The contracting party, payment flow, deposits, fees, VAT, cancellation and refund rules are agreed.
- Product defects, missing parts, site defects, workmanship, warranties and rectification have named owners.
- Artisan competence, vetting, insurance, tools, PPE and safety obligations are verified.
- Data-sharing roles and permission to name Sehlahlana in investor materials are documented.

A signed pilot charter, commercial schedule, data-processing agreement and responsibility matrix are entry conditions—not pilot outputs.

### Participant and scenario design

The proposed cohort is **18 scheduled jobs**, targeting at least **15 completed and evaluable jobs** across at least **12 client sites**, supported by **five to eight verified artisans**. The mix should include at least four kitchen installations, four bedroom-cupboard installations, three assembly-only jobs and two other representative furniture installations. At least one missing/damaged-component exception, one site-risk stop or rescope, two client-approved variations and one cancellation/postponement exercise should also be recorded.

The sample is purposive, not statistically powered. It provides repeated execution across materially different journeys while remaining small enough for close safety and evidence supervision. It supports a technical-readiness conclusion, not national market-rate or defect-rate claims.

| Scenario | Minimum coverage | Required evidence |
| --- | ---: | --- |
| Kitchen-unit installation | 4 completed jobs | Site survey, verified measurements, BOM revision, quotation, fixing evidence and handover |
| Bedroom-cupboard installation | 4 completed jobs | Room/access photos, alignment and fixing checklist, snagging and completion evidence |
| Assembly-only purchased furniture | 3 completed jobs | Component inventory, instructions, missing-part check and client acceptance |
| Other-room installation | 2 completed jobs | Correct work/area routing and artisan validation |
| Missing or damaged component | At least 1 | Exception classification, notification and approved resolution |
| Unsafe or unsuitable site condition | At least 1 natural event or tabletop exercise | Stop-work/rescope decision; never manufacture an unsafe condition |
| Client-approved variation | At least 2 | Revised scope, time/cost impact and explicit client approval |
| Access-control and finance reconciliation | Every release/completed job | Cross-tenant denial, role tests, linked records and balanced journals |

### Product change workstream

The current codebase now establishes the first installation-specific foundation:

- Work types for repair, assembly, fitted installation and combined repair/installation.
- Up to four browser-compressed input photos covering the product and surrounding room.
- Kitchen, bedroom and other installation-area classification.
- Structured AI site assessment covering unit status, component completeness, surfaces/substrates, visible services, access and mandatory artisan checks.
- Installation-oriented prompts that prohibit authoritative image-based measurement, anchor, load, concealed-service and safety conclusions.
- Persistent work type, installation area, photo count and site-assessment metadata through a forward Supabase migration.
- Generic work-card language in the client and artisan experience, while retaining human-approved BOM, quotation, milestone, invoice and ledger gates.

Before field launch, the pilot release must additionally complete and test:

- A secure evidence-photo store with categories, retention and tenant-scoped access.
- Product/order references, component inventory and client-supplied versus artisan-supplied BOM flags.
- Artisan-verified measurement records with value, unit, source and verification status.
- Variation orders with reason, time/cost effect and explicit client approval.
- Missing-part, product-damage, site-condition and installation-defect workflows.
- Handover acceptance, snag lists, warranty and rectification states.
- Connectivity-safe capture or a documented contingency for low-connectivity sites.

### Twelve-week plan and gates

| Phase | Timing | Activities | Exit criterion |
| --- | --- | --- | --- |
| 0. Mobilise | Weeks 0–1 | Confirm partner, scope, responsibility, commercial model, privacy roles and evaluator | Signed charter; no unresolved ownership, liability or data blocker |
| 1. Extend and harden | Weeks 1–3 | Complete installation data, evidence, variation, handover and reporting controls | Production candidate passes functional, migration and security tests |
| 2. UAT and readiness | Week 4 | Dry runs, artisan training, safety exercises, browser/device checks and support rehearsal | Release approved; participants and first sites ready |
| 3. Cohort A | Weeks 5–6 | Complete first five jobs under close observation | No critical safety/security issue; core GUI works without programmer intervention |
| 4. Midpoint gate | End of Week 6 | Review defects, AI edits, support, incidents and feedback | Steering committee continues, remediates or stops |
| 5. Cohort B | Weeks 7–9 | Complete remaining jobs and required scenario mix | Minimum evaluable sample and coverage achieved |
| 6. Retest and close work | Week 10 | Retest fixes, close snags and reconcile invoices, journals and reports | No open critical defect; evidence complete |
| 7. Assess and report | Weeks 11–12 | Independent review, evidence matrix, lessons and next-stage decision | Signed report and formal go/no-go decision |

Any programmer intervention that rescues a critical field transaction must be logged. That transaction counts only after the corrected release completes a clean retest.

### Roles and accountability

| Activity | Accountable | Responsible | Consulted or informed |
| --- | --- | --- | --- |
| Pilot outcome and budget | Fixit sponsor | Pilot manager | Sehlahlana sponsor and steering committee |
| Client pipeline | Sehlahlana sponsor | Sehlahlana operations lead | Fixit pilot manager |
| Platform release | Fixit product owner | Engineering and AI team | Security, artisans and evaluator |
| Privacy controls | Appointed Information Officer/responsible party | Privacy and security leads | Partner, legal adviser and participants |
| Installation method and site safety | Lead artisan | Assigned artisan team | Client, supplier and pilot manager |
| BOM and quotation | Assigned artisan | Assigned artisan | Client approves scope and expenditure |
| Financial configuration | Fixit finance owner | Engineering and accounting adviser | Artisan and partner finance lead |
| TRL assessment | Independent evaluator | Independent evaluator | Sponsors, product owner and participants |

Tenant and platform-administrator assignments remain separate. Tier 1 supports routine queries; Tier 2 handles authorised operational exceptions; Tier 3 investigates complex integrity or security matters; managers supervise queues and controlled approvals; executives receive aggregated performance and risk; auditors receive read-oriented evidence; and super admins manage restricted configuration through logged, preferably dual-controlled actions. No administrator may accept a tenant quotation, approve a variation or authorise tenant expenditure.

### Site survey and safety controls

The client is guided to photograph the whole room, installation wall, floor/ceiling junction, access route, visible services, delivered packaging, product labels, component lists and visible damage. The application warns against capturing people, identity documents, security-system details or unrelated private possessions.

Before final pricing or work, the responsible artisan must physically verify dimensions and fit; product instructions and component count; substrate, level and plumb; anchoring requirements; visible/detected services; moisture and clearances; delivery and lifting needs; site protection; occupants and access; and required tools, PPE and competent trades. Work stops if utilities cannot be located, substrate suitability is uncertain, required parts/instructions are missing, hazardous material is suspected or a cost/time variation lacks client approval. AI never overrides stop-work authority.

### Privacy and data governance

Home images, addresses, contact details, invoices and location metadata may identify participants. Before recruitment, Fixit and Sehlahlana must determine their respective responsible-party/operator roles, issue clear collection notices, agree authorised processing and retention, minimise images and metadata, restrict access by tenant and role, assess cross-border/subprocessor arrangements, and define access, correction, deletion and security-compromise procedures. Optional research, publicity or model-improvement consent must remain separate from processing necessary to deliver the contracted service. The final design should be approved by the appointed Information Officer or legal adviser against South Africa's [Protection of Personal Information Act 4 of 2013](https://www.justice.gov.za/legislation/acts/2013-004.pdf).

### Proposed acceptance metrics

These thresholds must be ratified before recruitment and reported without retrospective softening:

- 100% of critical functions are available through the deployed GUI.
- At least 90% of evaluable jobs complete the core workflow without programmer intervention; failed core scenarios require a clean retest.
- At least 80% of participants complete assigned core tasks with onboarding and ordinary support materials.
- 100% of AI outputs are schema-valid or safely rejected; 100% of published briefs, BOMs, quotes and variations have the required human approvals.
- Zero AI-generated price, exact measurement, structural conclusion, anchor choice or expenditure decision is treated as authoritative.
- At least 80% of participating artisans rate the AI draft as a useful starting point; all material corrections and omissions remain in the evidence set.
- 100% of accepted quotes create correctly linked jobs and milestones; every completed job has required evidence and handover.
- 100% of journals balance and reconcile to the approved quote plus approved variations; reports remain labelled management information.
- 100% of tenant-isolation and RBAC cases pass; zero confirmed cross-tenant disclosure.
- 100% of field teams complete pre-task site, component and safety checks; a serious safety or privacy incident pauses the pilot.

Conversion, time-to-quote, average job value, margin, cancellation, variation, snag, revisit, satisfaction and support effort should be measured as commercial learning indicators, not used as TRL pass/fail measures.

### Final evidence pack

The pack must include the signed charter and responsibility matrix; commercial and data-processing agreements; privacy notices and consent records; safety plan and competency evidence; version manifest; architecture/data-flow diagram; UAT and security results; participant/scenario matrix; traceable records for each job; support interventions and defects; AI-quality register; financial reconciliation; representative exports; incidents, stop-work events, snags and handovers; participant feedback; KPI results including failures; an independent evidence-to-TRL matrix; steering minutes; and the signed readiness decision with limitations and the TRL 7/8 roadmap.

### Go/no-go rules

Do not launch field work if the partner or payment model is unresolved, privacy agreements are incomplete, critical RLS/RBAC tests fail, the production release is unstable, artisan competence/safety/insurance is unverified, the participant pipeline is not credible, or the core workflow requires programmer operation.

Pause the pilot for a serious safety or privacy incident, cross-tenant access, AI/workflow behaviour that could cause unsafe work, excessive Cohort A failure, or commercial ambiguity that exposes a client to unauthorised cost. A positive readiness decision requires the planned sample and scenario coverage, clean retests, reconciled records, closure of critical issues and signed independent assessment. Failure requires remediation and retest, not a weaker threshold.

### Pilot-status wording

Before execution:

> **Fixit is preparing a controlled pilot with Sehlahlana Trading & Projects cc to substantiate software TRL 6 and generate evidence toward TRL 7. The proposed pilot will validate the complete furniture assembly and installation workflow with representative clients and artisans in the intended environment. The relationship, scope and participant pipeline remain subject to written partner confirmation.**

After successful completion and independent review:

> **Fixit has demonstrated Technology Readiness Level 6 under the University of Cape Town software framework. The assessed platform version provides an integrated graphical workflow that users can execute without programmer intervention. In a controlled pilot with Sehlahlana-referred clients, Fixit also supported real kitchen, bedroom and other furniture assembly and installation journeys from guided photo intake and artisan-approved BOMs through quotation, installation evidence, invoicing and artisan financial records. This field use provides evidence toward UCT software TRL 7; broader repeatability and commercial-scale validation remain next-stage objectives.**

## Investor proposition

Fixit's defensibility is the integration of three normally separate systems: a vertical furniture-care marketplace for repair, assembly and installation; an AI-assisted job operating system; and an artisan financial-record layer. Each completed job can improve trust, operational evidence and financial visibility without removing human accountability. The proposed pilot is therefore more than a readiness exercise: it is the first measurable proof that clients, partner operations, artisans and the platform can complete the same governed value stream and create commercially useful records together.

