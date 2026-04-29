"use client";

import Link from "next/link";
import { ArrowLeft, BookOpen, Users, Building2, GitMerge, BarChart2, Code, Database, CheckCircle } from "lucide-react";

export default function UserGuidePage() {
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2 text-gray-600 hover:text-gray-900">
            <ArrowLeft size={20} />
            <span>Back to Home</span>
          </Link>
          <div className="flex-1" />
          <div className="flex items-center gap-2 text-blue-600">
            <BookOpen size={24} />
            <h1 className="text-xl font-bold">User Guide</h1>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-5xl mx-auto px-4 py-8">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          
          {/* Hero Section */}
          <div className="bg-gradient-to-r from-blue-600 to-blue-700 text-white p-8">
            <h2 className="text-3xl font-bold mb-2">Brahmi EduHUB Lead Management System</h2>
            <p className="text-blue-100">Complete guide for setup, configuration, and daily operations</p>
          </div>

          {/* Table of Contents */}
          <div className="p-6 border-b border-gray-200 bg-gray-50">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <BookOpen size={20} />
              Table of Contents
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <a href="#setup" className="flex items-center gap-2 p-3 bg-white rounded-lg border border-gray-200 hover:border-blue-300 hover:shadow-sm transition-all">
                <CheckCircle size={16} className="text-green-500" />
                <span className="text-sm font-medium">Initial Setup</span>
              </a>
              <a href="#users" className="flex items-center gap-2 p-3 bg-white rounded-lg border border-gray-200 hover:border-blue-300 hover:shadow-sm transition-all">
                <Users size={16} className="text-blue-500" />
                <span className="text-sm font-medium">User Management</span>
              </a>
              <a href="#branches" className="flex items-center gap-2 p-3 bg-white rounded-lg border border-gray-200 hover:border-blue-300 hover:shadow-sm transition-all">
                <Building2 size={16} className="text-purple-500" />
                <span className="text-sm font-medium">Branch Management</span>
              </a>
              <a href="#leads" className="flex items-center gap-2 p-3 bg-white rounded-lg border border-gray-200 hover:border-blue-300 hover:shadow-sm transition-all">
                <GitMerge size={16} className="text-orange-500" />
                <span className="text-sm font-medium">Lead Management</span>
              </a>
              <a href="#lifecycle" className="flex items-center gap-2 p-3 bg-white rounded-lg border border-gray-200 hover:border-blue-300 hover:shadow-sm transition-all">
                <BarChart2 size={16} className="text-teal-500" />
                <span className="text-sm font-medium">Lead Lifecycle</span>
              </a>
              <a href="#reports" className="flex items-center gap-2 p-3 bg-white rounded-lg border border-gray-200 hover:border-blue-300 hover:shadow-sm transition-all">
                <BarChart2 size={16} className="text-pink-500" />
                <span className="text-sm font-medium">Reporting</span>
              </a>
              <a href="#api" className="flex items-center gap-2 p-3 bg-white rounded-lg border border-gray-200 hover:border-blue-300 hover:shadow-sm transition-all">
                <Code size={16} className="text-gray-600" />
                <span className="text-sm font-medium">API Reference</span>
              </a>
              <a href="#testing" className="flex items-center gap-2 p-3 bg-white rounded-lg border border-gray-200 hover:border-blue-300 hover:shadow-sm transition-all">
                <CheckCircle size={16} className="text-indigo-500" />
                <span className="text-sm font-medium">Testing</span>
              </a>
            </div>
          </div>

          {/* Content Sections */}
          <div className="p-8 space-y-12">

            {/* Initial Setup */}
            <section id="setup">
              <h3 className="text-2xl font-bold text-gray-900 mb-4 flex items-center gap-3">
                <span className="w-10 h-10 rounded-lg bg-green-100 text-green-600 flex items-center justify-center">
                  <CheckCircle size={20} />
                </span>
                Initial Setup
              </h3>
              <div className="pl-13 ml-5 border-l-2 border-gray-200 space-y-4">
                <div className="bg-gray-50 rounded-lg p-4">
                  <h4 className="font-semibold text-gray-800 mb-2">First-Time Setup</h4>
                  <p className="text-gray-600 mb-3">When the system starts with an empty database, the first user created automatically becomes a <strong>Super Admin</strong>.</p>
                  
                  <div className="bg-gray-900 text-gray-100 rounded-lg p-4 font-mono text-sm overflow-x-auto">
                    <p className="text-green-400"># Option 1: Using the Setup API (Recommended)</p>
                    <p className="mt-2">curl -X POST http://localhost:3000/api/setup \</p>
                    <p>  -H "Content-Type: application/json" \</p>
                    <p>  -d {'{'}"name": "System Administrator", "email": "admin@brahmi.edu", "password": "SecurePassword123"{'}'}</p>
                    
                    <p className="text-green-400 mt-4"># Option 2: Direct Database Seeding</p>
                    <p className="mt-2">curl -X POST http://localhost:3000/api/seed</p>
                  </div>
                </div>

                <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
                  <h4 className="font-semibold text-blue-800 mb-2">Environment Variables</h4>
                  <p className="text-blue-700 mb-2">Create a <code>.env.local</code> file:</p>
                  <div className="bg-gray-900 text-gray-100 rounded-lg p-3 font-mono text-sm">
                    <p className="text-gray-500"># Database Configuration</p>
                    <p>POSTGRES_URL=postgres://username:password@localhost:5432/brahmi_leads</p>
                    <p>DATABASE_URL=postgres://username:password@localhost:5432/brahmi_leads</p>
                  </div>
                </div>
              </div>
            </section>

            {/* User Management */}
            <section id="users">
              <h3 className="text-2xl font-bold text-gray-900 mb-4 flex items-center gap-3">
                <span className="w-10 h-10 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
                  <Users size={20} />
                </span>
                User Management
              </h3>
              <div className="pl-13 ml-5 border-l-2 border-gray-200 space-y-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border border-gray-200 rounded-lg">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left font-semibold text-gray-700">Role</th>
                        <th className="px-4 py-3 text-left font-semibold text-gray-700">Permissions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      <tr>
                        <td className="px-4 py-3 font-medium text-gray-900">super_admin</td>
                        <td className="px-4 py-3 text-gray-600">Full access. Can create branches, manage all users, view all data across branches. Can switch to "All Branches" mode.</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium text-gray-900">branch_admin</td>
                        <td className="px-4 py-3 text-gray-600">Can manage users in assigned branches. Can view/switch between assigned branches. Can create leads and manage call lists.</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium text-gray-900">staff</td>
                        <td className="px-4 py-3 text-gray-600">Can view and process leads in assigned branches. Can record interactions and update lead status.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="bg-gray-50 rounded-lg p-4">
                  <h4 className="font-semibold text-gray-800 mb-2">Creating a Branch Manager</h4>
                  <ol className="list-decimal list-inside space-y-2 text-gray-600 mb-3">
                    <li>Login as super_admin</li>
                    <li>Navigate to: Users → Create User</li>
                    <li>Fill form: Name, Email, Role: <strong>Branch Admin</strong>, Password</li>
                    <li>Branch Access: Select multiple branches this manager can access</li>
                  </ol>
                  <div className="bg-gray-900 text-gray-100 rounded-lg p-3 font-mono text-sm overflow-x-auto">
                    <p>curl -X POST http://localhost:3000/api/users \</p>
                    <p>  -H "Content-Type: application/json" \</p>
                    <p>  -d {'{'}"name": "Branch Manager", "email": "manager@brahmi.edu", "password": "password123", "role": "branch_admin", "branchIds": [1, 2]{'}'}</p>
                  </div>
                </div>
              </div>
            </section>

            {/* Branch Management */}
            <section id="branches">
              <h3 className="text-2xl font-bold text-gray-900 mb-4 flex items-center gap-3">
                <span className="w-10 h-10 rounded-lg bg-purple-100 text-purple-600 flex items-center justify-center">
                  <Building2 size={20} />
                </span>
                Branch Management
              </h3>
              <div className="pl-13 ml-5 border-l-2 border-gray-200 space-y-4">
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="bg-gray-50 rounded-lg p-4">
                    <h4 className="font-semibold text-gray-800 mb-2">Creating a Branch</h4>
                    <p className="text-gray-600 text-sm mb-2">Super Admin Only</p>
                    <ol className="list-decimal list-inside space-y-1 text-gray-600 text-sm">
                      <li>Navigate to Branches</li>
                      <li>Click "New Branch"</li>
                      <li>Fill: Name and Code (e.g., "HYD-01")</li>
                    </ol>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <h4 className="font-semibold text-gray-800 mb-2">Switching Branches</h4>
                    <ul className="space-y-1 text-gray-600 text-sm">
                      <li><strong>Super Admin:</strong> Can select "All Branches" or any specific branch</li>
                      <li><strong>Branch Admin:</strong> Can switch between assigned branches only</li>
                      <li><strong>Staff:</strong> Fixed to assigned branch</li>
                    </ul>
                  </div>
                </div>
              </div>
            </section>

            {/* Lead Management */}
            <section id="leads">
              <h3 className="text-2xl font-bold text-gray-900 mb-4 flex items-center gap-3">
                <span className="w-10 h-10 rounded-lg bg-orange-100 text-orange-600 flex items-center justify-center">
                  <GitMerge size={20} />
                </span>
                Lead Management
              </h3>
              <div className="pl-13 ml-5 border-l-2 border-gray-200 space-y-4">
                <div className="bg-gray-50 rounded-lg p-4">
                  <h4 className="font-semibold text-gray-800 mb-2">Lead Schema</h4>
                  <p className="text-gray-600 text-sm">A lead contains: Personal Info (name, gender, email, phone, parent name), Education (school), Status (new → in progress → closed → admitted), Assignment, Follow-up date, and Source.</p>
                </div>

                <div className="bg-gray-50 rounded-lg p-4">
                  <h4 className="font-semibold text-gray-800 mb-2">Uploading Leads</h4>
                  <div className="bg-gray-900 text-gray-100 rounded-lg p-3 font-mono text-sm overflow-x-auto mb-3">
                    <p>curl -X POST http://localhost:3000/api/leads \</p>
                    <p>  -H "Content-Type: application/json" \</p>
                    <p>  -H "Cookie: session=&lt;your-session-cookie&gt;" \</p>
                    <p>  -d {'{'}"name": "Student Name", "email": "student@email.com", "phone": "9876543210", "schoolId": 1, "status": "new", "branchId": 1{'}'}</p>
                  </div>
                </div>

                <div className="bg-gray-50 rounded-lg p-4">
                  <h4 className="font-semibold text-gray-800 mb-2">Lead Assignment</h4>
                  <div className="bg-gray-900 text-gray-100 rounded-lg p-3 font-mono text-sm overflow-x-auto">
                    <p className="text-green-400"># Get next best action for lead assignment</p>
                    <p>curl http://localhost:3000/api/next-best-action?leadId=123</p>
                    
                    <p className="text-green-400 mt-3"># Manual assignment</p>
                    <p>curl -X PUT http://localhost:3000/api/leads/123 \</p>
                    <p>  -d {'{'}"assignedUserId": 456, "assignedDate": "2024-01-15T10:00:00Z"{'}'}</p>
                  </div>
                </div>
              </div>
            </section>

            {/* Lead Lifecycle */}
            <section id="lifecycle">
              <h3 className="text-2xl font-bold text-gray-900 mb-4 flex items-center gap-3">
                <span className="w-10 h-10 rounded-lg bg-teal-100 text-teal-600 flex items-center justify-center">
                  <BarChart2 size={20} />
                </span>
                Lead Lifecycle
              </h3>
              <div className="pl-13 ml-5 border-l-2 border-gray-200 space-y-4">
                <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-lg">
                  <div className="flex-1 text-center p-3 bg-blue-100 rounded-lg">
                    <span className="font-semibold text-blue-700">new</span>
                  </div>
                  <span className="text-gray-400">→</span>
                  <div className="flex-1 text-center p-3 bg-yellow-100 rounded-lg">
                    <span className="font-semibold text-yellow-700">in progress</span>
                  </div>
                  <span className="text-gray-400">→</span>
                  <div className="flex-1 text-center p-3 bg-red-100 rounded-lg">
                    <span className="font-semibold text-red-700">closed</span>
                  </div>
                  <div className="text-gray-400">or</div>
                  <div className="flex-1 text-center p-3 bg-green-100 rounded-lg">
                    <span className="font-semibold text-green-700">admitted</span>
                  </div>
                </div>

                <div className="bg-gray-50 rounded-lg p-4">
                  <h4 className="font-semibold text-gray-800 mb-2">Recording an Interaction</h4>
                  <div className="bg-gray-900 text-gray-100 rounded-lg p-3 font-mono text-sm overflow-x-auto">
                    <p>curl -X POST http://localhost:3000/api/leads/123/interactions \</p>
                    <p>  -H "Content-Type: application/json" \</p>
                    <p>  -d {'{'}"type": "call", "notes": "Discussed course options...", "callLevel": "parent", "connectedOption": "answered", "interestLevel": "high", "nextAction": "schedule_walkin", "followupDate": "2024-01-20"{'}'}</p>
                  </div>
                </div>

                <div className="bg-gray-50 rounded-lg p-4">
                  <h4 className="font-semibold text-gray-800 mb-2">Closing or Admitting a Lead</h4>
                  <div className="grid md:grid-cols-2 gap-3">
                    <div className="bg-red-50 rounded-lg p-3 border border-red-200">
                      <p className="text-red-800 font-medium mb-2">Closing (Not Converted)</p>
                      <div className="bg-gray-900 text-gray-100 rounded p-2 font-mono text-xs">
                        <p>{'{'}"status": "closed", "comments": "Student opted for another institution"{'}'}</p>
                      </div>
                    </div>
                    <div className="bg-green-50 rounded-lg p-3 border border-green-200">
                      <p className="text-green-800 font-medium mb-2">Admitting (Converted)</p>
                      <div className="bg-gray-900 text-gray-100 rounded p-2 font-mono text-xs">
                        <p>{'{'}"status": "admitted", "comments": "Completed admission process"{'}'}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Reporting */}
            <section id="reports">
              <h3 className="text-2xl font-bold text-gray-900 mb-4 flex items-center gap-3">
                <span className="w-10 h-10 rounded-lg bg-pink-100 text-pink-600 flex items-center justify-center">
                  <BarChart2 size={20} />
                </span>
                Reporting
              </h3>
              <div className="pl-13 ml-5 border-l-2 border-gray-200 space-y-4">
                <div className="grid md:grid-cols-3 gap-4">
                  <div className="bg-gray-50 rounded-lg p-4">
                    <h4 className="font-semibold text-gray-800 mb-2">Lead Funnel</h4>
                    <ul className="text-sm text-gray-600 space-y-1">
                      <li>• New leads this week/month</li>
                      <li>• Conversion rate tracking</li>
                      <li>• Drop-off analysis</li>
                    </ul>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <h4 className="font-semibold text-gray-800 mb-2">Counselor Performance</h4>
                    <ul className="text-sm text-gray-600 space-y-1">
                      <li>• Calls made per counselor</li>
                      <li>• Leads assigned vs converted</li>
                      <li>• Time to conversion</li>
                    </ul>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <h4 className="font-semibold text-gray-800 mb-2">Branch Comparison</h4>
                    <ul className="text-sm text-gray-600 space-y-1">
                      <li>• Lead volume by branch</li>
                      <li>• Conversion rates</li>
                      <li>• Source effectiveness</li>
                    </ul>
                  </div>
                </div>
                <p className="text-gray-600">Access <code>/reports</code> for dashboards and <code>/reports/framework</code> for custom pivot tables.</p>
              </div>
            </section>

            {/* API Reference */}
            <section id="api">
              <h3 className="text-2xl font-bold text-gray-900 mb-4 flex items-center gap-3">
                <span className="w-10 h-10 rounded-lg bg-gray-100 text-gray-600 flex items-center justify-center">
                  <Code size={20} />
                </span>
                API Reference
              </h3>
              <div className="pl-13 ml-5 border-l-2 border-gray-200 space-y-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border border-gray-200 rounded-lg">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold text-gray-700">Endpoint</th>
                        <th className="px-3 py-2 text-left font-semibold text-gray-700">Method</th>
                        <th className="px-3 py-2 text-left font-semibold text-gray-700">Description</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 text-sm">
                      <tr><td className="px-3 py-2 font-mono text-blue-600">/api/auth/login</td><td className="px-3 py-2">POST</td><td className="px-3 py-2 text-gray-600">User login</td></tr>
                      <tr><td className="px-3 py-2 font-mono text-blue-600">/api/auth/me</td><td className="px-3 py-2">GET</td><td className="px-3 py-2 text-gray-600">Current user info</td></tr>
                      <tr><td className="px-3 py-2 font-mono text-blue-600">/api/users</td><td className="px-3 py-2">GET/POST</td><td className="px-3 py-2 text-gray-600">List/Create users</td></tr>
                      <tr><td className="px-3 py-2 font-mono text-blue-600">/api/branches</td><td className="px-3 py-2">GET/POST</td><td className="px-3 py-2 text-gray-600">List/Create branches</td></tr>
                      <tr><td className="px-3 py-2 font-mono text-blue-600">/api/branches/switch</td><td className="px-3 py-2">POST</td><td className="px-3 py-2 text-gray-600">Switch current branch</td></tr>
                      <tr><td className="px-3 py-2 font-mono text-blue-600">/api/leads</td><td className="px-3 py-2">GET/POST</td><td className="px-3 py-2 text-gray-600">List/Create leads</td></tr>
                      <tr><td className="px-3 py-2 font-mono text-blue-600">/api/leads/:id/interactions</td><td className="px-3 py-2">GET/POST</td><td className="px-3 py-2 text-gray-600">List/Add interactions</td></tr>
                      <tr><td className="px-3 py-2 font-mono text-blue-600">/api/call-lists</td><td className="px-3 py-2">GET/POST</td><td className="px-3 py-2 text-gray-600">Manage call lists</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* Testing */}
            <section id="testing">
              <h3 className="text-2xl font-bold text-gray-900 mb-4 flex items-center gap-3">
                <span className="w-10 h-10 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center">
                  <CheckCircle size={20} />
                </span>
                Testing Checklist
              </h3>
              <div className="pl-13 ml-5 border-l-2 border-gray-200">
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="bg-gray-50 rounded-lg p-4">
                    <h4 className="font-semibold text-gray-800 mb-2">Initial Setup</h4>
                    <ul className="space-y-2 text-sm">
                      <li className="flex items-center gap-2"><input type="checkbox" className="rounded" /> Create first super_admin via setup API</li>
                      <li className="flex items-center gap-2"><input type="checkbox" className="rounded" /> Verify login works</li>
                      <li className="flex items-center gap-2"><input type="checkbox" className="rounded" /> Check branch list is empty initially</li>
                    </ul>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <h4 className="font-semibold text-gray-800 mb-2">Branch Management</h4>
                    <ul className="space-y-2 text-sm">
                      <li className="flex items-center gap-2"><input type="checkbox" className="rounded" /> Create 3 branches as super_admin</li>
                      <li className="flex items-center gap-2"><input type="checkbox" className="rounded" /> Verify branches appear in dropdown</li>
                      <li className="flex items-center gap-2"><input type="checkbox" className="rounded" /> Switch between branches</li>
                    </ul>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <h4 className="font-semibold text-gray-800 mb-2">User Management</h4>
                    <ul className="space-y-2 text-sm">
                      <li className="flex items-center gap-2"><input type="checkbox" className="rounded" /> Create branch_admin with 2 branches</li>
                      <li className="flex items-center gap-2"><input type="checkbox" className="rounded" /> Login as branch_admin</li>
                      <li className="flex items-center gap-2"><input type="checkbox" className="rounded" /> Verify branch dropdown works</li>
                    </ul>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-4">
                    <h4 className="font-semibold text-gray-800 mb-2">Lead Management</h4>
                    <ul className="space-y-2 text-sm">
                      <li className="flex items-center gap-2"><input type="checkbox" className="rounded" /> Upload 10 leads via API</li>
                      <li className="flex items-center gap-2"><input type="checkbox" className="rounded" /> Assign leads to counselors</li>
                      <li className="flex items-center gap-2"><input type="checkbox" className="rounded" /> Record 3 interactions per lead</li>
                    </ul>
                  </div>
                </div>
              </div>
            </section>

          </div>

          {/* Footer */}
          <div className="p-6 bg-gray-50 border-t border-gray-200 text-center text-sm text-gray-500">
            <p>Brahmi EduHUB Lead Management System • Version 1.0</p>
            <p className="mt-1">For support, contact the development team or check the project repository.</p>
          </div>
        </div>
      </main>
    </div>
  );
}
