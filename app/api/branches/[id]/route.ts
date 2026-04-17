import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { deleteBranch, getBranchById, getBranchStats, updateBranch } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

const parseId = (id: string) => {
  const n = Number.parseInt(id, 10);
  return Number.isNaN(n) ? null : n;
};

export async function GET(_req: Request, { params }: Params) {
  const user = await getCurrentUser();
  if (!user || user.role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id: idStr } = await params;
  const id = parseId(idStr);
  if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const [branch, stats] = await Promise.all([getBranchById(id), getBranchStats(id)]);
  if (!branch) return NextResponse.json({ error: "Branch not found" }, { status: 404 });

  return NextResponse.json({ data: { ...branch, ...stats } });
}

export async function PUT(request: Request, { params }: Params) {
  const user = await getCurrentUser();
  if (!user || user.role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id: idStr } = await params;
  const id = parseId(idStr);
  if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  try {
    const { name, code } = await request.json();
    if (!name?.trim()) {
      return NextResponse.json({ error: "Branch name is required" }, { status: 400 });
    }
    const updated = await updateBranch(id, { name, code });
    if (!updated) return NextResponse.json({ error: "Branch not found" }, { status: 404 });
    return NextResponse.json({ data: updated });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to update branch" }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  const user = await getCurrentUser();
  if (!user || user.role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id: idStr } = await params;
  const id = parseId(idStr);
  if (!id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

  const stats = await getBranchStats(id);
  if (stats.leadCount > 0 || stats.userCount > 0) {
    return NextResponse.json(
      { error: `Cannot delete: branch has ${stats.userCount} user(s) and ${stats.leadCount} lead(s)` },
      { status: 409 }
    );
  }

  const deleted = await deleteBranch(id);
  if (!deleted) return NextResponse.json({ error: "Branch not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
