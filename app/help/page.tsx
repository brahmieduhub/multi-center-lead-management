"use client";

export default function HelpPage() {
  return (
    <div className="mx-auto p-4 max-w-4xl">
      <h1 className="text-2xl font-bold mb-4">Lead Processing Agent – User Guide</h1>
      
      <p className="mb-4">
        This guide walks you through the core workflows of the <strong>Lead Processing Agent</strong> web application:
      </p>
      <ol className="list-decimal ml-6 mb-6 space-y-1">
        <li><strong>Admin / Super‑admin login</strong></li>
        <li><strong>Uploading (importing) leads</strong></li>
        <li><strong>Assigning leads to a branch or staff member</strong></li>
        <li><strong>Staff login</strong></li>
        <li><strong>Processing leads (view, update, close)</strong></li>
      </ol>

      <h2 className="text-xl font-semibold mt-6 mb-3">Prerequisites</h2>
      <ul className="list-disc ml-6 mb-4 space-y-1">
        <li>The application must be running (e.g., <code>npm run dev</code> or deployed URL).</li>
        <li>You have a valid user account with the appropriate role (see <em>Roles</em> below).</li>
        <li>For lead import you need a CSV file that matches the expected columns (<code>name, phone, assignedUserId?</code>).</li>
      </ul>

      <h2 className="text-xl font-semibold mt-6 mb-3">Roles & Permissions</h2>
      <table className="w-full border-collapse border border-gray-300 mb-6">
        <thead>
          <tr className="bg-gray-100">
            <th className="border border-gray-300 px-3 py-2 text-left">Role</th>
            <th className="border border-gray-300 px-3 py-2 text-left">Capabilities</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border border-gray-300 px-3 py-2 font-semibold">super_admin</td>
            <td className="border border-gray-300 px-3 py-2">Full access – can create branches, import leads, assign any lead, view all leads, and manage users.</td>
          </tr>
          <tr>
            <td className="border border-gray-300 px-3 py-2 font-semibold">branch_admin</td>
            <td className="border border-gray-300 px-3 py-2">Can import leads for their branch, assign leads within the branch, view and edit leads belonging to the branch.</td>
          </tr>
          <tr>
            <td className="border border-gray-300 px-3 py-2 font-semibold">staff</td>
            <td className="border border-gray-300 px-3 py-2">Can view leads assigned to them, update status, add notes, and close leads.</td>
          </tr>
        </tbody>
      </table>

      <h2 className="text-xl font-semibold mt-6 mb-3">1. Admin / Super‑admin Login</h2>
      <ol className="list-decimal ml-6 mb-4 space-y-1">
        <li>Open the application in a browser (e.g., <code>http://localhost:3000</code>).</li>
        <li>Click <strong>Login</strong> in the top‑right navigation.</li>
        <li>Enter your <strong>email</strong> and <strong>password</strong>.</li>
        <li>Press <strong>Sign In</strong>.</li>
        <li>On successful login you will be redirected to the <strong>Dashboard</strong> where you can see a summary of branches, lead counts, and recent activity.</li>
      </ol>

      <h2 className="text-xl font-semibold mt-6 mb-3">2. Upload / Import Leads</h2>
      <ol className="list-decimal ml-6 mb-4 space-y-1">
        <li>From the dashboard, navigate to <strong>Leads → Import</strong> (or use the side‑menu <strong>Import Leads</strong>).</li>
        <li>Click <strong>Choose File</strong> and select a CSV file. The CSV should have the following columns:
          <pre className="bg-gray-100 p-2 my-2 rounded text-sm">name,phone,assignedUserId (optional)</pre>
        </li>
        <li>Optionally select a <strong>branch</strong> from the dropdown – this is required for branch admins.</li>
        <li>Press <strong>Import</strong>.</li>
        <li>A toast notification will confirm the number of leads created and list any rows that failed validation.</li>
      </ol>

      <h2 className="text-xl font-semibold mt-6 mb-3">3. Assign / Re‑assign Leads</h2>
      <p className="font-semibold mb-2">As a Super‑admin or Branch Admin</p>
      <ol className="list-decimal ml-6 mb-4 space-y-1">
        <li>Go to <strong>Leads → All Leads</strong>.</li>
        <li>Locate the lead you want to assign (search by name or ID).</li>
        <li>Click the <strong>Edit</strong> (pencil) icon on the row.</li>
        <li>In the edit modal, change the <strong>Assigned User</strong> dropdown to the desired staff member.</li>
        <li>Click <strong>Save</strong>.</li>
        <li>The lead now appears in the selected staff member's queue.</li>
      </ol>

      <h2 className="text-xl font-semibold mt-6 mb-3">4. Staff Login</h2>
      <ol className="list-decimal ml-6 mb-4 space-y-1">
        <li>Log out of the admin account (top‑right <strong>Logout</strong>).</li>
        <li>Log in with a <strong>staff</strong> email/password.</li>
        <li>After login you are taken to the <strong>My Leads</strong> view, which only lists leads where <code>assignedUserId</code> matches your user ID.</li>
      </ol>

      <h2 className="text-xl font-semibold mt-6 mb-3">5. Staff Lead Processing Workflow</h2>
      <p className="font-semibold mb-2">View Lead Details</p>
      <ol className="list-decimal ml-6 mb-4 space-y-1">
        <li>In <strong>My Leads</strong>, click a lead row or the <strong>View</strong> icon.</li>
        <li>The lead detail page shows contact info, notes, and current status.</li>
      </ol>
      <p className="font-semibold mb-2">Update Lead Status / Add Notes</p>
      <ol className="list-decimal ml-6 mb-4 space-y-1">
        <li>Click <strong>Edit</strong> on the detail page.</li>
        <li>Change the <strong>Status</strong> dropdown (e.g., <code>New → Contacted → Qualified → Closed</code>).</li>
        <li>Add any notes in the <strong>Comments</strong> textarea.</li>
        <li>Press <strong>Save</strong>.</li>
      </ol>

      <h2 className="text-xl font-semibold mt-6 mb-3">Common Issues & Tips</h2>
      <ul className="list-disc ml-6 mb-4 space-y-1">
        <li><strong>Missing branch selection</strong> – Branch admins must select a branch before importing.</li>
        <li><strong>Permission errors</strong> – If you see a <code>403 Forbidden</code> response, you are likely trying to access a lead outside of your assigned branch or role.</li>
        <li><strong>CSV format errors</strong> – Ensure the header row matches exactly (<code>name,phone,assignedUserId</code>).</li>
      </ul>

      <h2 className="text-xl font-semibold mt-6 mb-3">Need Help?</h2>
      <ul className="list-disc ml-6 mb-4 space-y-1">
        <li>Open a GitHub issue in the repository.</li>
        <li>Contact the development team via Slack channel <code>#lead-processing-agent</code>.</li>
      </ul>
    </div>
  );
}
