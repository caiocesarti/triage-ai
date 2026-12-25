import { NextRequest, NextResponse } from "next/server";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ emailId: string }> }
) {
  try {
    const { emailId } = await context.params;
    
    if (!emailId) {
      return NextResponse.json({ error: "emailId is required" }, { status: 400 });
    }

    const awsRes = await fetch(`${API_URL}/emails/${emailId}/classify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    });

    const data = await awsRes.json().catch(() => ({}));
    return NextResponse.json(data, { status: awsRes.status });
  } catch (error: any) {
    console.error("Error forwarding classify request:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to reach classify endpoint" },
      { status: 500 }
    );
  }
}
