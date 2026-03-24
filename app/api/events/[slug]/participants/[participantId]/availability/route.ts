import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getValidSlotKeySet } from "@/lib/schedule";
import {
  computeSummary,
  ensureSchema,
  getEventBySlug,
  getParticipantById,
  getParticipantSlots,
  replaceParticipantAvailability
} from "@/lib/store";

export async function PUT(
  request: NextRequest,
  { params }: { params: { slug: string; participantId: string } }
) {
  const { slug, participantId } = params;
  const body = await request.json().catch(() => null);
  const rawSlotKeys: unknown[] = Array.isArray(body?.slotKeys) ? body.slotKeys : [];
  const slotKeys = rawSlotKeys.filter((value): value is string => typeof value === "string");

  try {
    await ensureSchema();
    const event = await getEventBySlug(slug);

    if (!event) {
      return jsonError("Event not found.", 404);
    }

    const participant = await getParticipantById(event.id, participantId);

    if (!participant) {
      return jsonError("Participant not found.", 404);
    }

    const validKeys = getValidSlotKeySet(event);
    const filteredKeys = Array.from(
      new Set(slotKeys.filter((slotKey: string) => validKeys.has(slotKey)))
    ).sort();

    await replaceParticipantAvailability(event.id, participant.id, filteredKeys);

    const [summary, participantSlots] = await Promise.all([
      computeSummary(event.id),
      getParticipantSlots(event.id, participant.id)
    ]);

    return NextResponse.json({ participant, participantSlots, summary });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save availability.";
    return jsonError(message, 500);
  }
}
