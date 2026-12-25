import { NextRequest, NextResponse } from "next/server";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const awsRes = await fetch(`${API_URL}/emails/ingest`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    const data = await awsRes.json().catch(() => ({}));

    return NextResponse.json(data, { status: awsRes.status });
  } catch (error: any) {
    console.error("Error forwarding ingest request:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to reach backend ingest endpoint" },
      { status: 500 }
    );
  }
}
