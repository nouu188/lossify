# Lossify Frontend Design Conventions

Status: Provisional foundation approved for implementation  
Product: Lossify  
Initial workspace: Lossless Music Club  
Last updated: August 2, 2026

This document is the source of truth for Lossify UI and UX decisions. Meaningful changes to layout, visual language, forms, interaction patterns, responsive behavior, or accessibility must be reflected here.

## Visual Foundation

Lossify retains the useful conventions from the repository's original design analysis:

- Inter is the application typeface.
- Primary actions use near-black with white text.
- Canvas and operational surfaces stay neutral and restrained.
- Mint green is a sparse brand accent, not a general background color.
- Borders and subtle surface changes provide most visual separation.
- Marketing screens may be spacious; application screens are denser and optimized for scanning.
- Motion is brief and functional, generally 150-200ms.
- UI text uses normal letter spacing. Do not use negative tracking.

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
- `primary`: near-black primary commands.
- `secondary`: lower-emphasis actions and grouped controls.
- `destructive`: removal, irreversible actions, and blocking validation.
- `brand`: mint green based on the previous `{colors.brand-green}` value `#00d4a4`.
- `success`: confirmed, complete, and ready states.
- `warning`: missing information and work requiring attention.
- `info`: submitted, suggested, or informational states.

Mint usage must stay sparse. Appropriate uses include a slim active accent, confirmed indicator, selected brand moment, or landing-page callout. Do not cover large application regions in mint.

Do not add arbitrary inline colors. Add or reuse semantic CSS variables in `src/index.css`.

Status must always include text or an icon in addition to color.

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
- Popovers, menus, dialogs, and sheets follow the shadcn radius unless a smaller radius improves density.
- Pill shapes are reserved for Badges, compact segmented controls, and intentional marketing CTAs.
- Default elevation is a border. Use shadows mainly for overlays and menus.
- Do not nest cards inside cards.
- Do not turn full page sections into floating cards.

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
- Below tablet widths, navigation uses the shadcn Sheet behavior from Sidebar.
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

### Dialog, Drawer, And Sheet

- Use Dialog for focused desktop creation and confirmation workflows.
- Use Drawer or full-height Sheet for mobile forms and song detail.
- Use Sheet for navigation and contextual panels attached to the viewport edge.
- Song detail uses a routed Sheet so the selected song has a stable URL.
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
- Admins can add a concept or a song directly beside the Finalized songs title. A directly added song must be placed in a concept and enters the final lineup immediately.
- Mobile must have a card/list representation and must not rely on horizontal tables as the main workflow.
- A card represents one repeated entity. It should not wrap an entire page section.

### Badges And Status

- Badges display compact states such as Draft, Suggested, Confirmed, or Missing source.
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
- Availability check also retains a space-level `Waiting for availability` section, listing members who have not submitted any free time at all. Keep it separate from the selected-date availability result so changing a song does not create misleading empty space or visual churn.
- A song may have multiple rehearsal sessions. Show its session list immediately below the admin scheduling form, with clear per-session adjustment and removal actions; adding a session must not overwrite an earlier one.
- Use Schedule-X's responsive day, week, and month views for calendar browsing. Day and week grids show the full 24-hour day and use their own scroll area, keeping calendar navigation independent from the application page. Free availability is not draggable in this prototype; managers adjust unified sessions through the explicit scheduling form so the participant and time decision stays clear.
- Calendar labels always include the song and session state. Use the product timezone explicitly and display it near scheduling controls.
- Each scheduled-song event is a compact badge with a stable song-specific color in day, week, and month views. Use an outline, rather than replacing that song color, to indicate a member’s assigned songs or the admin’s currently selected song.
- Calendar theme follows the application’s resolved light or dark theme. Long rehearsal lists use compact shadcn-style pagination and stay content-sized when the selected song changes; do not stretch a short list merely to match a variable neighbouring panel.

## Responsive Conventions

| Range            | Expected behavior                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------- |
| Under 640px      | Single-column content, 16px page padding, 44px touch targets, full-height form/detail Sheet |
| 640-767px        | Wider single-column cards and compact two-column metrics where space permits                |
| 768-1023px       | Sidebar becomes Sheet, two-column overview grids, compact filters                           |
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
- Dialogs, Drawers, Sheets, Popovers, and menus use shadcn focus management.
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
- Loading and empty states preserve layout.
- Role-aware actions have clear labels.
- Statuses use text in addition to color.
- New semantic colors are defined centrally.
- Meaningful convention changes are reflected in this file.
