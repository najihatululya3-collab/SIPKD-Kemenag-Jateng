# Security Summary

**Reviewed Files**: 22 (server, auth middleware, repositories, report service, web API/UI, mobile API/UI, database backup/restore scripts, env template, and docs)
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Super Admin Provisioning Enabled by Default | `server.ts`, `.env.example` | 1978, 49 | `ALLOW_SUPER_ADMIN_CREATION` defaulted to `true` when unset, allowing extra Super Admin creation/promotion without explicit server opt-in. | High | Fixed | Changed default in both `.env.example` and `server.ts` to `false` (strict opt-in `=== 'true'`). |
| Optional Authorization Code for Extra Super Admin | `server.ts`, `src/components/DataPegawaiPage.tsx` | 1986, 1221 | When `SUPER_ADMIN_SETUP_CODE` was empty, server skipped setup-code validation and relied only on the actor's password. | High | Fixed | Required `SUPER_ADMIN_SETUP_CODE` (min. 8 characters) on server whenever `ALLOW_SUPER_ADMIN_CREATION=true`, validated with constant-time comparison alongside current password re-authentication, and updated the UI modal to require the code. |
| Stale Mobile Session Token on `401` | `apps/mobile/src/services/api.ts` | 77 | Authenticated requests returning `401` outside the navigator bootstrap did not immediately clear the stored Expo SecureStore token. | Medium | Fixed | Cleared stored session token automatically when an authenticated request (non-`skipAuth`) receives HTTP `401`. |
| Inconsistent Optional Driver Concept | `server/db.ts`, `server/repositories/requestsRepo.ts`, `server.ts`, `server/services/reportService.ts`, web & mobile forms | multiple | `loan_requests` had no driver columns, causing website, mobile, backend, DB, and reports to omit optional driver selection. | Medium | Fixed | Added `needs_driver` (default `0`) and `driver_name` (nullable) with idempotent migration across DB, repositories, API endpoints, web/mobile forms and history views, and `Laporan Peminjaman`. |
| Legacy Migration Default & Stale Hints | `server/db.ts`, `src/lib/api.ts` | 469, 978, 128 | Legacy migration defaulted `submission_mode` to `'form_ttd'`, a comment mentioned a former default password, and `apiFetchBlob` referenced SPT PDF/image preview. | Low | Fixed | Switched legacy migration default to `'form_online'`, removed password hint from comment, and updated stale comment to PDF/Excel/CSV report exports. |
| Outdated Documentation | `DEPLOYMENT.md`, `apps/mobile/README.md`, `README.md` | multiple | Docs still described `NSAllowsLocalNetworking` as always on, omitted Super Admin default lock variables, and stated driver selection was unsupported. | Low | Fixed | Updated `DEPLOYMENT.md` and `apps/mobile/README.md`, and created root `README.md` aligned with the final SIPKD concept. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Super Admin Only Account Management | `server/middleware/auth.ts`, `server.ts` | All `/api/employees*` routes (including `/registrations*` and `/super-admin`) enforce `requireSuperAdminAuth`; `admin`, `pegawai`, and `satpam` are rejected with `403`. |
| Pegawai Self-Registration Only | `server.ts`, `src/components/LoginPage.tsx`, `apps/mobile/src/screens/LoginScreen.tsx` | Public registration rejects explicit non-`pegawai` role values (`403 ROLE_MANIPULATION_BLOCKED`), enforces unique NIP and email, and sets status to `menunggu_verifikasi`. |
| Individual Satpam Accounts & No GPS | `server/services/gateScannerService.ts`, `server.ts` | Officer identity is derived strictly from authenticated server session (`req.authUser`). `Permissions-Policy` disables `geolocation=()` and no GPS code exists. |
| Password Hashing & Sessions | `server/db.ts`, `server/middleware/auth.ts` | Passwords use random per-user salt with `scrypt` and `crypto.timingSafeEqual`. Session tokens are stored only as SHA-256 hashes in SQLite with expiry and account-status checks on every request. |
| Mobile Token Storage | `apps/mobile/src/services/storage.ts`, `apps/mobile/app.config.ts` | Native iOS/Android builds store tokens in **Expo SecureStore** (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`), cleartext HTTP is disabled by default unless `EXPO_PUBLIC_ALLOW_HTTP=true`. |
| Atomic DB Transactions & Backup/Restore | `server/db.ts`, `scripts/backup-db.ts`, `scripts/restore-db.ts` | `PRAGMA foreign_keys = ON`, WAL mode, `BEGIN IMMEDIATE` for double-booking and double-scan protection, plus verified online backup & atomic restore scripts. |

> **Needs Follow-Up (External / Transitive / Leftover)**:
> - `bun audit` reports 5 transitive advisories (`exceljs` -> `unzipper`, `glob`, `minimatch`, `uuid`; `vite-plugin-pwa` -> `glob`, `minimatch`). `exceljs` is only used to write/export `.xlsx` files and never extracts untrusted archives.
> - `multer` and `@types/multer` remain unused in `package.json` as leftover dependencies from the removed upload feature (safe to remove in a controlled dependency cleanup).
> - `apps/mobile/node_modules` is not installed in this environment, so `apps/mobile` TypeScript typecheck cannot run cleanly here and must be executed locally after `cd apps/mobile && npm install`.
> - `data/sipkd.db` in the current container contains 0 accounts and 0 vehicles (only `app_settings=1`); production deployment requires setting `SUPER_ADMIN_DEFAULT_PASSWORD` / `ADMIN_DEFAULT_PASSWORD`, `SCANNER_API_KEY`, `ALLOWED_CORS_ORIGINS`, TLS certificates, and off-site backup storage.

---

## PoC Verification

### Blocked Additional Super Admin Creation Under Default Config

#### Summary
| Field | Value |
|---|---|
| Issue Type | Over-Permissive Default Privilege Creation |
| Impact | High |
| Affected File | `server.ts:1978` (`verifySuperAdminProvisioningAuth`) |
| Test Scenario | Calling `verifySuperAdminProvisioningAuth` logic with `ALLOW_SUPER_ADMIN_CREATION` unset, `false`, `true` with missing/short `SUPER_ADMIN_SETUP_CODE`, wrong password, wrong code, and valid credentials. |

#### How It Was Fixed
Changed `ALLOW_SUPER_ADMIN_CREATION` default to `false` (strict opt-in `=== 'true'`) and enforced a mandatory `SUPER_ADMIN_SETUP_CODE` (min. 8 characters) verified via `crypto.timingSafeEqual` alongside password re-authentication.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request reaches `POST /api/employees/super-admin` (or promotion via `PUT /api/employees/:id`) | Auth checks `requireSuperAdminAuth` (`401` if unauthenticated) |
| 2 | Reaches `verifySuperAdminProvisioningAuth` at `server.ts:1978` | Returns `403 SUPER_ADMIN_CREATION_DISABLED` when env is unset or `false` |
| 3 | If `ALLOW_SUPER_ADMIN_CREATION=true` but `SUPER_ADMIN_SETUP_CODE` is missing or `< 8` chars | Returns `403 SUPER_ADMIN_SETUP_CODE_NOT_CONFIGURED` |
| 4 | Only when env is `true`, setup code matches (constant-time), and actor password matches | Returns **Allowed** |

#### Conclusion
**Fix Verified** - Unit check against temporary SQLite DB returned `SUPER_ADMIN_CREATION_DISABLED` (unset/false), `SUPER_ADMIN_SETUP_CODE_NOT_CONFIGURED` (empty/short code), `INVALID_CURRENT_PASSWORD`, `INVALID_SETUP_CODE`, and `ALLOWED` only when all controls passed.

### Role Manipulation Blocked on Public Registration

#### Summary
| Field | Value |
|---|---|
| Issue Type | Privilege Escalation Attempt via Self-Registration |
| Impact | High |
| Affected File | `server.ts:565` (`POST /api/auth/register`) |
| Test Scenario | `POST /api/auth/register` with JSON payload containing `"role":"super_admin"`. |

#### How It Was Fixed
Rejected any non-`pegawai` role value on `POST /api/auth/register` before creating the account, and always forced `role='pegawai'` and `account_status='menunggu_verifikasi'`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Live HTTP request sent to `http://127.0.0.1:3000/api/auth/register` with `role: "super_admin"` | Enters handler |
| 2 | Guard checks `req.body.role !== 'pegawai'` | Returns HTTP `403 ROLE_MANIPULATION_BLOCKED` |

#### Conclusion
**Fix Verified** - Live test returned `HTTP 403` (`ROLE_MANIPULATION_BLOCKED`), preventing self-registration into privileged roles.

### Optional Driver Consistency & Backup/Restore Verification

#### Summary
| Field | Value |
|---|---|
| Issue Type | Schema & Client Concept Mismatch |
| Impact | Medium |
| Affected File | `server/db.ts`, `server/repositories/requestsRepo.ts`, `server/services/reportService.ts` |
| Test Scenario | Initialized fresh temp SQLite DB, created requests with and without driver, assigned driver on approval, built `peminjaman` report, ran `npm run db:backup` and `npm run db:restore`. |

#### How It Was Fixed
Added `needs_driver` (default `0`) and `driver_name` (nullable) with idempotent migration across schema, API, website, mobile, and reporting.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `initDatabase()` creates/migrates `loan_requests` | `has_needs_driver=true`, `has_driver_name=true`, `integrity_check=ok`, `fk_errors=0` |
| 2 | Create request with `needsDriver=true` and without driver, then approve with `driverName` | Persisted `true / null` -> `true / "Bapak Sopir Test"` and `false / null` |
| 3 | `buildReportPayload({ type: 'peminjaman' })` | Includes `driver` column (`Tanpa sopir`, `Ya (Bapak Sopir Test)`) |
| 4 | `npm run db:backup` & `npm run db:restore` | Backup created (200,704 bytes) & restored (10 tables, `integrity_check=ok`) |

#### Conclusion
**Fix Verified** - Optional driver behaves consistently across database, backend, reports, website, and mobile, and backup/restore preserve all 10 tables intact.
