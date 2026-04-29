# Lead Processing Agent – User Guide

This guide walks you through the core workflows of the **Lead Processing Agent** web application:

1. **Admin / Super‑admin login**
2. **Uploading (importing) leads**
3. **Assigning leads to a branch or staff member**
4. **Staff login**
5. **Processing leads (view, update, close)**

---

## 📋 Prerequisites
- The application must be running (e.g., `npm run dev` or deployed URL).  
- You have a valid user account with the appropriate role (see *Roles* below).
- For lead import you need a CSV file that matches the expected columns (`name, phone, assignedUserId?`).

---

## 🛂 Roles & Permissions
| Role | Capabilities |
|------|--------------|
| **super_admin** | Full access – can create branches, import leads, assign any lead, view all leads, and manage users. |
| **branch_admin** | Can import leads for their branch, assign leads within the branch, view and edit leads belonging to the branch. |
| **staff** | Can view leads assigned to them, update status, add notes, and close leads. |

---

## 1️⃣ Admin / Super‑admin Login
1. Open the application in a browser (e.g., `http://localhost:3000`).
2. Click **Login** in the top‑right navigation.
3. Enter your **email** and **password**.
4. Press **Sign In**.
5. On successful login you will be redirected to the **Dashboard** where you can see a summary of branches, lead counts, and recent activity.

> **Tip:** The UI shows your role in the header (e.g., `Logged in as: super_admin`).

---

## 2️⃣ Upload / Import Leads
1. From the dashboard, navigate to **Leads → Import** (or use the side‑menu **Import Leads**).
2. Click **Choose File** and select a CSV file. The CSV should have the following columns:
   ```csv
   name,phone,assignedUserId (optional)
   ```
3. Optionally select a **branch** from the dropdown – this is required for branch admins.
4. Press **Import**.
5. A toast notification will confirm the number of leads created and list any rows that failed validation.

> **What happens behind the scenes:** The front‑end calls `POST /api/leads/import` which validates each row, creates the lead via `db.createLead`, and returns `{ created, errors }`.

---

## 3️⃣ Assign / Re‑assign Leads
### As a Super‑admin or Branch Admin
1. Go to **Leads → All Leads**.
2. Locate the lead you want to assign (search by name or ID).
3. Click the **Edit** (pencil) icon on the row.
4. In the edit modal, change the **Assigned User** dropdown to the desired staff member.
5. Click **Save**.
6. The lead now appears in the selected staff member’s queue.

### Bulk Assignment (optional)
- Use the **Select** checkboxes on the leads table, then click **Assign Selected** and pick a user.

---

## 4️⃣ Staff Login
1. Log out of the admin account (top‑right **Logout**).
2. Log in with a **staff** email/password.
3. After login you are taken to the **My Leads** view, which only lists leads where `assignedUserId` matches your user ID.

---

## 5️⃣ Staff Lead Processing Workflow
### View Lead Details
1. In **My Leads**, click a lead row or the **View** icon.
2. The lead detail page shows contact info, notes, and current status.

### Update Lead Status / Add Notes
1. Click **Edit** on the detail page.
2. Change the **Status** dropdown (e.g., `New → Contacted → Qualified → Closed`).
3. Add any notes in the **Comments** textarea.
4. Press **Save**.
5. A success toast confirms the update.

### Close a Lead
- Set the status to **Closed** and optionally provide a **Resolution** note.
- Closed leads are no longer shown in the default **Open Leads** filter but can be accessed via the **Closed** filter.

---

## 🔧 Common Issues & Tips
- **Missing branch selection** – Branch admins must select a branch before importing; otherwise the request returns `400` with *"Please select a branch before importing leads"*.
- **Permission errors** – If you see a `403 Forbidden` response, you are likely trying to access a lead outside of your assigned branch or role.
- **CSV format errors** – Ensure the header row matches exactly (`name,phone,assignedUserId`). Extra spaces cause validation failures.

---

## 📞 Need Help?
- Open a GitHub issue in the repository.
- Contact the development team via Slack channel `#lead-processing-agent`.

---

*This document is version‑controlled alongside the codebase. Keep it up‑to‑date as new features are added.*
