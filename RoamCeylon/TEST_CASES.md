# RoamCeylon — Comprehensive QA Test Case Specification

> **Application:** RoamCeylon (Consumer Mobile App + NestJS Backend)
> **Scope:** `RoamCeylon` (Expo / React Native) & `apps/backend` (NestJS / Prisma / PostgreSQL / Nhost)
> **Document Purpose:** End-to-end functional, integration, API, negative, security, and cross-platform test cases derived directly from the codebase.

---

## Table of Contents

1. [Architecture, Modules & Test Environment](#1-architecture-modules--test-environment)
2. [Priority, Type & Execution Status Legend](#2-priority-type--execution-status-legend)
3. [Suite 1: App Launch, Navigation, Deep Links & Session Routing (`TC-CNAV`)](#3-suite-1-app-launch-navigation-deep-links--session-routing-tc-cnav)
4. [Suite 2: Authentication, Onboarding, Refresh Token & Profile (`TC-CAUTH`)](#4-suite-2-authentication-onboarding-refresh-token--profile-tc-cauth)
5. [Suite 3: Home Dashboard & Navigation Shortcuts (`TC-CHOME`)](#5-suite-3-home-dashboard--navigation-shortcuts-tc-chome)
6. [Suite 4: Explore — Activities & Tour Packages (`TC-CEXP`)](#6-suite-4-explore--activities--tour-packages-tc-cexp)
7. [Suite 5: Marketplace (`TC-CMKT`)](#7-suite-5-marketplace-tc-cmkt)
8. [Suite 6: Hotel Suggestions & Booking (`TC-CHOT`)](#8-suite-6-hotel-suggestions--booking-tc-chot)
9. [Suite 7: AI Trip Planner, Chat NLP, Saved Trips & Feedback (`TC-CAI`)](#9-suite-7-ai-trip-planner-chat-nlp-saved-trips--feedback-tc-cai)
10. [Suite 8: Transport, Location Picker & Ride Tracking (`TC-CTRN`)](#10-suite-8-transport-location-picker--ride-tracking-tc-ctrn)
11. [Suite 9: ML Recommendations, Places Proxy, Analytics & Health (`TC-CML`)](#11-suite-9-ml-recommendations-places-proxy-analytics--health-tc-cml)
12. [Suite 10: Settings, Profile, Password, Privacy Policy & Emergency (`TC-CSET`)](#12-suite-10-settings-profile-password-privacy-policy--emergency-tc-cset)
13. [Suite 11: Security, Authorization, IDOR, Rate Limiting & Negative API Testing (`TC-CSEC`)](#13-suite-11-security-authorization-idor-rate-limiting--negative-api-testing-tc-csec)
14. [Suite 12: Cross-Cutting, Offline Resilience & Platform Testing (`TC-CXCUT`)](#14-suite-12-cross-cutting-offline-resilience--platform-testing-tc-cxcut)
15. [Appendix A: Known Codebase Defects & Mock/Stub Screens](#15-appendix-a-known-codebase-defects--mockstub-screens)

---

## 1. Architecture, Modules & Test Environment

### 1.1 Navigation Stacks, Contexts & Deep Links
| Layer | Implementation | Key Routes / Keys |
|---|---|---|
| Entry & Root | `index.ts` → `App.tsx` → `src/navigation/RootNavigator.tsx` | Switches between `AuthStack` and `MainStack` based on `AuthContext` |
| Unauthenticated Stack | `src/navigation/AuthStack.tsx` | `Splash`, `Welcome`, `Register`, `Login`, `GoogleSignIn`, `EmailVerification`, `ProfileSetup`, `PasswordReset`, `LinkSent`, `EnterNewPassword` |
| Authenticated Stack | `src/navigation/MainStack.tsx` | `Home`, `Explore`, `Activities`, `ActivityDetails`, `TourPackages`, `TourPackageDetails`, `TourPackageBooking`, `MarketplaceHome`, `MarketplaceCategory`, `ProductDetails`, `ShopDetails`, `AIWelcome`, `AIHome`, `AIChat`, `AITripPlanner`, `SavedTrips`, `AIPlannerTesting`, `Transport`, `TransportLocationPicker`, `TransportStatus`, `HotelBooking`, `Emergency`, `SettingsHome`, `PersonalInfo`, `ChangePassword`, `PrivacyPolicy` *(note: `MapScreen` is not registered in `MainStack.tsx`)* |
| React Contexts | `src/context/` | `AuthContext.tsx` (in `RootNavigator`), `LoadingContext.tsx`, `PlannerContext.tsx` (`AsyncStorage`), `MapContext.tsx` |
| SecureStore Keys | `expo-secure-store` | `authToken`, `nhostRefreshToken`, `userId`, `tempRegistrationData` |
| Deep Link Scheme | `roamceylon://` | `roamceylon://verify-email`, `roamceylon://reset-password` |

### 1.2 Test Environment Prerequisites
- **Backend Server:** Running NestJS 11 API (`apps/backend`, Prisma 6.19, default port `3001`) connected to the shared **Nhost PostgreSQL** database (`DATABASE_URL`, `DIRECT_URL`, extensions: `postgis`, `vector`, `citext`).
- **Port & API URL Configuration:**
  - `RoamCeylon/src/config/index.ts` defaults to `http://localhost:3000` when `EXPO_PUBLIC_API_URL` is unset.
  - `RoamCeylon/.env.example` documents `http://localhost:3001`.
  - `src/screens/explore/TourPackagesScreen.tsx` line 30 hardcodes fallback `http://192.168.8.198:3001` via raw `fetch()`.
  - Set `EXPO_PUBLIC_API_URL` explicitly in `RoamCeylon/.env` (e.g., `http://<LAN_IP>:3001` for standalone testing, or `http://<LAN_IP>:3002` when running alongside `RoamCeylonAdmin/backend` on `3001`). See [CROSS_APP_TEST_CASES.md](../CROSS_APP_TEST_CASES.md) for dual-backend setup.
- **Frontend Build:** Expo SDK 54 (`~54.0.30`) / React Native `0.81.5` / React `19.1.0` **Development Build** (`expo-dev-client`) required for native modules: `@rnmapbox/maps`, `@react-native-google-signin/google-signin`, `expo-location`, `expo-secure-store`, `@react-native-community/datetimepicker`.
- **Auth & External Services:**
  - Shared **Nhost Hasura Auth** tenant (`EXPO_PUBLIC_NHOST_SUBDOMAIN`, `EXPO_PUBLIC_NHOST_REGION`, `NHOST_JWT_SECRET`).
  - Optional backend integrations: `GEMINI_API_KEY` (AI planner/chat), `GOOGLE_PLACES_API_KEY` + Nhost Storage (`NHOST_ADMIN_SECRET`) for `/places/image/:placeName`, Redis for cache (`ioredis`), Python runtime + `.pkl` models in `apps/backend/data/training/` for ML predictions/retraining.
- **Test Accounts Matrix:**
  - 1 verified consumer email/password account (Primary Consumer — User A).
  - 1 secondary verified consumer email/password account (User B — for IDOR / ownership tests).
  - 1 unverified-email consumer account (registered in Nhost, email not yet confirmed).
  - 1 Google account (unregistered first-time flow, then returning sign-in flow).
  - 1 partner/admin Nhost JWT (for cross-role negative checks on `apps/backend`).
  - Seeded/test listings in shared Nhost DB (hotels, rooms, shops, activities, tour packages — ideally prefixed with `[QA-TEST]`).

### 1.3 Module Coverage Overview
| Suite | Prefix | Area | Implementation State |
|---|---|---|---|
| Suite 1 | `TC-CNAV` | Launch, Splash, Deep Links, Session Routing | Live |
| Suite 2 | `TC-CAUTH` | Auth, Onboarding, Refresh Token, `/users/me` | Live (Nhost + Backend) |
| Suite 3 | `TC-CHOME` | Home Dashboard & Shortcuts | Live (Bookings card & Alerts are stubbed) |
| Suite 4 | `TC-CEXP` | Explore: Activities & Tour Packages | Live read; Activity booking stubbed; Tour inquiry 404 on `apps/backend` |
| Suite 5 | `TC-CMKT` | Marketplace (Categories, Products, Shops) | Live read (missing status filter); Search/Chips/Cart/BottomNav stubbed |
| Suite 6 | `TC-CHOT` | Hotel Suggestions & Booking | Live suggest (inactive rooms leak); Bookings in-memory only |
| Suite 7 | `TC-CAI` | AI Trip Planner, Chat NLP, Saved Trips, Feedback | Live (Gemini + pgvector + Prisma + AsyncStorage fallback) |
| Suite 8 | `TC-CTRN` | Transport, Location Picker, Ride Tracking, WS | Backend live; Frontend buttons unwired & fallback demo active |
| Suite 9 | `TC-CML` | ML Recommendations, Places Proxy, Analytics, Health | Live (several endpoints unauthenticated) |
| Suite 10 | `TC-CSET` | Settings, Personal Info, Change Password, Privacy, Emergency | Live/Partial (`ChangePassword` Nhost v4 bug; several local-only prefs) |
| Suite 11 | `TC-CSEC` | Security, JWT, Auth Gaps, IDOR, Rate Limits, Validation | Security & Negative API Suite |
| Suite 12 | `TC-CXCUT` | Offline, NetInfo, Double-Tap, iOS/Android Platform | Cross-Cutting |

---

## 2. Priority, Type & Execution Status Legend

- **Priority:** `P0` (Blocker / Security / Core Flow) | `P1` (High / Major Feature) | `P2` (Medium / Edge Case) | `P3` (Low / UI Polish or Stub Verification)
- **Type:** `Functional` | `Validation` | `API` | `Security` | `Negative` | `UI/UX` | `Integration` | `Platform`
- **Execution Status:** Mark each test `[ ]` as `PASS`, `FAIL`, `BLOCKED`, or `KNOWN DEFECT` (see [Appendix A](#15-appendix-a-known-codebase-defects--mockstub-screens)).

---

## 3. Suite 1: App Launch, Navigation, Deep Links & Session Routing (`TC-CNAV`)

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-CNAV-001 | Splash screen renders and routes unauthenticated user to Welcome/AuthStack | P0 | Functional | Fresh install or logged-out state (`authToken` absent in `SecureStore`) | 1. Launch app.<br>2. Observe `SplashScreen` animation.<br>3. Wait for transition. | Splash screen renders cleanly with no crashes and routes to `AuthStack` (`Welcome` / `Login`). | `PASS` | Everything renders cleanly. |
| TC-CNAV-002 | Session restore for previously authenticated user | P0 | Functional | User logged in (`authToken`, `nhostRefreshToken`, `userId` exist in `SecureStore`); force-close app | 1. Re-open app.<br>2. Observe `RootNavigator` initialization. | `AuthContext` reads valid token from `SecureStore` and mounts `MainStack` (`Home`) directly without requiring re-login. | `PASS` | Goes straight to Home screen. |
| TC-CNAV-003 | Expired token on cold launch triggers refresh or redirects to AuthStack | P1 | Integration | `authToken` expired in `SecureStore` with valid/invalid `nhostRefreshToken` | 1. Test launch with expired `authToken` + valid `nhostRefreshToken`.<br>2. Test launch with expired `authToken` + revoked/invalid `nhostRefreshToken`. | With valid refresh token, session recovers seamlessly via Nhost `/v1/token`. With invalid refresh token, `SecureStore` tokens clear and user returns to `AuthStack`. | `PASS` | Verified by QA. |
| TC-CNAV-004 | Deep link `roamceylon://verify-email` handling | P1 | Integration | App installed with `roamceylon://` scheme | 1. Open `roamceylon://verify-email` (with token/query params from Nhost email).<br>2. Observe target screen. | App opens and navigates cleanly to the email verification / login flow without unhandled linking errors. | `PASS` | Navigated to the Login screen. |
| TC-CNAV-005 | Deep link `roamceylon://reset-password` handling | P1 | Integration | App installed with `roamceylon://` scheme | 1. Open `roamceylon://reset-password` (with refresh/reset token params).<br>2. Observe target screen. | App navigates directly to `EnterNewPassword` screen and preserves reset parameters. | `PASS` | Went to Reset Password screen. |
| TC-CNAV-006 | AuthStack vs MainStack route isolation | P0 | Security | User is logged out (`AuthContext` unauthenticated) | 1. Attempt to navigate directly via deep link to authenticated screens (`Home`, `SavedTrips`, `PersonalInfo`, `HotelBooking`). | `RootNavigator` only renders `AuthStack` when unauthenticated; protected screens cannot be mounted or loaded. | `PASS` | Did not navigate to authenticated screens using deep link. |
| TC-CNAV-007 | Android hardware back button behavior across Auth & Main stacks | P2 | Platform | Android device | 1. On `Home` (root of `MainStack`), press hardware Back.<br>2. On `Login` / `Welcome`, press hardware Back.<br>3. On nested screen (`ProductDetails`, `ActivityDetails`), press hardware Back. | Nested screens pop cleanly to previous screen; root screens do not loop back into `Splash` or crash the app. | `PASS` | No crashes; goes back cleanly. |

---

## 4. Suite 2: Authentication, Onboarding, Refresh Token & Profile (`TC-CAUTH`)

### 4.1 Registration, Email Verification & Login

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-CAUTH-001 | New user registration happy path | P0 | Functional | Valid unused email; Nhost Auth reachable | 1. Navigate `Welcome` → `Register`.<br>2. Enter valid name, email, password, confirm password.<br>3. Submit registration. | Nhost account created; user proceeds to `EmailVerification` screen (and/or `tempRegistrationData` stored in `SecureStore`). Confirmation email sent. | `[ ]` | |
| TC-CAUTH-002 | Registration form validation — empty, invalid email, weak/mismatched password | P1 | Validation | On `Register` screen | 1. Submit empty form.<br>2. Enter malformed email (`"abc@"`).<br>3. Enter short password.<br>4. Enter mismatched confirm password. | Inline/alert validation blocks submission for each case; no Nhost network call made. | `[ ]` | |
| TC-CAUTH-003 | Registration with duplicate existing email | P1 | Negative | Email already registered in Nhost | 1. Submit `Register` with existing email and valid password. | Displays clear duplicate-account error alert; user stays on `Register`; button re-enables. | `[ ]` | |
| TC-CAUTH-004 | Email verification screen flow & resend link | P1 | Functional | Newly registered unverified consumer account | 1. On `EmailVerification`, tap **Resend** verification email.<br>2. Verify email via link from inbox.<br>3. Return to app and log in. | Resend shows confirmation feedback; after clicking link, login succeeds and advances to `ProfileSetup` / `Home`. | `[ ]` | |
| TC-CAUTH-005 | Successful email/password login & auto-provisioning `User` row | P0 | Functional | Verified consumer account (User A) | 1. Enter valid email & password on `Login`.<br>2. Tap **Log In**.<br>3. Observe `SecureStore` & backend call `GET /users/me`. | `authToken`, `nhostRefreshToken`, `userId` saved in `SecureStore`; `GET /users/me` auto-creates `User` row in Nhost DB if missing and returns user profile; lands on `Home`. | `[ ]` | |
| TC-CAUTH-006 | Login form validation & invalid credentials | P1 | Negative | On `Login` screen | 1. Submit with empty email/password.<br>2. Submit wrong password.<br>3. Submit unregistered email. | Empty inputs blocked client-side; wrong password / unknown email display clear login failure alert; no crash and button re-enables. | `[ ]` | |
| TC-CAUTH-007 | Login with unverified email | P1 | Functional | Unverified consumer account | 1. Enter unverified email & valid password on `Login`.<br>2. Submit. | Displays email-not-verified prompt and directs user to `EmailVerification`. | `[ ]` | |
| TC-CAUTH-008 | Google Sign-In — first-time & returning user | P1 | Integration | Expo Dev Build with valid Google OAuth config | 1. Tap Google Sign-In on `GoogleSignInScreen`.<br>2. Authenticate with unregistered Google account.<br>3. Complete `ProfileSetup`.<br>4. Log out and sign in again with same Google account. | First login exchanges Google ID token with Nhost Auth, routes to `ProfileSetup`; returning login skips setup and lands on `Home` with cached user session. | `[ ]` | |
| TC-CAUTH-009 | Profile setup saves initial profile via `PATCH /users/me` | P1 | Functional | Authenticated new user on `ProfileSetup` | 1. Enter valid profile fields (name, phone, etc.).<br>2. Submit form. | `PATCH /users/me` persists fields to `User` table in Nhost DB; navigates to `Home`. | `[ ]` | |

### 4.2 Password Reset, Token Refresh & Logout

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-CAUTH-010 | Password reset end-to-end flow (`PasswordReset` → `LinkSent` → `EnterNewPassword`) | P0 | Integration | Registered verified consumer email | 1. On `Login`, tap **Forgot Password**.<br>2. Enter email and submit (`PasswordReset`).<br>3. Verify `LinkSent` screen and test **Resend**.<br>4. Open reset link (`roamceylon://reset-password`) from email.<br>5. Enter new password on `EnterNewPassword` and submit.<br>6. Log in with new password. | Reset email sends via Nhost; `EnterNewPassword` updates password via Nhost `/v1/token` / auth endpoint; old password fails and new password succeeds. | `[ ]` | |
| TC-CAUTH-011 | `api.ts` 401 interceptor refreshes expired `authToken` transparently | P0 | Integration | Logged in; `authToken` expired/invalidated while `nhostRefreshToken` is valid | 1. Trigger an authenticated API call (e.g., `GET /users/me` or `GET /planner/history`).<br>2. Monitor network logs for `401` → Nhost `/v1/token` → retried request. | Axios interceptor in `src/services/api.ts` refreshes token via `https://<subdomain>.auth.<region>.nhost.run/v1/token`, saves new `authToken` in `SecureStore`, and retries original request transparently (`200 OK`). | `[ ]` | |
| TC-CAUTH-012 | `api.ts` request interceptor attaches `Authorization` & `x-user-id` headers | P1 | API | Authenticated consumer session | 1. Call any endpoint through `apiService` (e.g., `GET /users/me`).<br>2. Inspect outgoing HTTP headers. | Request includes `Authorization: Bearer <authToken>` and `x-user-id: <userId>`. | `[ ]` | |
| TC-CAUTH-013 | `GET /users/me` & `PATCH /users/me` direct API check | P1 | API | Valid consumer JWT | 1. Call `GET /users/me` with Bearer token.<br>2. Call `PATCH /users/me` with valid profile update fields.<br>3. Re-fetch `GET /users/me`. | `200 OK` returning updated persisted user fields; unauthenticated request returns `401 Unauthorized`. | `[ ]` | |
| TC-CAUTH-014 | Logout clears `SecureStore` and resets session | P0 | Functional | Authenticated user on `SettingsHome` | 1. Tap **Log Out** and confirm.<br>2. Verify `authToken`, `nhostRefreshToken`, `userId` are deleted from `SecureStore`.<br>3. Force-close and reopen app. | User returns immediately to `AuthStack`; reopening app does not auto-login; previous user's data is not shown after another user logs in. | `[ ]` | |

---

## 5. Suite 3: Home Dashboard & Navigation Shortcuts (`TC-CHOME`)

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-CHOME-001 | Home screen renders greeting, profile info & quick action cards | P1 | UI/UX | Authenticated User A | 1. Land on `HomeScreen`.<br>2. Verify user name, visual layout, spacing, and quick access shortcuts (Explore, Marketplace, AI Planner, Transport, Hotels, Emergency, Settings). | Screen loads cleanly with real user name from `AuthContext`/`GET /users/me`; all navigation tiles respond to taps. | `[ ]` | |
| TC-CHOME-002 | Home navigation shortcuts route to correct screens | P1 | Functional | Authenticated on `HomeScreen` | 1. Tap Explore, Marketplace, AI Planner, Transport, Hotel Booking, Emergency, and Settings tiles one by one, returning back after each. | Each tile navigates to its corresponding `MainStack` screen with no navigation errors or broken params. | `[ ]` | |
| TC-CHOME-003 | Active tour bookings card (`GET /users/me/tour-bookings`) | P1 | Integration | User A has a real `TourBooking` row in Nhost DB (created via Admin/inquiry) | 1. Open `HomeScreen` and inspect network response for `GET /users/me/tour-bookings`.<br>2. Check Active Booking card UI. | **Expected product behavior:** Shows User A's active tour booking(s). *(Known Defect #2: `apps/backend/src/modules/users/users.controller.ts:45-49` currently returns hardcoded `[]` — Active Booking card never populates.)* | `[ ]` | |
| TC-CHOME-004 | Home Alerts tab stub behavior | P3 | UI/UX | Authenticated on `HomeScreen` | 1. Tap the **Alerts** tab/button (`HomeScreen.tsx:226`). | Displays `Alert.alert('Alerts', 'Notifications center coming soon.')` without crashing (stub documented in Appendix A.3). | `[ ]` | |

---

## 6. Suite 4: Explore — Activities & Tour Packages (`TC-CEXP`)

### 6.1 Activities

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-CEXP-001 | Explore hub navigates to Activities & Tour Packages | P1 | Functional | Authenticated on `HomeScreen` | 1. Open `ExploreScreen`.<br>2. Tap **Activities** → verify navigation.<br>3. Go back and tap **Tour Packages** → verify navigation. | Both sub-flows open cleanly and trigger their respective backend fetches. | `[ ]` | |
| TC-CEXP-002 | Activities list loads only `active` activities (`GET /public-activities`) | P0 | Integration | Nhost DB contains at least 1 `active` and 1 `inactive`/`draft` activity | 1. Open `ActivitiesScreen`.<br>2. Compare displayed cards against `GET /public-activities` response and DB rows. | Only activities with `status = 'active'` appear (`public-activities.service.ts:12-18`). Cards render title, price, image, category, and metadata accurately. | `[ ]` | |
| TC-CEXP-003 | Activities empty state & error handling | P2 | Negative | Simulate `GET /public-activities` returning `[]` or network error | 1. Open `ActivitiesScreen` with empty response.<br>2. Stop backend and reload `ActivitiesScreen`. | Spinner stops cleanly; empty state or user-friendly error renders without app crash. | `[ ]` | |
| TC-CEXP-004 | Activity details screen & `Book Now` stub behavior | P2 | Functional | At least 1 `active` activity exists | 1. Tap an activity card to open `ActivityDetailsScreen`.<br>2. Verify full description, images, schedule, difficulty, price, max participants.<br>3. Tap **Book Now**. | Details render accurately. **Current stub behavior:** `Book Now` triggers `alert('Booking flow not implemented yet!')` (`ActivityDetailsScreen.tsx:105`); no `activity_bookings` row is created. | `[ ]` | |

### 6.2 Tour Packages & Booking Inquiries

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-CEXP-005 | Tour Packages list loads from `GET /public-tours/packages` & hides drafts | P0 | Integration | Nhost DB contains 1 `active`, 1 `published`, and 1 `draft` tour package | 1. Open `TourPackagesScreen`.<br>2. Inspect API request URL and response.<br>3. Compare visible packages with DB statuses. | **Expected behavior:** Only `active`/`published` packages appear, using `CONFIG.API_BASE_URL`. *(Known Defect #3: `apps/backend/src/modules/public-tours/public-tours.controller.ts:10-20` includes `'draft'` in the query filter, leaking draft packages. Known Defect #10: `TourPackagesScreen.tsx:30` hardcodes fallback `http://192.168.8.198:3001` via raw `fetch()`.)* | `[ ]` | |
| TC-CEXP-006 | Tour Package details screen renders complete package data | P1 | UI/UX | At least 1 published tour package exists | 1. Tap a package card to open `TourPackageDetailsScreen`.<br>2. Scroll through hero image/gallery, itinerary, inclusions, price, duration, and CTA button. | All package details render accurately with no clipped text, missing images, or layout overflow. | `[ ]` | |
| TC-CEXP-007 | Tour Package booking form validation (`TourPackageBookingScreen`) | P1 | Validation | Open `TourPackageBookingScreen` from a package | 1. Submit empty form.<br>2. Enter invalid email format.<br>3. Enter invalid date / zero guests / empty phone.<br>4. Verify error feedback. | Form blocks invalid submissions and displays clear validation messages without calling the backend. | `[ ]` | |
| TC-CEXP-008 | Tour Package booking inquiry submission (`POST /public-tours/inquiries`) | P0 | Integration | Valid form inputs on `TourPackageBookingScreen`; `RoamCeylon` pointed at `apps/backend` | 1. Fill valid guest name, email, phone, date, guests, notes.<br>2. Tap Submit Inquiry.<br>3. Inspect HTTP status and response in logs. | **Expected behavior:** Returns `201 Created` and saves booking/inquiry to Nhost DB. *(Known Defect #1: `POST /public-tours/inquiries` does NOT exist in `apps/backend/src/modules/public-tours/public-tours.controller.ts` — returns `404 Not Found`! It only exists in `RoamCeylonAdmin/backend`.)* | `[ ]` | |

---

## 7. Suite 5: Marketplace (`TC-CMKT`)

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-CMKT-001 | Marketplace home loads categories (`GET /marketplace/categories`) | P1 | API | Backend running | 1. Open `MarketplaceHomeScreen`.<br>2. Inspect `GET /marketplace/categories` response. | Returns static/cached category list (`200 OK`) and renders category cards/tiles cleanly. | `[ ]` | |
| TC-CMKT-002 | Marketplace products/shops list hides unapproved/pending shops (`GET /marketplace/products`) | P0 | Integration | Nhost DB contains at least 1 `active` shop and 1 `pending`/`rejected` shop | 1. Open `MarketplaceHomeScreen`.<br>2. Call `GET /marketplace/products` (with and without `?category=`).<br>3. Verify which shops appear. | **Expected behavior:** Only approved/active shops appear. *(Known Defect #4: `apps/backend/src/modules/marketplace/marketplace.service.ts:104-108` runs `prisma.shop.findMany` with NO `status` filter — leaking `pending`/inactive shops. Also `const cached = false` on line 99 disables cache reads while still writing to cache.)* | `[ ]` | |
| TC-CMKT-003 | Category filtering (`MarketplaceCategoryScreen`) | P1 | Functional | Shops exist across 2+ categories | 1. Tap a category from `MarketplaceHomeScreen`.<br>2. Verify `GET /marketplace/products?category=<name>` filters results accurately. | Only shops belonging to the selected category are rendered on `MarketplaceCategoryScreen`. | `[ ]` | |
| TC-CMKT-004 | Product & Shop details navigation (`ProductDetailsScreen`, `ShopDetailsScreen`) | P1 | Functional | At least 1 shop with image/description exists | 1. Tap a product card → verify `ProductDetailsScreen` calls `GET /marketplace/products/:id` and displays full details.<br>2. Navigate to `ShopDetailsScreen` and verify shop info/location/images. | Details match Nhost DB row; invalid product ID returns clean `404` error handling instead of crash. | `[ ]` | |
| TC-CMKT-005 | Verify stubbed/no-op Marketplace UI controls | P3 | UI/UX | On `MarketplaceHomeScreen` & `MarketplaceCategoryScreen` | 1. Attempt to type in Search bar (`editable={false}`).<br>2. Tap filter chips (`Best Sellers`, `Tea`, `Gifts`, `Spices`).<br>3. Tap **Add to Cart**.<br>4. Tap bottom nav bar items. | Documents current stub state: Search is non-editable; chips and Add to Cart invoke `noop`; bottom nav is static `<View>` elements with no touch handlers (Appendix A.3). No crashes occur. | `[ ]` | |

---

## 8. Suite 6: Hotel Suggestions & Booking (`TC-CHOT`)

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-CHOT-001 | Hotel suggestions load active hotels & accurate rooms (`GET /hotel/suggest`) | P0 | Integration | Nhost DB contains 1 `active` hotel (with 1 `active` room + 1 `inactive`/cheaper maintenance room) and 1 `inactive` hotel | 1. Open `HotelBookingScreen`.<br>2. Inspect `GET /hotel/suggest` response.<br>3. Check displayed hotels, rooms, and `lowestPrice`. | Inactive hotel is excluded. **Expected room behavior:** Inactive/maintenance room should be excluded and not lower `lowestPrice`. *(Known Defect #5: `apps/backend/src/modules/hotel/hotel.service.ts:116-120` uses `include: { rooms: true }` with NO status filter on rooms.)* | `[ ]` | |
| TC-CHOT-002 | Hotel search & filtering | P1 | Functional | Multiple active hotels across different cities | 1. Filter/search hotels by city or keyword on `HotelBookingScreen`.<br>2. Clear search query. | Matching hotels display accurately; empty search result shows clean empty message. | `[ ]` | |
| TC-CHOT-003 | Date selection, night count & price breakdown calculation | P1 | Validation | On `HotelBookingScreen` with room selected | 1. Select check-in & check-out dates (e.g., 2 nights).<br>2. Inspect subtotal, taxes, service fee, and total shown in UI.<br>3. Compare with backend `POST /hotel/book` totalPrice response. | UI calculates night count and fees correctly without negative/zero nights. **Known Defect #6:** Frontend (`HotelBookingScreen.tsx:131-136`) adds **10% service + 8% tax**, whereas backend (`hotel.service.ts:185`) calculates only `room.price * nights` — total mismatch! | `[ ]` | |
| TC-CHOT-004 | Book hotel room (`POST /hotel/book`) & retrieve bookings (`GET /hotel/bookings`) | P0 | Integration | Authenticated User A | 1. Submit valid booking on `HotelBookingScreen`.<br>2. Call `GET /hotel/bookings` immediately.<br>3. Restart `apps/backend` and call `GET /hotel/bookings` again. | Step 2 returns the created booking. **Known Defect #6:** `hotel.service.ts:62,152-214` stores bookings in an **in-memory array** (`private bookings: HotelBooking[] = []`). Restarting `apps/backend` wipes all bookings, and bookings never appear in Nhost DB or Admin. | `[ ]` | |
| TC-CHOT-005 | Hotel booking negative & auth checks | P1 | Negative | Valid/invalid tokens | 1. Call `POST /hotel/book` without JWT → expect `401`.<br>2. Call `GET /hotel/bookings` without JWT → expect `401`.<br>3. Submit booking with nonexistent `hotelId`/`roomId` or check-out before check-in. | Auth-guarded routes reject unauthenticated calls with `401`; invalid room/date inputs return `400`/`404` cleanly. | `[ ]` | |

---

## 9. Suite 7: AI Trip Planner, Chat NLP, Saved Trips & Feedback (`TC-CAI`)

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-CAI-001 | AI Welcome & AI Home onboarding navigation | P2 | Functional | Authenticated User A | 1. Open AI Planner from Home (`AIWelcome` → `AIHome`).<br>2. Navigate to `AITripPlanner`, `AIChat`, and `SavedTrips`. | All screens load smoothly with expected layout and navigation transitions. | `[ ]` | |
| TC-CAI-002 | Generate trip plan (`POST /ai/trip-plan`) | P0 | Integration | `GEMINI_API_KEY` configured; pgvector embeddings seeded in Nhost DB | 1. Fill destination, days, budget, interests on `AITripPlanner`.<br>2. Submit to trigger `POST /ai/trip-plan`.<br>3. Inspect rendered itinerary & budget breakdown. | Returns structured day-by-day itinerary with explanations, coordinates/locations, and budget summary within timeout (`60000ms`). No malformed JSON or crash. | `[ ]` | |
| TC-CAI-003 | Enrich trip plan (`POST /ai/enrich-plan`) | P1 | Integration | Generated trip plan available | 1. Trigger plan enrichment from `AITripPlanner` (or direct API call to `POST /ai/enrich-plan`). | Returns enriched itinerary details (`200`/`201`) with valid safety/heuristic bounds applied. | `[ ]` | |
| TC-CAI-004 | AI Chat NLP extraction & multi-turn session (`POST /ai/chat/extract`) | P1 | Integration | Authenticated User A; Gemini configured | 1. Open `AIChat`.<br>2. Send natural language travel prompt (e.g., `"3 day beach trip to Galle under 50000 LKR"`).<br>3. Send follow-up message in same session. | `POST /ai/chat/extract` returns structured extracted parameters + assistant reply; `ChatSession` and `Message` rows persist in Nhost DB. | `[ ]` | |
| TC-CAI-005 | Chat history list, detail & delete (`GET/DELETE /ai/chat/history`) | P1 | Functional | At least 1 saved `ChatSession` for User A | 1. Open chat history in `SavedTripsScreen` / API.<br>2. Call `GET /ai/chat/history` and `GET /ai/chat/history/:sessionId`.<br>3. Delete session via `DELETE /ai/chat/history/:sessionId`.<br>4. Refresh history. | History lists User A's sessions only; messages load accurately; deleted session is removed from DB and UI. | `[ ]` | |
| TC-CAI-006 | Save, list, view, update & delete trips (`/planner/*`) | P0 | Integration | Authenticated User A; generated itinerary | 1. Save trip (`POST /planner/save`).<br>2. Open `SavedTripsScreen` (`GET /planner/history`).<br>3. Open trip (`GET /planner/:id`).<br>4. Edit trip title/notes/days (`PUT /planner/:id`).<br>5. Delete trip (`DELETE /planner/:id`). | Full CRUD persists in `SavedTrip` table in Nhost DB; `SavedTripsScreen` reflects every mutation cleanly. | `[ ]` | |
| TC-CAI-007 | Offline `AsyncStorage` fallback in `tripStorageService.ts` | P2 | Negative | User A has previously synced trips; disable network | 1. Turn on Airplane Mode.<br>2. Open `SavedTripsScreen`.<br>3. Re-enable network and pull to refresh. | Cached trips remain viewable offline from `AsyncStorage` without crashing; syncing recovers when back online. | `[ ]` | |
| TC-CAI-008 | Submit & read planner feedback (`POST /planner/feedback`) | P1 | Integration | Saved trip exists for User A | 1. Rate/submit feedback on a saved itinerary (`POST /planner/feedback`).<br>2. Verify `GET /planner/feedback/destination/:destination` and `GET /planner/feedback/category/:category`. | Feedback persists in `PlannerFeedback` table (`200`/`201`); aggregation endpoints reflect submitted feedback. | `[ ]` | |
| TC-CAI-009 | AI Planner Testing dev screen (`AIPlannerTestingScreen`) | P3 | UI/UX | Authenticated User A | 1. Check whether `AIPlannerTestingScreen` is reachable in production navigation (`MainStack.tsx:66`). | Screen loads without crash. **Note:** Flag for product whether this dev benchmarking screen should be gated behind `__DEV__` before production release. | `[ ]` | |

---

## 10. Suite 8: Transport, Location Picker & Ride Tracking (`TC-CTRN`)

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-CTRN-001 | Transport screen UI & unwired buttons check (`TransportScreen`) | P1 | Functional | Authenticated User A | 1. Open `TransportScreen`.<br>2. Tap **Schedule** button.<br>3. Tap **Request Ride** button (`TransportScreen.tsx:175-182`). | **Known Defect #7:** Both `TouchableOpacity` buttons currently have **no `onPress` handlers** — tapping them does nothing. Verify no crash. | `[ ]` | |
| TC-CTRN-002 | Location picker search via OpenStreetMap Nominatim (`TransportLocationPickerScreen`) | P1 | Integration | Device has internet access | 1. Open `TransportLocationPickerScreen`.<br>2. Type `"Colombo Fort"` / `"Galle"` into search.<br>3. Select a result from the dropdown. | Debounced Nominatim request returns matching Sri Lankan locations; selecting an item passes coordinates back cleanly. | `[ ]` | |
| TC-CTRN-003 | Active ride status fallback demo (`TransportStatusScreen` & `transportService.ts`) | P1 | Integration | Authenticated User A | 1. Open `TransportStatusScreen`.<br>2. Monitor API call made by `transportService.ts:37`.<br>3. Observe driver details and timeline. | **Known Defect #7:** Frontend calls `GET /transport/active-ride` (does **not** exist in `apps/backend`, which only exposes `GET /transport/ride-status`). Always falls back to a local 120s `AsyncStorage` simulation with hardcoded driver `Rajesh Kumar` / `Toyota Prius (CAB-1234)`. | `[ ]` | |
| TC-CTRN-004 | Cancel ride behavior (`TransportStatusScreen.handleCancelRide`) | P2 | Negative | Local simulated ride active on `TransportStatusScreen` | 1. Tap **Cancel Ride** and confirm.<br>2. Re-open `TransportStatusScreen`. | **Known Defect #7:** `handleCancelRide` (`TransportStatusScreen.tsx:66-70`) only shows an Alert and calls `navigation.goBack()` — no backend API call is sent and `RIDE_STORAGE_KEY` is not cleared from `AsyncStorage`. | `[ ]` | |
| TC-CTRN-005 | `MapScreen` Mapbox fallback & marker label visibility | P3 | UI/UX | Inspect `MapScreen.tsx` (note: not registered in `MainStack.tsx`) | 1. Test without Mapbox token configured.<br>2. Test with Mapbox token configured and inspect marker labels. | Without token, renders `"Map Feature — Coming Soon"` placeholder. **Known Defect #11:** `markerLabel` background `#111` and `markerLabelText` color `#111` (`MapScreen.tsx:343-351`) render black text on black background. | `[ ]` | |
| TC-CTRN-006 | Backend Transport REST API flow (`/transport/*`) | P1 | API | Authenticated User A; PostGIS enabled on Nhost DB | 1. Call `POST /transport/seed`.<br>2. Call `GET /transport/drivers` with lat/lng.<br>3. Call `POST /transport/ride`.<br>4. Call `GET /transport/ride-status` & `GET /transport/session/:id`.<br>5. Call `POST /transport/ride/status`. | Seeded drivers appear in PostGIS radius query; ride creation, status lookup, session retrieval, and status update succeed (`200`/`201`). *(See `TC-CSEC-006` for ownership/role checks.)* | `[ ]` | |
| TC-CTRN-007 | Backend Transport WebSocket gateway (`ws /socket/rides`) | P2 | Integration | Backend running; Socket.IO client (e.g., Postman / Hoppscotch) | 1. Connect to `ws://localhost:<PORT>/socket/rides`.<br>2. Emit `passenger_request`, `driver_accept`, and `ride_cancel` events. | Gateway accepts connection and broadcasts ride lifecycle events properly without crashing server. | `[ ]` | |

---

## 11. Suite 9: ML Recommendations, Places Proxy, Analytics & Health (`TC-CML`)

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-CML-001 | Backend health endpoints (`GET /health`, `GET /health/deep`) | P0 | API | `apps/backend` running (test DB up & DB down) | 1. Call `GET /health`.<br>2. Call `GET /health/deep`. | Returns `200 OK` with service/DB/dependency status. | `[ ]` | |
| TC-CML-002 | ML Recommendations & health endpoints (`/api/ml/*`) | P1 | API | `apps/backend` running | 1. `GET /api/ml/health`<br>2. `GET /api/ml/cache/stats`<br>3. `GET /api/ml/queue/stats`<br>4. `GET /api/ml/db/stats`<br>5. `POST /api/ml/recommendations` (valid payload)<br>6. `GET /api/recommendations/personalized`<br>7. `POST /api/behavior/track` | Health/stats endpoints return valid JSON telemetry. Recommendation endpoints return ranked items (or graceful fallback if Python `.pkl` models are absent). | `[ ]` | |
| TC-CML-003 | ML Recommendation real-time updates & WebSocket (`ws /recommendations`) | P2 | Integration | Backend running; Socket.IO client | 1. `GET /api/recommendations/gateway/status`<br>2. Connect to `ws://localhost:<PORT>/recommendations?userId=<userId>`.<br>3. Call `POST /api/recommendations/{click,feedback,preferences,behavior}`.<br>4. Call `GET /api/recommendations/updates/:userId`. | Updates persist and emit over WebSocket to matching room/user without errors. *(Security gap covered in `TC-CSEC-002` & `TC-CSEC-008`.)* | `[ ]` | |
| TC-CML-004 | Places image proxy & Nhost Storage caching (`GET /places/image/:placeName`) | P1 | Integration | `GOOGLE_PLACES_API_KEY` + Nhost Storage env vars configured | 1. Call `GET /places/image/Sigiriya%20Rock` (first call — cache miss).<br>2. Repeat call (cache hit via `PlaceCache` table).<br>3. Test unknown/nonsense place name. | First call fetches from Google Places, uploads to Nhost Storage, records `PlaceCache`, and returns/proxies image. Second call serves from cache. Unknown place fails gracefully (`404`). | `[ ]` | |
| TC-CML-005 | Analytics ingestion & reporting (`/analytics/*`) | P1 | API | Backend running | 1. Send fire-and-forget event via `POST /analytics/events`.<br>2. Query `GET /analytics/events/summary`, `/planner/daily`, `/feedback/rate`, `/system/errors`, `/system/health`, `/ai/performance`, `/latency`, `/latency/trend`. | Event records non-blockingly (`200`/`201`); reporting endpoints return aggregated JSON without `500` errors. *(Auth gap covered in `TC-CSEC-004`.)* | `[ ]` | |
| TC-CML-006 | Global `AnalyticsMiddleware` records API calls without blocking responses | P2 | Integration | Backend running with DB connected | 1. Call `GET /public-activities`.<br>2. Trigger a `404` route.<br>3. Check `PlannerEvent` / `FeedbackEvent` / `SystemMetric` tables. | Primary API response latency is unaffected; events are logged non-blockingly. | `[ ]` | |

---

## 12. Suite 10: Settings, Profile, Password, Privacy Policy & Emergency (`TC-CSET`)

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-CSET-001 | Settings Home screen displays user info & local preferences (`SettingsHome`) | P2 | UI/UX | Authenticated User A | 1. Open `SettingsHome`.<br>2. Change nationality, currency, and distance unit (`SettingsHome.tsx:24-26`).<br>3. Force-close and reopen app.<br>4. Tap unfinished/stub items (`handleUnderConstruction`). | Preferences work in-session, **note:** they are local React state only (not persisted). Name fallback `'Ariyan Perera'` (`line 39`) should never show for logged-in user. Unfinished items show clean under-construction alert. | `[ ]` | |
| TC-CSET-002 | Edit Personal Info persists via `PATCH /users/me` (`PersonalInfo`) | P1 | Functional | Authenticated User A | 1. Open `SettingsHome` → `PersonalInfo`.<br>2. Modify allowed profile field(s) and save.<br>3. Re-open `PersonalInfo` and restart app. | Updated profile persists in Nhost DB and reloads accurately. Invalid inputs blocked by validation. | `[ ]` | |
| TC-CSET-003 | Change Password screen (`ChangePassword.tsx`) | P0 | Functional | Authenticated User A | 1. Open `SettingsHome` → `ChangePassword`.<br>2. Observe screen mount and attempt password update. | **Expected behavior:** Screen loads cleanly and updates password in Nhost Auth. *(Known Defect #8: `src/screens/Settings/ChangePassword.tsx:18,54` calls `nhost.auth.getUser()` and `changeUserPassword`, which do NOT exist in `@nhost/nhost-js ^4.6.0` — throws runtime `TypeError` on mount; v4 uses `nhost.getUserSession()?.user`.)* | `[ ]` | |
| TC-CSET-004 | Privacy Policy screen renders (`PrivacyPolicy`) | P3 | UI/UX | Authenticated User A | 1. Open `SettingsHome` → `PrivacyPolicy`.<br>2. Scroll to bottom of content. | Static policy text renders cleanly and scrolls fully (currently dated `"Last Updated: May 2026"`, not synced from backend). | `[ ]` | |
| TC-CSET-005 | Emergency screen with GPS granted vs GPS denied (`EmergencyScreen`) | P1 | Platform | Physical device or emulator | 1. Open `EmergencyScreen` and **Allow** location permission → verify real coordinates/address.<br>2. Revoke location permission and reopen `EmergencyScreen`.<br>3. Tap emergency hotline entries (including `'Pethikola'` `1331`). | With GPS granted, displays current coordinates. With GPS denied, falls back to hardcoded `'Ella, Badulla District'` / `'6.8722° N, 81.0470° E'` (`lines 84-87`). Hotlines open dialer cleanly on physical device. | `[ ]` | |
| TC-CSET-006 | Emergency screen menu button & profile avatar check | P3 | UI/UX | On `EmergencyScreen` | 1. Tap the top menu button (`handleMenuPress`, `lines 166-171`).<br>2. Inspect top header profile avatar (`line 189`). | **Known issue:** Menu button calls `navigation.openDrawer()` (not configured in `MainStack`), showing `"Menu navigation is not configured in this stack."` Avatar is hardcoded to `randomuser.me`. | `[ ]` | |

---

## 13. Suite 11: Security, Authorization, IDOR, Rate Limiting & Negative API Testing (`TC-CSEC`)

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result (Secure Standard) | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-CSEC-001 | JWT signature tampering, expiry & missing header rejection (`JwtAuthGuard`) | P0 | Security | `apps/backend` running | 1. Call `GET /users/me`, `GET /planner/history`, `GET /ai/chat/history`, `GET /transport/drivers`, `POST /hotel/book` with:<br>   - no `Authorization` header<br>   - malformed header (`Bearer invalid`)<br>   - tampered JWT signature<br>   - expired Nhost JWT. | All guarded endpoints MUST return `401 Unauthorized`. | `[ ]` | |
| TC-CSEC-002 | Unauthenticated access to ML control plane & user recommendation data | P0 | Security | No `Authorization` header | 1. Call `POST /api/ml/retrain` and `POST /api/ml/retrain/cancel`.<br>2. Call `POST /api/ml/incremental/refresh/<userId>`.<br>3. Call `GET /api/ml/db/stats` and `GET /api/ml/health`.<br>4. Call `GET /api/recommendations/updates/<userId>` and `POST /api/recommendations/{click,feedback,preferences,behavior}`. | **Expected secure behavior:** Admin/internal ops require admin auth (`401`/`403`); user-scoped endpoints require matching JWT (`401`/`403`). *(Known Defect #9: `ml.controller.ts` & `recommendationUpdate.controller.ts` have NO `JwtAuthGuard`.)* | `[ ]` | |
| TC-CSEC-003 | Unauthenticated AI endpoints & spoofable `x-user-id` header | P0 | Security | No `Authorization` header | 1. Call `POST /ai/seed`.<br>2. Call `POST /ai/trip-plan` with header `x-user-id: <UserA_UUID>`.<br>3. Call `POST /ai/log-activity` with header `x-user-id: <UserA_UUID>`.<br>4. Call `GET /ai/debug/embedding` and `GET /ai/bounds/status`. | **Expected secure behavior:** Seeding/debug require admin auth; trip-plan/log-activity derive user ID from verified JWT, never raw `x-user-id`. *(Known Defect #9: `ai.controller.ts` lacks `JwtAuthGuard` and trusts `req.headers['x-user-id']`. Also stores `this.currentSessionId` on singleton controller — concurrency risk!)* | `[ ]` | |
| TC-CSEC-004 | Unauthenticated Analytics & operational telemetry exposure | P1 | Security | No `Authorization` header | 1. Call all `GET /analytics/*` endpoints (`system/errors`, `system/health`, `ai/performance`, `latency`, `events/summary`, etc.).<br>2. Call `POST /analytics/events`. | **Expected secure behavior:** Operational telemetry GET routes MUST require admin auth (`401`/`403`). *(Known Defect #9: `analytics.controller.ts` has NO auth guard on all 9 endpoints.)* | `[ ]` | |
| TC-CSEC-005 | Privilege escalation via `POST /admin-users/sync` on `apps/backend` | P0 | Security | Authenticated **consumer** Nhost JWT (non-admin) | 1. Call `POST /admin-users/sync` on `apps/backend` with body `{ "role": "admin" }`.<br>2. Verify resulting row in `admin_users` table. | **Expected secure behavior:** Consumer JWT MUST be rejected or `role` clamped/ignored (`403 Forbidden`). *(Known Defect #9: `apps/backend/src/modules/admin-users/admin-users.controller.ts:46-59` only checks `JwtAuthGuard` and accepts `body.role` directly without privileged-role checks — unlike `RoamCeylonAdmin/backend`!)* | `[ ]` | |
| TC-CSEC-006 | Transport IDOR & admin-only mutation exposure | P0 | Security | Two authenticated consumers (User A & User B) | 1. As User B, call `POST /transport/ride/status` targeting User A's ride ID.<br>2. As User B, call `GET /transport/session/<UserA_SessionId>`.<br>3. As User B, call `POST /transport/seed` and `GET /transport/simulate`. | **Expected secure behavior:** Ownership checks return `403`/`404` on ride/session mutations/reads; seed/simulate require admin role. *(Known Defect #9: `transport.controller.ts` lacks ownership checks on lines 66-70 & 106-109, and lacks role checks on lines 31 & 36.)* | `[ ]` | |
| TC-CSEC-007 | Planner cross-tenant ownership & internal metrics access | P1 | Security | Two authenticated consumers (User A & User B) | 1. As User B, call `GET /planner/<UserA_TripId>`, `PUT /planner/<UserA_TripId>`, `DELETE /planner/<UserA_TripId>`.<br>2. As User B, call `GET /planner/feedback/trip/<UserA_TripId>`.<br>3. As User B, call `GET /planner/metrics`.<br>4. As User B, call `GET /ai/chat/history/<UserA_SessionId>` & `DELETE /ai/chat/history/<UserA_SessionId>`. | Chat history properly rejects cross-tenant access (`session.userId !== userId`). Trip read/edit/delete reject non-owners (**note:** `planner.service.ts:153` throws raw `Error('Access denied')` on cached mismatch, surfacing `500` instead of `403`). Flag missing ownership check on `GET /planner/feedback/trip/:tripId` and missing admin check on `GET /planner/metrics`. | `[ ]` | |
| TC-CSEC-008 | WebSocket handshake authentication (`ws /recommendations`, `ws /socket/rides`) | P1 | Security | Unauthenticated Socket.IO client | 1. Connect to `ws://<host>:<port>/recommendations?userId=<UserA_UUID>` without JWT.<br>2. Connect to `ws://<host>:<port>/socket/rides` without JWT. | **Expected secure behavior:** Handshake MUST verify Nhost JWT. *(Known Defect #9: Neither gateway verifies JWT on handshake; `RecommendationGateway` trusts raw `handshake.query.userId`.)* | `[ ]` | |
| TC-CSEC-009 | Rate limiting — Global (`60 req/60s`) & AI module (`10 req/60s`) | P1 | Security | `apps/backend` running | 1. Send 12 rapid requests to `POST /ai/trip-plan` (or `GET /ai/search`) within 60s.<br>2. Send 65 rapid requests to `GET /public-activities` within 60s. | AI routes throttle with `429 Too Many Requests` after 10 req/min; global routes throttle after 60 req/min. | `[ ]` | |
| TC-CSEC-010 | Global `ValidationPipe` strips unknown fields & rejects malformed DTOs | P1 | Validation | Valid JWT / public endpoint | 1. Send unexpected extra properties (e.g., `{ "isAdmin": true }`) to `PATCH /users/me` or `POST /planner/save`.<br>2. Send invalid types / missing required fields / empty JSON to `POST /planner/save`, `POST /ai/trip-plan`, `POST /hotel/book`. | `whitelist: true` strips unknown properties; `forbidUnknownValues: true` and `class-validator` return `400 Bad Request` with clear error message. | `[ ]` | |

---

## 14. Suite 12: Cross-Cutting, Offline Resilience & Platform Testing (`TC-CXCUT`)

| ID | Title | Priority | Type | Preconditions | Test Steps | Expected Result | Status | QA Notes |
|---|---|---|---|---|---|---|---|---|
| TC-CXCUT-001 | Airplane mode / backend unreachable resilience | P1 | Negative | Enable Airplane Mode or stop `apps/backend` | 1. Open `Home`, `Activities`, `TourPackages`, `MarketplaceHome`, `HotelBooking`, `SavedTrips`.<br>2. Attempt form submissions (login, booking, save trip).<br>3. Re-enable network and retry. | App does not crash; loading spinners stop cleanly; NetInfo/network errors surface clearly; buttons re-enable; retry succeeds once online. | `[ ]` | |
| TC-CXCUT-002 | Double-tap / rapid submit prevention | P1 | Functional | On `Login`, `Register`, `AITripPlanner`, `HotelBooking`, `TourPackageBooking` | 1. Fill valid form.<br>2. Rapidly double-tap the primary submit button. | Submit button disables while request is in flight; only 1 backend request/record is created. | `[ ]` | |
| TC-CXCUT-003 | Concurrent `POST /ai/trip-plan` requests isolation check | P2 | Negative | Two API clients (User A & User B) | 1. Fire two different `POST /ai/trip-plan` requests simultaneously for different destinations/users. | Responses match each caller's own destination and preferences with zero cross-request leakage. *(Verify closely due to `this.currentSessionId` / `this.currentSessionActivities` singleton state in `ai.controller.ts:2964-2966`.)* | `[ ]` | |
| TC-CXCUT-004 | iOS vs Android platform-specific UI behaviors | P1 | Platform | Physical iOS & Android devices | 1. Test `DateTimePicker` in `HotelBooking` / `TourPackageBooking` / `AITripPlanner`.<br>2. Test `expo-location` permission dialog on `EmergencyScreen` and maps.<br>3. Test `KeyboardAvoidingView` & safe areas on `Login`, `Register`, `AIChat`, `TourPackageBooking`.<br>4. Test `Toast` visibility (`react-native-toast-message`). | No cut-off buttons, overlapped inputs, or unhandled native crashes across both OSes. | `[ ]` | |
| TC-CXCUT-005 | Light & Dark OS theme readability | P2 | UI/UX | Toggle device OS appearance between Light and Dark mode | 1. Navigate through Auth, Home, Explore, Marketplace, Hotels, AI Planner, Transport, Emergency, and Settings in both modes. | Text, placeholders, icons, and status bar remain legible across both system appearances. | `[ ]` | |

---

## 15. Appendix A: Known Codebase Defects & Mock/Stub Screens

Use this reference during test execution to distinguish **known codebase defects / incomplete stubs** from new regressions.

### A.1 Critical / High Priority Known Defects
| # | Area | Status | Finding | Affected File(s) |
|---|---|---|---|---|
| 1 | Cross-App / Tours | **OPEN** | `POST /public-tours/inquiries` does NOT exist in `apps/backend` (only in `RoamCeylonAdmin/backend`). Submitting a tour booking from `RoamCeylon` returns `404 Not Found`. | `RoamCeylon/src/screens/explore/TourPackageBookingScreen.tsx:74`, `apps/backend/src/modules/public-tours/public-tours.controller.ts` |
| 2 | Home / Users | **OPEN** | `GET /users/me/tour-bookings` returns hardcoded `[]` (mock). Active booking card on `HomeScreen` never populates. | `apps/backend/src/modules/users/users.controller.ts:45-49` |
| 3 | Cross-App / Tours | **OPEN** | `GET /public-tours/packages` queries `status: { in: ['active', 'published', 'draft'] }`, leaking unpublished **`draft`** packages to consumers. | `apps/backend/src/modules/public-tours/public-tours.controller.ts:10-20` |
| 4 | Cross-App / Marketplace | **OPEN** | `GET /marketplace/products` queries `prisma.shop.findMany` with **no `status` filter**, exposing pending/rejected/inactive shops to consumers. | `apps/backend/src/modules/marketplace/marketplace.service.ts:104-108` |
| 5 | Cross-App / Hotels | **OPEN** | `GET /hotel/suggest` filters hotels by `status: 'active'`, but `include: { rooms: true }` has **no status filter on rooms**, leaking inactive/maintenance rooms and skewing `lowestPrice`. | `apps/backend/src/modules/hotel/hotel.service.ts:116-120` |
| 6 | Cross-App / Hotels | **OPEN** | `POST /hotel/book` & `GET /hotel/bookings` store bookings in an **in-memory array** (lost on restart, invisible to Admin/DB). Also **price mismatch**: UI adds 10% service + 8% tax vs backend `room.price * nights`. | `apps/backend/src/modules/hotel/hotel.service.ts:62,152-214`, `RoamCeylon/src/screens/hotel/HotelBookingScreen.tsx:131-136` |
| 7 | Transport | **OPEN** | `TransportScreen` `Schedule`/`Request Ride` buttons have no `onPress`. `transportService.ts` calls nonexistent `GET /transport/active-ride` (always falls back to local 120s demo `Rajesh Kumar` / `CAB-1234`). `handleCancelRide` never calls API or clears `AsyncStorage`. | `RoamCeylon/src/screens/transport/TransportScreen.tsx:175-182`, `RoamCeylon/src/services/transportService.ts:37,75-99`, `RoamCeylon/src/screens/transport/TransportStatusScreen.tsx:66-70` |
| 8 | Settings / Auth | **OPEN** | `ChangePassword.tsx` calls `nhost.auth.getUser()` and `changeUserPassword`, which do NOT exist in `@nhost/nhost-js ^4.6.0` (runtime `TypeError` on mount; v4 uses `nhost.getUserSession()?.user`). | `RoamCeylon/src/screens/Settings/ChangePassword.tsx:18,54` |
| 9 | Security / Backend | **OPEN** | Auth/RBAC/IDOR gaps across `apps/backend`: unauthenticated `/api/ml/*`, `/api/recommendations/*`, `/ai/*` (with spoofable `x-user-id` & singleton `currentSessionId`), `/analytics/*`, and WebSocket gateways; `POST /admin-users/sync` lacks privileged-role check; `POST /transport/ride/status` & `GET /transport/session/:id` lack ownership checks; `POST /transport/seed` & `GET /transport/simulate` lack admin checks; `GET /planner/feedback/trip/:tripId` & `GET /planner/metrics` lack checks; cached ownership error in `planner.service.ts:153` throws raw `Error` (`500` vs `403`). | `ml.controller.ts`, `recommendationUpdate.controller.ts`, `ai.controller.ts`, `analytics.controller.ts`, `admin-users.controller.ts`, `transport.controller.ts`, `planner.controller.ts`, `planner.service.ts`, `recommendation.gateway.ts`, `transport.gateway.ts` |

### A.2 Medium / Low Priority Known Defects & Repo Hygiene
| # | Area | Finding | Affected File(s) |
|---|---|---|---|
| 10 | Config / Networking | `TourPackagesScreen.tsx` hardcodes fallback `http://192.168.8.198:3001` via raw `fetch()`, bypassing `CONFIG.API_BASE_URL` (which defaults to `http://localhost:3000`, while `.env.example` & `apps/backend` use `3001`). | `RoamCeylon/src/screens/explore/TourPackagesScreen.tsx:30`, `RoamCeylon/src/config/index.ts`, `apps/backend/src/main.ts:59` |
| 11 | Maps UI | `markerLabel` has `backgroundColor: '#111'` and `markerLabelText` has `color: '#111'` (black text on black background). | `RoamCeylon/src/screens/transport/MapScreen.tsx:343-351` |
| 12 | Marketplace Cache | `const cached = false` disables cache reads while still writing to cache. | `apps/backend/src/modules/marketplace/marketplace.service.ts:99,129` |
| 13 | Repo Hygiene | `RoamCeylon/App.test.tsx` is a stub React component (not a Jest test). | `RoamCeylon/App.test.tsx` |
| 14 | Repo Hygiene | Stray binary archive committed inside source tree. | `RoamCeylon/src/screens/Settings/Tech-Roam-Ceylon-Idea-Billbergia.zip` |
| 15 | Repo Hygiene | Android keystore file committed in app root. | `RoamCeylon/@soesh_cooray__RoamCeylon.jks` |
| 16 | Build / Lint Config | `.eslintrc.js` references uninstalled ESLint 8 plugins; `webpack.config.js` requires uninstalled `@expo/webpack-config`. | `RoamCeylon/.eslintrc.js`, `RoamCeylon/webpack.config.js` |
| 17 | Case Sensitivity | `src/screens/Settings/` is capitalized while all sibling screen folders are lowercase (watch on Linux CI). | `RoamCeylon/src/screens/Settings/` |

### A.3 Unwired / Mock / Placeholder Screens Inventory
- **Home (`HomeScreen.tsx`):** Alerts tab (`Alert.alert('Alerts', 'Notifications center coming soon.')`); Active tour bookings card (backend returns `[]`).
- **Explore (`ActivityDetailsScreen.tsx`):** `Book Now` button displays `alert('Booking flow not implemented yet!')`.
- **Marketplace (`MarketplaceHomeScreen.tsx`, `MarketplaceCategoryScreen.tsx`):** Search bar disabled (`editable={false}`), filter chips (`Best Sellers`, `Tea`, `Gifts`, `Spices`) & `Add to Cart` wired to `noop`, static non-interactive bottom nav `<View>`s.
- **Transport (`TransportScreen.tsx`, `TransportStatusScreen.tsx`, `MapScreen.tsx`, `mockDrivers.ts`):** Unwired `Schedule`/`Request Ride` buttons, local 120s simulation fallback, `MapScreen` not registered in `MainStack` and falls back to `"Map Feature — Coming Soon"`.
- **Settings (`SettingsHome.tsx`, `PrivacyPolicy.tsx`):** Nationality/currency/distance unit are local-only state; hardcoded fallback `'Ariyan Perera'`; `handleUnderConstruction` stubs; static Privacy Policy text.
- **Emergency (`EmergencyScreen.tsx`):** Hardcoded profile avatar URL, hardcoded fallback `'Ella, Badulla District'`, menu button fails with `"Menu navigation is not configured in this stack."`, entry labeled `'Pethikola'` (`1331`).
- **Dev Screen in Production Stack (`MainStack.tsx:66`):** `AIPlannerTestingScreen` is registered in `MainStack`.
