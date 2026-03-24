import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { computeSummary, ensureSchema, getEventBySlug } from "@/lib/store";

export async function GET(
  _request: Request,
  { params }: { params: { slug: string } }
) {
  const { slug } = params;

  try {
    await ensureSchema();
    const event = await getEventBySlug(slug);

    if (!event) {
      return jsonError("Event not found.", 404);
    }

    const summary = await computeSummary(event.id);
    return NextResponse.json(summary);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load summary.";
    return jsonError(message, 500);
  }
}
