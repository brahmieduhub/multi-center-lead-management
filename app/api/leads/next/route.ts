import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  getNextLeadForUser,
  getActiveCallListForUser,
  getNextCallListItem,
  markCallListItemDone,
  getLead
} from "@/lib/db";

export const GET = async (request: Request) => {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  if (user.role !== "staff") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const currentIdRaw = searchParams.get("currentId");
  const currentId = currentIdRaw ? Number(currentIdRaw) : NaN;
  if (!Number.isFinite(currentId)) {
    return NextResponse.json({ error: "Invalid currentId" }, { status: 400 });
  }

  // Check if user has an active call list
  const activeCallList = await getActiveCallListForUser(user.id);
  
  if (activeCallList) {
    // Mark current item as done
    await markCallListItemDone(activeCallList.id, currentId);
    
    // Get next item from call list by sequence
    const nextItem = await getNextCallListItem(activeCallList.id, currentId);
    if (nextItem) {
      const nextLead = await getLead(nextItem.leadId);
      return NextResponse.json({ 
        data: nextLead,
        callList: {
          id: activeCallList.id,
          name: activeCallList.name,
          currentSequence: nextItem.sequence,
          totalItems: activeCallList.itemCount,
          completedItems: (activeCallList.completedCount ?? 0) + 1
        }
      });
    }
    // No more items in call list
    return NextResponse.json({ 
      data: null,
      callList: {
        id: activeCallList.id,
        name: activeCallList.name,
        completed: true
      }
    });
  }

  // Fallback to original behavior if no active call list
  const nextLead = await getNextLeadForUser(currentId, user.id);
  return NextResponse.json({ data: nextLead });
};
