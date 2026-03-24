import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { validateEventInput } from "@/lib/schedule";
import { createEvent, ensureSchema } from "@/lib/store";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const validation = validateEventInput(body ?? {});

  if (!validation.ok) {
    return jsonError(validation.message, 400);
  }

  try {
    await ensureSchema();
    const event = await createEvent(validation.value);
    return NextResponse.json({ event });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create event.";
    return jsonError(message, 500);
  }
}
