import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { computeSummary, ensureSchema, getEventBySlug, getParticipantById, getParticipantSlots } from "@/lib/store";

export async function GET(
  request: NextRequest,
  { params }: { params: { slug: string } }
) {
  const { slug } = params;
  const participantId = request.nextUrl.searchParams.get("participantId");

  try {
    await ensureSchema();
    const event = await getEventBySlug(slug);

    if (!event) {
      return jsonError("Event not found.", 404);
    }

    const [summary, participant] = await Promise.all([
      computeSummary(event.id),
      participantId ? getParticipantById(event.id, participantId) : Promise.resolve(null)
    ]);

    const participantSlots =
      participant && participantId ? await getParticipantSlots(event.id, participantId) : [];

    return NextResponse.json({
      event,
      participantCount: summary.participantCount,
      participant,
      participantSlots,
      summary
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load event.";
    return jsonError(message, 500);
  }
}
