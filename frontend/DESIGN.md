# Lossify Frontend Design Conventions

Status: Provisional foundation approved for implementation  
Product: Lossify  
Initial workspace: Lossless Music Club  
Last updated: August 3, 2026

This document is the source of truth for Lossify UI and UX decisions. Meaningful changes to layout, visual language, forms, interaction patterns, responsive behavior, or accessibility must be reflected here.

## Visual Foundation

Lossify retains the useful conventions from the repository's original design analysis:

- Inter is the application typeface.
- Primary actions use the indigo `primary` with light text.
- Canvas and operational surfaces stay neutral and restrained.
- Mint green is a sparse brand accent, not a general background color.
- Borders and subtle surface changes provide most visual separation.
- Marketing screens may be spacious; application screens are denser and optimized for scanning.
- Motion is brief, functional, and timed to a beat. Every duration is a
  subdivision of `--beat`, 500ms at 120 BPM, so animations resolve together
  rather than drifting.
- UI text uses normal letter spacing. Do not use negative tracking.
- Numeric cells, counts, and times use tabular figures so values do not reflow
  as they change.

The original document-site-specific patterns are not carried forward. Lossify does not use a documentation table of contents, decorative code surfaces, or gradient hero artwork.

## Product Design Principles

1. Use shadcn/ui primitives before creating custom controls.
2. Prefer clear operational workflows over decorative presentation.
3. Do not reproduce Google Sheets. Preserve its scanability while improving structure and task focus.
4. Keep manager views information-dense without making member workflows intimidating.
5. Use progressive disclosure for notes, activity, assignment details, and destructive actions.
6. Keep primary actions visible and label ambiguous icon actions with tooltips.
7. Use cards for repeated records, tables for high-density comparison, and drawers for contextual detail.
8. Communicate incomplete information as actionable status, not merely as color.
9. Keep domain language consistent: Workspace, Space, Song, Space Song, Member, Assignment.
10. Avoid premature visual abstraction. Product components compose shadcn primitives.

## Design Tokens

### Color

The default neutral shadcn theme remains the base.

- `background`: application canvas.
- `foreground`: primary text and high-emphasis icons.
- `card`: repeated records and framed tools.
- `muted`: quiet sections, inactive controls, and secondary surfaces.
- `muted-foreground`: supporting text and metadata.
- `primary`: indigo primary commands.
- `secondary`: lower-emphasis actions and grouped controls.
- `destructive`: removal, irreversible actions, and blocking validation.
- `brand`: mint green, `oklch(0.68 0.14 168)` in light and `oklch(0.78 0.13 168)` in dark, carrying the original `#00d4a4` intent.
- `success`: confirmed, complete, and ready states.
- `warning`: missing information and work requiring attention.
- `info`: submitted, suggested, or informational states.

`brand` is deliberately not an alias of `primary`. Primary issues commands; brand marks the live, ready, or confirmed signal.

Each status family has a `-foreground` pair for solid fills and a `-text` token (`success-text`, `warning-text`, `info-text`, `brand-text`, `destructive-text`) for label text on a tinted background. Tinted status badges use the `-text` token so they meet contrast in both themes.

Mint usage must stay sparse. Appropriate uses include a slim active accent, confirmed indicator, selected brand moment, or landing-page callout. Do not cover large application regions in mint.

### Spectrum

`--spectrum-1` through `--spectrum-8` are the single accent palette. Hues sweep the wheel in equalizer order so any two stops read as neighbours rather than unrelated accents. The spectrum is the only source for:

- `--chart-1` through `--chart-5`, which alias spectrum stops.
- Per-song calendar colors in day, week, and month views.
- Spectrum rail colors for space status, overview metrics, and landing stages.

Do not introduce a second palette for charts, calendars, or accents. Do not add arbitrary inline colors. Add or reuse semantic CSS variables in `src/index.css`.

Status must always include text or an icon in addition to color. Status appearance is mapped centrally in `src/domain/statuses.ts` (`SPACE_STATUS_VARIANTS`, `SONG_STATUS_VARIANTS`, `SONG_PICK_STATUS_VARIANTS`, `SPACE_STATUS_RAIL`) so every surface renders the same state the same way.

### Typography

Use Tailwind sizes and Inter with normal letter spacing:

| Purpose          | Convention                                         |
| ---------------- | -------------------------------------------------- |
| Landing headline | `text-4xl sm:text-5xl lg:text-6xl font-semibold`   |
| Page title       | `text-2xl font-semibold`                           |
| Section title    | `text-lg font-semibold`                            |
| Card title       | `text-sm` or `text-base font-medium`               |
| Body             | `text-sm` or `text-base`, line height at least 1.5 |
| Supporting text  | `text-sm text-muted-foreground`                    |
| Metadata         | `text-xs text-muted-foreground`                    |
| Form label       | `text-sm font-medium`                              |
| Status label     | `text-xs font-medium` inside Badge                 |

Hero-scale typography is reserved for the public landing page. Application cards, sidebars, and panels use compact headings.

### Shape And Elevation

- Cards and framed product surfaces use a maximum 8px radius.
- Popovers, menus, and dialogs follow the shadcn radius unless a smaller radius improves density.
- Pill shapes are reserved for Badges, compact segmented controls, and intentional marketing CTAs.
- Default elevation is a border. Use shadows mainly for overlays and menus.
- Do not nest cards inside cards.
- Do not turn full page sections into floating cards.

### Motion

Motion tokens live in `src/index.css` and are used through Tailwind utilities such as `duration-(--duration-base)` and `ease-(--ease-signal)`.

Every duration is a subdivision of one beat. `--bpm` is 120, so `--beat` is 500ms. Animations that run together therefore resolve together instead of drifting, which is the same reason an ensemble plays to a count. Retiming the whole application is a single token change.

| Token              | Value                            | Use                                     |
| ------------------ | -------------------------------- | --------------------------------------- |
| `--bpm`            | 120                              | The tempo everything derives from       |
| `--beat`           | `60000ms / --bpm` = 500ms        | Never used directly                     |
| `--duration-fast`  | `--beat / 4` = 125ms             | Hover and focus color changes           |
| `--duration-base`  | `--beat / 2` = 250ms             | State changes, card lift, tab indicator |
| `--duration-slow`  | `--beat * 0.75` = 375ms          | Content entry                           |
| `--duration-meter` | `--beat * 1.25` = 625ms          | Spectrum rail settle, one shot only     |
| `--stagger-step`   | `--beat / 8` = 62.5ms            | Delay between staggered siblings        |
| `--stagger-bar`    | `--beat / 16` = 31.25ms          | Delay between spectrum rail bars        |
| `--ease-signal`    | `cubic-bezier(0.16, 1, 0.3, 1)`  | Entry and indicator movement            |
| `--ease-standard`  | `cubic-bezier(0.32, 0.72, 0, 1)` | Hover and state changes                 |

Do not write a raw millisecond duration. If a new value is needed, express it as a subdivision of `--beat` so it stays on the grid.

Rules:

- Motion reports state. It never runs as decoration.
- Nothing loops except `.live-dot`, which is reserved for a space in the `ready` state.
- Content entry uses `.motion-rise` for a single element or `.motion-rise-group` on a container to stagger its direct children at 45ms intervals. Do not stagger past roughly five items.
- Entry animation belongs to route and list content, not to the persistent shell.
- Indicators grow from their origin rather than appearing, so a change of selection reads as movement.
- `prefers-reduced-motion: reduce` is enforced globally at the bottom of `src/index.css`. Do not reintroduce per-component motion that bypasses it.

### Spectrum Rail

The spectrum rail is Lossify's signature accent: a segmented level meter rendered by `SpectrumRail` in `src/components/shared/spectrum-rail.tsx`.

- It marks the live subject of a surface: a space card, the current space header, an overview metric, a landing stage.
- Its color always comes from a spectrum stop or a status token, never from a literal color.
- It is decorative and `aria-hidden`. Whatever it encodes is also stated in nearby text.
- Placed as the first child of a Card, it sits flush with the top edge automatically.
- Do not use more than one rail per surface, and do not use it as a general divider.
- Bars settle on mount and sweep on hover, both travelling along the rail via `--bar-index`. The rail responds to the reader; it never loops on its own.

### Musical Role Identity

Musical roles are instruments, not enum strings. Every role carries an icon and a spectrum color so a lineup can be read as instrumentation at a glance.

- Colors live in `MUSICAL_ROLE_COLORS` (`src/domain/roles.ts`), icons in `MUSICAL_ROLE_ICONS` (`src/components/shared/role-icons.ts`). Add a role to both.
- Related instruments sit on neighbouring hues: voices across the warm end, strings across green to cyan. `guitar` and `guitar-2` deliberately share a color because they are the same instrument in different parts.
- Use `RoleBadge` in rosters and pickers, `RoleIcon` beside a label or in a column header, and `RoleIconRow` for a compact instrumentation summary.
- The icon is a recognition aid and is always `aria-hidden`; the role label carries the meaning. Never show the icon alone without an accessible name.
- Mobile song cards show `RoleIconRow`, because the role columns that carry this on desktop do not exist at that width.

### Song Preview

- Reference audio uses `SongPreview`. The iframe mounts only after an explicit play, so nothing reaches YouTube and no audio starts until the listener asks.
- Playback uses YouTube's own transport. Do not build a custom progress bar: it desynchronises the moment somebody scrubs or pauses inside the iframe, and a wrong position is worse than none.
- The preview takes the song's spectrum color, so it matches that song's calendar badge and timeline marker.
- Lossify has no ambient or autoplaying audio. Music plays only when a person presses play on a specific song.

## Layout Conventions

### Public Pages

- Maximum content width: `max-w-7xl`.
- Horizontal padding: 16px mobile, 24px tablet, 32px desktop.
- Landing sections use 64-96px vertical spacing.
- The brand or product name must be visible in the first viewport.
- The completed landing hero must use relevant real or generated bitmap media. Do not use decorative gradients or SVG illustrations as the primary hero visual.
- The first viewport must reveal a hint of the next section.

### Application Shell

- Sidebar width: approximately 256px expanded and 48px collapsed.
- Desktop sidebar is collapsible and persists its state.
- Below tablet widths, navigation opens in a compact shadcn Dialog from Sidebar.
- Header height: approximately 56px with sidebar trigger, route context, search, notifications, theme, and user actions.
- Main content maximum width: `max-w-7xl`.
- Main page padding: 16px mobile, 24px tablet, 32px desktop.
- Standard section gap: 24px. Dense related controls may use 8-16px.

### Content Hierarchy

1. Page title and primary contextual action.
2. Supporting metadata and filters.
3. Warnings or completion summaries.
4. Primary records or workflow.
5. Secondary activity and supporting information.

## Component Conventions

### Dialog And Drawer

- Use Dialog for focused creation, editing, detail, and navigation workflows.
- Dialogs are centered, responsive, and scroll internally when their content exceeds the viewport.
- Song detail uses a routed Dialog so the selected song has a stable URL.
- Destructive confirmation uses an Alert Dialog, never a browser confirm prompt.

### Card And Table

- Use cards for spaces and responsive song records.
- Use tables only when column comparison materially improves manager work.
- The song-picking table mirrors the agreed show-sheet fields: order, title, performer roles, instruments, tone, tone change, and source. It keeps each row to an overview and opens detailed editing from the trailing action.
- The table may scroll horizontally as one stable surface. The song title and trailing detail action stay visible while browsing wide role columns.
- Section rows divide the lineup without duplicating the space title or turning each section into a separate card.
- `Songs` is the finalized show lineup. It is readable by everyone and editable only by show managers. Section names are the show concepts, such as Demo, Mixing, Giao lưu, and Nhiễu sóng.
- `Picking songs` is a separate candidate pool. Members can shortlist proposals; managers promote approved candidates into the finalized lineup.
- The `Picking songs` desktop table uses the same order, title, role, tone, source, status, and action columns as the finalized-song table for easy comparison. It intentionally has no concept grouping; detailed editing carries any preplanned roles and assignments into finalization.
- Candidate rows retain the finalized-song trailing detail action: members can inspect a proposal, while admins can edit its song details, role slots, member assignments, and tone before or after promotion. Role assignments created in Picking songs persist when the candidate moves into the finalized lineup.
- Finalized-song order is continuous across the full show. Show managers can drag songs within a concept or onto another concept; the UI reindexes the entire lineup after each move.
- A full-width row must span exactly the table's column count, derived from the header definition rather than typed as a literal. A `colSpan` larger than the header makes the browser invent the extra columns, which appears as dead space past the sticky action column in every row.
- Reorderable rows set their own drag image. The default is a snapshot of the element, and these rows contain `position: sticky` cells that snapshot at their pinned offsets, producing a ghost at full scroll width with gaps inside it. Use the `row-drag-chip` image, which also names what is being moved.
- A drag must show where the row will land. The hovered row carries an inset rule on the side the song will land on; clear it on leave, drop, and drag end.
- A drop targets a side of the hovered row, not the row itself: past the row's vertical midpoint means after, otherwise before. Insert-before-only made the last position in a concept unreachable, because the row below a concept's final song is the next concept's header and dropping there moves the song into that concept instead.
- Dropping on a concept header puts the song at the top of that concept, matching where the header sits. It is also the only way to target an empty concept.
- The index arithmetic lives in `src/features/space-planning/reorder.ts` as pure functions with tests. Reordering has produced real bugs twice; keep the arithmetic out of the component and add a case to `reorder.test.ts` before changing it.
- Admins can add a concept or a song directly beside the Finalized songs title. A directly added song must be placed in a concept and enters the final lineup immediately.
- Mobile must have a card/list representation and must not rely on horizontal tables as the main workflow.
- A card represents one repeated entity. It should not wrap an entire page section.

### Badges And Status

- Badges display compact states such as Draft, Suggested, Confirmed, or Missing source.
- Status badges use the `success`, `warning`, `info`, or `brand` variant from the central maps in `src/domain/statuses.ts`. Do not choose a variant inline per call site.
- `outline` is the correct variant for a state that carries no urgency, such as Draft, and for badges that are not status at all.
- Reserve the solid `default` variant for emphasis, not for status; a solid badge reads as a command.
- Use semantic wording and an icon where recognition benefits.
- Avoid using badges for normal descriptive text.

### Menus And Icon Actions

- Dropdown menus contain secondary or destructive record actions.
- Primary workflow actions remain visible.
- Use Lucide icons for familiar actions.
- Every unfamiliar icon-only button requires a Tooltip and accessible label.
- Prefer an icon-only control when a standard symbol is universally understood.

### Empty, Loading, And Error States

- Empty states state what is absent and expose one relevant next action.
- Skeletons preserve the final layout dimensions.
- Inline errors stay near the failed content; page-level failures use Alert.
- Retry actions are explicit.
- Loading states must not resize toolbars, cards, grids, or fixed controls.

### Toasts

- Use toasts for completed non-destructive mutations such as adding a song or confirming an assignment.
- Do not use a toast as the only representation of a validation error.
- Destructive changes include the affected record name.

## Form Conventions

- Text inputs, date and time inputs, selects, and default buttons are all 32px tall with an 8px radius and the same horizontal padding, so any row mixing them lines up. `Input` and `SelectTrigger` deliberately carry identical size, radius, border, and surface classes; change them together.
- Native date and time fields are normalized in `src/index.css`. WebKit gives them an intrinsic height and an inner margin that would otherwise make them taller than a neighbouring Select.
- Labels appear above controls.
- Required fields use schema validation and accessible required semantics.
- Do not rely only on an asterisk; required behavior should be clear from context or supporting text.
- Validate on submit, then revalidate invalid fields on change or blur.
- Error text appears immediately below the relevant control.
- Submit actions use specific verbs: `Add song`, `Create space`, `Confirm assignment`.
- Disable submit while a simulated mutation is pending.
- Cancel is a secondary action and closes only when safe.
- Dirty long forms prompt before dismissal; short forms may preserve values while the overlay remains mounted.
- React Hook Form owns temporary field state. Redux receives validated domain data only after submission.

## Song And Assignment Conventions

- Song lists prioritize title, artist, source, section, tone, status, and role coverage.
- A finalized song may carry a Google Doc link for its chart, lyrics, or arrangement notes. It is a plain link field with an icon that opens the document in a new tab; Lossify does not embed or preview it.
- The Google Doc link belongs to the finalized entry rather than the catalog song, because two shows can play the same song from different charts. It is not offered in the picking pool.
- Missing source, tone, or confirmed roles must be scannable without opening detail.
- YouTube iframe content loads only after an explicit play action.
- Required roles and assignments remain separate concepts.
- Suggested assignments use an informational treatment and the word `Suggested`.
- Confirmed assignments use a success treatment and the word `Confirmed`.
- Candidate recommendations show capability and workload evidence. Prioritize active members already participating in the space, and display every matching capability so multi-role members can be considered accurately. Never label this logic as AI.

## Space Member Conventions

- The `Members` tab is a role-aware roster. Everyone can review members and their roles; only admins can add a member or edit roles.
- Adding a member uses an inline, searchable workspace-member picker with names, avatars, and member categories instead of a compact select menu.
- Adding a member requires choosing their rehearsal roles. Editing roles uses the same explicit multi-select control and updates the member’s workspace capabilities.
- Do not expose roster mutations to non-admins. Keep role labels visible as compact badges in the read-only roster.

## Rehearsal Scheduling Conventions

- `Activity` is the scheduling workspace for a Space. Its default subtab is `Song schedule`; every member can see the full song plan, with sessions for their assigned songs distinctly identified.
- Members also have a `My availability` subtab where they add and remove personal free-time slots. Availability is framed as a commitment, not a tentative calendar event.
- Admins receive the same two subtabs plus `Plan sessions`. Before creating or adjusting a session, this view shows the confirmed performers for the selected song and their submitted availability on the selected date.
- `Plan sessions` has one context header holding the song and the date. These two values own every panel below them, so they lead the view and never sit inside the scheduling form. The header states how many performers are confirmed and how many shared time on the selected date.
- Panels below the header read as evidence then action: who is free on the left, the scheduling form on the right, the rehearsal list and calendar full width beneath.
- The form offers the computed windows where every confirmed performer with submitted time is free, as applyable suggestions beside the time inputs. Suggestions never submit on their own; they fill the start and end fields and the manager still confirms. When no window exists, say whether nobody shared time or the shared time does not overlap.
- Availability check also retains a space-level `Waiting for availability` list of members who have not submitted any free time at all. It is date-independent and space-wide, so it is its own card rather than a divided region of the per-date result.
- A song may have multiple rehearsal sessions; adding one must never overwrite an earlier one. Show one rehearsal list with a `This song` / `All songs` scope toggle and a single paginator. Do not render the same session in two lists with different actions.
- A song's rehearsals are a sequence, so they render as one chronological timeline, never as one card per session. `All songs` groups the timeline under a song heading with that song's rehearsal count; `This song` shows the timeline alone because the context header already names the song.
- `All songs` paginates over songs, not sessions, so a song's timeline is never split across two pages.
- A song carries the same spectrum color everywhere in Activity. The calendar badge and the timeline marker both derive it from `songSpectrumColor` in `activity/shared/song-color.ts`; do not compute a song color anywhere else.
- The session currently being edited is marked in the list, and the form names the song it is editing. Adjusting a session that belongs to another song changes the song in the context header; say so rather than implying the context is preserved.
- Removing the session under edit must clear the editing state so the form cannot save into a deleted record.
- Use Schedule-X's responsive day, week, and month views for calendar browsing. Day and week grids show the full 24-hour day and use their own scroll area, keeping calendar navigation independent from the application page. Free availability is not draggable in this prototype; managers adjust unified sessions through the explicit scheduling form so the participant and time decision stays clear.
- Calendar labels always include the song and session state. Use the product timezone explicitly and display it near scheduling controls.
- Each scheduled-song event is a compact badge with a stable song-specific color in day, week, and month views. Use an outline, rather than replacing that song color, to indicate a member’s assigned songs or the admin’s currently selected song.
- Calendar theme follows the application’s resolved light or dark theme. Long rehearsal lists use compact shadcn-style pagination and stay content-sized when the selected song changes; do not stretch a short list merely to match a variable neighbouring panel.

## Responsive Conventions

| Range            | Expected behavior                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------- |
| Under 640px      | Single-column content, 16px page padding, 44px touch targets, responsive form/detail Dialog |
| 640-767px        | Wider single-column cards and compact two-column metrics where space permits                |
| 768-1023px       | Sidebar opens in a Dialog, two-column overview grids, compact filters                       |
| 1024-1279px      | Persistent collapsible sidebar, multi-column spaces, hybrid song list                       |
| 1280px and above | Full content width with stable sidebar and denser manager layouts                           |

- Fixed-format UI such as toolbars, avatar groups, counters, and media previews must have stable dimensions.
- Text wraps rather than overlapping adjacent controls.
- Filters collapse into a Popover or Drawer on small screens.
- Touch controls are at least 44px on mobile.
- Font sizes do not scale continuously with viewport width.

## Accessibility Conventions

- Preserve visible shadcn focus rings.
- All workflows must be keyboard operable.
- Dialogs, Drawers, Popovers, and menus use shadcn focus management.
- Inputs have programmatic labels and errors linked with accessible descriptions.
- Icon buttons have accessible names.
- Headings follow a logical document hierarchy.
- Color contrast must meet WCAG AA for normal text.
- Status is never communicated by color alone.
- YouTube preview images require descriptive alternative text.
- Reduced-motion preferences should disable non-essential motion.

## State And Interaction Conventions

- Route state owns the selected space, selected song route, tab, and shareable filters.
- Redux owns persistent domain entities, mock session, and durable shell preferences.
- React Hook Form owns form input state.
- Components own temporary overlay, hover, and one-off visual state.
- Do not put every Dialog or Popover open state in Redux.
- Mutations may simulate a short delay when loading feedback improves product review.

## Design Review Checklist

Before a phase is complete, confirm:

- Existing shadcn primitives were used where suitable.
- Desktop, tablet, and mobile layouts remain usable.
- Text and controls do not overlap.
- Keyboard focus is visible and ordered correctly.
- The current navigation item and the current tab are both visibly marked.
- Loading and empty states preserve layout.
- Role-aware actions have clear labels.
- Statuses use text in addition to color, and take their variant from `src/domain/statuses.ts`.
- New semantic colors are defined centrally. Accent colors come from the spectrum.
- New motion uses the motion tokens and survives `prefers-reduced-motion: reduce`.
- Controls that are not implemented yet say so rather than silently doing nothing.
- Meaningful convention changes are reflected in this file.
