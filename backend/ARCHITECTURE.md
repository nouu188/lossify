# Lossify Backend Architecture

Status: accepted starting structure

Lossify is a feature-first NestJS modular monolith. It runs as one application,
uses one PostgreSQL database, and keeps business capabilities behind explicit
Nest module boundaries.

This is deliberately a lightweight architecture. It does not introduce CQRS,
event sourcing, microservices, generic CRUD layers, or separate domain and
persistence objects where the business logic does not justify them.

## Module map

```text
src/
├── main.ts
├── app.module.ts
└── modules/
    ├── system/       application status and operational endpoints
    ├── identity/     Google identity and global users
    ├── workspaces/   workspaces, memberships, invitations, access rules
    ├── catalog/      songs, musical roles, member capabilities
    ├── spaces/       shows/events and explicit space participation
    ├── lineup/       concepts, space songs, roles, performer assignments
    ├── scheduling/   availability and rehearsal sessions
    └── activity/     important mutation history
```

The module map follows business capabilities, not database tables. A module may
own several related tables.

## Internal module shape

Folders are added when the module gains real code; empty architectural folders
are not committed only to make the tree look complete.

```text
modules/lineup/
├── lineup.module.ts
├── lineup.controller.ts
├── lineup.facade.ts              # only when another module needs it
├── dto/
│   ├── propose-song.request.dto.ts
│   └── space-song.response.dto.ts
├── application/
│   ├── propose-song.use-case.ts
│   ├── finalize-song.use-case.ts
│   ├── reorder-lineup.use-case.ts
│   └── ports/
│       └── lineup.repository.ts
├── domain/
│   ├── lineup.policy.ts
│   └── lineup.errors.ts
└── infrastructure/
    └── persistence/
        ├── postgres-lineup.repository.ts
        └── records/
```

### Responsibilities

- Controllers translate HTTP input into application calls and return response
  DTOs. They do not contain business workflows or persistence queries.
- Request and response DTOs define the public API contract. Persistence records
  are never returned directly.
- Application use cases own workflows and transaction boundaries. Prefer one
  focused class for each important mutation.
- Domain policies contain business rules that can run without NestJS, HTTP, or
  database access.
- Application ports describe persistence or external capabilities only when a
  useful abstraction exists.
- Infrastructure implements ports and contains ORM/query-specific code.
- A facade is a deliberately small public API for another business module. It
  is not required when a module has no consumers.

## Dependency rules

Inside a module, dependencies point inward:

```text
controller -> application -> domain
                         -> port <- infrastructure implementation
```

Across modules:

1. Import the owning Nest module.
2. Depend only on a provider explicitly exported by that module.
3. Never import another module's controller, persistence record, repository
   implementation, or internal use case.
4. Do not solve circular dependencies by routinely adding `forwardRef()`.
   Reconsider module ownership or introduce a narrow facade instead.
5. Keep synchronous provider calls for the initial monolith. Add events only
   when a real independent reaction, such as notification delivery, exists.

## Data ownership

| Module | Owned tables |
| --- | --- |
| identity | `users` |
| workspaces | `workspaces`, `workspace_members`, `workspace_invitations` |
| catalog | `songs`, `musical_roles`, `member_capabilities` |
| spaces | `spaces`, `space_members` |
| lineup | `sections`, `space_songs`, `space_song_roles`, `space_song_role_assignments` |
| scheduling | `availability_slots`, `rehearsal_sessions` |
| activity | `activity_logs` |

Table ownership means that only the owning module writes the table directly.
Cross-module reads should go through the owner's facade or a purpose-built
read service. A transaction that spans capabilities is coordinated by the use
case that owns the user action, using explicitly exposed module operations.

## Cross-cutting code

When required, top-level technical folders may be introduced:

```text
src/
├── config/       validated environment and feature configuration
├── database/     connection setup, migrations, and seeds
└── common/       small framework-wide guards, filters, decorators, and types
```

`common` must not become a home for business rules or miscellaneous utilities.
If code uses the language of workspaces, songs, spaces, or rehearsals, it belongs
to that business module.

## Implementation conventions

- Use `*.module.ts`, `*.controller.ts`, `*.use-case.ts`, `*.policy.ts`,
  `*.repository.ts`, and `*.dto.ts` suffixes consistently.
- Use constructor injection; do not instantiate repositories or services inside
  controllers and use cases.
- Use migrations for every schema change and disable automatic schema
  synchronization outside disposable local databases.
- Keep authorization resource-aware. Workspace and space roles are scoped, so
  a global role decorator alone is insufficient.
- Validate tenant ownership in application queries and reinforce it with the
  composite database constraints documented in `DATABASE.md`.
- Keep multi-row state changes atomic, especially invitation acceptance, space
  creation, lineup finalization/reordering, assignment replacement, and
  availability merging.
- Place unit specifications beside the class they test. Keep database
  integration and HTTP end-to-end tests under `test/`.

## Deliberately deferred

- CQRS command and query buses
- asynchronous domain-event infrastructure
- event sourcing
- microservices
- Redis and distributed caching
- generic base controllers, services, or repositories
- a separate domain representation for every persistence record

These choices can be revisited when observed product complexity requires them;
they are not prerequisites for a well-structured modular monolith.

## Reference implementations

- NestJS feature modules and provider encapsulation:
  <https://docs.nestjs.com/modules>
- Brocoders NestJS boilerplate:
  <https://github.com/brocoders/nestjs-boilerplate>
- Domain-Driven Hexagon:
  <https://github.com/Sairyss/domain-driven-hexagon>
- NestJS DDD modular monolith:
  <https://github.com/andrea-acampora/nestjs-ddd-devops>
