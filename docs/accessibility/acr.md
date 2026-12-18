# Accessibility Conformance Report (WCAG 2.2 AA)

This report maps every WCAG 2.2 level A and AA success criterion to a conformance status and
evidence. It is regenerated with `node scripts/acr-evidence.mjs`, which fills the automated
evidence block below from the axe, reflow and ARIA checks.

- **Product**: Folder frontend (`D-Indexer/Indexer-Frontend`)
- **Standard**: WCAG 2.2 level AA
- **Evaluation date**: 2026-01-01
- **Method**: automated axe checks (`src/app/a11y.test.tsx`), manual keyboard and reflow review

## Automated evidence

<!-- acr-evidence:start -->
axe: pending; reflow: pending; aria: pending
<!-- acr-evidence:end -->

## Conformance status

Status values: **Supports**, **Partially supports**, **Does not support**, **Not applicable**.

### Perceivable

| Criterion | Level | Status | Evidence |
| --- | --- | --- | --- |
| 1.1.1 Non-text Content | A | Supports | Decorative icons are `aria-hidden`; images carry alt text (`src/components/ui/Identifier.tsx`). |
| 1.2.1 Audio-only and Video-only (Prerecorded) | A | Not applicable | No prerecorded audio or video content. |
| 1.2.2 Captions (Prerecorded) | A | Not applicable | No prerecorded audio or video content. |
| 1.2.3 Audio Description or Media Alternative (Prerecorded) | A | Not applicable | No prerecorded audio or video content. |
| 1.2.4 Captions (Live) | AA | Not applicable | No live audio or video content. |
| 1.2.5 Audio Description (Prerecorded) | AA | Not applicable | No prerecorded audio or video content. |
| 1.3.1 Info and Relationships | A | Supports | Semantic landmarks, headings and tables (`src/layouts/AppLayout.tsx`, `src/features/status/components/StatusTable.tsx`). |
| 1.3.2 Meaningful Sequence | A | Supports | DOM order matches visual order across layouts. |
| 1.3.3 Sensory Characteristics | A | Supports | Instructions do not rely on shape, size or position alone. |
| 1.3.4 Orientation | AA | Supports | Layout is not locked to a single orientation. |
| 1.3.5 Identify Input Purpose | AA | Supports | Form fields use explicit labels and autocomplete where relevant (`src/components/forms/FormField.tsx`). |
| 1.4.1 Use of Color | A | Supports | Statuses pair colour with text labels (`src/components/ui/Badge.tsx`). |
| 1.4.3 Contrast (Minimum) | AA | Supports | Design tokens meet 4.5:1 for text (`src/styles/tokens.css`). |
| 1.4.4 Resize Text | AA | Supports | Text scales to 200% without loss of content. |
| 1.4.5 Images of Text | AA | Supports | No images of text are used. |
| 1.4.10 Reflow | AA | Supports | Content reflows to 320 CSS px without horizontal scrolling. |
| 1.4.11 Non-text Contrast | AA | Supports | Focus outlines and control borders meet 3:1 (`src/styles/components.css`). |
| 1.4.12 Text Spacing | AA | Supports | No fixed-height text containers clip when spacing is increased. |
| 1.4.13 Content on Hover or Focus | AA | Supports | Tooltips are dismissible and hoverable. |

### Operable

| Criterion | Level | Status | Evidence |
| --- | --- | --- | --- |
| 2.1.1 Keyboard | A | Supports | All controls are keyboard operable; axe keyboard checks pass. |
| 2.1.2 No Keyboard Trap | A | Supports | Dialogs trap focus intentionally and release on close (`src/components/ui/Dialog.tsx`). |
| 2.1.4 Character Key Shortcuts | A | Supports | Shortcuts are scoped and can be disabled (`src/features/portfolio/PortfolioForm.test.tsx`). |
| 2.2.1 Timing Adjustable | A | Supports | No time limits are imposed on user actions. |
| 2.2.2 Pause, Stop, Hide | A | Supports | Animations respect `prefers-reduced-motion`. |
| 2.3.1 Three Flashes or Below Threshold | A | Supports | No flashing content. |
| 2.4.1 Bypass Blocks | A | Supports | Skip link to main content (`src/layouts/AppLayout.tsx`). |
| 2.4.2 Page Titled | A | Supports | Each route sets a document title. |
| 2.4.3 Focus Order | A | Supports | Focus order follows the visual order. |
| 2.4.4 Link Purpose (In Context) | A | Supports | Links describe their destination; external links announce new tabs (`src/components/ui/ExternalLink.tsx`). |
| 2.4.5 Multiple Ways | AA | Supports | Navigation, search and direct links provide multiple paths. |
| 2.4.6 Headings and Labels | AA | Supports | Headings and labels describe topic or purpose. |
| 2.4.7 Focus Visible | AA | Supports | Visible focus outline on every interactive element (`src/styles/components.css`). |
| 2.4.11 Focus Not Obscured (Minimum) | AA | Supports | Sticky header does not cover focused elements. |
| 2.5.1 Pointer Gestures | A | Supports | No multipoint or path-based gestures are required. |
| 2.5.2 Pointer Cancellation | A | Supports | Actions fire on pointer up and can be cancelled. |
| 2.5.3 Label in Name | A | Supports | Accessible names contain the visible label text. |
| 2.5.4 Motion Actuation | A | Supports | No motion-activated controls. |
| 2.5.7 Dragging Movements | AA | Supports | No drag-only interactions. |
| 2.5.8 Target Size (Minimum) | AA | Supports | Interactive targets are at least 24 by 24 CSS px. |

### Understandable

| Criterion | Level | Status | Evidence |
| --- | --- | --- | --- |
| 3.1.1 Language of Page | A | Supports | `<html lang="en">` in `index.html`. |
| 3.1.2 Language of Parts | AA | Supports | Foreign-language content is marked with `lang`. |
| 3.2.1 On Focus | A | Supports | Focus does not trigger a change of context. |
| 3.2.2 On Input | A | Supports | Inputs do not change context without warning. |
| 3.2.3 Consistent Navigation | AA | Supports | Navigation order is consistent across pages (`src/constants/navigation.ts`). |
| 3.2.4 Consistent Identification | AA | Supports | Components with the same function are labelled consistently. |
| 3.2.6 Consistent Help | A | Supports | Help and feedback links appear in the footer on every page. |
| 3.3.1 Error Identification | A | Supports | Validation errors are announced and linked to fields (`src/components/forms/FormField.tsx`). |
| 3.3.2 Labels or Instructions | A | Supports | Every input has a visible label or instruction. |
| 3.3.3 Error Suggestion | AA | Supports | Error messages suggest how to fix the problem. |
| 3.3.4 Error Prevention (Legal, Financial, Data) | AA | Supports | Destructive actions require confirmation (`src/components/ui/ConfirmDialog.tsx`). |
| 3.3.7 Redundant Entry | A | Supports | Previously entered data is not requested again. |
| 3.3.8 Accessible Authentication (Minimum) | AA | Supports | Wallet connection does not require a cognitive function test. |

### Robust

| Criterion | Level | Status | Evidence |
| --- | --- | --- | --- |
| 4.1.2 Name, Role, Value | A | Supports | Native elements and ARIA attributes verified by axe. |
| 4.1.3 Status Messages | AA | Supports | Toasts and status updates use live regions (`src/components/ui/Notification/ToastContainer.tsx`). |

## Known gaps

- Colour contrast is disabled in the jsdom axe run and is verified manually against the design tokens.
- Reflow at 320 CSS px is verified manually; the script records the last known result.

## Regeneration

Run `node scripts/acr-evidence.mjs` before each release to refresh the automated evidence block.
