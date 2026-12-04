# Changelog — ReLoop Backend

## [2026-12-04]
### Added
- Created `/docs` AI context system (`CONTEXT.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `API_CONTRACT.md`, `DATABASE.md`, `DECISIONS.md`, `BUSINESS_RULES.md`, `SECURITY.md`, `ERROR_HANDLING.md`, `VALIDATION.md`, `TESTING.md`, `DEPLOYMENT.md`, `CHANGELOG.md`, `TODO.md`).

### Changed
- Initiated migration from prototype JSON store (`server/routes.ts`, `server/store.ts`) to modular MERN architecture (`MongoDB` replica-set transactions, tenant-aware repositories, domain services, CSRF & Helmet security, storage adapter, outbox worker, and test suite).
