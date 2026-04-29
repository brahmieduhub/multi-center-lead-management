# Brahmi EduHUB Lead Management System - User Guide

## Table of Contents
1. [Initial Setup](#initial-setup)
2. [System Configuration](#system-configuration)
3. [User Management](#user-management)
4. [Branch Management](#branch-management)
5. [Lead Management](#lead-management)
6. [Lead Lifecycle](#lead-lifecycle)
7. [Reporting](#reporting)
8. [API Reference](#api-reference)

---

## Initial Setup

### First-Time Setup

When the system starts with an empty database, the first user created automatically becomes a **Super Admin**.

#### Option 1: Using the Setup API (Recommended)

```bash
curl -X POST http://localhost:3000/api/setup \
  -H "Content-Type: application/json" \
  -d '{
    "name": "System Administrator",
    "email": "admin@brahmi.edu",
    "password": "SecurePassword123"
  }'
```

#### Option 2: Direct Database Seeding

Access the seed endpoint:
```bash
curl -X POST http://localhost:3000/api/seed
```

This creates sample branches, schools, and a test user.

---

## System Configuration

### Environment Variables

Create a `.env.local` file:

```env
# Database Configuration
POSTGRES_URL=postgres://username:password@localhost:5432/brahmi_leads
DATABASE_URL=postgres://username:password@localhost:5432/brahmi_leads
```

### Database Migrations

Run migrations via the API:
```bash
curl -X POST http://localhost:3000/api/seed/migrate-branches
```

---

## User Management

### User Roles

| Role | Permissions |
|------|-------------|
| **super_admin** | Full access. Can create branches, manage all users, view all data across branches. Can switch to "All Branches" mode. |
| **branch_admin** | Can manage users in assigned branches. Can view/switch between assigned branches. Can create leads and manage call lists. |
| **staff** | Can view and process leads in assigned branches. Can record interactions and update lead status. |

### Creating a Super Admin

**Prerequisite**: First user created automatically becomes super_admin.

Or create via API:
```bash
curl -X POST http://localhost:3000/api/users \
  -H "Content-Type: application/json" \
  -H "Cookie: session=<your-session-cookie>" \
  -d '{
    "name": "Super Admin",
    "email": "super@brahmi.edu",
    "password": "password123",
    "role": "super_admin",
    "branchIds": [1, 2, 3]
  }'
```

### Creating a Branch Manager (branch_admin)

1. **Login as super_admin**
2. **Navigate to**: Users → Create User
3. **Fill form**:
   - Name: Branch Manager Name
   - Email: manager@branch.com
   - Role: **Branch Admin**
   - Password: Set initial password
   - Branch Access: Select multiple branches this manager can access

**API Method**:
```bash
curl -X POST http://localhost:3000/api/users \
  -H "Content-Type: application/json" \
  -H "Cookie: session=<your-session-cookie>" \
  -d '{
    "name": "Branch Manager",
    "email": "manager@brahmi.edu",
    "password": "password123",
    "role": "branch_admin",
    "branchIds": [1, 2]
  }'
```

### Assigning Branches to Users

**Via UI**: Edit user → Select branches from the multi-select checkbox list.

**Via API**:
```bash
curl -X POST http://localhost:3000/api/users/123/branches \
  -H "Content-Type: application/json" \
  -d '{
    "branchIds": [1, 2, 3]
  }'
```

---

## Branch Management

### Creating a Branch (Super Admin Only)

**Via UI**:
1. Navigate to Branches
2. Click "New Branch"
3. Fill: Name (e.g., "Hyderabad Main") and Code (e.g., "HYD-01")

**Via API**:
```bash
curl -X POST http://localhost:3000/api/branches \
  -H "Content-Type: application/json" \
  -H "Cookie: session=<your-session-cookie>" \
  -d '{
    "name": "Hyderabad Main Campus",
    "code": "HYD-01"
  }'
```

### Switching Branches

**For Super Admin**:
- Use dropdown in top bar
- Can select "All Branches" to see data across all branches

**For Branch Admin**:
- Use dropdown in top bar
- Can only switch between assigned branches
- Must select a specific branch (no "All Branches" option)

**For Staff**:
- Branch is fixed based on assignment
- Cannot switch branches

### Branch Statistics

View branch metrics at `/branches`:
- Total users per branch
- Total leads per branch
- Lead conversion rates

---

## Lead Management

### Lead Schema

A lead contains:
- **Personal Info**: Name, gender, email, phone, parent name
- **Education**: School ID/name (linked to schools database)
- **Status**: new → in progress → closed → admitted
- **Assignment**: Assigned user and date
- **Follow-up**: Follow-up date for scheduling
- **Source**: Where the lead came from (campaign, referral, etc.)

### Uploading Leads

#### Method 1: Single Lead Creation

```bash
curl -X POST http://localhost:3000/api/leads \
  -H "Content-Type: application/json" \
  -H "Cookie: session=<your-session-cookie>" \
  -d '{
    "name": "Student Name",
    "email": "student@email.com",
    "phone": "9876543210",
    "gender": "female",
    "parentName": "Parent Name",
    "schoolId": 1,
    "schoolName": "Delhi Public School",
    "status": "new",
    "sourceOfData": "Facebook Campaign",
    "branchId": 1
  }'
```

#### Method 2: Bulk Import

Bulk import via CSV processing (implement custom endpoint or use `/api/leads/bulk`):

```bash
curl -X POST http://localhost:3000/api/leads/bulk \
  -H "Content-Type: application/json" \
  -H "Cookie: session=<your-session-cookie>" \
  -d '{
    "leads": [
      {
        "name": "Student 1",
        "phone": "9876543210",
        "schoolName": "School A",
        "branchId": 1
      },
      {
        "name": "Student 2", 
        "phone": "9876543211",
        "schoolName": "School B",
        "branchId": 1
      }
    ]
  }'
```

#### Method 3: Via UI

1. Navigate to `/leads`
2. Click "Create Lead" button
3. Fill the form with student details
4. Select school from dropdown (auto-populated from schools database)
5. Assign to counselor if needed

### Lead Assignment

**Auto-assignment**:
```bash
# Get next best action for lead assignment
curl http://localhost:3000/api/next-best-action?leadId=123
```

**Manual assignment**:
```bash
curl -X PUT http://localhost:3000/api/leads/123 \
  -H "Content-Type: application/json" \
  -d '{
    "assignedUserId": 456,
    "assignedDate": "2024-01-15T10:00:00Z"
  }'
```

---

## Lead Lifecycle

### Status Flow

```
new → in progress → closed
            ↓
         admitted
```

### Stage 1: New Lead
- **Entry**: Lead just uploaded/imported
- **Actions**: 
  - Review lead details
  - Assign to counselor
  - Schedule first contact
  - Change status to "in progress"

### Stage 2: In Progress
- **Activities**:
  - Make calls (record interactions)
  - Send follow-up emails
  - Schedule walk-in appointments
  - Update interest level
  - Set next action and follow-up date

**Recording an Interaction**:
```bash
curl -X POST http://localhost:3000/api/leads/123/interactions \
  -H "Content-Type: application/json" \
  -d '{
    "type": "call",
    "notes": "Discussed course options. Parent interested in Engineering.",
    "callLevel": "parent",
    "connectedOption": "answered",
    "stream": "Engineering",
    "interestLevel": "high",
    "nextAction": "schedule_walkin",
    "followupDate": "2024-01-20",
    "remarks": "Will visit campus next week"
  }'
```

**Call Levels**:
- `student` - Spoke with student
- `parent` - Spoke with parent
- `both` - Conference call with both

**Connected Options**:
- `answered` - Call connected
- `not_answered` - No response
- `not_reachable` - Number unreachable
- `busy` - Line busy
- `call_back` - Requested callback
- `not_interested` - Declined interest

### Stage 3: Closed / Admitted

**Closing a Lead** (Not Converted):
```bash
curl -X PUT http://localhost:3000/api/leads/123 \
  -H "Content-Type: application/json" \
  -d '{
    "status": "closed",
    "comments": "Student opted for another institution"
  }'
```

**Admitting a Lead** (Converted):
```bash
curl -X PUT http://localhost:3000/api/leads/123 \
  -H "Content-Type: application/json" \
  -d '{
    "status": "admitted",
    "comments": "Completed admission process. Fee paid."
  }'
```

---

## Call Lists

### Creating a Call List

Call lists help organize daily calling activities.

**Via UI**:
1. Go to "Call Lists"
2. Click "Create Call List"
3. Select leads (filtered by branch, status, priority)
4. Name the list (e.g., "Monday Morning Calls")

**Via API**:
```bash
curl -X POST http://localhost:3000/api/call-lists \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Priority Follow-ups",
    "leadIds": [101, 102, 103, 104, 105]
  }'
```

### Processing Call Lists

1. Open call list
2. Click on a lead to view details
3. Make the call
4. Record interaction
5. Mark as done
6. Move to next lead

**Auto-sequenced calling** ensures systematic follow-through.

---

## Reporting

### Dashboard Views

Access `/reports` for analytics:

**Lead Funnel**:
- New leads this week/month
- Conversion rate (new → admitted)
- Drop-off at each stage

**Counselor Performance**:
- Calls made per counselor
- Leads assigned vs converted
- Average time to conversion

**Branch Comparison**:
- Lead volume by branch
- Conversion rates by branch
- Source effectiveness

### Pivot Reports

Access `/reports/framework` for custom pivot tables:
- Drag-drop dimensions
- Filter by date range, branch, source
- Export to CSV/Excel

### Sample Report Queries

**Lead Status Summary**:
```bash
curl http://localhost:3000/api/reports/summary?branchId=1
```

**Counselor Activity**:
```bash
curl http://localhost:3000/api/reports/counselor-activity?from=2024-01-01&to=2024-01-31
```

**Source Analysis**:
```bash
curl http://localhost:3000/api/reports/by-source
```

---

## API Reference

### Authentication

All API calls require a session cookie obtained after login.

**Login**:
```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@brahmi.edu",
    "password": "password123"
  }'
```

The response sets a session cookie automatically.

**Get Current User**:
```bash
curl http://localhost:3000/api/auth/me \
  -H "Cookie: session=<session-cookie>"
```

### Core Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/auth/login` | POST | User login |
| `/api/auth/logout` | POST | User logout |
| `/api/auth/me` | GET | Current user info |
| `/api/users` | GET | List users |
| `/api/users` | POST | Create user |
| `/api/users/:id` | GET | Get user |
| `/api/users/:id` | PUT | Update user |
| `/api/users/:id` | DELETE | Delete user |
| `/api/users/:id/branches` | GET | Get user's branches |
| `/api/users/:id/branches` | POST | Set user's branches |
| `/api/branches` | GET | List branches |
| `/api/branches` | POST | Create branch |
| `/api/branches/:id` | GET | Get branch |
| `/api/branches/switch` | POST | Switch current branch |
| `/api/leads` | GET | List leads |
| `/api/leads` | POST | Create lead |
| `/api/leads/:id` | GET | Get lead |
| `/api/leads/:id` | PUT | Update lead |
| `/api/leads/:id` | DELETE | Delete lead |
| `/api/leads/:id/interactions` | GET | List interactions |
| `/api/leads/:id/interactions` | POST | Add interaction |
| `/api/call-lists` | GET | List call lists |
| `/api/call-lists` | POST | Create call list |
| `/api/call-lists/:id` | GET | Get call list |
| `/api/call-lists/:id/items` | GET | Get call list items |
| `/api/schools` | GET | List schools |

### Query Parameters

**Leads List** (`/api/leads`):
- `status` - Filter by status (new, in_progress, closed, admitted)
- `branchId` - Filter by branch
- `assignedUserId` - Filter by assigned counselor
- `name` - Search by name
- `sort` - Sort order (priority, date, name)

**Users List** (`/api/users`):
- `role` - Filter by role
- `name` - Search by name

---

## Testing Checklist

### Initial Setup Test
- [ ] Create first super_admin via setup API
- [ ] Verify login works
- [ ] Check branch list is empty initially

### Branch Management Test
- [ ] Create 3 branches as super_admin
- [ ] Verify branches appear in dropdown
- [ ] Switch between branches
- [ ] Verify data filters by branch

### User Management Test
- [ ] Create branch_admin user with access to 2 branches
- [ ] Login as branch_admin
- [ ] Verify branch dropdown shows assigned branches
- [ ] Verify can switch between assigned branches
- [ ] Create staff user assigned to 1 branch
- [ ] Verify staff sees fixed branch (no dropdown)

### Lead Management Test
- [ ] Upload 10 leads via API
- [ ] Verify leads appear in list
- [ ] Assign leads to counselors
- [ ] Record 3 interactions per lead
- [ ] Move leads through status lifecycle
- [ ] Close some leads, admit others

### Reporting Test
- [ ] Check dashboard shows correct counts
- [ ] Verify branch-wise filtering
- [ ] Export reports to CSV

---

## Troubleshooting

### "No branch assigned" Message
- For branch_admin: Ensure branches are assigned via user edit page
- For staff: Must have exactly one branch assigned

### Cannot Create User
- Verify you're logged in as admin (super_admin or branch_admin)
- Check that branch_admin has branches selected before creating users
- First user in system must be created via `/api/setup` or seed endpoint

### Lead Not Visible
- Check current branch selection
- Verify lead belongs to selected branch
- super_admin in "All Branches" mode sees all leads

### Database Connection Issues
- Verify POSTGRES_URL in `.env.local`
- Check database is running
- Run `/api/debug/db-env` to test connection

---

## Support

For technical issues or feature requests, contact the development team or check the project repository.

---

*Document Version: 1.0*
*Last Updated: April 2026*
