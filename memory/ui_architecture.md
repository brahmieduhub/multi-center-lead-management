---
name: UI Architecture
description: How auth context, AppHeader, ClientShell, and page layout work together
type: project
---

**Auth pattern:** AuthProvider (app/components/auth-context.tsx) wraps the entire app in layout.tsx. All pages import `useAuth` from `auth-context` (NOT from `use-auth`). This ensures AppHeader and page components share the same auth state.

**Layout structure:**
- layout.tsx: `<AuthProvider><ClientShell>{children}</ClientShell></AuthProvider>`
- ClientShell: renders AppHeader (full-width, sticky) + `<div className="page-content">` (max-width 1040px centered)
- Portal page `/` is special-cased in ClientShell: no AppHeader shown, no page-content wrapper

**AppHeader:** app/components/AppHeader.tsx - returns null if !currentUser. Shows logo, nav chips, branch selector, user name, profile link, logout button. Nav links filtered by role.

**BranchSelector:** Fixed to use inline styles (was broken with Tailwind classes that weren't installed).

**CSS classes:**
- `.app-header` — sticky full-width header bar
- `.page-content` — max-width 1040px, centered, padded content area
- `.chip.chip-active` — active nav link style (dark navy)
- `#app-root` — min-height 100vh flex column wrapper

**Key decisions:**
- auth-card.tsx returns null when user is logged in (AppHeader handles user display)
- Data cleanup buttons removed from leads page (too dangerous for main page)
- Lead stats section made collapsible
- "Add new lead" section collapsed by default
- Debug storage/DB info removed from leads page subtitle
- All inline navigation chip rows removed from leads and assignments pages
