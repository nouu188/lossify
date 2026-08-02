# Frontend architecture

## Ownership

The codebase follows a route-first structure with feature-owned state.

```text
app → pages → features → domain/shared
```

- `app/` configures the router, store, providers, and guards.
- `pages/` owns route composition. A page reads route parameters, composes UI,
  and may contain UI and hooks that are meaningful only at that route.
- `features/` owns reusable product behavior, Redux state, selectors, and UI
  shared by more than one page.
- `domain/` holds product types and constants without React or Redux imports.
- `shared/` holds generic UI primitives and utilities with no product knowledge.

## Space pages

`pages/spaces/space/` is the owner of the `/app/spaces/:spaceId/*` route family.

- Put shared Space-route presentation in `components/`.
- Put route-parameter helpers in `hooks/`.
- Put page-specific UI in the relevant tab's `components/` directory.
- Promote a component to `features/` only when another page needs the same
  product behavior.

## Placement guide

| If code is used by | Put it in |
| --- | --- |
| one Space tab | that tab's `components/` or `hooks/` |
| multiple Space tabs | `pages/spaces/space/components/` |
| multiple route families | the owning `features/` module |
| generic UI or utilities | `shared/ui` or `shared/lib` |

Avoid importing a page component from a feature. Page modules compose features;
features should remain reusable without knowing a URL or page layout.
