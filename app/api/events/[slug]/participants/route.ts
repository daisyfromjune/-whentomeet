import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { computeSummary, ensureSchema, getEventBySlug, joinEvent } from "@/lib/store";

export async function POST(
  request: NextRequest,
  { params }: { params: { slug: string } }
) {
  const { slug } = params;
  const body = await request.json().catch(() => null);
  const displayName = typeof body?.displayName === "string" ? body.displayName.trim() : "";

  if (!displayName) {
    return jsonError("Display name is required.", 400);
  }

  if (displayName.length > 50) {
    return jsonError("Display name must be 50 characters or fewer.", 400);
  }

  try {
    await ensureSchema();
    const event = await getEventBySlug(slug);

    if (!event) {
      return jsonError("Event not found.", 404);
    }

    const participant = await joinEvent(event.id, displayName);
    const summary = await computeSummary(event.id);

    return NextResponse.json({ participant, summary });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to join event.";
    return jsonError(message, 500);
  }
}
