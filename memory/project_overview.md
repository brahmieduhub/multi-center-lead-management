---
name: Project Overview
description: Brahmi EduHUB leads management app - tech stack, database, roles, deployment
type: project
---

Next.js 14.2.5 app for lead management for an education center. Deployed on Vercel with Neon PostgreSQL.

**Tech stack:** Next.js App Router, TypeScript, Neon PostgreSQL (no ORM), session-based auth with scrypt hashing

**User roles:** super_admin (all branches), branch_admin (assigned branches only), staff/counselors (assigned branches)

**Multi-branch:** Many-to-many via user_branches table. Branch admins see only their branch data. Super admin can view all or switch to a branch.

**Key constraint:** No changes to database structure (tables/schema) unless absolutely necessary.

**Why:** Tele-calling management system - staff call leads, admins assign leads and view reports. Mobile interface used by staff for calling; web interface used by admins for management.
