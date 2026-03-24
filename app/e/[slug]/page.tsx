import { notFound } from "next/navigation";
import { EventClient } from "@/components/event-client";
import { computeSummary, ensureSchema, getEventBySlug } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function EventPage({
  params
}: {
  params: { slug: string };
}) {
  const { slug } = params;

  await ensureSchema();
  const event = await getEventBySlug(slug);

  if (!event) {
    notFound();
  }

  const summary = await computeSummary(event.id);

  return (
    <main className="mx-auto min-h-screen w-full max-w-[1600px] px-4 py-5 md:px-6 md:py-6">
      <EventClient event={event} initialSummary={summary} />
    </main>
  );
}
