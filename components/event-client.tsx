"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  formatEventDateRange,
  formatSlotLabel,
  generateDateRange,
  generateTimeLabels
} from "@/lib/schedule";
import { EventRecord, EventResponse, EventSummary, ParticipantRecord } from "@/lib/types";

type SaveState = "ready" | "saving" | "saved" | "error";
type GridView = "personal" | "overlap";

type EventClientProps = {
  event: EventRecord;
  initialSummary: EventSummary;
};

const STORAGE_PREFIX = "whentomeet-modern";

export function EventClient({ event, initialSummary }: EventClientProps) {
  const storageKey = `${STORAGE_PREFIX}:${event.slug}:participant`;
  const dates = useMemo(() => generateDateRange(event.startDate, event.endDate), [event.endDate, event.startDate]);
  const times = useMemo(
    () => generateTimeLabels(event.dayStartHour, event.dayEndHour, event.slotMinutes),
    [event.dayEndHour, event.dayStartHour, event.slotMinutes]
  );

  const [summary, setSummary] = useState(initialSummary);
  const [participant, setParticipant] = useState<ParticipantRecord | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [selectedSlots, setSelectedSlots] = useState<Set<string>>(new Set());
  const [saveState, setSaveState] = useState<SaveState>("ready");
  const [error, setError] = useState<string | null>(null);
  const [gridView, setGridView] = useState<GridView>("personal");
  const [hoveredSlot, setHoveredSlot] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "done" | "error">("idle");

  const dragActiveRef = useRef(false);
  const dragModeRef = useRef<"select" | "erase" | null>(null);
  const dragTouchedRef = useRef<Set<string>>(new Set());
  const selectedSlotsRef = useRef<Set<string>>(new Set());
  const pendingSaveRef = useRef(false);

  useEffect(() => {
    selectedSlotsRef.current = selectedSlots;
  }, [selectedSlots]);

  useEffect(() => {
    let cancelled = false;

    async function restoreParticipant() {
      const participantId = window.localStorage.getItem(storageKey);

      if (!participantId) {
        setIsReady(true);
        return;
      }

      try {
        const response = await fetch(
          `/api/events/${event.slug}?participantId=${encodeURIComponent(participantId)}`
        );
        const payload = (await response.json()) as EventResponse | { error?: string };

        if (!response.ok || !("participant" in payload) || !payload.participant) {
          window.localStorage.removeItem(storageKey);
          if (!cancelled) {
            setIsReady(true);
          }
          return;
        }

        if (!cancelled) {
          setParticipant(payload.participant);
          const restored = new Set(payload.participantSlots);
          setSelectedSlots(restored);
          selectedSlotsRef.current = restored;
          setSummary(payload.summary);
          setIsReady(true);
        }
      } catch {
        window.localStorage.removeItem(storageKey);
        if (!cancelled) {
          setIsReady(true);
        }
      }
    }

    void restoreParticipant();

    return () => {
      cancelled = true;
    };
  }, [event.slug, storageKey]);

  useEffect(() => {
    function handleMouseUp() {
      if (!dragActiveRef.current) {
        return;
      }

      dragActiveRef.current = false;
      dragModeRef.current = null;
      dragTouchedRef.current = new Set();

      if (participant && !pendingSaveRef.current) {
        void saveAvailability();
      }
    }

    window.addEventListener("mouseup", handleMouseUp);
    return () => window.removeEventListener("mouseup", handleMouseUp);
  }, [participant]);

  async function joinEvent() {
    setError(null);

    if (!displayName.trim()) {
      setError("표시 이름을 입력해 주세요.");
      return;
    }

    try {
      const response = await fetch(`/api/events/${event.slug}/participants`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName })
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error ?? "참가에 실패했습니다.");
      }

      setParticipant(payload.participant);
      setSummary(payload.summary);
      window.localStorage.setItem(storageKey, payload.participant.id);
      setSaveState("ready");
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "참가에 실패했습니다.");
    }
  }

  async function saveAvailability() {
    if (!participant) {
      return;
    }

    pendingSaveRef.current = true;
    setSaveState("saving");
    setError(null);

    try {
      const response = await fetch(
        `/api/events/${event.slug}/participants/${participant.id}/availability`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slotKeys: Array.from(selectedSlotsRef.current).sort()
          })
        }
      );
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error ?? "가용성 저장에 실패했습니다.");
      }

      const restored = new Set<string>(payload.participantSlots);
      setSelectedSlots(restored);
      selectedSlotsRef.current = restored;
      setSummary(payload.summary);
      setSaveState("saved");
      window.setTimeout(() => {
        setSaveState((current) => (current === "saved" ? "ready" : current));
      }, 1500);
    } catch (caught) {
      setSaveState("error");
      setError(caught instanceof Error ? caught.message : "가용성 저장에 실패했습니다.");
    } finally {
      pendingSaveRef.current = false;
    }
  }

  function updateSlot(slotKey: string, mode: "select" | "erase") {
    setSelectedSlots((current) => {
      const next = new Set(current);

      if (mode === "select") {
        next.add(slotKey);
      } else {
        next.delete(slotKey);
      }

      selectedSlotsRef.current = next;
      return next;
    });
  }

  function beginDrag(slotKey: string) {
    if (!participant) {
      return;
    }

    const mode = selectedSlotsRef.current.has(slotKey) ? "erase" : "select";
    dragActiveRef.current = true;
    dragModeRef.current = mode;
    dragTouchedRef.current = new Set([slotKey]);
    updateSlot(slotKey, mode);
  }

  function continueDrag(slotKey: string) {
    if (!participant || !dragActiveRef.current || !dragModeRef.current) {
      return;
    }

    if (dragTouchedRef.current.has(slotKey)) {
      return;
    }

    dragTouchedRef.current.add(slotKey);
    updateSlot(slotKey, dragModeRef.current);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyState("done");
    } catch {
      setCopyState("error");
    } finally {
      window.setTimeout(() => setCopyState("idle"), 1200);
    }
  }

  const hoveredParticipants = hoveredSlot ? summary.slotParticipants[hoveredSlot] ?? [] : [];

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <section className="space-y-5">
        <header className="glass-card rounded-[2rem] border border-stone-200/80 p-5 shadow-card md:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-3">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-coral">Event Board</p>
              <div>
                <h1 className="text-3xl font-semibold tracking-tight text-ink md:text-4xl">{event.title}</h1>
                <p className="mt-2 text-sm text-slate-600">
                  {formatEventDateRange(event)} · {event.timezone}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <StatusChip state={saveState} />
              <button
                type="button"
                onClick={copyLink}
                className="rounded-2xl border border-stone-300 bg-white px-4 py-3 text-sm font-medium text-slate-700 shadow-sm transition hover:border-stone-400"
              >
                {copyState === "done" ? "링크 복사됨" : copyState === "error" ? "복사 실패" : "공유 링크 복사"}
              </button>
            </div>
          </div>
          {error && (
            <p className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </p>
          )}
        </header>

        {!isReady ? (
          <Panel title="불러오는 중">
            <p className="text-sm text-slate-600">참가자 상태를 확인하고 있습니다.</p>
          </Panel>
        ) : !participant ? (
          <Panel title="참가하기">
            <div className="space-y-4">
              <p className="text-sm leading-7 text-slate-600">
                표시 이름만 입력하면 바로 개인 캘린더를 편집할 수 있습니다.
              </p>
              <input
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="예: Alice"
                className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-base text-ink shadow-sm"
              />
              <button
                type="button"
                onClick={joinEvent}
                className="rounded-2xl bg-ink px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-700"
              >
                Join
              </button>
            </div>
          </Panel>
        ) : (
          <Panel
            title={`${participant.displayName}님의 가용성`}
            action={
              <div className="inline-flex rounded-2xl border border-stone-300 bg-white p-1 shadow-sm">
                <TabButton
                  active={gridView === "personal"}
                  onClick={() => setGridView("personal")}
                  label="My calendar"
                />
                <TabButton
                  active={gridView === "overlap"}
                  onClick={() => setGridView("overlap")}
                  label="Overlap"
                />
              </div>
            }
          >
            <div className="grid-scrollbar overflow-x-auto pb-2">
              {gridView === "personal" ? (
                <AvailabilityGrid
                  dates={dates}
                  times={times}
                  selectedSlots={selectedSlots}
                  summary={summary}
                  onMouseDownCell={beginDrag}
                  onMouseEnterCell={continueDrag}
                  onHoverSlot={setHoveredSlot}
                  editable
                />
              ) : (
                <AvailabilityGrid
                  dates={dates}
                  times={times}
                  selectedSlots={selectedSlots}
                  summary={summary}
                  onMouseDownCell={() => undefined}
                  onMouseEnterCell={() => undefined}
                  onHoverSlot={setHoveredSlot}
                  editable={false}
                />
              )}
            </div>
          </Panel>
        )}
      </section>

      <aside className="space-y-5">
        <Panel title="이벤트 상태">
          <div className="space-y-4">
            <div className="rounded-3xl bg-white/75 p-4">
              <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Participants</p>
              <p className="mt-2 text-3xl font-semibold text-ink">{summary.participantCount}</p>
            </div>
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Heatmap Scale</p>
              <div className="flex items-center gap-2">
                {[0.08, 0.28, 0.5, 0.72, 1].map((alpha, index) => (
                  <div
                    key={alpha}
                    className="h-8 flex-1 rounded-xl border border-stone-200"
                    style={{ backgroundColor: `rgba(94, 139, 126, ${alpha})` }}
                    aria-label={`강도 단계 ${index + 1}`}
                  />
                ))}
              </div>
            </div>
          </div>
        </Panel>

        <Panel title="추천 시간">
          <div className="space-y-3">
            {summary.bestSlots.length === 0 ? (
              <p className="text-sm text-slate-600">No common availability found</p>
            ) : (
              summary.bestSlots.map((slot) => (
                <div key={slot.slotKey} className="rounded-2xl border border-stone-200 bg-white/75 p-4">
                  <p className="text-sm font-semibold text-ink">{formatSlotLabel(slot.slotKey)}</p>
                  <p className="mt-1 text-sm text-slate-600">{slot.count}명 가능</p>
                </div>
              ))
            )}
          </div>
        </Panel>

        <Panel title="호버 슬롯">
          {!hoveredSlot ? (
            <p className="text-sm text-slate-600">셀에 마우스를 올리면 시간과 참가자를 표시합니다.</p>
          ) : hoveredParticipants.length === 0 ? (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-ink">{formatSlotLabel(hoveredSlot)}</p>
              <p className="text-sm text-slate-600">아직 겹치는 참가자가 없습니다.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-ink">{formatSlotLabel(hoveredSlot)}</p>
              {hoveredParticipants.map((slotParticipant) => (
                <div
                  key={`${hoveredSlot}-${slotParticipant.id}`}
                  className="rounded-2xl border border-stone-200 bg-white/75 px-3 py-2 text-sm text-slate-700"
                >
                  {slotParticipant.displayName}
                </div>
              ))}
            </div>
          )}
        </Panel>
      </aside>
    </div>
  );
}

function Panel({
  title,
  action,
  children
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="glass-card rounded-[2rem] border border-stone-200/80 p-5 shadow-card md:p-6">
      <div className="mb-5 flex items-start justify-between gap-4">
        <h2 className="text-xl font-semibold tracking-tight text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function StatusChip({ state }: { state: SaveState }) {
  const label =
    state === "saving" ? "Saving" : state === "saved" ? "Saved" : state === "error" ? "Error" : "Ready";
  const styles =
    state === "saving"
      ? "border-amber-200 bg-amber-50 text-amber-700"
      : state === "saved"
        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
        : state === "error"
          ? "border-rose-200 bg-rose-50 text-rose-700"
          : "border-stone-300 bg-white text-slate-700";

  return <div className={`rounded-2xl border px-4 py-3 text-sm font-medium ${styles}`}>{label}</div>;
}

function TabButton({
  active,
  onClick,
  label
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl px-3 py-2 text-sm font-medium transition ${
        active ? "bg-ink text-white" : "text-slate-600 hover:text-slate-800"
      }`}
    >
      {label}
    </button>
  );
}

function AvailabilityGrid({
  dates,
  times,
  selectedSlots,
  summary,
  editable,
  onMouseDownCell,
  onMouseEnterCell,
  onHoverSlot
}: {
  dates: string[];
  times: string[];
  selectedSlots: Set<string>;
  summary: EventSummary;
  editable: boolean;
  onMouseDownCell: (slotKey: string) => void;
  onMouseEnterCell: (slotKey: string) => void;
  onHoverSlot: (slotKey: string | null) => void;
}) {
  return (
    <div
      className="grid min-w-[720px] gap-2"
      style={{ gridTemplateColumns: `88px repeat(${dates.length}, minmax(112px, 1fr))` }}
      onMouseLeave={() => onHoverSlot(null)}
    >
      <div />
      {dates.map((date) => (
        <div key={date} className="px-2 pb-2 text-center text-sm font-semibold text-slate-600">
          {date}
        </div>
      ))}

      {times.map((time) => (
        <GridRow
          key={time}
          time={time}
          dates={dates}
          selectedSlots={selectedSlots}
          summary={summary}
          editable={editable}
          onMouseDownCell={onMouseDownCell}
          onMouseEnterCell={onMouseEnterCell}
          onHoverSlot={onHoverSlot}
        />
      ))}
    </div>
  );
}

function GridRow({
  time,
  dates,
  selectedSlots,
  summary,
  editable,
  onMouseDownCell,
  onMouseEnterCell,
  onHoverSlot
}: {
  time: string;
  dates: string[];
  selectedSlots: Set<string>;
  summary: EventSummary;
  editable: boolean;
  onMouseDownCell: (slotKey: string) => void;
  onMouseEnterCell: (slotKey: string) => void;
  onHoverSlot: (slotKey: string | null) => void;
}) {
  return (
    <>
      <div className="sticky left-0 flex items-center rounded-2xl bg-[#f3ecdc] px-3 py-3 text-sm font-medium text-slate-500">
        {time}
      </div>
      {dates.map((date) => {
        const slotKey = `${date}T${time}`;
        const isSelected = selectedSlots.has(slotKey);
        const count = summary.slotCounts[slotKey] ?? 0;
        const intensity = summary.maxCount > 0 ? count / summary.maxCount : 0;
        const backgroundColor = editable
          ? isSelected
            ? "rgba(244, 109, 67, 0.85)"
            : "rgba(255, 255, 255, 0.7)"
          : `rgba(94, 139, 126, ${0.08 + intensity * 0.92})`;
        const borderColor = editable
          ? isSelected
            ? "rgba(244, 109, 67, 1)"
            : "rgba(214, 211, 209, 0.85)"
          : "rgba(148, 163, 184, 0.25)";

        return (
          <button
            key={slotKey}
            type="button"
            aria-label={`${date} ${time} slot`}
            onMouseDown={() => onMouseDownCell(slotKey)}
            onMouseEnter={() => {
              onHoverSlot(slotKey);
              onMouseEnterCell(slotKey);
            }}
            className={`h-10 rounded-xl border transition ${
              editable ? "cursor-cell" : "cursor-default"
            }`}
            style={{
              backgroundColor,
              borderColor,
              color: editable && isSelected ? "#fff7ed" : "#334155"
            }}
          >
            {editable ? "" : count > 0 ? count : ""}
          </button>
        );
      })}
    </>
  );
}
