# BCMApp Monorepo Constitution

This repository is a monorepo containing independent applications that share a single root Spec Kit (`.specify/` and `specs/`).

## Sub-Project Constitutions

When working on specifications, plans, tasks, or implementations, apply the constitution corresponding to the affected package:

- **Mobile App (`app/`)** — React Native / Expo, TypeScript strict, Drizzle ORM + expo-sqlite, Zustand, NativeWind, Jest TDD:
  - See [constitution.app.md](./constitution.app.md)
- **Backend API (`services/`)** — Java 21, Spring Boot 3, Hexagonal Architecture, PostgreSQL + Flyway + JPA, Redis, Stateless JWT, MapStruct, Testcontainers:
  - See [constitution.services.md](./constitution.services.md)
- **Web Backoffice (`uis/`)** — Pending initialization.

## Spec Organization

All feature specifications live under the root `specs/` directory in sequential order:
- `001`–`018`: Mobile app (`app/`) specs
- `019`–`024`: Backend API (`services/`) specs (originally `001`–`006` prior to monorepo consolidation)
- `025+`: New monorepo specs (app, services, uis, or cross-cutting)

## Governance

- Changes confined to `app/` must comply with `constitution.app.md`.
- Changes confined to `services/` must comply with `constitution.services.md`.
- Cross-cutting specs affecting both `app/` and `services/` must comply with both constitutions and define shared API contracts explicitly.

**Version**: 1.0.0 | **Consolidated**: 2026-12-19
