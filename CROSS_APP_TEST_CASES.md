# RoamCeylon Platform — Cross-App End-to-End QA Test Case Specification

> **Applications:** `RoamCeylonAdmin` (Service Provider App + Admin Backend) ↔ Shared Nhost DB & Auth ↔ `apps/backend` + `RoamCeylon` (Consumer App)
> **Related Specs:**
> - Admin App Spec (existing QA results preserved): [RoamCeylonAdmin/TEST_CASES.md](./RoamCeylonAdmin/TEST_CASES.md)
> - Consumer App & Backend Spec: [RoamCeylon/TEST_CASES.md](./RoamCeylon/TEST_CASES.md)
> **Document Purpose:** End-to-end cross-app integration, data propagation, contract parity, shared Nhost DB integrity, and role-isolation test cases verifying that services managed by partners in `RoamCeylonAdmin` behave correctly for consumers in `RoamCeylon`.

---

## Table of Contents

1. [Cross-App Architecture, Dual-Backend Setup & Nhost Safety](#1-cross-app-architecture-dual-backend-setup--nhost-safety)
2. [Priority, Type & Execution Status Legend](#2-priority-type--execution-status-legend)
3. [Suite 1: Shared Nhost Auth, Role Isolation & Verification Gating (`TC-XAUTH`)](#3-suite-1-shared-nhost-auth-role-isolation--verification-gating-tc-xauth)
4. [Suite 2: Hotels & Rooms — Provider → Consumer Lifecycle (`TC-XHOT`)](#4-suite-2-hotels--rooms--provider--consumer-lifecycle-tc-xhot)
5. [Suite 3: Shops / Marketplace — Provider → Moderation → Consumer Lifecycle (`TC-XSHOP`)](#5-suite-3-shops--marketplace--provider--moderation--consumer-lifecycle-tc-xshop)
6. [Suite 4: Activities — Provider → Consumer Lifecycle (`TC-XACT`)](#6-suite-4-activities--provider--consumer-lifecycle-tc-xact)
7. [Suite 5: Tour Packages & Inquiries/Bookings — Bidirectional Lifecycle (`TC-XTOUR`)](#7-suite-5-tour-packages--inquiriesbookings--bidirectional-lifecycle-tc-xtour)
8. [Suite 6: Shared Nhost DB Schema Parity, Delete Integrity & Cleanup (`TC-XDB`)](#8-suite-6-shared-nhost-db-schema-parity-delete-integrity--cleanup-tc-xdb)
9. [Appendix A: Cross-App Contract Mismatches & Integration Blockers Matrix](#9-appendix-a-cross-app-contract-mismatches--integration-blockers-matrix)

---

## 1. Cross-App Architecture, Dual-Backend Setup & Nhost Safety

### 1.1 Integration Architecture
There are **no direct HTTP calls or webhooks** between `RoamCeylonAdmin/backend` and `apps/backend`. Both apps integrate via **shared infrastructure**:
- **Shared Nhost PostgreSQL Database (`DATABASE_URL` / `DIRECT_URL`):**
  - `RoamCeylonAdmin/backend` (NestJS 11, Prisma `5.22.0`) is the **writer** for `hotels`, `rooms`, `shops`, `activities`, `tour_packages`, `tour_bookings`, `tour_inquiries`, `tour_notifications`, `business_verifications`, `push_tokens`, and `admin_users`.
  - `apps/backend` (NestJS 11, Prisma `6.19.x`) **reads** `hotels`, `rooms`, `shops`, `activities`, and `tour_packages` directly to serve `RoamCeylon`, and writes consumer tables (`users`, `saved_trips`, `chat_sessions`, ML/analytics/transport tables).
- **Shared Nhost Hasura Auth Tenant:** Both frontends authenticate against the same Nhost project (`NHOST_SUBDOMAIN`, `NHOST_REGION`), and both backends validate HS256/384/512 JWTs with the same `NHOST_JWT_SECRET`.
- **Shared Nhost Storage:** Used by Admin for listing/verification images (`Admin Details`, `Hotels`, `Shops`, `Activities`, `Tours` buckets) and by Consumer backend for cached place photos.

### 1.2 Local Dual-Backend Startup Guide (Avoiding Port Collision)
Both backends default to port `3001`. To run both locally on Windows at the same time against the shared Nhost DB:

| Service | Directory | Port | Env / Startup Configuration |
|---|---|---|---|
| **Admin Backend** | `RoamCeylonAdmin/backend` | `3001` | Keep default `PORT=3001`; start with `npm run start:dev` |
| **Consumer Backend** | `apps/backend` | `3002` | Set `PORT=3002` (PowerShell: `$env:PORT=3002; npm run start:dev`) |
| **Admin Frontend** | `RoamCeylonAdmin/Frontend` | Metro | `RoamCeylonAdmin/Frontend/.env` → `EXPO_PUBLIC_API_URL=http://<LAN_IP>:3001` |
| **Consumer Frontend** | `RoamCeylon` | Metro | `RoamCeylon/.env` → `EXPO_PUBLIC_API_URL=http://<LAN_IP>:3002` |

> **Important:** Do not rely on fallback URLs — `RoamCeylon/src/config/index.ts` falls back to `http://localhost:3000`, `RoamCeylon/src/screens/explore/TourPackagesScreen.tsx:30` falls back to `http://192.168.8.198:3001`, and several Admin frontend files fall back to `http://192.168.8.198:3001`.

### 1.3 Test Accounts Matrix
| Role | Count | Notes |
|---|---|---|
| `hotel_manager` | 2 (1 verified, 1 unverified) | Admin app partner accounts |
| `shop_partner` | 2 (1 verified, 1 unverified) | Admin app partner accounts |
| `activity_provider` | 2 (1 verified, 1 unverified) | Admin app partner accounts |
| `tour_guide` | 2 (1 verified, 1 unverified) | Admin app partner accounts |
| `admin` / `super_admin` | 1 (or `x-admin-api-key`) | For verification approval & shop moderation |
| Consumer (`user`) | 1 verified | `RoamCeylon` consumer app account |

### 1.4 Safe Manual Test Data Protocol (Live Nhost DB)
Because tests run against the live shared **Nhost PostgreSQL** database:
1. Prefix **every** QA-created entity name/title with **`[QA-TEST]`** (e.g., `[QA-TEST] Ocean Breeze Villa`, `[QA-TEST] Ceylon Tea Shop`, `[QA-TEST] Sigiriya Sunrise Hike`, `[QA-TEST] Kandy Heritage Tour`).
2. Use a clearly marked test email/note for bookings/inquiries (e.g., `qa-test+consumer@example.com`).
3. Never modify or delete pre-existing non-`[QA-TEST]` records.
4. Complete the post-run cleanup checklist in `TC-XDB-003` when finished.

### 1.5 Suite Coverage Overview
| Suite | Prefix | Cross-App Area | Key Risk / Status |
|---|---|---|---|
| Suite 1 | `TC-XAUTH` | Shared Nhost Auth, Role Isolation & Verification Gating | `apps/backend` `POST /admin-users/sync` role-guard drift |
| Suite 2 | `TC-XHOT` | Hotels & Rooms (Admin → Consumer) | Inactive room leak; in-memory hotel booking & fee mismatch |
| Suite 3 | `TC-XSHOP` | Shops / Marketplace (Admin → Moderation → Consumer) | Missing `status` filter leaks `pending`/inactive shops |
| Suite 4 | `TC-XACT` | Activities (Admin → Consumer) | Read propagation live; consumer booking stubbed |
| Suite 5 | `TC-XTOUR` | Tour Packages & Inquiries/Bookings (Bidirectional) | `draft` leak; `POST /public-tours/inquiries` 404; mocked `GET /users/me/tour-bookings` |
| Suite 6 | `TC-XDB` | Schema Parity, Delete Integrity & Nhost Cleanup | Prisma 5.22 vs 6.19 drift (`BusinessVerification`, `PushToken`, `deletedAt`) |

---

## 2. Priority, Type & Execution Status Legend

- **Priority:** `P0` (Blocker / Security / Core Flow) | `P1` (High / Major Feature) | `P2` (Medium / Edge Case) | `P3` (Low / UI Polish or Stub Verification)
- **Type:** `Functional` | `Validation` | `API` | `Security` | `Negative` | `UI/UX` | `Integration` | `Platform`
- **Execution Status:** Mark each test `[ ]` as `PASS`, `FAIL`, `BLOCKED`, or `KNOWN DEFECT` (see [Appendix A](#9-appendix-a-cross-app-contract-mismatches--integration-blockers-matrix)).

---

## 3. Suite 1: Shared Nhost Auth, Role Isolation & Verification Gating (`TC-XAUTH`)

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-XAUTH-001 | Unverified partner blocked from creating listings; zero leakage to Consumer app | P0 | Security | Unverified partner account (`BusinessVerification.status != 'approved'`) | 1. Log into `RoamCeylonAdmin` as unverified `hotel_manager` (repeat for `shop_partner`, `activity_provider`, `tour_guide`).<br>2. Attempt `POST /hotels`, `POST /rooms`, `POST /shops`, `POST /activities/list`, `POST /tour-guide/packages` (via UI or API).<br>3. Check `RoamCeylon` consumer endpoints (`GET /hotel/suggest`, `GET /marketplace/products`, `GET /public-activities`, `GET /public-tours/packages`). | Admin backend `VerifiedGuard` rejects all listing creation with `403 BUSINESS_NOT_VERIFIED`. Zero unverified listings appear in Nhost DB or Consumer app. | `[ ]` | |
| TC-XAUTH-002 | Admin verification approval unlocks partner listing creation → visible in Consumer app | P0 | Integration | Partner account from `TC-XAUTH-001` has submitted verification docs (`status = 'pending'`) | 1. Approve verification via `PATCH /verification/{userId}/approve` using platform `admin` JWT or `x-admin-api-key` (on port `3001`).<br>2. As partner in `RoamCeylonAdmin`, create a `[QA-TEST]` active listing.<br>3. Refresh the corresponding screen in `RoamCeylon` (via port `3002`). | Partner can now create the listing (`201 Created`); listing persists in Nhost DB and is immediately served by `apps/backend` to `RoamCeylon`. | `[ ]` | |
| TC-XAUTH-003 | Consumer Nhost JWT rejected by Admin partner endpoints | P0 | Security | Valid **consumer** Nhost JWT (from `RoamCeylon` login) | 1. Call Admin backend (`:3001`) endpoints `GET /verification`, `PATCH /verification/{id}/approve`, `POST /notifications/send`, `PATCH /shops/{id}/status`, `GET /admin-users/deactivated` with consumer JWT.<br>2. Verify HTTP status codes. | All admin-only routes return `403 Forbidden`. Consumer JWT must not grant partner/admin privileges. | `[ ]` | |
| TC-XAUTH-004 | Cross-backend `POST /admin-users/sync` role-escalation parity check | P0 | Security | Valid **consumer** Nhost JWT | 1. Call `POST /admin-users/sync` with `{ "role": "admin" }` on `RoamCeylonAdmin/backend` (`:3001`).<br>2. Repeat the exact same request on `apps/backend` (`:3002`). | `:3001` rejects/ignores privileged role assignment (verified in `security.spec.ts`). **Known Cross-App Drift:** `:3002` (`apps/backend/src/modules/admin-users/admin-users.controller.ts:46-59`) lacks `PRIVILEGED_ROLES` guard and accepts `body.role` directly! | `[ ]` | |
| TC-XAUTH-005 | Deactivated Admin partner account disabled in Nhost Auth; check Consumer listing impact | P1 | Integration | Disposable `[QA-TEST]` partner account with an active listing in Nhost DB | 1. Call `DELETE /admin-users/me` on `:3001` as the disposable partner.<br>2. Try logging in again in `RoamCeylonAdmin` and `RoamCeylon`.<br>3. Check whether the partner's listing still appears in `RoamCeylon`. | Account is soft-deleted (`deletedAt` set) and disabled in Nhost `auth.users` — login fails on **both** apps. Record product decision on whether deactivated partners' listings remain visible or should auto-hide in `apps/backend`. | `[ ]` | |
| TC-XAUTH-006 | Same Nhost JWT accepted seamlessly across both local backends | P1 | Integration | Valid Nhost JWT for a user with shared `NHOST_JWT_SECRET` | 1. Call `GET /admin-users/me` on `:3001`.<br>2. Call `GET /users/me` on `:3002` using the same Bearer token. | Both backends verify the JWT signature cleanly without `401` (confirms `NHOST_JWT_SECRET` parity between both `.env` files). | `[ ]` | |

---

## 4. Suite 2: Hotels & Rooms — Provider → Consumer Lifecycle (`TC-XHOT`)

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-XHOT-001 | Provider creates active hotel & room → Consumer sees hotel & lowest price | P0 | Integration | Verified `hotel_manager` in `RoamCeylonAdmin`; Consumer logged into `RoamCeylon` | 1. In `RoamCeylonAdmin`, create hotel `[QA-TEST] Ocean Breeze Villa` (`status: 'active'`) with room `[QA-TEST] Deluxe Suite` at `LKR 25,000/night` (`status: 'active'`).<br>2. Open `HotelBookingScreen` in `RoamCeylon` (and call `GET /hotel/suggest` on `:3002`). | Hotel appears in `RoamCeylon` with accurate name, images, location, room details, and `lowestPrice = 25000`. | `[ ]` | |
| TC-XHOT-002 | Provider updates hotel details & room price → Consumer sees updated values | P1 | Integration | Hotel & room from `TC-XHOT-001` exist | 1. In `RoamCeylonAdmin`, edit hotel description/images and update room price from `25000` to `30000`.<br>2. Refresh `HotelBookingScreen` in `RoamCeylon`. | Updated description, image URLs (served from Nhost Storage), and new price `30000` render accurately in Consumer app. | `[ ]` | |
| TC-XHOT-003 | Provider marks room `inactive` / `maintenance` → Consumer visibility & `lowestPrice` check | P0 | Integration | Hotel from `TC-XHOT-001` has Room A (`active`, `30000`) and add Room B (`active`, `12000`) | 1. Verify `lowestPrice = 12000` in Consumer app.<br>2. In `RoamCeylonAdmin`, set Room B status to `inactive` (or `maintenance`) via `PATCH /rooms/:id/status`.<br>3. Refresh `HotelBookingScreen` / `GET /hotel/suggest` on `:3002`. | **Expected contract:** Room B disappears and `lowestPrice` returns to `30000`. **Known Cross-App Defect:** `apps/backend/src/modules/hotel/hotel.service.ts:116-120` uses `include: { rooms: true }` with NO status filter — Room B remains visible and skews `lowestPrice` to `12000`! | `[ ]` | |
| TC-XHOT-004 | Provider deactivates hotel → Hotel disappears from Consumer app | P0 | Integration | Hotel from `TC-XHOT-001` exists | 1. Set hotel `status` to `inactive` in `RoamCeylonAdmin` / Nhost DB.<br>2. Refresh `HotelBookingScreen` / call `GET /hotel/suggest`. | Hotel is immediately excluded from `GET /hotel/suggest` (`where: { status: 'active' }`) and disappears from Consumer app. | `[ ]` | |
| TC-XHOT-005 | Consumer books hotel room → verify DB persistence, Admin visibility & price parity | P0 | Integration | Active hotel & room from `TC-XHOT-001` restored to `active` | 1. In `RoamCeylon`, select Room A for 2 nights on `HotelBookingScreen`.<br>2. Record UI total (subtotal + 10% service + 8% tax) vs `POST /hotel/book` response total.<br>3. Check Nhost DB & `RoamCeylonAdmin` Booking module.<br>4. Restart `apps/backend` (`:3002`) and call `GET /hotel/bookings`. | **Expected contract:** Booking persists to Nhost DB, matches UI total, survives restart, and appears in Admin. **Known Cross-App Defect:** `apps/backend` stores bookings in memory (`private bookings = []`, lost on restart, never in DB/Admin), and calculates `room.price * nights` without UI's 10% service + 8% tax! | `[ ]` | |

---

## 5. Suite 3: Shops / Marketplace — Provider → Moderation → Consumer Lifecycle (`TC-XSHOP`)

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-XSHOP-001 | Partner creates new shop (`pending`) → Consumer Marketplace MUST hide unapproved shop | P0 | Integration | Verified `shop_partner` in `RoamCeylonAdmin` | 1. In `RoamCeylonAdmin`, create shop `[QA-TEST] Ceylon Tea House` (category: `Tea`, default status `pending`).<br>2. Open `MarketplaceHomeScreen` & `MarketplaceCategoryScreen` in `RoamCeylon` (and call `GET /marketplace/products` on `:3002`). | **Expected contract:** `pending` shop is hidden from consumers until approved by platform admin. **Known Cross-App Defect:** `apps/backend/src/modules/marketplace/marketplace.service.ts:104-108` runs `prisma.shop.findMany` with **no `status` filter** — unapproved `pending` shop is immediately leaked to consumers! | `[ ]` | |
| TC-XSHOP-002 | Platform admin approves shop (`active`) → Consumer sees shop in Marketplace | P0 | Integration | `[QA-TEST] Ceylon Tea House` in `pending` state | 1. Call `PATCH /shops/{id}/status` with `{ "status": "active" }` using platform `admin` JWT or `x-admin-api-key` on `:3001`.<br>2. Refresh `MarketplaceHomeScreen`, `MarketplaceCategoryScreen` (`Tea`), `ProductDetailsScreen`, and `ShopDetailsScreen` in `RoamCeylon`. | Shop appears under `Tea` category with accurate name, description, location, and Nhost Storage image URLs across all 4 screens. | `[ ]` | |
| TC-XSHOP-003 | Partner edits shop details/category/images → Consumer sees updates | P1 | Integration | Approved shop from `TC-XSHOP-002` | 1. In `RoamCeylonAdmin`, edit shop name/category (e.g., `Tea` → `Spices`) and upload a new image.<br>2. Refresh `MarketplaceHomeScreen` & `MarketplaceCategoryScreen` in `RoamCeylon`. | Updated name and image appear immediately; shop moves from `Tea` to `Spices` category filter (verify no stale cache issue). | `[ ]` | |
| TC-XSHOP-004 | Admin rejects/deactivates shop OR partner deletes shop → disappears from Consumer | P0 | Integration | Shop from `TC-XSHOP-002` | 1. Set shop status to `rejected` / `inactive` via `PATCH /shops/{id}/status` on `:3001` → check `GET /marketplace/products` on `:3002`.<br>2. Delete shop via `DELETE /shops/{id}` in `RoamCeylonAdmin` → check `GET /marketplace/products` and `GET /marketplace/products/{id}`. | **Expected contract:** Inactive/rejected shop hides immediately; deleted shop returns `404` on detail fetch and disappears from list. *(Note: step 1 will currently fail due to missing `status` filter in `marketplace.service.ts`.)* | `[ ]` | |

---

## 6. Suite 4: Activities — Provider → Consumer Lifecycle (`TC-XACT`)

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-XACT-001 | Provider creates `active` activity → Consumer sees it in Explore → Activities | P0 | Integration | Verified `activity_provider` in `RoamCeylonAdmin` | 1. In `RoamCeylonAdmin`, create `[QA-TEST] Sigiriya Sunrise Hike` (`status: 'active'`, price, schedule, difficulty, max participants, image).<br>2. Open `Explore` → `ActivitiesScreen` → `ActivityDetailsScreen` in `RoamCeylon` (`GET /public-activities` on `:3002`). | Activity appears immediately with matching title, price, image, difficulty, schedule, and capacity. | `[ ]` | |
| TC-XACT-002 | Provider updates activity price, schedule & images → Consumer sees updates | P1 | Integration | Activity from `TC-XACT-001` | 1. In `RoamCeylonAdmin`, update price, difficulty (`moderate`), schedule, and photo on `UpdateActivity`.<br>2. Pull/re-open `ActivitiesScreen` & `ActivityDetailsScreen` in `RoamCeylon`. | All updated fields render accurately in Consumer app without stale data. | `[ ]` | |
| TC-XACT-003 | Provider deactivates or deletes activity → disappears from Consumer app | P0 | Integration | Activity from `TC-XACT-001` | 1. Toggle activity status to `inactive`/`draft` via `PATCH /activities/list/{id}/status` on `:3001`.<br>2. Refresh `ActivitiesScreen` (`GET /public-activities` on `:3002`).<br>3. Re-activate, then delete activity via `DELETE /activities/list/{id}`.<br>4. Refresh `ActivitiesScreen`. | Both deactivation AND deletion immediately remove the activity from `GET /public-activities` (`where: { status: 'active' }`). | `[ ]` | |
| TC-XACT-004 | Consumer activity booking gap (`ActivityDetailsScreen` → `activity_bookings`) | P2 | Integration | Active activity from `TC-XACT-001` | 1. Tap **Book Now** on `ActivityDetailsScreen` in `RoamCeylon`.<br>2. Inspect `activity_bookings` table in Nhost DB and Admin Activities Bookings screen. | Documents current stub state: Consumer displays `alert('Booking flow not implemented yet!')`; Admin Activities `Bookings.tsx` is also a stub; zero `activity_bookings` rows created. | `[ ]` | |

---

## 7. Suite 5: Tour Packages & Inquiries/Bookings — Bidirectional Lifecycle (`TC-XTOUR`)

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-XTOUR-001 | Guide creates `draft` package → Consumer MUST NOT see unpublished draft | P0 | Integration | Verified `tour_guide` in `RoamCeylonAdmin` | 1. In `RoamCeylonAdmin`, create `[QA-TEST] Kandy Heritage Tour` with `publishImmediately: false` (`status: 'draft'`).<br>2. Open `TourPackagesScreen` in `RoamCeylon` and call `GET /public-tours/packages` on `:3002`. | **Expected contract:** Unpublished `draft` package is hidden from consumers. **Known Cross-App Defect:** `apps/backend/src/modules/public-tours/public-tours.controller.ts:10-20` filters `status: { in: ['active', 'published', 'draft'] }` — leaking drafts! | `[ ]` | |
| TC-XTOUR-002 | Guide publishes package (`active`) → Consumer sees full package & gallery | P0 | Integration | Package from `TC-XTOUR-001` | 1. In `RoamCeylonAdmin`, publish/toggle package status to `active`.<br>2. Open `TourPackagesScreen` → `TourPackageDetailsScreen` in `RoamCeylon`. | Package renders with accurate title, price, duration, itinerary, and gallery images from Nhost Storage. *(Check `TourPackagesScreen.tsx:30` uses `EXPO_PUBLIC_API_URL`, not hardcoded `192.168.8.198:3001`!)* | `[ ]` | |
| TC-XTOUR-003 | Consumer submits tour inquiry (`POST /public-tours/inquiries`) against `apps/backend` (`:3002`) | P0 | Integration | Active package from `TC-XTOUR-002`; `RoamCeylon` pointed at `:3002` | 1. Open `TourPackageBookingScreen` in `RoamCeylon`.<br>2. Fill valid guest details, future date, email, and submit.<br>3. Inspect HTTP status on `:3002`. | **Expected contract:** Returns `201 Created`, persists `TourBooking`/`TourInquiry`, and creates `TourNotification`. **Known Cross-App Defect:** `apps/backend` does NOT implement `POST /public-tours/inquiries` → returns **`404 Not Found`**! | `[ ]` | |
| TC-XTOUR-004 | Submit `POST /public-tours/inquiries` directly against `RoamCeylonAdmin/backend` (`:3001`) | P0 | Integration | Active package from `TC-XTOUR-002` | 1. POST valid inquiry payload (`packageId`, `guestName`, `guestEmail`, `date`, `guests`) to `http://localhost:3001/public-tours/inquiries`.<br>2. Check `tour_bookings` & `tour_notifications` in Nhost DB.<br>3. Open `RoamCeylonAdmin` as the owning `tour_guide` (`TourHomeScreen`, `Bookings`, `Notifications`).<br>4. Also repeat with a `draft`/`inactive` package ID. | Active package returns `201 Created`, inserts `TourBooking` (note: creates `TourBooking` rather than `TourInquiry`) and `TourNotification`, and appears in guide's Bookings + Notifications (+ Push if token registered). Draft/inactive package is rejected (`400`). | `[ ]` | |
| TC-XTOUR-005 | Guide updates booking status → Consumer checks `HomeScreen` active booking (`GET /users/me/tour-bookings`) | P1 | Integration | Booking created in `TC-XTOUR-004` | 1. As `tour_guide` in `RoamCeylonAdmin`, transition booking `pending` → `confirmed` → `completed`.<br>2. In `RoamCeylon` (as Consumer), check `HomeScreen` and call `GET /users/me/tour-bookings` on `:3002`. | **Expected contract:** Consumer sees live booking status (`confirmed`/`completed`). **Known Cross-App Defect:** `apps/backend/src/modules/users/users.controller.ts:45-49` returns hardcoded `[]` — booking never appears! | `[ ]` | |
| TC-XTOUR-006 | Guide deletes package → Consumer no longer sees deleted package | P1 | Integration | `[QA-TEST]` package from `TC-XTOUR-001` | 1. In `RoamCeylonAdmin`, delete package from `EditPackage` (`DELETE /tour-guide/packages/:id`).<br>2. Refresh `TourPackagesScreen` in `RoamCeylon` (`GET /public-tours/packages` on `:3002`). | Package disappears cleanly from Consumer app. (Verify no orphaned/500 error if Consumer tries refreshing an already-open `TourPackageDetailsScreen`.) | `[ ]` | |

---

## 8. Suite 6: Shared Nhost DB Schema Parity, Delete Integrity & Cleanup (`TC-XDB`)

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-XDB-001 | Prisma schema parity & drift audit across both backends | P1 | Integration | Access to both `schema.prisma` files & Nhost DB | 1. Compare `RoamCeylonAdmin/backend/prisma/schema.prisma` (Prisma `5.22.0`) and `apps/backend/prisma/schema.prisma` (Prisma `6.19.x`) for shared tables: `hotels`, `rooms`, `shops`, `activities`, `tour_packages`, `tour_bookings`, `tour_inquiries`, `tour_notifications`, `admin_users`, `User`.<br>2. Verify known drift models: `BusinessVerification` (`business_verifications`), `PushToken` (`push_tokens`), and `AdminUser.deletedAt`. | Shared columns match DB types without runtime Prisma errors. Document any drift (`BusinessVerification`, `PushToken`, `AdminUser.deletedAt` are absent from `apps/backend/prisma/schema.prisma`) so future migrations in one backend do not break the other. | `[ ]` | |
| TC-XDB-002 | Delete / cascade integrity when Admin removes parent record | P1 | Negative | `[QA-TEST]` hotel with 2 rooms (and/or package with booking) | 1. Delete a `[QA-TEST]` hotel or room in Admin while Consumer has `HotelBookingScreen` open.<br>2. Tap Submit/Book on the stale Consumer screen.<br>3. Verify DB has no orphan rooms or `500` crash on Consumer backend. | Foreign-key/cascade rules clean up or block deletion cleanly; Consumer receives graceful `404`/`400` error instead of unhandled `500`. | `[ ]` | |
| TC-XDB-003 | Post-QA Nhost DB cleanup checklist | P0 | Functional | All cross-app QA tests completed | 1. Query and delete all `[QA-TEST]` rows created in:<br>   - `rooms` & `hotels`<br>   - `shops`<br>   - `activities` & `activity_bookings`<br>   - `tour_notifications`, `tour_bookings`, `tour_inquiries`, `tour_packages`<br>   - `SavedTrip`, `ChatSession`, `Message`, `PlannerFeedback` (if created during testing)<br>2. Verify uploaded `[QA-TEST]` test images are removed from Nhost Storage buckets if desired.<br>3. Re-check consumer endpoints return only legitimate data. | Live Nhost PostgreSQL database contains zero leftover `[QA-TEST]` records; Consumer & Admin apps show clean real data. | `[ ]` | |

---

## 9. Appendix A: Cross-App Contract Mismatches & Integration Blockers Matrix

| # | Priority | Area | Admin Side (`RoamCeylonAdmin`) | Consumer Side (`apps/backend` / `RoamCeylon`) | Current Behavior (Defect) | Expected Contract |
|---|---|---|---|---|---|---|
| 1 | `P0` | Tour Booking Inquiries | `backend/src/tour-guide/public-tour.controller.ts:17` implements `POST /public-tours/inquiries` | `RoamCeylon/src/screens/explore/TourPackageBookingScreen.tsx:74` posts to `/public-tours/inquiries`; `apps/backend/src/modules/public-tours/public-tours.controller.ts` does NOT implement it | Consumer inquiry fails with **`404 Not Found`** when pointed at `apps/backend` | Either implement `POST /public-tours/inquiries` in `apps/backend` (writing to shared Nhost DB + triggering notification) or route explicitly via shared API |
| 2 | `P0` | Draft Tour Package Leak | `tour-guide` saves unpublished packages as `status: 'draft'` | `apps/backend/src/modules/public-tours/public-tours.controller.ts:10-20` queries `status: { in: ['active', 'published', 'draft'] }` | Unpublished `draft` packages are visible to consumers | Exclude `'draft'` (return only `'active'` / `'published'`) |
| 3 | `P0` | Unapproved Shop Leak | `shops` created as `pending`; only platform admin approves to `active` | `apps/backend/src/modules/marketplace/marketplace.service.ts:104-108` queries `prisma.shop.findMany` with NO `status` filter | `pending`, `rejected`, and `inactive` shops are visible in Consumer Marketplace | Filter by `where: { status: 'active' }` (or approved status enum used by Admin) |
| 4 | `P0` | Inactive Room Leak | `rooms` support `PATCH /rooms/:id/status` (`inactive`/`maintenance`) | `apps/backend/src/modules/hotel/hotel.service.ts:116-120` uses `include: { rooms: true }` with NO status filter | Inactive/maintenance rooms appear to consumers and skew `lowestPrice` | Filter `rooms: { where: { status: 'active' } }` (or `'available'`) |
| 5 | `P0` | Hotel Bookings Persistence & Pricing | Hotel Manager views bookings in Admin (expects DB rows) | `apps/backend/src/modules/hotel/hotel.service.ts:62,152-214` stores bookings in memory; `HotelBookingScreen.tsx:131-136` adds 10% service + 8% tax vs backend `room.price * nights` | Bookings are lost on restart, never reach Admin/DB, and UI total mismatches backend total | Persist bookings to shared Nhost DB table and share one authoritative price calculation |
| 6 | `P1` | Consumer Active Tour Bookings | `tour_bookings` rows exist and update status in Admin | `apps/backend/src/modules/users/users.controller.ts:45-49` returns hardcoded `[]` | Consumer `HomeScreen` never shows active tour bookings | Query real `tour_bookings` rows for `req.user.userId` from Nhost DB |
| 7 | `P0` | `POST /admin-users/sync` Security Parity | `RoamCeylonAdmin/backend` blocks self-assignment of `PRIVILEGED_ROLES` | `apps/backend/src/modules/admin-users/admin-users.controller.ts:46-59` only checks `JwtAuthGuard` and trusts `body.role` | Any consumer JWT can call `:3002/admin-users/sync` with `{ "role": "admin" }` | Enforce identical `PRIVILEGED_ROLES` / `SYSTEM_ROLES` guard (or remove duplicate route from `apps/backend`) |
| 8 | `P1` | Schema Version & Model Drift | Prisma `5.22.0` (`BusinessVerification`, `PushToken`, `AdminUser.deletedAt` present) | Prisma `6.19.x` (those 2 models and `deletedAt` absent) | Risk of divergent migrations / broken introspection on shared Nhost DB | Align shared schema ownership & Prisma version policy across both backends |
| 9 | `P1` | Activity Bookings Gap | `activity_bookings` table exists; Admin `Bookings.tsx` is a stub | `ActivityDetailsScreen.tsx:105` alerts `"Booking flow not implemented yet!"` | No end-to-end activity booking flow exists yet | Implement consumer booking endpoint + Admin management screen when scoped |
| 10 | `P1` | Port & LAN URL Defaults | Default port `3001`; fallback `http://192.168.8.198:3001` | Default port `3001`; `CONFIG` fallback `http://localhost:3000`; `TourPackagesScreen.tsx:30` fallback `http://192.168.8.198:3001` | Local port collision & hardcoded LAN IP requests | Assign distinct default ports (e.g., `3001` vs `3002`) and remove hardcoded LAN IPs |
