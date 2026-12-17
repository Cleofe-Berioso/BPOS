# BPOS User's Guide
**Business Permit Online System (BPOS) — Municipality of Enrique B. Magalona, Negros Occidental (6118)**

This single-file manual is the complete, code-verified user's guide for the **Business Permit Online System (BPOS)**. Every portal navigation label, wizard step, input field category, validation rule, document requirement, fee computation rule, status transition, and printable document described below comes directly from the system's source code (`src/**`).

---

## Table of Contents
1. [System Overview & User Roles](#1-system-overview--user-roles)
2. [Authentication, Registration & Account Security](#2-authentication-registration--account-security)
   - [2.1 Applicant Registration (`/register`)](#21-applicant-registration-register)
   - [2.2 Mandatory First-Login Profile Picture Setup (`/applicant/profile-picture/setup`)](#22-mandatory-first-login-profile-picture-setup-applicantprofile-picturesetup)
   - [2.3 Signing In (`/login`) & Role Redirects](#23-signing-in-login--role-redirects)
   - [2.4 Forgot Password Recovery (`/forgot-password`)](#24-forgot-password-recovery-forgot-password)
3. [End-to-End Application Lifecycle & Status Reference](#3-end-to-end-application-lifecycle--status-reference)
4. [Applicant Portal (`/applicant/*`)](#4-applicant-portal-applicant)
   - [4.1 Sidebar Navigation & Header](#41-sidebar-navigation--header)
   - [4.2 Applicant Dashboard (`/applicant/dashboard`) & 1-Year Permit Validity](#42-applicant-dashboard-applicantdashboard--1-year-permit-validity)
   - [4.3 Filing a New Business Permit Application (`/applicant/application/new`)](#43-filing-a-new-business-permit-application-applicantapplicationnew)
   - [4.4 Filing a Business Permit Renewal (`/applicant/application/renewal`)](#44-filing-a-business-permit-renewal-applicantapplicationrenewal)
   - [4.5 Filing a Business Closure Application (`/applicant/application/closure`)](#45-filing-a-business-closure-application-applicantapplicationclosure)
   - [4.6 My Applications & Application Details (`/applicant/my-applications`)](#46-my-applications--application-details-applicantmy-applications)
   - [4.7 Tax Order of Payment (TOP) & Submitting Payment (`/applicant/top`)](#47-tax-order-of-payment-top--submitting-payment-applicanttop)
   - [4.8 Business Location, Notifications, Profile & Printable Certificates](#48-business-location-notifications-profile--printable-certificates)
5. [BPLO Portal (`/bplo/*`)](#5-bplo-portal-bplo)
   - [5.1 Sidebar Navigation & Dashboard (`/bplo/dashboard`)](#51-sidebar-navigation--dashboard-bplodashboard)
   - [5.2 Applications Queue & Tabbed Requirement Review (`/bplo/applications`)](#52-applications-queue--tabbed-requirement-review-bploapplications)
   - [5.3 Assessment & Fees (`/bplo/assessment-fees`)](#53-assessment--fees-bploassessment-fees)
   - [5.4 Payment Verification (`/bplo/payment-verification`)](#54-payment-verification-bplopayment-verification)
   - [5.5 Permit Issuance & Release (`/bplo/permit-issuance`)](#55-permit-issuance--release-bplopermit-issuance)
   - [5.6 Business Map (`/bplo/business-map`) & BPLO Profile (`/bplo/profile`)](#56-business-map-bplobusiness-map--bplo-profile-bploprofile)
6. [Department Head Portal (`/department-head/*`)](#6-department-head-portal-department-head)
   - [6.1 Sidebar Navigation & Dashboard (`/department-head/dashboard`)](#61-sidebar-navigation--dashboard-department-headdashboard)
   - [6.2 Application Approvals (`/department-head/application-approval`)](#62-application-approvals-department-headapplication-approval)
   - [6.3 Inspection Verification (`/department-head/inspection-verification`)](#63-inspection-verification-department-headinspection-verification)
   - [6.4 Flagged Cases / Permit to Revoke (`/department-head/permit-to-revoke`)](#64-flagged-cases--permit-to-revoke-department-headpermit-to-revoke)
   - [6.5 Settlement Management (`/department-head/settlement-management`)](#65-settlement-management-department-headsettlement-management)
   - [6.6 Compliant List & Restrictions List](#66-compliant-list--restrictions-list)
7. [JIT Inspector Portal (`/jit/*`)](#7-jit-inspector-portal-jit)
   - [7.1 Sidebar Navigation & Dashboard (`/jit/dashboard`)](#71-sidebar-navigation--dashboard-jitdashboard)
   - [7.2 Inspect a Business (`/jit/inspect-a-business`)](#72-inspect-a-business-jitinspect-a-business)
   - [7.3 No Permit Record & Printable Notice (`/jit/no-permit-record`)](#73-no-permit-record--printable-notice-jitno-permit-record)
   - [7.4 Business Map (`/jit/business-map`) & Inspector Profile / Accountability (`/jit/profile`)](#74-business-map-jitbusiness-map--inspector-profile--accountability-jitprofile)
8. [IT Administrator Portal (`/superadmin/*`)](#8-it-administrator-portal-superadmin)
   - [8.1 Sidebar Navigation & Dashboard (`/superadmin/dashboard`)](#81-sidebar-navigation--dashboard-superadmindashboard)
   - [8.2 Applications Audit Directory (`/superadmin/applications`)](#82-applications-audit-directory-superadminapplications)
   - [8.3 Activity Log / Audit Trail (`/superadmin/activities`)](#83-activity-log--audit-trail-superadminactivities)
   - [8.4 System Reports Hub, CSV Exports & 7 Printable Reports (`/superadmin/reports`)](#84-system-reports-hub-csv-exports--7-printable-reports-superadminreports)
   - [8.5 User Management (`/superadmin/users`)](#85-user-management-superadminusers)
   - [8.6 System Fee & Inspection Cycle Settings (`/superadmin/settings`)](#86-system-fee--inspection-cycle-settings-superadminsettings)
9. [Complete Printable Documents Reference](#9-complete-printable-documents-reference)
10. [Frequently Asked Questions (Troubleshooting)](#10-frequently-asked-questions-troubleshooting)
11. [System Setup & Commands (For Administrators / Developers)](#11-system-setup--commands-for-administrators--developers)

---

## 1. System Overview & User Roles

BPOS digitizes the end-to-end municipal business licensing workflow of **Enrique B. Magalona, Negros Occidental (Zip Code `6118`)** across five role-based portals:

| Role Code | Portal Label | Default Home Route | Core Responsibilities |
|---|---|---|---|
| `APPLICANT` | **Applicant Portal** | `/applicant/dashboard` | Register account, file **New**, **Renewal**, and **Closure** applications, upload documentary requirements, view/print **Tax Order of Payment (TOP)**, submit Official Receipt (OR) payment proof, track 1-year permit validity, and print official permits/certificates. |
| `BPLO` | **BPLO Portal** (`BPLO Official`) | `/bplo/dashboard` | Review submitted applications, validate requirement documents in tabs, endorse to Department Head, assess fees and generate **TOP**, verify OR payments, prepare/release permits and closure certificates, and verify pinned map locations. |
| `DEPARTMENT_HEAD` | **Department Head Portal** | `/department-head/dashboard` | Perform final approval of applications (`Approve`, `Return for Correction`, `Reject`), verify JIT field inspections (`Compliant` vs. `Non-Compliant` with type and severity), decide permit revocations on flagged cases, and record compliance settlements. |
| `JIT` | **JIT Inspector Portal** | `/jit/dashboard` | Conduct field inspections on active released businesses using the 8-item post-audit checklist, review declared inputs (including employee residency counts), issue **No-Permit Tickets (`NP-YYYY-NNNNNN`)** with official notices, and maintain inspector accountability logs. |
| `SUPER_ADMIN` | **IT Administrator Portal** (`IT Administrator`) | `/superadmin/dashboard` | Read-only monitoring of all applications, system-wide **Audit Trail**, **Reports Hub** (with KPI/Transaction **View** modals and 7 printable/CSV reports), **User Management** (create/disable BPLO & JIT accounts, reset JIT/Department Head passwords), and **System Settings** (fee schedules, penalties, renewal extensions, and JIT inspection cycles). |

---

## 2. Authentication, Registration & Account Security

### 2.1 Applicant Registration (`/register`)
Only **Applicants** self-register through `/register`. Staff accounts are provisioned by the IT Administrator or system seed.

1. **Step 1 — `1. Details` (`"Create Account"` — `"Register as an applicant to start filing permits."`)**:
   - **Category 1: `"Personal Information"`**
     - **`First Name *`** (required, max 50 characters, auto-capitalizes words)
     - **`Middle Name`** (optional, max 50 characters, auto-capitalizes words)
     - **`Last Name *`** (required, max 50 characters, auto-capitalizes words)
     - **`Suffix`** (optional, max 10 characters, e.g., `Jr. / Sr. / III`)
   - **Category 2: `"Contact & Account Security"`**
     - **`Email Address *`** (required, valid email up to 255 characters)
     - **`Contact Number *`** (required, 11-digit Philippine mobile number matching `09XXXXXXXXX`; automatically normalizes `+639...` or `639...` inputs)
     - **`Password *`** (required, minimum **8 characters**, must include at least one **uppercase letter**, one **lowercase letter**, one **number**, and one **symbol**)
     - **`Confirm Password *`** (must match `Password`)
   - Click **`"Send Verification OTP"`**.
2. **Step 2 — `2. Verify` (`"Verify Your Email"`)**:
   - A 6-digit one-time passcode (OTP) is emailed to your address (`POST /api/auth/register/send-otp`) with a **60-second** resend cooldown timer.
   - Enter the 6 digits into the OTP boxes (supports pasting a 6-digit code) and click **`"Verify & Create Account"`**.
   - Use **`"Resend OTP"`** after the countdown if needed, or **`"Back to registration form"`** to edit your details.
3. **Step 3 — `3. Done` (`"Registration Successful"`)**:
   - Click **`"Go to Login"`** (`/login`).

### 2.2 Mandatory First-Login Profile Picture Setup (`/applicant/profile-picture/setup`)
Every route in the Applicant Portal checks whether your account has a profile photo (`GET /api/applicant/profile-picture`). If no photo is set yet, you are automatically redirected to **`/applicant/profile-picture/setup`** (`"Complete Profile Picture"`):
- Click **`"Open Camera"`** → **`"Capture"`** to take a live photo using your device camera, **OR** click **`"Choose Image"`** to upload a photo from your device.
- **Accepted image formats**: `JPG`, `PNG`, or `WEBP` up to **`5 MB`**.
- Click **`"Save Profile Picture"`** to proceed to your destination page (or `/applicant/dashboard`).

### 2.3 Signing In (`/login`) & Role Redirects
1. Open **`/login`** (`"Sign In"`):
   - Enter your **`Email address`** and **`Password`** (click the eye icon to show/hide password).
   - Optional: Check **`"Remember me"`** to persist your session cookie for **30 days**.
   - Click **`"Sign In"`**, or click **`"Continue with Google"`** for Google sign-in.
2. **IT Administrator (`SUPER_ADMIN`) 2-Step Login OTP**:
   - When an active `SUPER_ADMIN` signs in with a valid password, the system sends a 6-digit security code to their email and opens **`"IT Administrator Security — Verify Login OTP"`**.
   - Enter the 6-digit code and click **`"Verify & Sign In"`** (or **`"Resend OTP"`** after the cooldown).
3. **Disabled Account & Session Messages**:
   - Disabled accounts cannot sign in and receive: *"Your account has been disabled. Please contact the system administrator."*
   - Expired sessions display: *"Your session is no longer valid. Please sign in again."*

### 2.4 Forgot Password Recovery (`/forgot-password`)
1. **Step 1 — `"Enter Your Email"`**: Enter your **`Account Email`** and click **`"Send OTP"`**.
2. **Step 2 — `"Enter Your OTP"`**: Enter the **`6-Digit OTP Code`** sent to your email (valid for **10 minutes**) and click **`"Verify OTP"`** (or click **`"Didn't receive the code? Request a new one"`**).
3. **Step 3 — `"Set New Password"`**: Enter **`New Password`** and **`Confirm Password`** (must meet the 8-character uppercase/lowercase/number/symbol policy) and click **`"Reset Password"`**.
4. **Step 4 — `"Password Reset Successful!"`**: Automatically redirects you to `/login` after 2 seconds (or click **`"Back to Sign In"`**).

---

## 3. End-to-End Application Lifecycle & Status Reference

```
[Applicant] Draft ──► Submitted
                         │
                         ▼
[BPLO]             Under Review ──(Return)──► Returned for Correction ──(Resubmit)──► Submitted
                         │
                         ▼ (All required documents must be marked "Valid")
[Dept. Head]  Department Head Review ──(Approve)──► Department Head Approved
                         │
                         ▼
[BPLO]               Assessed (Draft Fee Assessment)
                         │
                         ▼ (Generate TOP: TOP-YYYY-NNNNN)
[Applicant]     Approved for Payment ──(Submit OR # + Receipt Proof)──► [BPLO Payment Verification]
                         │
                         ▼ (Approve / Verify Payment)
[BPLO]                 Paid
                         │
                         ▼ (Prepare Permit / Certificate + SMS Alert)
[BPLO]              For Release
                         │
                         ▼ (Release Permit / Certificate — starts 1-Year Validity)
[System]             Released ──(After 1 full calendar year from issuance)──► For Renewal
```

| UI Status Badge | Database Status | Meaning & Next Action |
|---|---|---|
| **`Draft`** | `DRAFT` | Saved by the applicant; not yet submitted to BPLO. Applicant can continue editing or delete the draft. |
| **`Submitted`** | `SUBMITTED` | Filed by the applicant and waiting in the BPLO Applications Queue. |
| **`Under Review`** | `UNDER_REVIEW` | BPLO is reviewing application details and validating uploaded requirements. |
| **`Returned for Correction`** | `RETURNED_FOR_CORRECTION` | Returned by BPLO or Department Head with remarks. Applicant must fix the flagged fields/documents and resubmit. |
| **`Department Head Review`** | `DEPARTMENT_HEAD_REVIEW` | Endorsed by BPLO after all required documents are marked **Valid**; awaiting Department Head decision. |
| **`Department Head Approved`** | `DEPARTMENT_HEAD_APPROVED` | Approved by the Department Head; queued for BPLO Fee Assessment. |
| **`Assessed`** | `ASSESSED` | BPLO has saved a draft fee computation; awaiting TOP generation. |
| **`Approved for Payment`** | `APPROVED_FOR_PAYMENT` | Official **Tax Order of Payment (`TOP-YYYY-NNNNN`)** is generated. Applicant pays at the cashier and submits the 7-digit OR number and payment proof online (or requests re-assessment). |
| **`Paid`** | `PAID` | BPLO has verified the applicant's payment proof; queued in Permit Issuance for preparation. |
| **`For Release`** | `FOR_RELEASE` | BPLO has prepared the Permit (`YYYY-NNNNNN`) or Closure Certificate (`CC-YYYY-NNNNN`) and sent an SMS notification to the applicant. |
| **`Released`** | `RELEASED` | Official Business Permit or Closure Certificate has been released. For `NEW` and `RENEWAL` permits, the permit is active and **valid for 1 full year** from issuance. |
| **`For Renewal`** | `RELEASED` *(past 1-year validity)* | **Automatic 1-Year Transition:** Once 1 full calendar year has elapsed since a permit's issuance date, the system automatically transitions its display status to **`For Renewal`** and unlocks renewal filing. |
| **`Rejected`** | `REJECTED` | Application was rejected by BPLO or the Department Head with remarks. |
| **`Revocation Review`** | `REVOCATION_REVIEW` | Active permit was verified **Non-Compliant** after a JIT inspection and is awaiting the Department Head's revocation or settlement decision. |
| **`Revoked`** | `REVOKED` | Permit revocation was approved by the Department Head; business record is marked `INACTIVE`. |

---

## 4. Applicant Portal (`/applicant/*`)

### 4.1 Sidebar Navigation & Header
- **Sidebar Menu**:
  - **`Dashboard`** (`/applicant/dashboard`)
  - **`Applications`** *(collapsible group)*:
    - **`File Application`** (`/applicant/application`)
    - **`My Applications`** (`/applicant/my-applications`)
    - **`Tax Order of Payment`** (`/applicant/top`)
  - **`Notifications`** (`/applicant/notifications`)
  - **`Profile`** (`/applicant/profile`)
- **Top Bar**: Notification bell dropdown, profile chip linking to `/applicant/profile`, and **`"Sign Out"`**.

### 4.2 Applicant Dashboard (`/applicant/dashboard`) & 1-Year Permit Validity
1. **`"Action Required Now"`** (4 operational queue cards):
   - **`Returned for Correction`** → `"Open applications"` (`/applicant/my-applications`)
   - **`Pending Applications`** → `"Track progress"` (`/applicant/my-applications`)
   - **`Processing`** (`Approved for Payment`, `Paid`, `For Release`) → `"Review status"` (`/applicant/my-applications`)
   - **`Draft / New Filing`** → `"Go to filing"` (`/applicant/application`)
2. **`"Application Summary"`** (6 KPI cards):
   - `Total Applications`, `Pending Applications`, `Returned Applications`, `Processing Applications`, `Released Permits`, and `Closure Applications`.
3. **`"Permit Validity Tracking"` (1-Year Rule & Countdown)**:
   - Displays **`Active Permit Validity Remaining`** (`0–365` days gauge), **`Permit Number`**, and **`Validity State`**.
   - **While under 1 year (`Active`)**: Shows `"Active ({daysRemaining}d left)"` and the exact date when the permit will automatically transition to **`For Renewal`**. Renewal is locked during this 1-year validity period.
   - **Once 1 year has passed (`For Renewal`)**: Automatically updates **`Validity State`** to **`"For Renewal"`** and displays a warning banner **`"Permit is now For Renewal (1-Year Term Completed)"`** with a **`"Proceed to Renewal"`** button (`/applicant/application/renewal`).
4. **`"Latest Application Status"` & `"Application Progress Overview"`**:
   - Shows a context-aware **Next Action** card (e.g., `"Continue Filing"`, `"Review & Resubmit"`, `"Open Tax Order of Payment"`, `"Renew Business Permit"`, `"View Business Permit"`, or `"View Closure Certificate"`) and the 7-stage visual progress bar (`Submitted` → `BPLO Review` → `Department Head Approval` → `Assessment` → `Payment` → `For Release` → `Released`).

---

### 4.3 Filing a New Business Permit Application (`/applicant/application/new`)
Navigate to **`Applications` → `File Application` → `New Application`**. The wizard has **5 steps**:

#### Step 1 (`Business Information`)
Fields are aligned and organized into **5 categories**:
1. **`Business Identity & Registration`**
   - **`Business Type *`**: `Sole Proprietorship`, `One Person Corporation`, `Corporation`, `Partnership`, or `Cooperative`.
   - **Registration Number *(dynamic by Business Type)* **`*`**:
     - `Sole Proprietorship` → **`DTI Registration Number *`** (7 digits, e.g., `1234567`)
     - `Partnership` / `Corporation` / `One Person Corporation` → **`SEC Registration Number *`** (format `CSYYYY-NNNNN`, e.g., `CS2026-12345`)
     - `Cooperative` → **`CDA Registration Number *`** (format `XXXX-XXXXXXXXXX`, e.g., `9520-1234567890`)
   - **`TIN *`**: 9 to 15 digits (hyphens allowed, e.g., `123-456-789-000`).
     - *Real-time uniqueness check*: If the Registration Number or TIN already exists on an active record, the field displays **`"This already exist"`**.
   - **`Business Name *`** (max 50 chars) & **`Trade Name *`** (max 50 chars).
   - **`Corporation Nationality *`** *(shown only for `Corporation` or `One Person Corporation`)*: `Filipino` or `Foreign`.
2. **`Owner Information`** *(for Sole Proprietorship)* or **`President / Officer-in-Charge Information`** *(for OPC, Corporation, Partnership, Cooperative)*
   - **`First Name *`**, **`Middle Name`**, **`Surname *`**, **`Suffix`**, **`Sex`** (`Male`, `Female`, `Prefer not to say`), and **`Nationality *`**.
3. **`Contact Information`**
   - **`Email *`**, **`Mobile Number *`** (`09XXXXXXXXX`), and **`Telephone Number`** (optional, min 7 digits).
4. **`Main Office Address`**
   - **`Main Office Country *`** (defaults to `Philippines`), **`Main Office Province / State *`**, **`Main Office City / Municipality *`**, **`Main Office Barangay *`** (for Philippines, via PSGC selector) or **`Main Office Street / Address Line *`** (for international), **`Main Office Zip Code`**, and read-only **`Main Office Address (Auto-generated)`**.
5. **`Business Address & Location (Place of Operation)`**
   - Fixed to **`Philippines`**, **`Negros Occidental`**, **`Enrique B. Magalona`**, Zip Code **`6118`**.
   - Optional checkbox **`"Use Main Office Barangay for Business Address"`** (enabled only if Main Office is in E.B. Magalona).
   - **`Barangay`** (select from the 23 barangays of E.B. Magalona), **`Business Street / Purok / Building / Unit (Optional)`**, and **`Business Address *`**.
   - **`Mapping Pinning *`**: Click on the interactive map to pin the exact business coordinates inside E.B. Magalona boundaries (`isWithinEbMagalona`).

#### Step 2 (`Business Operation`)
Organized into **3 cards** with categorized field groups:
1. **Card: `"Operations and Staffing"`**
   - **`Business Classification & Activity`**:
     - **`Line of Business *`** (Note: `"Bank"` is excluded for New applications).
     - **`Business Activity *`**: `Main Office`, `Branch Office`, `Admin Office Only`, `Warehouse`, or `Others, please specify` (which reveals **`Please specify business activity *`**).
   - **`Regulatory Classifications`**:
     - Checkboxes for **`Market business`**, **`Agriculture-related business`**, and **`Liquor/Tobacco business`** *(includes notice: `"If selected, BPLO will automatically apply the required 25% surcharge during assessment."`)*.
   - **`Premises & Floor Area`**:
     - **`Business Area *`** (sq.m.) and **`Total Floor Area *`** (sq.m.).
   - **`Financial Declaration`**:
     - **`Capital Investment *`** (must be `> 0`) and **`Asset Size *`** (`>= 0`).
   - **`Workforce Headcount`**:
     - **`Total Employees *`**, **`Male Employees *`**, and **`Female Employees *`**.
   - **`Employee Residency`**:
     - **`Employees Residing within Municipality *`** (`employeesWithinMunicipality`, required non-negative integer).
     - **`Residents Not Residing in E.B. Magalona`** (`employeesOutsideMunicipality`, non-negative integer).
   - **`Delivery Vehicles`**:
     - **`Van / Truck *`** and **`Motorcycle *`**.
2. **Card: `"Property and Tax Declaration"`**
   - **`Property Ownership *`**: `Owned` or `Not Owned`.
   - **`Tax Declaration Number *`** (format e.g. `2026-18045-00001`).
   - **`Property Identification Number *`** (auto-formatted PIN, e.g. `180-08-002-001-001`).
3. **Card: `"Tax Incentives"`**
   - **`Tax Incentives from Government Entity *`**: `Yes` or `No`. If `Yes`, enter **`Tax Incentive Details *`**.

#### Step 3 (`Document Upload`)
- **File Rules**: `PDF`, `JPG`, `PNG`, or `WEBP`; up to **`10 MB`** per file (`4.2 MB` combined per single pending submit batch; use **`"Save Draft"`** to upload in batches if needed).
- **Affidavit in Lieu Rule**: Any clearance requirement can be satisfied either by uploading that clearance or by uploading an **`"Affidavit in lieu of {Clearance}"`**.
- **Required Documents for `NEW` Application**:
  - **9 Base Documents**:
    1. `Location Plan / Sketch`
    2. `Zoning Clearance`
    3. `Sanitary Clearance`
    4. `Environment Clearance`
    5. `Engineering Clearance/ Affidavit (Required)`
    6. `BFP Clearance`
    7. `Real Property Tax / RPT Clearance`
    8. `Assessor's Office Clearance`
    9. `WATER BILL/ Affidavit (Required)`
  - **+1 Registration Document (by Business Type)**:
    - Sole Proprietorship → `DTI Certificate`
    - OPC / Partnership / Corporation → `SEC Certificate`
    - Cooperative → `CDA Certificate`
  - **+1 Property Document (by Property Ownership)**:
    - `Owned` → `Transfer Certificate of Title OR Tax Declaration (Certified True Copy, 1 copy)`
    - `Not Owned` → `Contract of Lease OR MOA OR Written Consent (Certified True Copy, 1 copy)`
  - **Conditional Documents**:
    - If `Market business` checked → `Market Clearance`
    - If `Agriculture-related business` checked → `Agriculture Clearance`
    - If `Tax Incentives` is `Yes` → `Tax Incentive Certificate/Proof`

#### Step 4 (`Assessment Notice`)
- Select **`Preferred Mode of Payment`**: **`Annual`**, **`Bi-Annual`**, or **`Quarterly`**.

#### Step 5 (`Review and Submit`)
- Verify all summary metrics (including `Total Employees` and `Residents Not Residing in E.B. Magalona`).
- Available buttons:
  - **`"Print Verification Form"`** — prints the official **New Business Permit Application Verification Form**.
  - **`"Save Draft"`** — saves your application and uploaded files as a `Draft` so you can resume later.
  - **`"Submit Application"`** (or **`"Resubmit Application"`** when editing a returned application).

---

### 4.4 Filing a Business Permit Renewal (`/applicant/application/renewal`)
Navigate to **`Applications` → `File Application` → `Renewal Application`**. The wizard has **6 steps**:

1. **Step 1 (`Select Existing Business`) & The 1-Year Renewal Eligibility Rule**:
   - **1-Year Rule (`PERMIT_NOT_YET_DUE_FOR_RENEWAL`)**: A released permit is valid for **1 full year** from its issuance date. While under 1 year, the business appears under **`"Unavailable for renewal"`** with badge **`"Permit Status: Active (Under 1 Year)"`**, showing the issuance date, the exact date it will auto-update to **`For Renewal`**, and the days remaining.
   - **Other Renewal Block Reasons**:
     - Unresolved government-agency compliance case (`UNRESOLVED_GOVERNMENT_COMPLIANCE`)
     - Expired unsettled compliance deadline (`EXPIRED_UNSETTLED_COMPLIANCE`)
     - Pending forced closure (`FORCED_CLOSURE_PENDING`) or closed due to non-compliance (`CLOSED_NON_COMPLIANT`)
     - Closed business (`BUSINESS_CLOSED`)
     - Active renewal (`UNRESOLVED_RENEWAL_APPLICATION`) or closure (`UNRESOLVED_CLOSURE_APPLICATION`) already in progress.
   - Once 1 year has passed and no compliance block exists, the business shows **`"Permit Status: For Renewal (1-Year Term Completed)"`** and can be selected in the **`Business Record`** dropdown.
2. **Step 2 (`Business Information` — Locked vs. Editable Fields)**:
   - **Locked Fields**: `Business Name`, `Business Type`, `Registration Number`, `TIN`, `Trade Name`, `Nationality`, `Corporation Nationality`, `Business Address`, `Barangay`, and `Map Pinning` coordinates.
   - **Owner vs. President Name**:
     - Locked if `Business Type` is **`Sole Proprietorship`**.
     - **Editable** (`First Name`, `Middle Name`, `Surname`, `Suffix`, `Sex`) if `Business Type` is **`Partnership`**, **`One Person Corporation`**, **`Corporation`**, or **`Cooperative`**.
   - **Always Editable**: `Contact Information` (`Email`, `Mobile Number`, `Telephone Number`) and `Main Office Address`.
3. **Step 3 (`Business Operation`)**:
   - Uses **`Gross Profit / Gross Receipts *`** (`grossProfit >= 0`) instead of `Capital Investment`, alongside `Asset Size *` and all operational/workforce/residency (`Employees Residing within Municipality` and `Residents Not Residing in E.B. Magalona`), vehicle, property, and tax incentive fields.
4. **Step 4 (`Document Upload`) — Required Renewal Documents**:
   - **9 Base Renewal Documents**:
     1. `Audited Financial Statement OR Unaudited AFS if not required by BIR`
     2. `Sworn Declaration of Gross Sales / Income Tax Return`
     3. `Sanitary Office Clearance`
     4. `Environment Office Clearance`
     5. `Engineering Clearance/ Affidavit (Required)`
     6. `BFP Clearance`
     7. `RPT Clearance`
     8. `Assessor's Office Clearance`
     9. `WATER BILL/ Affidavit (Required)`
   - **Conditional**: `Market Clearance` (if market), `Agriculture Clearance` (if agriculture), `Tax Incentive Certificate/Proof` (if tax incentives = `Yes`). *(DTI/SEC/CDA and Property Title/Lease are not re-uploaded on renewal).*
5. **Step 5 (`Assessment Notice`)**: Select `Annual`, `Bi-Annual`, or `Quarterly`.
6. **Step 6 (`Review and Submit`)**: Click **`"Print Verification Form"`**, **`"Save Draft"`**, or **`"Submit Renewal"`** (`"Resubmit Renewal"` if returned).

---

### 4.5 Filing a Business Closure Application (`/applicant/application/closure`)
Navigate to **`Applications` → `File Application` → `Closure Application`**. The wizard has **3 steps**:

1. **Step 1 (`Select Business to Close`)**:
   - Select your business from **`Existing Business Record`**.
   - **`Closure Details & Schedule`**:
     - **`Closure Type *`**:
       - **`Retirement`** (voluntary closure)
       - **`Non-compliant Related`** (automatically selected and locked if the business is under a government-agency compliance forced closure order)
       - **`Others`** (reveals required **`Please specify *`** text box, max 500 chars)
     - **`Last Date of Operation *`**: Date picker (defaults to today; **cannot be in the future**).
   - **`Business Activity Summary`**: Confirm `Line of Business *` and `Business Activity *`.
2. **Step 2 (`Upload Requirements`) — 3 Required Closure Documents**:
   1. **`Closure Letter`** — Formal letter requesting business closure and stating the effective date and reason.
   2. **`Barangay Certification`** — Certification from the barangay confirming business cessation.
   3. **`Proof of Ceased Operation`** — Supporting proof such as photos of closed premises, inventory clearance, or lease termination.
3. **Step 3 (`Review and Submit`)**:
   - Click **`"Print Verification Form"`** (prints the **Business Closure Application** verification sheet), **`"Save Draft"`**, or **`"Submit Closure"`** (`"Resubmit Closure"` if returned).

---

### 4.6 My Applications & Application Details (`/applicant/my-applications`)
- **Search & Filter (`/applicant/my-applications`)**:
  - Search box (`"Search by business name, application no., or type"`) with `"Clear"` button.
  - Status filter pills: `All`, `Draft`, `Submitted`, `Under Review`, `Returned for Correction`, `Approved for Payment`, `Paid`, `For Release`, `Released`, `For Renewal`, `Rejected`.
  - Row actions: **`"View Details"`**, **`"Continue Draft"`** / **`"Delete Draft"`** (for drafts), and **`"Edit & Resubmit"`** (for applications returned for correction).
- **Application Detail Page (`/applicant/my-applications/[applicationId]`)**:
  - Displays the visual `StatusTracker` (7 steps for New/Renewal; 5 steps for Closure).
  - If **`Returned for Correction`**, highlights reviewer remarks and any documents marked `Invalid`, and shows **`"Update and Resubmit Application"`**.
  - **Process Print & Shortcut Buttons**:
    - **`"Print Verification Form"`** (available on all submitted applications)
    - **`"View Tax Order of Payment"`** → `/applicant/top?applicationId={id}`
    - **`"View / Print Business Permit"`** → `/applicant/permits/{id}` (when a New/Renewal permit is released)
    - **`"View / Print Closure Certificate"`** → `/applicant/closure-certificates/{id}` (when a Closure certificate is released)

---

### 4.7 Tax Order of Payment (TOP) & Submitting Payment (`/applicant/top`)
1. Open **`Applications` → `Tax Order of Payment`** (`/applicant/top`) and select an assessed application on the left.
2. **`Assessment Summary` & `Itemized Fees`**:
   - Displays `"Notice: This is partial. Final Assessment will be at MTO."`, `TOP Number` (`TOP-YYYY-NNNNN`), `Total Annual Amount` (or `Closure Settlement Amount`), `Mode of Payment`, and every fee line item.
   - Click **`"Print TOP"`** to print the official **Tax Order of Payment** to bring to the Municipal Treasurer's Office (MTO) cashier.
   - Optional: Click **`"Request Re-assessment"`** if you need BPLO to recompute your assessment before paying (payment submission is paused while a re-assessment request is pending).
3. **`Submit Payment` (After Paying at the Cashier)**:
   - **`Input 7 Digit Number *`** (`#top-or-number`): Enter your Official Receipt (OR) number (numeric, up to **7 digits**, e.g., `1234567`).
   - **`Official Receipt (Payment Proof) *`** (`#top-payment-proof`): Upload a clear scan or photo of your Official Receipt (`JPG`, `PNG`, or `PDF`, max **`10 MB`**).
   - Click **`"Submit Payment"`**.
   - Status banner updates to **`"⏳ OR Submitted — Awaiting BPLO Verification"`**. If BPLO returns the payment (`"↩ Payment returned for correction"`), read the BPLO remarks and resubmit the corrected OR number and receipt image. Once verified, it shows **`"✅ Payment Verified"`**.

---

### 4.8 Business Location, Notifications, Profile & Printable Certificates
- **Business Location (`/applicant/business-location`)**: View pinned E.B. Magalona map coordinates and verification status for your registered businesses.
- **Notifications (`/applicant/notifications`)**: Filter by `All` or `Unread`, click **`"Mark all as read"`**, and click any notification to open the linked application or TOP.
- **Profile (`/applicant/profile`)**:
  - **`Profile Picture`**: Click **`"Change Profile Picture"`** to capture via webcam (`"Open Camera"`) or upload (`"Choose Image"`, max 5 MB).
  - **`Account Details`**: Read-only summary of your name, email, contact number, role, and active status.
  - **`Change Password`**: Enter `Current Password`, `New Password`, and `Confirm New Password` and click **`"Change Password"`**.
- **Printable Permit (`/applicant/permits/[applicationId]`) & Closure Certificate (`/applicant/closure-certificates/[applicationId]`)**: Official printable Mayor's Business Permit (showing 1-year validity period) and Certificate of Business Closure.

---

## 5. BPLO Portal (`/bplo/*`)

### 5.1 Sidebar Navigation & Dashboard (`/bplo/dashboard`)
- **Sidebar Menu**:
  - **`Dashboard`** (`/bplo/dashboard`)
  - **`Application Review`** *(group)*:
    - **`Applications Queue`** (`/bplo/applications`)
    - **`Assessment & Fees`** (`/bplo/assessment-fees`)
    - **`Payment Verification`** (`/bplo/payment-verification`)
    - **`Permit Issuance`** (`/bplo/permit-issuance`)
  - **`Business Map`** (`/bplo/business-map`)
  - **`Profile`** (`/bplo/profile`)
- **BPLO Dashboard (`/bplo/dashboard`)**:
  - **`Action Required Now`**: `Returned for Correction`, `Submitted Queue`, `Payment Verification`, and `For Release`.
  - **`Key Metrics`**: `New Applications`, `Renewal Applications`, `Closure Applications`, and `Action Required`.
  - **`Workflow Overview`**: Live counts across `Submitted`, `Under Review`, `Assessed`, `Approved for Payment`, `Paid`, `For Release`, and `Released`.
  - **4 Analytics Charts**: `Application Status Distribution`, `Applications Completed Per Day` (14 days), `Processing Time per Application`, and `Pending Queue by Status`.

### 5.2 Applications Queue & Tabbed Requirement Review (`/bplo/applications`)
1. **Queue Search & Filtering (`/bplo/applications`)**:
   - Shows applications in `Submitted`, `Under Review`, and `Returned for Correction`.
   - Filter by keyword (`"Search business, applicant, or application no."`), **`Application Type`** (`All Types`, `New`, `Renewal`, `Closure`), and **`Workflow Status`**. Click **`"Review"`** on any row to open `/bplo/applications/[applicationId]`.
2. **Tabbed Requirement Review & Automatic Validation (`BploDocumentPreviewList`)**:
   - Uploaded documents are displayed in a tabbed interface (`"All Requirements (N)"` plus numbered tabs `1. {Document Name}`, `2. {Document Name}`, etc.) with navigation buttons **`"Start Tabbed Review"`**, **`"← Previous Tab"`**, and **`"Next Tab →"`**.
   - **Auto-Validation on Tab Open**: Whenever a BPLO reviewer clicks a document tab (or clicks `"Open in Tab"`, `"View"`, or `"Open in New Tab"`), if that document's status is **`"Pending Review"`**, the system **automatically validates it as `"Valid"`**, displays the badge **`"Validated upon opening in tab"`**, and saves `{ status: "VALID" }` to the server.
   - **Manual Override (`DocumentValidationEditor`)**: If a document has issues, select `"Invalid"`, `"Incomplete"`, or `"Requires Resubmission"` from the **`Validation Status`** dropdown, enter required **`Validation Remarks`** (up to 500 chars), and click **`"Save Validation"`**.
3. **Submitted Information & Non-Resident Employee Count**:
   - The **`Submitted Information`** section displays 6 sub-cards including **`Employee Counts`** (which explicitly shows **`Residents Not Residing in E.B. Magalona`** alongside `Employees Residing within Municipality`, `Total Employees`, `Male`, and `Female`) and **`Business Location Verification`** (`BploLocationMapViewer`).
4. **BPLO Review Workflow Actions (`BploReviewActions`)**:
   - When status is **`Submitted`**:
     - **`"Mark Under Review"`** — moves application from `Submitted` to `Under Review`.
     - **`"Return for Correction"`** *(remarks required)* — returns application to the applicant (`Returned for Correction`).
     - **`"Reject Application"`** *(remarks required)* — marks application `Rejected`.
   - When status is **`Under Review`**:
     - **`"Send to Department Head Review"`** — forwards application to `Department Head Review`. **Gate:** This button is blocked until **every required document** is uploaded and validated as **`Valid`**.
     - **`"Return for Correction"`** *(remarks required)* or **`"Reject Application"`** *(remarks required)*.
5. **Printing the Review Record**:
   - Click **`"Print Application Review Sheet"`** in the page header to print **`"BPLO APPLICATION REVIEW & VERIFICATION SHEET"`** (includes taxpayer details, workforce & residency counts, documentary validation table, and signatory blocks).

### 5.3 Assessment & Fees (`/bplo/assessment-fees`)
1. Open **`Assessment & Fees`** (`/bplo/assessment-fees`), search by application number, business name, applicant, or line of business, and click **`"Assess"`** (or **`"View Assessment"`**). Applications where the applicant requested a re-assessment display a **`"Re-assessment Requested"`** badge.
2. **How Fees Are Computed (`src/lib/fee-computation.ts`)**:
   - **Mayor's Permit Fee (Higher-of Asset Size vs. Workers Rule)**:
     - Standard categories compare the fee for the declared **Asset Size Bracket** (7 brackets from `Below P100,000.00 (Micro Industry)` up to `Over P20,000,000.00 (Large-Scale Industries)`) against the fee for the declared **Worker Bracket** (`None`, `1-5`, `6-10`, `11-50`, `51-99`, `100-199`, `200 or more`) and **automatically apply whichever fee is higher**.
     - Fixed/special categories: `Private Ports / Wharves` (`₱50,000`), `Power Companies / Hydropower` (`₱10,000`), `Power Generation & Distribution` (`₱10,000`), `Banks & Financial Institutions` (`₱4,000` Rural/Thrift/Savings, `₱6,000` Commercial/Dev, `₱8,000` Universal), plus any custom categories configured by the IT Administrator.
   - **25% Liquor / Tobacco Surcharge**:
     - When `Liquor/Tobacco business` is checked (or the category is Liquor/Tobacco), the system automatically adds **`"Liquor/Tobacco Surcharge (25%)"`** equal to `25%` of the Mayor's Permit Fee (or the percentage configured in System Settings).
   - **Late Renewal Surcharge & Interest**:
     - For `RENEWAL` applications more than 12 months past `permitExpirationDate`, the system automatically calculates **`"Renewal Surcharge"`** (default `25%` of Mayor's Permit Fee) and **`"Renewal Interest"`** (default `2%` per overdue month × Mayor's Permit Fee), unless waived by an active Renewal Extension.
   - **Closure Assessment Rule**:
     - For `CLOSURE` applications, Mayor's Permit Fee is `₱0.00`, **`"Closure Certificate Fee"`** (`₱100.00`) is added automatically, and BPLO enters any **`Settlement / Outstanding Amount`** (`closurePaymentDues >= 0`).
   - **Additional Custom Fees**: Click **`"Add Item"`** to add custom fee descriptions and amounts.
3. **Assessment Actions**:
   - **`"Save Draft"`**: Saves the assessment as `DRAFT` and sets application status to **`Assessed`**.
   - **`"Generate TOP"`** (or **`"Generate Revised TOP"`**): Finalizes the assessment, generates a unique **`TOP-YYYY-NNNNN`** reference, transitions the application to **`Approved for Payment`**, and redirects to Payment Verification.
   - **`"Print Assessment / TOP"`**: Prints **`"TAX ORDER OF PAYMENT (TOP)"`** (or `"TAX ORDER OF PAYMENT / FEE ASSESSMENT SHEET"` while in draft).

### 5.4 Payment Verification (`/bplo/payment-verification`)
1. Open **`Payment Verification`** (`/bplo/payment-verification`). Switch between **`Pending Verification`**, **`Verified Payments`**, and **`Returned for Correction`**, or use the search bar (`"Search app no., OR no., business, or applicant..."`).
2. Select a payment record to inspect:
   - View the applicant's submitted **7-digit OR Number**, **Payment Date**, **Mode of Payment**, and **Assessed Amount**.
   - Click **`"Open Payment Proof"`** to preview the uploaded receipt image/PDF in a modal, or **`"Download Payment Proof"`**.
   - Click **`"Print TOP & Verification Slip"`** to print **`"TAX ORDER OF PAYMENT & VERIFICATION SLIP"`** containing both the itemized assessment and OR verification details.
3. **Verification Actions**:
   - **`"Approve / Verify Payment"`**: Marks the payment `VERIFIED`, transitions the application from `Approved for Payment` to **`Paid`**, and emails a payment confirmation and claiming reminder to the applicant.
   - **`"Return for Correction"`** *(BPLO Remarks required)*: Marks the payment `RETURNED` so the applicant can submit a corrected OR number or receipt proof.
   - **Send Payment Reminder**: Sends an email reminder to the applicant for verified payments.

### 5.5 Permit Issuance & Release (`/bplo/permit-issuance`)
1. Open **`Permit Issuance`** (`/bplo/permit-issuance`). Search across the 4 queues:
   - **`Blocked / Awaiting Payment`** (`Approved for Payment`)
   - **`Paid Applications`** (`Paid`)
   - **`For Release`** (`For Release`)
   - **`Released`** (`Released`)
2. **Step 1 — Prepare Permit / Certificate (`Paid` → `For Release`)**:
   - Click **`"Prepare Permit"`** (for New/Renewal) or **`"Prepare Certificate"`** (for Closure).
   - Generates the official permit number (`YYYY-NNNNNN`) or closure certificate number (`CC-YYYY-NNNNN`), moves the application to **`For Release`**, and **automatically dispatches an SMS notification** to the applicant's mobile number advising them that their permit/certificate is ready for release.
3. **Step 2 — Release Permit / Certificate (`For Release` → `Released`)**:
   - Click **`"Release"`**.
   - Marks the document **`Released`**, sets the active business record's **`permitIssuedDate`** and **1-year validity expiration date (`permitExpirationDate = issuanceDate + 1 year`)** (or marks the business `CLOSED` for closure applications), and registers the verified map location pin.
4. **Printing**:
   - Click **`"Print Permit"`** (`/bplo/permit-issuance/[id]/print`) to print the official **Mayor's Business Permit**, or **`"Print Certificate"`** (`/bplo/permit-issuance/[id]/closure-print`) to print the **Certificate of Business Closure**.

### 5.6 Business Map (`/bplo/business-map`) & BPLO Profile (`/bplo/profile`)
- **Business Map (`/bplo/business-map`)**: Filter pinned businesses in E.B. Magalona by `Application Type` (`All`, `New`, `Renewal`), `Business Category`, `Owner / Operator`, or `Business Name`, and click **`"Re-center to EB Magalona"`**.
- **Profile (`/bplo/profile`)**: Upload your profile picture (`JPG`, `PNG`, `WEBP` up to 5 MB) and update your official name (`First Name`, `Middle Name`, `Last Name`, `Suffix`).

---

## 6. Department Head Portal (`/department-head/*`)

### 6.1 Sidebar Navigation & Dashboard (`/department-head/dashboard`)
- **Sidebar Menu**:
  - **`Dashboard`** (`/department-head/dashboard`)
  - **`Approvals`**: **`Application Approvals`** (`/department-head/application-approval`), **`Inspection Verification`** (`/department-head/inspection-verification`)
  - **`Compliance`**: **`Flagged Cases`** (`/department-head/permit-to-revoke`), **`Settlement Management`** (`/department-head/settlement-management`)
  - **`Lists`**: **`Compliant List`** (`/department-head/compliant-list`), **`Restrictions List`** (`/department-head/revoke-permit-list`)
  - **`Profile`** (`/department-head/profile`)
- **Dashboard (`/department-head/dashboard`)**:
  - **4 Key Metric Cards**: `Pending Application Approvals`, `Pending Flagged Cases`, `Businesses Under Restriction`, and `Revocation Recommendations`.
  - **4 Charts**: `Evaluation Decisions Overview`, `Applications Awaiting Evaluation`, `Compliance Actions Trend` (14 days), and `Flagged Businesses by Barangay`.

### 6.2 Application Approvals (`/department-head/application-approval`)
1. Search the left-hand queue (`"Search application #, business, owner, or type..."`) and select an application in `Department Head Review`.
2. **Tabbed Requirement & Document Review (Auto-Validates on Open)**:
   - Switch between workspace tabs (`All Sections`, `Requirement & Document Review`, `Application & Business Details`, `Timeline`).
   - Clicking any document tab (or clicking `"Start Tabbed Review"`, `"Next Requirement Tab →"`, `"Open in Tab"`, `"Preview"`, or `"Open in New Tab"`) **automatically validates** a `"Pending Review"` document as **`"Valid"`** (`"Validated upon opening in tab"`).
   - You can also manually change a document's status (`Pending Review`, `Valid`, `Invalid`, `Incomplete`, `Requires Resubmission`) with remarks and click **`"Save Status"`**.
3. **Decision Actions**:
   - **`"Approve"`**: Moves the application to **`Department Head Approved`** so BPLO can assess fees. *(Blocked if any required document is not marked `Valid`).*
   - **`"Return for Correction"`** *(Decision Remarks required)*: Returns the application to the applicant (`Returned for Correction`).
   - **`"Reject"`** *(Decision Remarks required)*: Rejects the application (`Rejected`).
4. **Printing**: Click **`"Print Approval Summary"`** to print **`"DEPARTMENT HEAD APPLICATION APPROVAL SUMMARY"`**.

### 6.3 Inspection Verification (`/department-head/inspection-verification`)
1. Search and select a pending field inspection submitted by a JIT Inspector (`DH_VERIFICATION_PENDING`).
2. Review the **8-item JIT Post-Audit Checklist**, item-level findings and attached evidence files, general inspection photo evidence, and inspector remarks.
3. Choose **`Compliance Decision (Required)`**:
   - **`Compliant`**: Marks the inspection **`VERIFIED_COMPLIANT`** and keeps the permit `Released`.
   - **`Non-Compliant`**: Requires selecting:
     - **`Non-Compliance Type`**: **`Government Agency Related`** (`GOVERNMENT_AGENCY_RELATED`) or **`Renewal Related`** (`RENEWAL_RELATED`).
     - **`Severity Level`**: **`Minor`**, **`Major`**, or **`Severe`**.
     - Moves the application into **`Revocation Review`** (`VERIFIED_NON_COMPLIANT`). If `Government Agency Related` + `Severe`, automatically flags the case as **`FORCED_CLOSURE_PENDING`** (`forcedClosure = true`); otherwise marks it **`FLAGGED_UNSETTLED`**.
4. Enter required **`Verification Remarks`** and click **`"Verify Inspection"`**.
5. **Printing**: Click **`"Print Verification Report"`** to print **`"INSPECTION VERIFICATION REPORT"`**.

### 6.4 Flagged Cases / Permit to Revoke (`/department-head/permit-to-revoke`)
1. Lists all verified non-compliant businesses currently in **`Revocation Review`**. Search by business, application number, owner, or severity (`Minor`, `Major`, `Severe`).
2. Review the violation severity badge, uploaded evidence, and case history, then enter required **`Department Head Remarks`**:
   - **`"Approve Revocation"`**: Revokes the permit (`Application Status: REVOKED`, `Business Status: INACTIVE`, `Revocation Decision: APPROVED`).
   - **`"Deny Revocation"`**: Restores the permit to **`Released`** (`Business Status: ACTIVE`, `Revocation Decision: DENIED`, and marks the compliance case `SETTLED`).
3. **Printing**: Click **`"Print Revocation Review"`** to print **`"NOTICE OF VIOLATION & PERMIT REVOCATION REVIEW"`**.

### 6.5 Settlement Management (`/department-head/settlement-management`)
1. Lists unsettled `Government Agency Related` cases with `Minor` or `Major` severity (`FLAGGED_UNSETTLED`).
2. Click **`"Mark as Settled"`**, enter required **`Settlement remarks`** in the confirmation modal, and confirm:
   - Marks the case **`SETTLED`** (`isSettled = true`), updates compliance status to **`COMPLIANT`** (`VERIFIED_COMPLIANT`), restores the business to **`ACTIVE`**, and restores the permit from `Revocation Review` to **`Released`**.
3. **Printing**: Click **`"Print Settlement Record"`** to print **`"VIOLATION SETTLEMENT ORDER & CASE RECORD"`**.

### 6.6 Compliant List & Restrictions List
- **Compliant List (`/department-head/compliant-list`)**: Searchable list of active businesses verified as compliant or settled in the current inspection cycle. Click **`"Print Compliance Report"`** to print **`"CERTIFICATE OF INSPECTION COMPLIANCE"`**.
- **Restrictions List (`/department-head/revoke-permit-list`)**: Searchable list of businesses whose permits have been revoked (`REVOKED` / `INACTIVE`), showing `Settled` vs. `Unsettled` status. Click **`"Print Revocation Order"`** to print **`"OFFICIAL PERMIT REVOCATION & SETTLEMENT ORDER"`**.

---

## 7. JIT Inspector Portal (`/jit/*`)

### 7.1 Sidebar Navigation & Dashboard (`/jit/dashboard`)
- **Sidebar Menu**:
  - **`Dashboard`** (`/jit/dashboard`)
  - **`Inspection`**: **`Inspect a Business`** (`/jit/inspect-a-business`), **`No Permit Record`** (`/jit/no-permit-record`)
  - **`Business Map`** (`/jit/business-map`)
  - **`Profile`** (`/jit/profile`)
- **JIT Dashboard (`/jit/dashboard`)**:
  - Displays auto-refreshing cycle metrics: **`Total Number of Available for Inspections`** and **`Total Number of Inspected Business`**, with shortcuts **`"Go to Inspection Queue"`** and **`"View Business Map"`**.

### 7.2 Inspect a Business (`/jit/inspect-a-business`)
1. **Select a Business**:
   - Search by business name, owner, or permit number, or filter by **Barangay** (all 23 E.B. Magalona barangays). Click **`"Inspect"`** on a business card.
2. **Review Declared Inputs (`Declared Inputs (Expand to Review)`)**:
   - Expand the 4 panels to verify what the business declared on its permit application:
     1. **`Business Information`** (registration, TIN, owner, contact, address, property ownership, tax declaration, PIN, payment receipt)
     2. **`Business Operation Details`** — includes **`Employees Residing in E.B. Magalona`** and **`Residents Not Residing in E.B. Magalona`**, alongside `Total / Male / Female Employees`, `Line of Business`, `Asset Size`, `Business Area`, `Total Floor Area`, `Gross Sales / Receipts`, `Delivery Vehicles`, and regulatory flags.
     3. **`Uploaded Documents`** (with in-modal PDF/image preview and zoom controls)
     4. **`Document Validation / Approved Clearances`**
3. **Complete the 8-Item Post-Audit Checklist (`JitPostAuditChecklistForm`)**:
   - Every item must be marked **`"Yes"`** (compliant) or **`"No"`** (non-compliant):
     1. **`BPLO / Business Permit Office`** — Valid Mayor's / Business Permit is displayed and matches actual business operations.
     2. **`Zoning / Planning Department`** — Business location and land use conform to municipal zoning clearance.
     3. **`Engineering / Building Office`** — Building structure, occupancy, and mechanical/electrical installations are compliant.
     4. **`Fire Safety / BFP`** — Valid Fire Safety Inspection Certificate (FSIC), fire extinguishers, and emergency exits are in place.
     5. **`Health / Sanitary Office`** — Sanitary permit and health certificates of personnel are valid and up to date.
     6. **`Environment / MENRO`** — Proper waste segregation, disposal, and environmental compliance measures are observed.
     7. **`Treasurer / Assessment`** — Declared gross receipts, capitalization, and paid regulatory fees match actual operations.
     8. **`Declaration Verification`** — Declared floor area, number of employees, and lines of business match physical inspection.
   - **Mandatory Rule when `"No"` is selected**: For every checklist item marked **`"No"`**, you **must** enter **`Findings`** (remarks up to 250 chars) **AND** attach an **`Evidence`** file (`JPG`, `PNG`, `WEBP`, or `PDF` up to 10 MB).
4. **General Remarks, Photo Evidence & Inspector Accountability Stamp**:
   - Verify your **`Inspector Accountability & Document Traceability`** card (`Inspecting Officer`, `Email`, and `Inspector Profile ID`).
   - Enter required **`General Inspection Remarks`** (max 250 chars), attach optional general **`Inspection Photo Evidence`**, and submit. The inspection is logged with your Inspector ID and forwarded to the Department Head (`DH_VERIFICATION_PENDING`).
5. **Printing**:
   - Click **`"Print Inspection Sheet"`** to print **`"JOINT INSPECTION TEAM (JIT) FIELD INSPECTION SHEET"`** (includes your Inspector Accountability stamp, declared vs. field verification data including `Declared Residents Not Residing in E.B. Magalona`, the 8-item checklist table, and signatory blocks).

### 7.3 No Permit Record & Printable Notice (`/jit/no-permit-record`)
1. Open **`Inspection` → `No Permit Record`** (`/jit/no-permit-record`). Search existing tickets by ticket number (`NP-YYYY-NNNNNN`), business name, witness, line of business, address, or status, or view them on the **No Permit Records Map**.
2. **Create a No-Permit Ticket**:
   - Click **`"Add Record"`** to open **`"Add New No Permit Record"`** (displays your **`Accountability & Traceability Stamp`**).
   - **Category 1 — `"Establishment & Inspection Details"`**: **`Business Name *`**, **`Line of Business *`**, **`Witness *`** (person who attended the inspection), and **`Address (optional)`**.
   - **Category 2 — `"Contact Information"`**: **`Contact Phone (optional)`** and **`Contact Email (optional)`** (if provided, an official BPLO advisory email notice is sent automatically).
   - **Category 3 — `"Inspection Findings & Map Location"`**: **`Findings (optional)`**, **`Remarks (optional)`**, and pin the location on the interactive map.
   - Click **`"Save Record & Generate Notice"`**.
   - **Duplicate Ticket Protection**: If an `OPEN` ticket already exists for the same business name at the same address or within **50 meters**, the system alerts you and links directly to the existing ticket.
3. **Printing the Official Notice (`/jit/no-permit-record/[recordId]/print`)**:
   - Opens the red-bordered A4 **`"Notice of Unpermitted Business Operation"`** (`Reference No.: NP-YYYY-NNNNNN`) stamped with the **Inspecting Personnel**, **Inspector Profile & Traceability ID**, **Establishment Name**, **Witness**, **Findings**, **Required Action**, and dual signature blocks. Click **`"Print Notice"`**.

### 7.4 Business Map (`/jit/business-map`) & Inspector Profile / Accountability (`/jit/profile`)
- **Business Map (`/jit/business-map`)**: Interactive E.B. Magalona map with 4 color-coded inspection markers:
  - **Gray (`#9ca3af`)**: `Uninspected`
  - **Yellow (`#fbbf24`)**: `Pending Inspection / Pending Verification`
  - **Green (`#10b981`)**: `Compliant`
  - **Red (`#ef4444`)**: `Revoked / Restricted`
- **Inspector Profile & Accountability (`/jit/profile`)**:
  - Upload your **`Profile Picture`**, set your **`Official Name & Signatory Setup`** (`"Save Official Signatory Name"`), view your **`Inspector Account ID (Traceability Ref)`**, and review/search your **`Document Accountability & Traceability Log`** across two tabs: **`Attributed Field Inspections (N)`** and **`Attributed No-Permit Notices (N)`**.
  - Click **`"Print Accountability Report"`** to print **`"JIT INSPECTOR DOCUMENT ACCOUNTABILITY & TRACEABILITY LOG"`**.

---

## 8. IT Administrator Portal (`/superadmin/*`)

> **Role Scope:** The IT Administrator (`SUPER_ADMIN`) has read-only audit access to applications and cannot approve, return, assess, or release permits.

### 8.1 Sidebar Navigation & Dashboard (`/superadmin/dashboard`)
- **Sidebar Menu**:
  - **`Dashboard`** (`/superadmin/dashboard`)
  - **`Audit & Reports`**: **`Applications`** (`/superadmin/applications`), **`Activity Log`** (`/superadmin/activities`), **`Reports`** (`/superadmin/reports`)
  - **`Management`**: **`Users`** (`/superadmin/users`), **`Settings`** (`/superadmin/settings`)
  - **`Profile`** (`/superadmin/profile`)
- **Dashboard (`/superadmin/dashboard`)**:
  - Top-level operational KPIs (`Open Workload`, `Permit Release Rate`, `SMS Reliability`, `Daily Activity Pace`), portfolio mix counts, 7 analytics charts, live **`Diagnostic logs`** (`Activity Log` and `SMS Delivery Log`), and **`System health indicators`** (`Database Reachability` gauge).

### 8.2 Applications Audit Directory (`/superadmin/applications`)
- Search all applications by **Application Number** or **Applicant Email**.
- Click **`"View Details"`** on any row to open `/superadmin/applications/[applicationId]` (`Audit View Only`), showing the complete application summary, timeline, remarks, document previews, 7 detail cards, and assessment/payment/issuance audit records.

### 8.3 Activity Log / Audit Trail (`/superadmin/activities`)
- Filter system-wide events by keyword, **`Actor Role`** (`ALL`, `APPLICANT`, `BPLO`, `DEPARTMENT_HEAD`, `JIT`, `SUPER_ADMIN`, `SYSTEM`), **`Module`**, **`Action`**, **`Date From / To`**, or **`Application Number`**.
- **Transaction `"View"` Button**: Every row in the Audit Trail includes a **`"View"`** button that opens the **`Report Transaction & KPI Inspector`** modal with 3 structured sections: **`1. Summary`**, **`2. General Information`**, and **`3. Details`** (plus a direct `"Open in Applications Registry →"` link when associated with an application).

### 8.4 System Reports Hub, CSV Exports & 7 Printable Reports (`/superadmin/reports`)
1. **Reports Hub (`/superadmin/reports`)**:
   - Displays executive KPIs (`Total New`, `Total Renewal`, `Total Closure`, `Released Permits`, `BPLO Activity Count`), **`Applications by status`**, and **`Applications by type`**. Every KPI card and breakdown row has a **`"View"`** button.
2. **CSV Export Generator (`Generate & Export CSV Reports`)**:
   - **Quick 1-Click Downloads**: `Applications Summary`, `Business Registry`, `Current Month Executive Summary`, and `System Audit Trail`.
   - **Custom Filter Builder**: Select any report type, configure filters, and click **`"Generate & Download CSV"`** (downloads an UTF-8 BOM CSV with official municipality metadata headers) or **`"Preview Printable View ↗"`**.
3. **7 Official Printable Reports (`/superadmin/reports/print/*`)**:
   - **`Monthly Executive Summary`** (`/superadmin/reports/print/monthly-summary` — filters: `Month`, `Year`)
   - **`Application Summary`** (`/superadmin/reports/print/applications` — filters: `Date From/To`, `Status`, `Application Type`)
   - **`Business Registry`** (`/superadmin/reports/print/business-registry` — filters: `Barangay`, `Business Type`, `Status`)
   - **`Business Closure`** (`/superadmin/reports/print/closures` — filters: `Date From/To`, `Status`)
   - **`Inspection Compliance`** (`/superadmin/reports/print/inspections` — filters: `Date From/To`, `Compliance Status`, `Inspection Status`)
   - **`Audit Trail`** (`/superadmin/reports/print/audit-trail` — filters: `Date From/To`, `Actor Role`, `Module`)
   - **`SMS Delivery Log`** (`/superadmin/reports/print/sms` — filters: `Date From/To`, `Status`; masks phone numbers for privacy)
4. **KPI & Transaction `"View"` Buttons on All Reports**:
   - Every KPI summary card (`ReportSummaryCard`) and every transaction row (`ReportTable`) across the Reports Hub, printable reports, and location reports includes a screen-only **`"View"`** button (automatically hidden when printing on paper).
   - Clicking **`"View"`** opens the **`Report Transaction & KPI Inspector`** modal with tabs:
     - **`All Sections`** (shows all three sections together)
     - **`1. Summary`** (key metrics and status overview)
     - **`2. General Information`** (report context, reference number, actor/owner, and timestamps)
     - **`3. Details`** (complete field-by-field breakdown and a searchable table of matching records).

### 8.5 User Management (`/superadmin/users`)
1. **Search & Filter**: Filter accounts by name/email, **`Role`** (`ALL`, `APPLICANT`, `BPLO`, `SUPER_ADMIN`, `DEPARTMENT_HEAD`, `JIT`), and **`Status`** (`ALL`, `ACTIVE`, `DISABLED`).
2. **Create BPLO & JIT Accounts**:
   - Click **`"Create JIT Account"`** or **`"Create BPLO Account"`**.
   - Fill in **`First Name *`**, **`Middle Name`**, **`Last Name *`**, **`Suffix`**, **`Email *`**, **`Temporary Password *`** (min 8 chars), and **`Confirm Password *`**, then submit.
3. **Disable & Reactivate Accounts (Including JIT Accounts)**:
   - Click **`"Disable"`** and enter an optional reason to immediately block the user from signing in (`status: "DISABLED"`). *(Self-disable and disabling the last active `SUPER_ADMIN` are blocked).*
   - Click **`"Reactivate"`** on any disabled user to restore their access (`status: "ACTIVE"`).
4. **Reset Passwords**:
   - Click **`"Reset Password"`** on **`JIT`** or **`DEPARTMENT_HEAD`** accounts to set a new temporary password.
5. **View Account ID Card**:
   - Click **`"View"`** on any user row to open their `UserAccountIdCard`.

### 8.6 System Fee & Inspection Cycle Settings (`/superadmin/settings`)
1. **Business Fee Categories & Size Classifications**:
   - Edit Mayor's Permit Fee amounts across the 16 built-in business categories (7 asset-size brackets each or fixed fee) or create/delete custom business fee categories (`"Save All Classifications"`).
2. **Surcharge, Interest & Add-On Penalties**:
   - Configure **`Renewal Surcharge (%)`** (default `25%`), **`Monthly Interest (%)`** (default `2%`), and **`Liquor / Tobacco Add-On (%)`** (default `25%`).
3. **Renewal Extensions**:
   - Create and toggle (`Enabled` / `Disabled`) special renewal extension windows (`Start Date` anchored to Jan 1 of the renewal year, `End Date`, `Waive Surcharge`, `Waive Interest`).
4. **JIT Portal & Inspection Cycle Control**:
   - Toggles the inspection cycle state (`jitPortalEnabled`):
     - **Closing a cycle (`true → false`)**: Enforces all unresolved government-agency compliance cases (`FLAGGED_UNSETTLED` → `EXPIRED_UNSETTLED`, `autoClosed: true`) and resets the inspection cycle timestamp.
     - **Starting a new cycle (`false → true`)**: Resets `jitInspectionCycleStartedAt` so all active released businesses start fresh as **`Uninspected`** for the new cycle.

---

## 9. Complete Printable Documents Reference

Every role can print the official document corresponding to their step in the process using the in-app print buttons (formatted for A4 paper via `@media print`):

| Portal | Screen / Process | Button Label | Official Printed Document Title |
|---|---|---|---|
| **Applicant** | New / Renewal / Closure Wizard (Step 4/5/2) & Application Detail | `Print Verification Form` | **New Business Permit Application / Business Permit Renewal Application / Business Closure Application Verification Form** |
| **Applicant** | Tax Order of Payment (`/applicant/top`) | `Print TOP` | **TAX ORDER OF PAYMENT (TOP)** |
| **Applicant** | Released Permit (`/applicant/permits/[id]`) | `Print Permit` | **Mayor's Business Permit** *(with 1-year validity dates)* |
| **Applicant** | Released Closure (`/applicant/closure-certificates/[id]`) | `Print Certificate` | **Certificate of Business Closure** |
| **BPLO** | Application Detail (`/bplo/applications/[id]`) | `Print Application Review Sheet` | **BPLO APPLICATION REVIEW & VERIFICATION SHEET** |
| **BPLO** | Assessment & Fees (`/bplo/assessment-fees/[id]`) | `Print Assessment / TOP` | **TAX ORDER OF PAYMENT (TOP)** / **FEE ASSESSMENT SHEET** |
| **BPLO** | Payment Verification (`/bplo/payment-verification`) | `Print TOP & Verification Slip` | **TAX ORDER OF PAYMENT & VERIFICATION SLIP** |
| **BPLO** | Permit Issuance (`/bplo/permit-issuance/[id]`) | `Print Permit` / `Print Certificate` | **Mayor's Business Permit** / **Certificate of Business Closure** |
| **Department Head** | Application Approvals (`/department-head/application-approval`) | `Print Approval Summary` | **DEPARTMENT HEAD APPLICATION APPROVAL SUMMARY** |
| **Department Head** | Inspection Verification (`/department-head/inspection-verification`) | `Print Verification Report` | **INSPECTION VERIFICATION REPORT** |
| **Department Head** | Flagged Cases (`/department-head/permit-to-revoke`) | `Print Revocation Review` | **NOTICE OF VIOLATION & PERMIT REVOCATION REVIEW** |
| **Department Head** | Settlement Management (`/department-head/settlement-management`) | `Print Settlement Record` | **VIOLATION SETTLEMENT ORDER & CASE RECORD** |
| **Department Head** | Compliant List (`/department-head/compliant-list`) | `Print Compliance Report` | **CERTIFICATE OF INSPECTION COMPLIANCE** |
| **Department Head** | Restrictions List (`/department-head/revoke-permit-list`) | `Print Revocation Order` | **OFFICIAL PERMIT REVOCATION & SETTLEMENT ORDER** |
| **JIT Inspector** | Inspect a Business (`/jit/inspect-a-business`) | `Print Inspection Sheet` | **JOINT INSPECTION TEAM (JIT) FIELD INSPECTION SHEET** |
| **JIT Inspector** | No Permit Record (`/jit/no-permit-record/[id]/print`) | `Print Notice` | **Notice of Unpermitted Business Operation (`NP-YYYY-NNNNNN`)** |
| **JIT Inspector** | Inspector Profile (`/jit/profile`) | `Print Accountability Report` | **JIT INSPECTOR DOCUMENT ACCOUNTABILITY & TRACEABILITY LOG** |
| **IT Administrator** | Reports Hub (`/superadmin/reports/print/*`) | `Print Report` | **7 Official System Reports** (`Monthly Executive Summary`, `Application Summary`, `Business Registry`, `Business Closure`, `Inspection Compliance`, `Audit Trail`, `SMS Delivery Log`) |

---

## 10. Frequently Asked Questions (Troubleshooting)

- **Why is my business listed under `"Unavailable for renewal"` with `"Permit Status: Active (Under 1 Year)"`?**
  A released business permit is valid for **1 full year** from its issuance date. Renewal cannot be filed before 1 year has passed. Once the 1-year validity period ends, the system automatically updates your permit status to **`For Renewal`** and unlocks the business in the Renewal wizard.
- **Why does the Registration Number or TIN field say `"This already exist"`?**
  The system checks active businesses and applications in real time to prevent duplicate DTI/SEC/CDA registration numbers or TINs. If your business is already registered in BPOS, use **Renewal** or check **My Applications** instead of filing a duplicate New application.
- **Why is `"Send to Department Head Review"` or `"Approve"` disabled during review?**
  Every required document must be validated as **`Valid`** first. Open each requirement tab in the document viewer (opening a `"Pending Review"` tab automatically validates it as `"Valid"`) before forwarding or approving.
- **Why can't I submit a JIT inspection when an item is marked `"No"`?**
  Whenever any of the 8 post-audit checklist items is marked **`"No"`**, both **`Findings`** (remarks) and an uploaded **`Evidence`** file (`JPG`, `PNG`, `WEBP`, or `PDF`) are required for that item.
- **Why don't the `"View"` buttons appear when I print a SuperAdmin report?**
  The **`"View"`** buttons on KPIs and transaction rows are interactive screen tools (`no-print print:hidden`) and are automatically hidden on paper/PDF printouts so printed reports stay clean.

---

## 11. System Setup & Commands (For Administrators / Developers)

Run all commands inside the `bpos` directory (`c:\Users\CLEOFF\Desktop\final_capstone\bpos`):

```bash
# 1. Install dependencies
npm install

# 2. Generate Prisma client
npm run db:generate

# 3. Apply database migrations
npm run db:migrate:deploy

# 4. (Optional) Seed initial accounts and fee schedules
npm run db:seed

# 5. Start development server
npm run dev

# 6. Production build and start
npm run build
npm run start

# 7. Verify TypeScript types and run tests
npx tsc --noEmit
npm test
```
