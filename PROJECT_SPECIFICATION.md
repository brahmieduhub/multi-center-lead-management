# Lead Management System - Complete Project Specification

## Project Overview

**Project Name**: Educational Lead Management & Telecalling System  
**Purpose**: A comprehensive CRM system designed for educational institutions to manage student admissions leads, assign them to telecallers (counselors), track interactions, and generate daily reports.  
**Target Users**: Educational institutions with multiple schools, admissions teams, and telecalling staff  
**Tech Stack**: Next.js 14, React 18, TypeScript, PostgreSQL (Neon), serverless architecture

---

## Business Context

This system serves educational institutions (coaching centers, colleges) that collect student leads from multiple sources and need to:
- Assign leads to telecallers for follow-up
- Track call interactions and student interest levels
- Monitor follow-up dates and lead status
- Generate daily End-of-Day (EOD) reports for management
- Provide mobile-optimized interfaces for field staff
- Support multiple schools/branches under one organization

---

## User Roles & Permissions

### 1. **Admin Role**
**Full System Access:**
- Create, view, edit, and delete leads
- Assign/reassign leads to counselors (staff)
- Bulk lead assignment with round-robin distribution
- Create and manage user accounts (admins & staff)
- Manage schools (add/edit/delete)
- Import leads via CSV
- View all interactions across all staff
- Generate and view EOD reports with filters
- Access SQL Console for custom queries
- Delete all leads/schools (cleanup operations)
- View lead statistics and staff performance

### 2. **Staff Role (Telecallers/Counselors)**
**Limited Access:**
- View only leads assigned to them
- Add interactions (call/walk-in notes) to assigned leads
- Update lead status and follow-up dates via interactions
- Cannot create new leads
- Cannot bulk assign leads
- Cannot delete leads
- Mobile-optimized interface with call buttons
- Desktop interface with filtering options
- Create and manage personal call lists
- Navigate through leads sequentially ("Save & Next")

---

## Core Data Model

### 1. **Leads Table** (`leads`)
**Purpose**: Store information about prospective students

```sql
CREATE TABLE leads (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,                    -- Student name
  gender TEXT,                           -- 'male' | 'female'
  email TEXT,
  phone TEXT,
  parent_name TEXT,                      -- Father/Mother name
  school_id INTEGER REFERENCES schools(id),
  status TEXT NOT NULL DEFAULT 'new',   -- 'new' | 'in progress' | 'closed' | 'admitted'
  followup_date DATE,                   -- Next scheduled follow-up
  source_of_data TEXT,                  -- Lead source (website, walk-in, referral, etc.)
  comments TEXT,                         -- General notes
  assigned_user_id INTEGER REFERENCES users(id),
  assigned_date DATE,                    -- Date when assigned to counselor
  last_processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

**Key Fields:**
- `name`: Student's name (required)
- `parent_name`: Parent/guardian name
- `gender`: Male or female
- `phone`: Contact number (with click-to-call on mobile)
- `school_id`: Reference to target school/branch
- `status`: Lead lifecycle stage
- `followup_date`: Upcoming follow-up date
- `assigned_user_id`: Which staff member owns this lead
- `source_of_data`: How the lead was acquired

### 2. **Lead Interactions Table** (`lead_interactions`)
**Purpose**: Track every call or meeting with a lead

```sql
CREATE TABLE lead_interactions (
  id SERIAL PRIMARY KEY,
  lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  type TEXT NOT NULL,                    -- 'call' | 'walkin'
  notes TEXT NOT NULL,                   -- Required notes for each interaction
  user_id INTEGER REFERENCES users(id),  -- Who recorded this interaction
  call_level TEXT,                       -- 'connected' | 'not_connected'
  connected_option TEXT,                 -- Sub-status when connected
  stream TEXT,                           -- Student's preferred stream (MPC, BiPC, etc.)
  interest_level TEXT,                   -- Student's interest level
  next_action TEXT,                      -- Next planned action (callback, walkin, etc.)
  followup_date DATE,                    -- Next follow-up date (updates lead)
  remarks TEXT,                          -- Additional remarks
  not_interested_reason TEXT,            -- Reason if not interested
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

**Interaction Types:**
- **call**: Telephonic interaction
- **walkin**: In-person visit

**Call Levels:**
- **connected**: Call was answered
- **not_connected**: No answer, busy, switched off

**Connected Options:**
- Not lifting
- Not interested
- Positive
- Warm lead
- Wrong number
- Admission done at other college
- Campus visit scheduled

**Streams:**
- MPC (Math, Physics, Chemistry)
- BiPC (Biology, Physics, Chemistry)
- CEC (Commerce)
- Not decided
- Others

**Next Actions:**
- call back
- walkin
- closed

### 3. **Users Table** (`users`)
**Purpose**: Store admin and staff accounts

```sql
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff',   -- 'admin' | 'staff'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

**Authentication**: Session-based with secure cookie storage

### 4. **Schools Table** (`schools`)
**Purpose**: Manage different branches/schools

```sql
CREATE TABLE schools (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);
```

### 5. **User Sessions Table** (`user_sessions`)
**Purpose**: Manage authenticated sessions

```sql
CREATE TABLE user_sessions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);
```

### 6. **Call Lists Table** (`call_lists`)
**Purpose**: Staff can create organized call sequences

```sql
CREATE TABLE call_lists (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id),
  created_by INTEGER NOT NULL REFERENCES users(id),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 7. **Call List Items Table** (`call_list_items`)
**Purpose**: Individual leads within a call list

```sql
CREATE TABLE call_list_items (
  id SERIAL PRIMARY KEY,
  call_list_id INTEGER NOT NULL REFERENCES call_lists(id) ON DELETE CASCADE,
  lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  sequence INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',  -- 'pending' | 'done'
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 8. **Admin Saved Queries Table** (`admin_saved_queries`)
**Purpose**: Store reusable SQL queries for reporting

```sql
CREATE TABLE admin_saved_queries (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,            -- Alias for the query
  sql TEXT NOT NULL,                     -- SELECT-only query
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## Key Features

### A. Lead Management

#### 1. **Lead Creation** (Admin Only)
- Manual entry via web form
- Fields: Name, Gender, Phone, Parent Name, School, Status, Follow-up Date, Source, Comments
- Optional CSV bulk import
- Auto-assignment to selected counselor

#### 2. **CSV Import** (Admin Only)
- Upload CSV with columns: `school`, `name`, `fatherName`, `phoneNumber`
- Optional: `email`, `gender`
- Maps to schools automatically (creates if not exists)
- Can assign all imported leads to a specific counselor
- Gender normalization: "boy"/"girl" → "male"/"female"

**CSV Format Example:**
```csv
school,name,fatherName,phoneNumber,gender
Sri Chaitanya School,Rahul Kumar,Suresh Kumar,9876543210,male
Narayana College,Priya Singh,Rajesh Singh,9876543211,female
```

#### 3. **Lead Assignment** (Admin Only)
- **Individual Assignment**: Assign single leads to counselors
- **Bulk Assignment**: Select multiple leads and assign to one counselor
- **Round-Robin Assignment**: Use dedicated assignment page to:
  - Filter leads by school, status, assignment status
  - Select multiple counselors
  - Distribute leads equally among selected counselors
  - View assignment summary before confirming

#### 4. **Lead Filtering**
**Admin Desktop:**
- School dropdown
- Status dropdown
- Follow-up date picker
- Text search (name, parent name, phone)

**Staff Desktop** (new feature):
- School dropdown
- Status dropdown
- Follow-up date picker
- Text search (name, parent name, phone)
- Only shows assigned leads

**Staff Mobile:**
- Status chips (All, New, In Progress, Closed, Admitted)
- Call status chips (All Calls, Connected, Not Connected, Closed, With Follow-up)
- Text search
- Auto-sorted by follow-up date (earliest first)

#### 5. **Lead Detail Page**
**Admin View:**
- Full edit access to all lead fields
- View interaction history
- Reassign to different counselor
- Update status, follow-up date, comments
- Delete lead option

**Staff View (Mobile):**
- Dark themed, mobile-optimized UI
- Click-to-call phone button
- View-only lead information
- Add interaction section (always expanded)
- Structured interaction form:
  - Type: Call or Walk-in
  - Call Level: Connected or Not Connected
  - Connected Options (conditional dropdown)
  - Stream selection
  - Interest Level
  - Next Action
  - Follow-up Date
  - Remarks
  - Not Interested Reason (conditional)
  - Notes (required)
- **"Save changes"** button saves interaction AND updates lead
- **"Save & Next"** button saves and navigates to next assigned lead
- Cannot edit lead data directly

**Staff View (Desktop):**
- Similar to mobile but with standard light theme
- All filtering options available
- Tabular lead list view

### B. Interaction Tracking

#### 1. **Add Interaction**
- Staff records every call/meeting
- Captures:
  - Type (call/walkin)
  - Outcome (connected, not lifting, positive, etc.)
  - Student interest and preferred stream
  - Next planned action
  - Follow-up date (updates lead's `followup_date`)
  - Detailed notes
- Automatically links to current user
- Updates lead's `status` if changed in interaction form
- Timestamps every interaction

#### 2. **Interaction History**
- Chronological list of all interactions for a lead
- Shows: Date, User, Type, Notes, Call outcome
- Admin can view all interactions
- Staff can view interactions on their assigned leads

### C. Reporting & Analytics

#### 1. **EOD (End of Day) Report** (Admin Only)
**Purpose**: Daily performance summary per telecaller

**Filters:**
- Date picker (defaults to today)
- School dropdown
- Telecaller (user) dropdown
- Time zone selection

**Metrics Displayed:**
- **Total leads**: Count of leads with interactions on selected date
- **Positives**: Count of "positive" connected options
- **Warm leads**: Count of "warm lead" connected options
- **Not lifting**: Count of "not lifting" connected options
- **Not interested**: Count of "not interested" connected options
- **Campus visits**: Count of "campus visit" connected options
- **Wrong number**: Count of "wrong number" connected options

**Raw Data Export:**
- View detailed interaction table
- Columns: Lead Name, Parent Name, Phone, School, Call Level, Connected Option, Stream, Interest, Next Action, Follow-up Date, Remarks, Telecaller, Timestamp
- Download as CSV button

#### 2. **Staff Summary Report** (Admin Only)
**Purpose**: Overview of leads assigned to each staff member

**Shows Per Staff:**
- Total assigned leads
- Leads by status (New, In Progress, Closed, Admitted)
- Interaction count

#### 3. **SQL Console** (Admin Only)
**Purpose**: Run custom queries for advanced reporting

**Features:**
- Execute SELECT queries (500-row limit)
- Execute UPDATE queries
- Tabular result display
- Save SELECT queries with aliases
- Load and rerun saved queries
- Delete saved queries

**Sample Saved Queries:**
- "All leads basic details"
- "Leads with walkin next action"
- "EOD report by date and school"

### D. User Management

#### 1. **User Creation** (Admin Only)
- Add new admins or staff
- Required fields: Name, Email, Password, Role
- Email must be unique

#### 2. **User Editing** (Admin Only)
- Update name, email, role
- Optional password update
- Cannot delete users (to preserve interaction history)

#### 3. **Profile Management** (All Users)
- Self-service profile page
- Update own name and email
- Change password (optional)
- Accessible via "Profile" link in top navigation

### E. School Management

#### 1. **School CRUD** (Admin Only)
- Create new schools
- Leads can be associated with schools
- Used in filtering and reporting
- Can delete schools (admin utility)

#### 2. **School Assignment**
- Leads are tagged to specific schools
- Helps in territory/branch management
- Used in EOD reports to filter by school

### F. Call List Management (Staff Feature)

#### 1. **Create Call Lists**
- Staff can create named call lists
- Filter leads by status/call level
- Click "Set as Call List" to populate with filtered leads
- Replaces previous list contents

#### 2. **Call List Navigation**
- View all personal call lists
- Activate a specific call list
- Navigate lead-by-lead through the list
- Mark items as "done" after calling
- Track completion progress (e.g., "3/10 completed")

#### 3. **Call List Items**
- Each item links to a lead
- Shows lead name and phone
- Sequential order
- Status: Pending or Done
- Click to open lead detail page

### G. Additional Features

#### 1. **Authentication & Security**
- Session-based authentication with secure cookies
- Password hashing (bcrypt-style)
- Session expiration (7 days)
- Logout functionality
- Protected routes (redirect to login if not authenticated)

#### 2. **Responsive Design**
- Desktop: Full-featured tabular interface
- Mobile: Optimized for telecalling staff
  - Dark theme for staff mobile view
  - Large touch targets
  - Click-to-call buttons
  - Simplified navigation
  - "Save & Next" workflow

#### 3. **Search & Filters**
- Text search across name, parent name, phone
- Phone number normalization (removes +91, spaces)
- Dropdown filters for school, status, follow-up date
- Client-side and server-side filtering

#### 4. **Lead Cleanup** (Admin Only)
- Delete all leads button
- Delete all leads + schools button
- Confirmation required
- Used for testing or data reset

#### 5. **Pagination**
- 50 leads per page
- Page navigation controls
- Total count display

#### 6. **Storage Modes**
- **PostgreSQL**: Production mode with Neon database
- **In-Memory**: Local development fallback if no DATABASE_URL
- Automatic mode detection and display

---

## Use Cases

### Use Case 1: Admin Imports Leads and Assigns to Staff
1. Admin logs in
2. Navigates to Leads page
3. Expands "CSV import" section
4. Uploads CSV with 100 leads
5. Selects "Ramya" as assigned counselor
6. Clicks "Import leads"
7. System creates leads, links to schools, assigns to Ramya
8. Ramya sees 100 new leads in her mobile dashboard

### Use Case 2: Staff Makes Call and Updates Lead
1. Staff "Ramya" logs in on mobile
2. Sees list of assigned leads sorted by follow-up date
3. Clicks on "Rahul Kumar" lead
4. Clicks phone number to dial
5. After call, fills interaction form:
   - Type: Call
   - Call Level: Connected
   - Connected Option: Positive
   - Stream: MPC
   - Interest Level: High
   - Next Action: walkin
   - Follow-up Date: Tomorrow
   - Notes: "Student interested, parent wants campus visit"
6. Clicks "Save & Next"
7. System records interaction, updates lead status to "in progress", sets follow-up date
8. Navigates to next lead automatically

### Use Case 3: Admin Generates EOD Report
1. Admin logs in
2. Navigates to "EOD Report" from leads page
3. Selects date: Today
4. Selects school: Sri Chaitanya School
5. Selects telecaller: Ramya
6. Clicks "Load report"
7. Views summary:
   - Total leads: 45
   - Positives: 12
   - Warm leads: 8
   - Not lifting: 15
   - Not interested: 5
   - Campus visits: 3
   - Wrong number: 2
8. Expands "Raw interactions" section
9. Reviews detailed interaction log
10. Clicks "Download CSV" for management review

### Use Case 4: Staff Creates Call List
1. Staff logs in on mobile
2. Filters leads: Status = "in progress", Call Filter = "with_followup"
3. Sees 25 leads matching criteria
4. Clicks "Set as Call List (25)"
5. System creates/updates personal call list
6. Staff navigates to "My Call Lists"
7. Activates the list
8. Clicks first pending item
9. Makes call, adds interaction, marks as done
10. Returns to call list, proceeds to next item

### Use Case 5: Admin Runs Custom Query
1. Admin logs in
2. Navigates to "SQL Console"
3. Types query: `SELECT name, phone, status FROM leads WHERE followup_date = CURRENT_DATE`
4. Clicks "Run query"
5. Views results in table
6. Saves query with alias "Today's Followups"
7. Next day, selects saved query and reruns with one click

### Use Case 6: Admin Bulk Assigns Leads
1. Admin logs in
2. Navigates to "Assignments" page
3. Filters: School = "Narayana College", Status = "new", Assignment = "unassigned"
4. Sees 150 unassigned leads
5. Selects 3 counselors: Ramya, Priya, Suresh
6. Clicks "Assign leads"
7. System distributes: Ramya (50), Priya (50), Suresh (50)
8. Shows summary table
9. Each counselor sees new leads in their dashboard

---

## Technical Architecture

### Frontend
- **Framework**: Next.js 14 with App Router
- **UI Library**: React 18 with TypeScript
- **Styling**: Global CSS with BEM-style classes
- **State Management**: React useState/useEffect hooks
- **Client Components**: Form handling, interactivity
- **Responsive**: Mobile-first with `useIsMobile` hook

### Backend
- **API Routes**: Next.js API routes (`app/api/**/route.ts`)
- **Database**: PostgreSQL (Neon serverless)
- **Database Client**: `@neondatabase/serverless`
- **Authentication**: Custom session-based auth with cookies
- **Password Hashing**: Crypto-based hashing (SHA-256 with salt)

### Data Flow
1. User interacts with React component
2. Component calls API route via `fetch()`
3. API route authenticates user (reads session cookie)
4. API route validates input
5. API route queries/updates PostgreSQL via connection pool
6. API route returns JSON response
7. Component updates UI with response data

### Deployment
- **Platform**: Vercel
- **Database**: Neon Database (serverless PostgreSQL)
- **Environment Variables**: `DATABASE_URL`
- **Build**: `npm run build`
- **Start**: `npm start`
- **Dev**: `npm run dev`

### Project Structure
```
/app
  /api                  # API routes
    /auth               # Login, logout, me
    /leads              # Lead CRUD, import, stats, assignments
    /users              # User CRUD
    /schools            # School CRUD
    /reports            # EOD reports
    /admin              # SQL console, utilities
    /call-lists         # Call list management
    /profile            # User profile
  /leads                # Leads listing and detail pages
  /users                # User management pages
  /assignments          # Bulk assignment page
  /reports              # Report pages
  /admin                # Admin-only pages
  /call-lists           # Call list pages
  page.tsx              # Homepage (login/dashboard)
  globals.css           # Global styles
/lib
  auth.ts               # Authentication functions
  db.ts                 # Database operations (2500+ lines)
  types.ts              # TypeScript types and validation
/public
  /images               # Static assets (logo)
```

### Key Files

#### `/lib/db.ts` (Database Layer)
**Responsibilities:**
- PostgreSQL connection pooling
- Table creation and migrations
- CRUD operations for all entities
- Complex queries (EOD reports, stats, assignments)
- In-memory fallback for local dev
- Row mapping functions
- Transaction support

**Key Functions:**
- `listLeads(filters)`: Fetch leads with pagination and filters
- `createLead(input)`: Insert new lead
- `updateLead(id, input)`: Update lead
- `addInteraction(leadId, input, userId)`: Record interaction
- `getEodReport(filters)`: Calculate EOD metrics
- `listLeadIdsForAssignment(filters)`: Get leads for bulk assignment
- `assignLeads(leadIds, userId, date)`: Bulk assign operation
- `runRawSql(query)`: Execute custom SQL (admin)

#### `/lib/types.ts` (Type Definitions)
**Exports:**
- `Lead`, `LeadInput`, `LeadStatus`
- `Interaction`, `InteractionInput`, `InteractionType`
- `User`, `UserInput`, `UserRole`
- `School`, `CallList`, `CallListItem`
- Validation functions: `normalizeLeadInput()`, `normalizeInteractionInput()`, `normalizeUserInput()`

#### `/lib/auth.ts` (Authentication)
**Functions:**
- `createPasswordHash(password)`: Hash password
- `verifyPassword(password, hash)`: Verify password
- `createSession(userId)`: Create session token
- `getCurrentUser()`: Get authenticated user from cookie
- `authenticateUser(email, password)`: Login function
- `invalidateSession(token)`: Logout function

#### `/app/leads/page.tsx` (Main Leads Page)
**Features:**
- Admin: Full CRUD, filters, bulk actions, CSV import
- Staff Desktop: View assigned leads, filters, search
- Staff Mobile: Optimized UI with chips, call buttons
- Call list integration
- Pagination controls

#### `/app/leads/[id]/page.tsx` (Lead Detail Page)
**Features:**
- Dynamic routing for individual leads
- Admin: Full edit form
- Staff Mobile: Interaction-focused UI, "Save & Next"
- Staff Desktop: Standard view with filters
- Interaction history display

#### `/app/reports/eod/page.tsx` (EOD Report)
**Features:**
- Date, school, telecaller filters
- Summary metrics
- Raw interaction data table
- CSV export

#### `/app/admin/sql/page.tsx` (SQL Console)
**Features:**
- Query text area
- Run button
- Result table display
- Saved query management

#### `/app/assignments/page.tsx` (Bulk Assignment)
**Features:**
- Filter by school, status, assignment status
- Multi-select counselors
- Preview counts
- Assignment summary table

---

## UI/UX Patterns

### Design System

#### Color Palette
- **Background**: `#f4f5f7` (light gray)
- **Card**: `#ffffff` (white) with shadow
- **Primary Button**: `#4f46e5` (indigo)
- **Success**: `#10b981` (green)
- **Danger**: `#ef4444` (red)
- **Staff Mobile Theme**: Dark (`#1f2f44` background)

#### Typography
- **System Font Stack**: `ui-sans-serif, system-ui, -apple-system`
- **Headings**: Bold, 28px for page titles
- **Body**: 14-16px
- **Labels**: 600 weight, 14px

#### Components
- **Card**: White background, 20px border-radius, shadow
- **Button**: Rounded, padding 10px 16px, various states
- **Chip**: Small pill-style buttons for filters
- **Table**: Striped rows, hover effects
- **Form**: Labeled inputs, validation messages
- **Modal**: Centered overlay for confirmations

#### Mobile Staff Theme
- **Background**: Dark blue (`#1f2f44`)
- **Cards**: Slightly lighter dark (`#2a3f5f`)
- **Text**: White and light gray
- **Accents**: Orange (`#fb923c`) for active states
- **Large Touch Targets**: 48px minimum height
- **Click-to-Call**: Phone icon button with `tel:` link

### Navigation

#### Top Bar (All Pages)
- **Logo**: Organization logo (left)
- **Navigation Links**: Leads, Users, Reports, etc. (right)
- **User Info**: Name and email display
- **Logout Button**: Red, right-most

#### Admin Navigation
- Dashboard → Leads → Users → Schools → EOD Report → SQL Console → Assignments

#### Staff Navigation
- Dashboard → Leads → Profile → Call Lists

### Forms

#### Standard Form Pattern
```
<form onSubmit={handleSubmit}>
  <label>Field Name</label>
  <input type="text" value={value} onChange={handleChange} />
  
  <div className="actions">
    <button type="submit" className="primary">Save</button>
    <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
  </div>
  
  {error && <p className="muted">{error}</p>}
</form>
```

#### Interaction Form (Staff Mobile)
- Always visible, no collapse
- Structured dropdowns (cascading based on previous selections)
- Large buttons for saving
- "Save & Next" for sequential workflow

### Tables

#### Admin Table Pattern
- Checkbox column for bulk selection
- Clickable rows
- Sortable headers (future enhancement)
- Actions column (Edit, Delete)
- Pagination footer

#### Mobile List Pattern (Staff)
- Card-based layout
- Large lead name
- Parent name subtitle
- Call button (prominent)
- Status badge
- Follow-up date display
- "Open" button to view details

---

## API Endpoints

### Authentication
- `POST /api/auth/login` - Login with email/password
- `GET /api/auth/me` - Get current user
- `POST /api/auth/logout` - Logout

### Leads
- `GET /api/leads` - List leads (paginated, filtered)
- `POST /api/leads` - Create lead
- `GET /api/leads/[id]` - Get lead by ID
- `PUT /api/leads/[id]` - Update lead
- `DELETE /api/leads/[id]` - Delete lead
- `POST /api/leads/import` - Import leads from CSV
- `GET /api/leads/stats` - Get lead statistics
- `POST /api/leads/assign` - Bulk assign leads
- `POST /api/leads/assignments` - Round-robin bulk assignment
- `GET /api/leads/next` - Get next assigned lead (staff)
- `DELETE /api/leads/cleanup` - Delete all leads (admin)

### Interactions
- `POST /api/leads/[id]/interactions` - Add interaction to lead
- `GET /api/leads/[id]/interactions` - Get interactions for lead

### Users
- `GET /api/users` - List users
- `POST /api/users` - Create user
- `GET /api/users/[id]` - Get user by ID
- `PUT /api/users/[id]` - Update user
- `DELETE /api/users/[id]` - Delete user

### Schools
- `GET /api/schools` - List schools
- `POST /api/schools` - Create school

### Reports
- `GET /api/reports/eod` - Get EOD report summary
- `GET /api/reports/eod/raw` - Get raw EOD interaction data
- `GET /api/reports/staff-summary` - Get staff lead summary

### Admin
- `POST /api/admin/sql` - Run custom SQL query
- `GET /api/admin/sql/queries` - List saved queries
- `POST /api/admin/sql/queries` - Save new query
- `DELETE /api/admin/sql/queries` - Delete saved query
- `PUT /api/admin/users/update-email` - Update user email

### Profile
- `GET /api/profile` - Get current user profile
- `PUT /api/profile` - Update current user profile

### Call Lists
- `GET /api/call-lists` - List user's call lists
- `POST /api/call-lists` - Create call list
- `GET /api/call-lists/[id]` - Get call list details
- `PUT /api/call-lists/[id]` - Update call list (set active)
- `DELETE /api/call-lists/[id]` - Delete call list
- `POST /api/call-lists/[id]/items` - Add items to call list
- `PUT /api/call-lists/[id]/items` - Update call list items
- `DELETE /api/call-lists/[id]/items` - Clear call list items

---

## Environment Setup

### Required Environment Variables
```
DATABASE_URL=postgresql://user:password@host/database?sslmode=require
```

### Installation
```bash
npm install
```

### Development
```bash
npm run dev
# Access at http://localhost:3000
```

### Production Build
```bash
npm run build
npm start
```

### Database Setup
- Database tables are created automatically on first connection
- Migrations are handled via `ALTER TABLE IF NOT EXISTS` statements
- No separate migration tool required

### Initial Admin User
Create via SQL Console or direct database query:
```sql
INSERT INTO users (name, email, password_hash, role)
VALUES ('Admin', 'admin@example.com', '...hashed_password...', 'admin');
```

---

## Workflow Examples

### Daily Telecaller Workflow
1. Login on mobile device
2. View today's follow-ups (auto-sorted)
3. Create call list from filtered leads
4. Activate call list
5. Start calling lead by lead:
   - Click phone number to dial
   - Have conversation
   - Fill interaction form
   - Click "Save & Next"
6. Complete call list
7. Review remaining leads
8. Check follow-up schedule for tomorrow

### Daily Admin Workflow
1. Login on desktop
2. Import overnight leads from CSV
3. Assign leads to counselors via bulk assignment
4. Monitor lead statistics
5. Review staff summary report
6. Generate EOD reports by counselor
7. Export CSV for management
8. Run custom SQL queries for deeper analysis
9. Create/edit user accounts as needed
10. Manage schools/branches

### Weekly Manager Workflow
1. Login as admin
2. Navigate to SQL Console
3. Run saved query: "Weekly conversion report"
4. Review lead status distribution
5. Check follow-up backlog
6. Generate EOD reports for each day of week
7. Export all to CSV for presentation
8. Identify low performers
9. Reassign cold leads to different counselors

---

## Key Business Logic

### Lead Status Transitions
- **new** → **in progress**: First meaningful interaction
- **in progress** → **closed**: Student not interested or wrong number
- **in progress** → **admitted**: Student enrolled
- Never revert from closed to in progress (business rule)

### Follow-up Date Logic
- Set during interaction
- Updates lead's `followup_date` field
- Used for sorting and filtering
- Staff sees leads with upcoming/past follow-ups first

### Assignment Logic
- Admin assigns leads to specific counselors
- Staff only sees their assigned leads
- Assignment date tracked for reporting
- Round-robin distributes evenly across selected staff

### Interaction Recording
- Every call/meeting must be recorded
- Required fields: Type, Notes
- Optional but important: Call level, Stream, Interest
- Follow-up date in interaction updates lead's follow-up
- Status change in interaction updates lead's status
- User ID automatically captured

### EOD Report Calculation
- Filters interactions by date range (using time zone)
- Groups by user (telecaller)
- Counts by connected options
- Shows only leads with activity on selected date
- Raw data includes all interaction details

---

## Security Considerations

### Authentication
- Session-based (not JWT)
- Secure cookie with HttpOnly flag
- 7-day session expiration
- Password hashing with salt

### Authorization
- Role-based access control (Admin vs Staff)
- API routes check user role before operations
- Staff cannot access admin endpoints
- Staff cannot view other staff's leads

### Input Validation
- All inputs validated on server-side
- Type checking with TypeScript
- SQL injection prevention (parameterized queries)
- XSS prevention (React escapes by default)

### Data Privacy
- Phone numbers normalized for display
- No sensitive data in URLs
- Session tokens hashed before storage
- Passwords never stored in plain text

---

## Future Enhancements (Not Implemented)

### Potential Features
- WhatsApp integration for lead communication
- Email notifications for follow-ups
- Lead scoring algorithm
- Advanced analytics dashboard
- Multi-tenant support (separate orgs)
- SMS reminders for staff
- Calendar view for follow-ups
- Lead deduplication
- Audit logs for all changes
- Export reports to PDF
- Mobile app (React Native)
- Voice recording during calls
- Integration with admission systems
- Automated lead distribution rules
- Performance leaderboard for staff

---

## Recreation Instructions for AI

To recreate this project from scratch, follow these steps:

### 1. Initialize Next.js Project
```bash
npx create-next-app@14 lead-management --typescript --app --no-tailwind
cd lead-management
```

### 2. Install Dependencies
```bash
npm install @neondatabase/serverless
```

### 3. Create Database Schema
Create PostgreSQL database and run the CREATE TABLE statements from the data model section above.

### 4. Build Type Definitions
Create `/lib/types.ts` with all TypeScript interfaces and validation functions as specified.

### 5. Implement Database Layer
Create `/lib/db.ts` with:
- Connection pooling
- Table creation/migration functions
- CRUD operations for all entities
- Complex query functions (EOD reports, stats, assignments)
- In-memory store for local development

### 6. Implement Authentication
Create `/lib/auth.ts` with:
- Password hashing and verification
- Session management (create, validate, invalidate)
- Cookie handling
- User authentication functions

### 7. Build API Routes
Create API routes in `/app/api/**/route.ts` for:
- Authentication (login, logout, me)
- Leads (CRUD, import, assign, stats)
- Users (CRUD)
- Schools (CRUD)
- Interactions (create, list)
- Reports (EOD, staff summary)
- Admin utilities (SQL console, cleanup)
- Call lists (CRUD, items)
- Profile (get, update)

Each route should:
- Import necessary functions from lib
- Check authentication/authorization
- Validate inputs
- Call database functions
- Return JSON responses with appropriate status codes

### 8. Create Page Components
Build Next.js pages in `/app/**/page.tsx`:
- **Homepage** (`/page.tsx`): Login form and dashboard
- **Leads List** (`/leads/page.tsx`): Main leads listing with filters
- **Lead Detail** (`/leads/[id]/page.tsx`): Individual lead view/edit
- **Users List** (`/users/page.tsx`): User management
- **User Detail** (`/users/[id]/page.tsx`): User edit form
- **EOD Report** (`/reports/eod/page.tsx`): Daily report with filters
- **SQL Console** (`/admin/sql/page.tsx`): Query interface
- **Assignments** (`/assignments/page.tsx`): Bulk assignment tool
- **Call Lists** (`/call-lists/page.tsx` & `/call-lists/my/page.tsx`): Call list management
- **Profile** (`/profile/page.tsx`): User profile editing

### 9. Implement UI Components
For each page, create:
- Form components with validation
- Table components with pagination
- Filter components (dropdowns, date pickers)
- Modal/dialog components
- Navigation components
- Mobile-specific components for staff

### 10. Style the Application
Create `/app/globals.css` with:
- Reset styles
- Typography system
- Color palette
- Component styles (cards, buttons, forms, tables)
- Responsive breakpoints
- Mobile staff dark theme
- Utility classes

### 11. Add Client-Side Logic
Implement React hooks for:
- Form handling (`useState` for form fields)
- Data fetching (`useEffect` for API calls)
- Loading states
- Error handling
- Search/filter logic
- Pagination
- Mobile detection (`useIsMobile` hook)

### 12. Configure Environment
Create `.env.local`:
```
DATABASE_URL=your_postgres_connection_string
```

### 13. Test Core Workflows
- Login as admin
- Create schools
- Import leads via CSV
- Create staff users
- Assign leads
- Login as staff
- Add interactions
- Generate EOD report
- Run SQL queries

### 14. Deploy to Vercel
```bash
npm run build
vercel deploy --prod
```

Set environment variable `DATABASE_URL` in Vercel project settings.

---

## Key Implementation Details

### Mobile Detection Hook
```typescript
const useIsMobile = () => {
  const [isMobile, setIsMobile] = useState(false);
  
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);
  
  return isMobile;
};
```

### Session Authentication Pattern
```typescript
// In API route
const user = await getCurrentUser();
if (!user) {
  return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
}
if (user.role !== "admin") {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
```

### CSV Parsing
```typescript
function parseCsv(text: string): string[][] {
  const lines = text.split(/\r?\n/);
  return lines.map(line => {
    const fields: string[] = [];
    let current = '';
    let inQuotes = false;
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        fields.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    fields.push(current);
    return fields;
  });
}
```

### Round-Robin Assignment
```typescript
const assignRoundRobin = (leadIds: number[], userIds: number[]) => {
  const assignments: { leadId: number, userId: number }[] = [];
  leadIds.forEach((leadId, index) => {
    const userId = userIds[index % userIds.length];
    assignments.push({ leadId, userId });
  });
  return assignments;
};
```

### EOD Report Query (PostgreSQL)
```sql
SELECT 
  l.id,
  l.name,
  l.parent_name,
  l.phone,
  s.name as school_name,
  i.call_level,
  i.connected_option,
  i.stream,
  i.interest_level,
  i.next_action,
  i.followup_date,
  i.remarks,
  u.name as telecaller_name,
  i.created_at
FROM lead_interactions i
JOIN leads l ON i.lead_id = l.id
LEFT JOIN schools s ON l.school_id = s.id
LEFT JOIN users u ON i.user_id = u.id
WHERE i.created_at >= $1 AND i.created_at < $2
  AND ($3::INTEGER IS NULL OR i.user_id = $3)
  AND ($4::INTEGER IS NULL OR l.school_id = $4)
ORDER BY i.created_at DESC
```

---

## Summary

This is a comprehensive **Lead Management & Telecalling CRM System** designed specifically for educational institutions. It features:

- **Dual interfaces**: Desktop for admins, mobile-optimized for field staff
- **Role-based access**: Admins manage, staff execute
- **Interaction tracking**: Every call/meeting recorded with structured data
- **Advanced reporting**: EOD reports, SQL console, staff summaries
- **Bulk operations**: CSV import, round-robin assignment
- **Call list management**: Organized calling sequences for staff
- **Responsive design**: Mobile-first with dark theme for staff
- **Secure authentication**: Session-based with password hashing
- **Scalable architecture**: Next.js + PostgreSQL on Vercel

The system solves the core challenge of educational admissions teams: efficiently tracking, calling, and converting student leads across multiple schools and counselors with full visibility and reporting for management.

---

**Total Lines of Code**: ~7,000+  
**API Routes**: 25+  
**Database Tables**: 8  
**Pages**: 11  
**Key Features**: 40+
