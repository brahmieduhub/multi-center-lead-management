import { NextResponse } from "next/server";
import { createLead, createSchool, createUser, updateUser, upsertBranch, addUserToBranch, hasPostgres, getUserByEmail } from "@/lib/db";
import { createPasswordHash } from "@/lib/auth";

// ── Branches ────────────────────────────────────────────────────────────────
const BRANCHES = [
  { name: "Suncity",  code: "SUNCITY"  },
  { name: "Shaikpet", code: "SHAIKPET" },
  { name: "Madhapur", code: "MADHAPUR" },
];

// ── Schools per branch ───────────────────────────────────────────────────────
const SCHOOLS: Record<string, string[]> = {
  SUNCITY:  ["Delhi Public School – Suncity",   "St. Mary's High School",      "Sunrise Academy"],
  SHAIKPET: ["Modern High School – Shaikpet",   "Little Flower English Medium", "Crescent Public School"],
  MADHAPUR: ["Oakridge International – Madhapur","Meridian School",             "Global Edge School"],
};

// ── Lead names per branch ────────────────────────────────────────────────────
const LEADS: Record<string, { name: string; parentName: string; phone: string }[]> = {
  SUNCITY: [
    { name: "Rahul Sharma",    parentName: "Rajesh Sharma",  phone: "9876541001" },
    { name: "Priya Patel",     parentName: "Mukesh Patel",   phone: "9876541002" },
    { name: "Amit Kumar",      parentName: "Sunil Kumar",    phone: "9876541003" },
    { name: "Sneha Gupta",     parentName: "Anil Gupta",     phone: "9876541004" },
    { name: "Vikram Singh",    parentName: "Ramesh Singh",   phone: "9876541005" },
    { name: "Neha Reddy",      parentName: "Prasad Reddy",   phone: "9876541006" },
    { name: "Arjun Nair",      parentName: "Suresh Nair",    phone: "9876541007" },
    { name: "Ananya Bose",     parentName: "Dipak Bose",     phone: "9876541008" },
  ],
  SHAIKPET: [
    { name: "Karan Malhotra",  parentName: "Vijay Malhotra", phone: "9876542001" },
    { name: "Meera Iyer",      parentName: "Krishnan Iyer",  phone: "9876542002" },
    { name: "Rohan Desai",     parentName: "Harsh Desai",    phone: "9876542003" },
    { name: "Divya Mehta",     parentName: "Naveen Mehta",   phone: "9876542004" },
    { name: "Siddharth Jain",  parentName: "Pankaj Jain",    phone: "9876542005" },
    { name: "Kavya Shah",      parentName: "Rakesh Shah",    phone: "9876542006" },
    { name: "Aditya Verma",    parentName: "Mahesh Verma",   phone: "9876542007" },
    { name: "Ishita Chopra",   parentName: "Lalit Chopra",   phone: "9876542008" },
  ],
  MADHAPUR: [
    { name: "Nikhil Rao",      parentName: "Shankar Rao",    phone: "9876543001" },
    { name: "Tanya Menon",     parentName: "Gopal Menon",    phone: "9876543002" },
    { name: "Varun Khanna",    parentName: "Ashok Khanna",   phone: "9876543003" },
    { name: "Shreya Agarwal",  parentName: "Vinod Agarwal",  phone: "9876543004" },
    { name: "Riya Kapoor",     parentName: "Deepak Kapoor",  phone: "9876543005" },
    { name: "Dev Mishra",      parentName: "Suresh Mishra",  phone: "9876543006" },
    { name: "Nisha Pillai",    parentName: "Mohan Pillai",   phone: "9876543007" },
    { name: "Rohan Tiwari",    parentName: "Arun Tiwari",    phone: "9876543008" },
  ],
};

const STATUSES = ["new", "in progress", "in progress", "closed", "admitted"] as const;

export const POST = async () => {
  if (process.env.VERCEL_ENV === "production") {
    return NextResponse.json({ error: "Seeding not allowed in production" }, { status: 403 });
  }

  // Check if database is configured
  if (!hasPostgres()) {
    return NextResponse.json(
      {
        error: "Database not configured" + process.env.DATABASE_URL ,
        message: "Seeding requires a database connection. Set POSTGRES_URL or DATABASE_URL in your environment."
      },
      { status: 500 }
    );
  }

  try {
    const results = { branches: 0, users: 0, schools: 0, leads: 0 };
    const log: string[] = [];

    // ── 1. Ensure branches exist ────────────────────────────────────────────
    const branchMap: Record<string, number> = {};

    for (const b of BRANCHES) {
      try {
        const { branch, created } = await upsertBranch({ name: b.name, code: b.code });
        branchMap[b.code] = branch.id;
        if (created) {
          results.branches++;
          log.push(`Created branch: ${b.name} (${b.code})`);
        } else {
          log.push(`Found existing branch: ${b.name} (${b.code})`);
        }
      } catch (e: any) {
        console.error("Step 1 raw error:", e);
        console.error("Step 1 error type:", typeof e);
        console.error("Step 1 error keys:", Object.keys(e || {}));
        const errMsg = e?.message || e?.toString?.() || JSON.stringify(e) || "Unknown error";
        throw new Error(`Step 1 (branches) failed for ${b.name}: ${errMsg}`);
      }
    }

    // ── 2. Super admin (sees all branches, no branch assignment needed) ─────
    let superAdmin: { id: number } | null = await getUserByEmail("superadmin@test.com");
    if (!superAdmin) {
      try {
        superAdmin = await createUser({
          name: "Super Admin",
          email: "superadmin@test.com",
          passwordHash: createPasswordHash("admin123"),
          role: "super_admin",
        });
        results.users++;
        log.push(`Created super_admin: superadmin@test.com / admin123`);
      } catch (e: any) {
        throw new Error(`Step 2 (super admin) failed: ${e?.message}`);
      }
    } else {
      log.push(`Found existing super_admin: superadmin@test.com`);
    }

    // ── 3. Branch admins + staff per branch ────────────────────────────────
    for (const b of BRANCHES) {
      try {
        const branchId = branchMap[b.code];
        if (!branchId) { log.push(`⚠️ Skipping ${b.code} — branch not found`); continue; }

        const slug = b.code.toLowerCase();

        // Branch admin
        let branchAdmin: { id: number } | null = await getUserByEmail(`admin.${slug}@test.com`);
        if (!branchAdmin) {
          branchAdmin = await createUser({
            name: `${b.name} Admin`,
            email: `admin.${slug}@test.com`,
            passwordHash: createPasswordHash("admin123"),
            role: "branch_admin",
          });
          await addUserToBranch(branchAdmin.id, branchId);
          results.users++;
          log.push(`Created branch_admin: admin.${slug}@test.com / admin123  →  ${b.name}`);
        } else {
          log.push(`Found existing branch_admin: admin.${slug}@test.com  →  ${b.name}`);
        }

        // 2 staff members
        const staff: { id: number; name: string }[] = [];
        for (let i = 1; i <= 2; i++) {
          const staffEmail = `staff${i}.${slug}@test.com`;
          let s: { id: number; name: string } | null = await getUserByEmail(staffEmail);
          if (!s) {
            s = await createUser({
              name: `${b.name} Staff ${i}`,
              email: staffEmail,
              passwordHash: createPasswordHash("staff123"),
              role: "staff",
            });
            await addUserToBranch(s.id, branchId);
            results.users++;
            log.push(`Created staff:        staff${i}.${slug}@test.com / staff123  →  ${b.name}`);
          } else {
            // Reset password for existing staff to ensure it's correct
            await updateUser(s.id, {
              name: s.name || `${b.name} Staff ${i}`,
              email: staffEmail,
              role: "staff",
              passwordHash: createPasswordHash("staff123"),
            });
            log.push(`Updated staff password: staff${i}.${slug}@test.com / staff123  →  ${b.name}`);
          }
          staff.push(s);
        }

        // Schools
        const schoolIds: number[] = [];
        for (const schoolName of SCHOOLS[b.code] ?? []) {
          const school = await createSchool(schoolName, branchId);
          schoolIds.push(school.id);
          results.schools++;
        }

        // Leads
        const leadsForBranch = LEADS[b.code] ?? [];
        for (let i = 0; i < leadsForBranch.length; i++) {
          const lead = leadsForBranch[i];
          const assignedUserId = i < 4 ? staff[0].id : i < 8 ? staff[1].id : null;
          const followupDate = i % 3 === 0
            ? new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10)   // 2 days overdue
            : i % 3 === 1
            ? new Date(Date.now() + 1 * 86400000).toISOString().slice(0, 10)   // tomorrow
            : null;

          await createLead({
            name: lead.name,
            parentName: lead.parentName,
            phone: lead.phone,
            schoolId: schoolIds[i % schoolIds.length],
            branchId,
            status: STATUSES[i % STATUSES.length],
          assignedUserId,
          assignedDate: assignedUserId ? new Date().toISOString().slice(0, 10) : undefined,
          followupDate: followupDate ?? undefined,
          gender: i % 2 === 0 ? "male" : "female",
          sourceOfData: "Sample Data",
          comments: `Sample lead for ${b.name} branch`,
        });
        results.leads++;
      }

      log.push(`Seeded ${leadsForBranch.length} leads for ${b.name}`);
      } catch (e: any) {
        throw new Error(`Step 3 (branch seeding) failed for ${b.name}: ${e?.message}`);
      }
    }

    return NextResponse.json({
      ...results,
      log,
      message: `✅ Seeded ${results.users} users, ${results.branches} branches, ${results.schools} schools, ${results.leads} leads`,
    });
  } catch (error: any) {
    console.error("Seed error:", error);
    console.error("Seed error stack:", error?.stack);
    return NextResponse.json({
      error: error?.message || "Failed to seed data",
      stack: error?.stack,
      name: error?.name,
      code: error?.code
    }, { status: 500 });
  }
};
