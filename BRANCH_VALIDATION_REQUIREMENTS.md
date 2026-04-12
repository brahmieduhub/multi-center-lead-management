# Branch Validation Requirements

## Overview
All data creation operations must validate that a branch is selected before proceeding. This ensures data is never created without proper branch assignment.

---

## Critical Validation Points

### 1. CSV Import (Leads)
**Location**: `/app/leads/page.tsx` and `/app/api/leads/import/route.ts`

**Validation Required:**
- ✅ Check if user has `currentBranch` selected
- ✅ Show error if no branch selected
- ✅ Display current branch in import UI
- ✅ All imported leads assigned to current branch

**Frontend Validation (leads/page.tsx):**
```typescript
const handleImport = async (event: React.FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  
  // VALIDATE BRANCH FIRST
  if (!currentUser?.currentBranch) {
    setImportError("Please select a branch before importing leads");
    return;
  }
  
  const file = fileInputRef.current?.files?.[0];
  if (!file) {
    setImportError("Please select a CSV file");
    return;
  }
  
  // ... rest of import logic
};
```

**Backend Validation (api/leads/import/route.ts):**
```typescript
export const POST = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  
  // VALIDATE BRANCH
  const branchId = user.currentBranch?.id;
  if (!branchId) {
    return NextResponse.json(
      { error: "No branch selected. Please select a branch before importing." }, 
      { status: 400 }
    );
  }
  
  // ... process import and assign all leads to branchId
};
```

---

### 2. Manual Lead Creation
**Location**: `/app/leads/page.tsx` and `/app/api/leads/route.ts`

**Validation Required:**
```typescript
// Frontend
const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  
  // VALIDATE BRANCH
  if (!currentUser?.currentBranch) {
    setError("Please select a branch before creating a lead");
    return;
  }
  
  // ... create lead
};

// Backend (POST /api/leads)
const branchId = user.currentBranch?.id;
if (!branchId) {
  return NextResponse.json(
    { error: "No branch selected" }, 
    { status: 400 }
  );
}

const lead = await createLead({
  ...value,
  branchId, // Always include branch
  assignedUserId: user.role === "admin" ? value.assignedUserId ?? null : user.id
});
```

---

### 3. School Creation
**Location**: `/app/leads/page.tsx` and `/app/api/schools/route.ts`

**Validation Required:**
```typescript
// Frontend
const handleCreateSchool = async () => {
  if (!currentUser?.currentBranch) {
    setError("Please select a branch before creating a school");
    return;
  }
  
  // ... create school
};

// Backend (POST /api/schools)
const branchId = user.currentBranch?.id;
if (!branchId) {
  return NextResponse.json(
    { error: "No branch selected" }, 
    { status: 400 }
  );
}
```

---

### 4. User Creation
**Location**: `/app/users/page.tsx` and `/app/api/users/route.ts`

**Validation Required:**
```typescript
// Frontend
const handleCreateUser = async () => {
  if (!currentUser?.currentBranch && currentUser?.role !== 'super_admin') {
    setError("Please select a branch before creating a user");
    return;
  }
  
  // ... create user
};

// Backend (POST /api/users)
// For branch_admin: new user gets same branch access
// For super_admin: can specify which branches to grant access
const branchId = user.currentBranch?.id;

// Branch admins can only create users for their current branch
if (user.role === 'branch_admin' && !branchId) {
  return NextResponse.json(
    { error: "No branch selected" }, 
    { status: 400 }
  );
}
```

---

### 5. Call List Creation
**Location**: `/app/call-lists/page.tsx` and `/app/api/call-lists/route.ts`

**Validation Required:**
```typescript
// Backend (POST /api/call-lists)
const branchId = user.currentBranch?.id;
if (!branchId) {
  return NextResponse.json(
    { error: "No branch selected" }, 
    { status: 400 }
  );
}
```

---

### 6. Lead Assignment
**Location**: `/app/assignments/page.tsx` and `/app/api/leads/assignments/route.ts`

**Validation Required:**
```typescript
// Frontend
const handleAssign = async () => {
  if (!currentUser?.currentBranch) {
    setError("Please select a branch before assigning leads");
    return;
  }
  
  // ... bulk assignment
};

// Backend
const branchId = user.currentBranch?.id;
if (!branchId) {
  return NextResponse.json(
    { error: "No branch selected" }, 
    { status: 400 }
  );
}
```

---

## UI Indicators

### Show Branch Status in Forms

Add visual indicators to all data creation forms:

```typescript
{/* Branch Indicator - Show in all creation forms */}
{currentUser?.currentBranch ? (
  <div 
    style={{ 
      padding: '8px 12px', 
      background: '#f0f9ff', 
      borderRadius: 8,
      marginBottom: 16,
      display: 'flex',
      alignItems: 'center',
      gap: 8
    }}
  >
    <span style={{ fontWeight: 600 }}>Current Branch:</span>
    <span className="pill" style={{ background: '#3b82f6', color: '#fff' }}>
      {currentUser.currentBranch.name}
    </span>
  </div>
) : (
  <div 
    style={{ 
      padding: '12px', 
      background: '#fef2f2', 
      borderRadius: 8,
      marginBottom: 16,
      color: '#991b1b'
    }}
  >
    ⚠️ Please select a branch from the dropdown above before creating data.
  </div>
)}
```

---

## Complete Validation Checklist

### Pages with Data Creation (Need Validation):
- [ ] `/app/leads/page.tsx` - Create lead form
- [ ] `/app/leads/page.tsx` - CSV import
- [ ] `/app/leads/page.tsx` - Create school
- [ ] `/app/users/page.tsx` - Create user
- [ ] `/app/assignments/page.tsx` - Bulk assignment
- [ ] `/app/call-lists/page.tsx` - Create call list

### API Routes (Need Validation):
- [ ] `/app/api/leads/route.ts` - POST (create lead)
- [ ] `/app/api/leads/import/route.ts` - POST (import CSV)
- [ ] `/app/api/schools/route.ts` - POST (create school)
- [ ] `/app/api/users/route.ts` - POST (create user)
- [ ] `/app/api/leads/assignments/route.ts` - POST (assign leads)
- [ ] `/app/api/call-lists/route.ts` - POST (create call list)

---

## Special Cases

### Super Admin in "All Branches" Mode
When super_admin has no branch selected (viewing "All Branches"):
- ❌ Cannot create new data
- ❌ Cannot import CSV
- ❌ Cannot assign leads
- ✅ Must select a specific branch first
- ✅ Can view reports across all branches

**Validation:**
```typescript
if (user.role === 'super_admin' && !user.currentBranch) {
  return NextResponse.json(
    { 
      error: "Please select a specific branch before creating data. Cannot create in 'All Branches' mode." 
    }, 
    { status: 400 }
  );
}
```

---

## Error Messages

### User-Friendly Error Messages:

```typescript
const BRANCH_ERRORS = {
  NO_BRANCH_SELECTED: "Please select a branch from the dropdown before proceeding",
  NO_BRANCH_FOR_IMPORT: "Cannot import leads without selecting a branch. All imported leads will be assigned to the selected branch.",
  ALL_BRANCHES_MODE: "Cannot create data in 'All Branches' mode. Please select a specific branch first.",
  NO_ACCESS: "You do not have access to this branch"
};
```

---

## Implementation Priority

When implementing code changes (BRANCH_SESSION_IMPLEMENTATION.md), add these validations in:

### Phase 7: Update API Routes
- Add `currentBranch` validation to all POST routes
- Return clear error messages
- Log branch assignment for audit

### Phase 9: Update Page Headers
- Add branch indicator to creation forms
- Disable create buttons when no branch selected
- Show warning messages

### Example Implementation:

```typescript
// In create lead form
<form onSubmit={handleSubmit}>
  {!currentUser?.currentBranch && (
    <div className="alert error">
      ⚠️ Select a branch before creating leads
    </div>
  )}
  
  {currentUser?.currentBranch && (
    <div className="alert info">
      New lead will be created in: <strong>{currentUser.currentBranch.name}</strong>
    </div>
  )}
  
  {/* ... rest of form */}
  
  <button 
    type="submit" 
    disabled={!currentUser?.currentBranch}
  >
    Create Lead
  </button>
</form>
```

---

## Testing Checklist

### Test Branch Selection Required:
- [ ] Try to import CSV without branch → Should show error
- [ ] Try to create lead without branch → Should show error
- [ ] Try to create school without branch → Should show error
- [ ] Select branch, then import → Should succeed
- [ ] Super admin in "All Branches" mode → Cannot create data
- [ ] Super admin selects specific branch → Can create data

---

## Summary

**Key Rule**: 
> No data creation without an active branch selection (except super_admin viewing reports in "All Branches" mode)

This ensures:
✅ Data integrity - Every record has a valid branch
✅ User awareness - Users know which branch they're working in
✅ Audit trail - Clear branch assignment
✅ No orphaned data - All data belongs to a branch

This validation will be implemented in Phase 7 and 9 of the code implementation.
