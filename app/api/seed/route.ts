import { NextResponse } from "next/server";
import { createLead, createSchool, createUser, getOrCreateBranchByName, setUserBranches, hasPostgres } from "@/lib/db";
import { createPasswordHash } from "@/lib/auth";

const sampleSchools = [
  "Delhi Public School",
  "Modern High School",
  "St. Xavier's School"
];

const sampleLeads = [
  { name: "Rahul Sharma", parentName: "Rajesh Sharma", phone: "9876543210", status: "new" },
  { name: "Priya Patel", parentName: "Mukesh Patel", phone: "9876543211", status: "contacted" },
  { name: "Amit Kumar", parentName: "Sunil Kumar", phone: "9876543212", status: "interested" },
  { name: "Sneha Gupta", parentName: "Anil Gupta", phone: "9876543213", status: "new" },
  { name: "Vikram Singh", parentName: "Ramesh Singh", phone: "9876543214", status: "closed" },
  { name: "Neha Reddy", parentName: "Prasad Reddy", phone: "9876543215", status: "new" },
  { name: "Arjun Nair", parentName: "Suresh Nair", phone: "9876543216", status: "contacted" },
  { name: "Ananya Bose", parentName: "Dipak Bose", phone: "9876543217", status: "interested" },
  { name: "Karan Malhotra", parentName: "Vijay Malhotra", phone: "9876543218", status: "new" },
  { name: "Meera Iyer", parentName: "Krishnan Iyer", phone: "9876543219", status: "followup" },
  { name: "Rohan Desai", parentName: "Harsh Desai", phone: "9876543220", status: "new" },
  { name: "Divya Mehta", parentName: "Naveen Mehta", phone: "9876543221", status: "contacted" },
  { name: "Siddharth Jain", parentName: "Pankaj Jain", phone: "9876543222", status: "interested" },
  { name: "Kavya Shah", parentName: "Rakesh Shah", phone: "9876543223", status: "new" },
  { name: "Aditya Verma", parentName: "Mahesh Verma", phone: "9876543224", status: "closed" },
  { name: "Ishita Chopra", parentName: "Lalit Chopra", phone: "9876543225", status: "new" },
  { name: "Nikhil Rao", parentName: "Shankar Rao", phone: "9876543226", status: "followup" },
  { name: "Tanya Menon", parentName: "Gopal Menon", phone: "9876543227", status: "contacted" },
  { name: "Varun Khanna", parentName: "Ashok Khanna", phone: "9876543228", status: "interested" },
  { name: "Shreya Agarwal", parentName: "Vinod Agarwal", phone: "9876543229", status: "new" }
];

export const POST = async () => {
  // Only allow in development or with in-memory storage
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "Seeding not allowed in production" },
      { status: 403 }
    );
  }

  // Check if database is configured
  if (!hasPostgres()) {
    return NextResponse.json(
      {
        error: "Database not configured" + process.env.DATABASE_URL ,
        message: "Seeding requires a database connection. Please set DATABASE_URL or leadmulticenter_POSTGRES_URL in your .env.local file"
      },
      { status: 500 }
    );
  }

  try {
    const results = {
      branches: 0,
      schools: 0,
      users: 0,
      leads: 0
    };

    // Get or create default branch (Suncity)
    const branch = await getOrCreateBranchByName("Suncity");
    const defaultBranchId = branch.id;
    results.branches = 1;
    
    // Create schools with branch
    const schoolMap: Record<string, number> = {};
    for (const schoolName of sampleSchools) {
      const school = await createSchool(schoolName, defaultBranchId);
      schoolMap[schoolName] = school.id;
      results.schools++;
    }

    // Create super admin user
    const adminUser = await createUser({
      name: "Admin User",
      email: "admin@test.com",
      passwordHash: await createPasswordHash("admin123"),
      role: "super_admin"
    });
    await setUserBranches(adminUser.id, [defaultBranchId]);
    results.users++;

    // Create staff users
    const staff1 = await createUser({
      name: "Staff One",
      email: "staff1@test.com",
      passwordHash: await createPasswordHash("password123"),
      role: "staff"
    });
    await setUserBranches(staff1.id, [defaultBranchId]);
    results.users++;

    const staff2 = await createUser({
      name: "Staff Two",
      email: "staff2@test.com",
      passwordHash: await createPasswordHash("password123"),
      role: "staff"
    });
    await setUserBranches(staff2.id, [defaultBranchId]);
    results.users++;

    const staffUsers = [staff1.id, staff2.id];
    const schoolIds = Object.values(schoolMap);

    // Create leads with branch
    for (let i = 0; i < sampleLeads.length; i++) {
      const leadData = sampleLeads[i];
      const schoolId = schoolIds[i % schoolIds.length];
      const assignedUserId = i < 8 ? staffUsers[i % 2] : null; // Assign first 8 leads to staff

      await createLead({
        name: leadData.name,
        parentName: leadData.parentName,
        phone: leadData.phone,
        schoolId: schoolId,
        branchId: defaultBranchId,
        status: leadData.status as any,
        assignedUserId: assignedUserId,
        gender: i % 2 === 0 ? "male" : "female",
        sourceOfData: "Sample Data",
        comments: `Sample comment for ${leadData.name}`
      });
      results.leads++;
    }

    return NextResponse.json({
      ...results,
      message: "✅ Sample data created successfully! All data assigned to Suncity branch."
    });
  } catch (error: any) {
    console.error("Seed error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to seed data" },
      { status: 500 }
    );
  }
};
