import { randomUUID } from "node:crypto";
import { Pool, PoolClient } from "pg";
import {
  DEFAULT_DAY_END_HOUR,
  DEFAULT_DAY_START_HOUR,
  DEFAULT_SLOT_MINUTES,
  generateSlug
} from "@/lib/schedule";
import { EventRecord, EventSummary, ParticipantRecord, SlotParticipant } from "@/lib/types";

const connectionString = process.env.DATABASE_URL;

const globalForPool = globalThis as typeof globalThis & {
  __whentomeetPool?: Pool;
};

function createPool() {
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured.");
  }

  return new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30_000
  });
}

export const pool = globalForPool.__whentomeetPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalForPool.__whentomeetPool = pool;
}

type EventRow = {
  id: string;
  slug: string;
  title: string;
  start_date: string | Date;
  end_date: string | Date;
  timezone: string;
  day_start_hour: number;
  day_end_hour: number;
  slot_minutes: number;
  created_at: string | Date;
};

type ParticipantRow = {
  id: string;
  event_id: string;
  display_name: string;
  created_at: string | Date;
};

function dateToString(value: string | Date): string {
  if (typeof value === "string") {
    return value;
  }

  const year = value.getUTCFullYear();
  const month = String(value.getUTCMonth() + 1).padStart(2, "0");
  const day = String(value.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function timestampToString(value: string | Date): string {
  return typeof value === "string" ? value : value.toISOString();
}

function mapEventRow(row: EventRow): EventRecord {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    startDate: dateToString(row.start_date),
    endDate: dateToString(row.end_date),
    timezone: row.timezone,
    dayStartHour: row.day_start_hour,
    dayEndHour: row.day_end_hour,
    slotMinutes: row.slot_minutes,
    createdAt: timestampToString(row.created_at)
  };
}

function mapParticipantRow(row: ParticipantRow): ParticipantRecord {
  return {
    id: row.id,
    eventId: row.event_id,
    displayName: row.display_name,
    createdAt: timestampToString(row.created_at)
  };
}

export async function ensureSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      timezone TEXT NOT NULL,
      day_start_hour INTEGER NOT NULL DEFAULT 8,
      day_end_hour INTEGER NOT NULL DEFAULT 20,
      slot_minutes INTEGER NOT NULL DEFAULT 30,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS participants (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      display_name TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS availability_slots (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      participant_id TEXT NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
      slot_key TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS availability_slots_unique_participant_slot
      ON availability_slots (participant_id, slot_key);
    CREATE INDEX IF NOT EXISTS availability_slots_event_slot_idx
      ON availability_slots (event_id, slot_key);
    CREATE INDEX IF NOT EXISTS participants_event_idx
      ON participants (event_id);

    ALTER TABLE events
      ALTER COLUMN created_at SET DEFAULT NOW();
    ALTER TABLE participants
      ALTER COLUMN created_at SET DEFAULT NOW();
  `);
}

export async function createEvent(input: {
  title: string;
  startDate: string;
  endDate: string;
  timezone: string;
}) {
  const id = randomUUID();
  const slug = generateSlug(input.title);

  const result = await pool.query<EventRow>(
    `INSERT INTO events (
      id, slug, title, start_date, end_date, timezone, day_start_hour, day_end_hour, slot_minutes, created_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
    RETURNING *`,
    [
      id,
      slug,
      input.title,
      input.startDate,
      input.endDate,
      input.timezone,
      DEFAULT_DAY_START_HOUR,
      DEFAULT_DAY_END_HOUR,
      DEFAULT_SLOT_MINUTES
    ]
  );

  return mapEventRow(result.rows[0]);
}

export async function getEventBySlug(slug: string) {
  const result = await pool.query<EventRow>("SELECT * FROM events WHERE slug = $1", [slug]);
  if (result.rowCount === 0) {
    return null;
  }

  return mapEventRow(result.rows[0]);
}

export async function getParticipantById(eventId: string, participantId: string) {
  const result = await pool.query<ParticipantRow>(
    "SELECT * FROM participants WHERE event_id = $1 AND id = $2",
    [eventId, participantId]
  );

  if (result.rowCount === 0) {
    return null;
  }

  return mapParticipantRow(result.rows[0]);
}

export async function joinEvent(eventId: string, displayName: string) {
  const id = randomUUID();
  const result = await pool.query<ParticipantRow>(
    `INSERT INTO participants (id, event_id, display_name, created_at)
     VALUES ($1, $2, $3, NOW())
     RETURNING *`,
    [id, eventId, displayName]
  );

  return mapParticipantRow(result.rows[0]);
}

export async function getParticipantSlots(eventId: string, participantId: string) {
  const result = await pool.query<{ slot_key: string }>(
    `SELECT slot_key
     FROM availability_slots
     WHERE event_id = $1 AND participant_id = $2
     ORDER BY slot_key`,
    [eventId, participantId]
  );

  return result.rows.map((row) => row.slot_key);
}

export async function replaceAvailability(
  client: PoolClient,
  eventId: string,
  participantId: string,
  slotKeys: string[]
) {
  await client.query(
    "DELETE FROM availability_slots WHERE event_id = $1 AND participant_id = $2",
    [eventId, participantId]
  );

  if (slotKeys.length === 0) {
    return;
  }

  const values = slotKeys
    .map((_, index) => `($${index * 4 + 1}, $${index * 4 + 2}, $${index * 4 + 3}, $${index * 4 + 4})`)
    .join(", ");
  const params = slotKeys.flatMap((slotKey) => [randomUUID(), eventId, participantId, slotKey]);

  await client.query(
    `INSERT INTO availability_slots (id, event_id, participant_id, slot_key)
     VALUES ${values}`,
    params
  );
}

export async function replaceParticipantAvailability(
  eventId: string,
  participantId: string,
  slotKeys: string[]
) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await replaceAvailability(client, eventId, participantId, slotKeys);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function computeSummary(eventId: string): Promise<EventSummary> {
  const [participantCountResult, slotResult] = await Promise.all([
    pool.query<{ count: string }>("SELECT COUNT(*) FROM participants WHERE event_id = $1", [eventId]),
    pool.query<{
      slot_key: string;
      participant_id: string;
      display_name: string;
    }>(
      `SELECT a.slot_key, p.id AS participant_id, p.display_name
       FROM availability_slots a
       JOIN participants p ON p.id = a.participant_id
       WHERE a.event_id = $1
       ORDER BY a.slot_key, p.display_name`,
      [eventId]
    )
  ]);

  const slotCounts: Record<string, number> = {};
  const slotParticipants: Record<string, SlotParticipant[]> = {};

  for (const row of slotResult.rows) {
    slotCounts[row.slot_key] = (slotCounts[row.slot_key] ?? 0) + 1;
    if (!slotParticipants[row.slot_key]) {
      slotParticipants[row.slot_key] = [];
    }

    slotParticipants[row.slot_key].push({
      id: row.participant_id,
      displayName: row.display_name
    });
  }

  const bestSlots = Object.entries(slotCounts)
    .filter(([, count]) => count > 0)
    .sort(([leftKey, leftCount], [rightKey, rightCount]) => {
      return rightCount - leftCount || leftKey.localeCompare(rightKey);
    })
    .slice(0, 3)
    .map(([slotKey, count]) => ({ slotKey, count }));

  const maxCount = Object.values(slotCounts).reduce((max, count) => Math.max(max, count), 0);

  return {
    slotCounts,
    slotParticipants,
    bestSlots,
    participantCount: Number(participantCountResult.rows[0]?.count ?? 0),
    maxCount
  };
}
