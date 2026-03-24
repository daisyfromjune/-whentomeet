export type EventRecord = {
  id: string;
  slug: string;
  title: string;
  startDate: string;
  endDate: string;
  timezone: string;
  dayStartHour: number;
  dayEndHour: number;
  slotMinutes: number;
  createdAt: string;
};

export type ParticipantRecord = {
  id: string;
  eventId: string;
  displayName: string;
  createdAt: string;
};

export type SlotParticipant = {
  id: string;
  displayName: string;
};

export type BestSlot = {
  slotKey: string;
  count: number;
};

export type EventSummary = {
  slotCounts: Record<string, number>;
  slotParticipants: Record<string, SlotParticipant[]>;
  bestSlots: BestSlot[];
  participantCount: number;
  maxCount: number;
};

export type EventResponse = {
  event: EventRecord;
  participantCount: number;
  participant: ParticipantRecord | null;
  participantSlots: string[];
  summary: EventSummary;
};
