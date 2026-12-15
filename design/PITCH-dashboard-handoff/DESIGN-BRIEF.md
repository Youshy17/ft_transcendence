# PITCH Dashboard V1 — Design Brief

## 1. Product intent

Create one personal workspace for every registered PITCH user. A user may participate as a player, become an organizer, or have both capabilities. Do not create separate player and organizer dashboards.

The dashboard should feel like a natural continuation of the approved PITCH V9 homepage and account forms: light, minimal, energetic, football-oriented and easy to scan.

## 2. Approved visual direction

- Desktop layout: permanent, light left sidebar.
- Mobile layout: the sidebar becomes a **fixed bottom navigation bar**. It must not become a dark slide-out drawer.
- Top bar: notification bell and account avatar/dropdown. **Do not add a search bar.**
- Main canvas: warm ivory or the existing project background token.
- Cards: white, subtle border/shadow, restrained corner radius.
- Text: dark ink/charcoal with clear hierarchy.
- Green: subtle use for icons, small headings, selected states and key actions.
- Lime: restrained highlight for the active navigation item and primary actions.
- Avoid large forest-green background panels, heavy gradients, excessive decoration and unnecessary divider lines.

### Palette reference only

Use the actual CSS variables/tokens already present in the repository wherever possible. These values describe the approved direction; they are not permission to duplicate or replace the project's token system.

| Purpose | Reference |
|---|---|
| Warm ivory | `#F6F5EF` |
| White surface | `#FFFFFF` |
| Ink | `#191D19` |
| Forest green | `#244E36` |
| Lime accent | `#D4F76B` |
| Muted text | subdued neutral from existing tokens |

## 3. Typography and assets

- Reuse the exact font setup already used by the PITCH V9 homepage and account forms.
- Reuse the existing logo component and existing icon package (`lucide-react`).
- Use named Lucide imports and accessible labels.
- Do not add remote images or external font requests.
- A dashboard does not need a large photographic hero. Prefer a clean welcome area. If a local PITCH asset genuinely improves the design, inspect and reuse it rather than adding a new asset.

## 4. Desktop layout

At desktop widths, use a two-part workspace shell:

### A. Left sidebar

- Light ivory/white surface, approximately 224–248 px wide where space allows.
- Subtle right separator; no dark-green full-height background.
- PITCH logo near the top.
- Clear navigation groups and consistent icon alignment.
- Active item uses a pale lime/green-tinted background, green icon and readable dark text.
- Sidebar may be sticky or fixed according to the existing layout conventions.
- Keep labels visible; do not make desktop navigation icon-only.

Suggested navigation:

**Workspace**
- Overview

**Your football**
- Tournaments
- My teams
- Player profile

**Get involved**
- Create tournament — visible to all registered users as the entry point to organizer onboarding.
- Organizer tools — visible only when the authenticated user's real capabilities permit it.

**Account**
- Settings

Do not add admin controls to this user workspace. The admin area remains separate.

### B. Top bar

- Align to the main content area.
- Notification bell button.
- User avatar (photo if an actual URL is available; otherwise initials fallback).
- Small dropdown chevron.
- Account menu may expose only destinations/actions that already exist in the repository.
- No search input, search icon or search placeholder.

### C. Main content

Use a spacious but practical content area with a sensible maximum width. Suggested hierarchy:

1. Welcome heading and short supporting sentence.
2. Profile summary/completion card when profile data supports it.
3. Compact statistics row.
4. Upcoming matches panel.
5. Recent activity panel.
6. Quick actions panel.

A balanced two-column content grid is preferred on wide screens. Avoid filling every available area with cards. Let the most useful content breathe.

### Suggested content details

**Welcome**
- Greeting based on the authenticated user's display name when available.
- Short line such as “Your football journey, all in one place.”
- Optional primary action to complete an incomplete profile.

**Profile summary**
- Avatar or initials.
- Display name.
- Role/capability labels only when confirmed by the real session/user data.
- Profile completion only if it can be calculated from actual known fields. Do not invent a percentage.

**Statistics**
- Potential cards: My teams, My tournaments, Matches played, Wins.
- Render only values supplied by real data.
- Do not show made-up numbers or misleading zeroes. If the user has no data, use an honest empty state or omit the card.

**Upcoming matches**
- Opponents/teams, date and time, and a status label when available.
- A clear empty state when no fixtures exist.

**Recent activity**
- Short activity description and timestamp when available.
- A clear empty state when there is no activity.

**Quick actions**
- Examples: Explore tournaments, Create team, Create tournament, Edit profile.
- Only wire actions to real routes or callbacks already available. Do not invent route paths or backend endpoints.

## 5. Mobile layout — important

At the mobile breakpoint (target approximately 760 px; adjust after checking the actual app):

- Hide the desktop sidebar completely.
- Keep a compact top header with PITCH branding if it fits, notification bell and avatar.
- Transform the same primary navigation into a **fixed bottom navigation bar**.
- The bottom bar should sit at the bottom of the viewport and account for `env(safe-area-inset-bottom)`.
- Add enough bottom padding to the page content so the bar never covers the final card or action.
- Use five evenly spaced destinations:
  1. Home / Overview
  2. Tournaments
  3. Teams
  4. Profile
  5. More
- Each destination has an icon and a short label. The active item gets a subtle lime-tinted background or green icon/text treatment.
- All touch targets should be at least 44 × 44 px.
- “More” opens an accessible menu or bottom sheet containing secondary destinations/actions such as Create tournament, Organizer tools (only if authorized), Settings and any existing account actions.
- Do not use a slide-out sidebar as the mobile primary navigation.
- The top bar still contains the notification and account controls; do not duplicate these as bottom-nav items.

### Narrow phones

Check 320 px and 360 px widths:
- No horizontal page scrolling.
- Bottom navigation labels remain readable and do not overlap.
- Use compact labels and spacing rather than shrinking tap targets.
- Stack content cards into one column.
- Keep buttons full-width only where it improves usability.

## 6. Responsive behavior

- Wide desktop: full sidebar and two-column dashboard content.
- Tablet: retain sidebar if it fits; reduce content columns and card padding gracefully.
- Mobile: bottom navigation, stacked panels and compact header.
- Avoid hard-coded heights that clip text.
- Use CSS grid/flex with min-width handling (`min-width: 0`) to prevent overflow.

## 7. States and content honesty

Design for:
- Loading.
- Populated.
- Empty (no teams, no tournaments, no matches, no activity).
- Partial data.
- Error/retry where a real data source exists.

A new member may have no teams, tournaments or matches. Do not fill their dashboard with zero-valued statistic cards simply to occupy space. Use helpful empty states and relevant next actions.

Any sample names, statistics, matches or notifications in the reference HTML are illustrative only. They must not become production user data.
