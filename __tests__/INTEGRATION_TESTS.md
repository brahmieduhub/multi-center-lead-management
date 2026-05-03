# Integration Tests

These tests run against your **deployed API** and real database. They make actual HTTP requests.

## Quick Start

```bash
# Run against default deployed environment
npm test -- integration.test.ts

# Run against specific environment
TEST_API_BASE=https://your-app.vercel.app npm test -- integration.test.ts

# Run with specific test credentials
TEST_SUPER_ADMIN_EMAIL=admin@test.com \
TEST_SUPER_ADMIN_PASSWORD=secret \
TEST_BRANCH_ADMIN_EMAIL=branch@test.com \
TEST_BRANCH_ADMIN_PASSWORD=secret \
TEST_STAFF_EMAIL=staff@test.com \
TEST_STAFF_PASSWORD=secret \
npm test -- integration.test.ts
```

## JSON Test Cases

### Option 1: Environment Variable (Inline JSON)
```bash
TEST_CASES_JSON='[
  {"description":"Custom test","endpoint":"/api/leads","method":"GET","user":"branchAdmin","expectedStatus":200}
]' npm test -- integration.test.ts
```

### Option 2: External JSON File
```bash
TEST_CASES_FILE=./my-test-cases.json npm test -- integration.test.ts
```

See `test-cases.example.json` for the format.

## Test Structure

### Predefined Test Cases
Edit `BRANCH_FILTER_TEST_CASES` array in `integration.test.ts`:

```typescript
{
  name: "Branch admin with current branch sees only that branch's data",
  user: 'branchAdmin',           // Which user to test as
  currentBranchId: 1,            // Which branch to switch to
  expectedBranchIds: [1],        // What branchIds should be in response
  apis: ['leads', 'schools'],    // Which APIs to test
}
```

### Data-Driven Tests
JSON format for flexible test definitions:

```typescript
{
  description: "What this test checks",
  endpoint: "/api/leads",        // API path
  method: "GET",                 // HTTP method
  user: "branchAdmin",           // Which user runs the test
  payload: { ... },              // Request body (for POST/PUT)
  expectedStatus: 200,           // Expected HTTP status
  expectedResponse: { ... },     // Expected response body (partial match)
  responseValidator: (res) => ... // Custom validation function
}
```

## How It Works

1. **Login**: Tests login as `superAdmin`, `branchAdmin`, and `staff`
2. **Session Management**: Cookies are stored per-user in a cookie jar
3. **Branch Switching**: Tests can switch to specific branches before testing
4. **API Calls**: Real HTTP requests to your deployed API
5. **Validation**: Checks that responses only contain data from expected branches

## Example: Testing Branch Filtering

```typescript
// This test verifies that when a branch admin selects branch 1,
// all APIs only return data from branch 1
{
  name: "Branch admin with current branch sees only that branch's data",
  user: 'branchAdmin',
  currentBranchId: 1,
  expectedBranchIds: [1],
  apis: ['leads', 'schools', 'assignments'],
}
```

The test will:
1. Login as branch admin
2. Switch to branch 1
3. Call `/api/leads`, `/api/schools`, `/api/leads/assignments`
4. Verify all returned data has `branchId: 1`

## Security Notes

- Use **test-only credentials** - these tests may create/modify data
- Run against **staging environments** when possible
- Never commit real passwords - use environment variables
