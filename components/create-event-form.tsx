"use client";

import { FormEvent, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type FormState = {
  title: string;
  startDate: string;
  endDate: string;
  timezone: string;
};

const defaultStart = new Date();
const today = `${defaultStart.getFullYear()}-${String(defaultStart.getMonth() + 1).padStart(2, "0")}-${String(defaultStart.getDate()).padStart(2, "0")}`;

export function CreateEventForm() {
  const router = useRouter();
  const [form, setForm] = useState<FormState>({
    title: "",
    startDate: today,
    endDate: today,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Seoul"
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rangeError = useMemo(() => {
    if (!form.startDate || !form.endDate) {
      return null;
    }

    const start = new Date(`${form.startDate}T00:00:00Z`).getTime();
    const end = new Date(`${form.endDate}T00:00:00Z`).getTime();
    const diff = Math.floor((end - start) / 86_400_000);

    if (diff < 0) {
      return "종료일은 시작일보다 빠를 수 없습니다.";
    }

    if (diff >= 7) {
      return "날짜 범위는 최대 7일입니다.";
    }

    return null;
  }, [form.endDate, form.startDate]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (rangeError) {
      setError(rangeError);
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? "이벤트 생성에 실패했습니다.");
      }

      router.push(`/e/${payload.event.slug}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "이벤트 생성에 실패했습니다.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="glass-card rounded-[2rem] border border-stone-200/80 p-6 shadow-card md:p-8">
      <div className="mb-8 space-y-3">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-coral">Create Event</p>
        <h2 className="text-3xl font-semibold tracking-tight text-ink">새 일정 보드 만들기</h2>
        <p className="text-sm leading-7 text-slate-600">
          일일 시간대는 08:00-20:00, 슬롯은 30분으로 고정됩니다.
        </p>
      </div>

      <form className="space-y-5" onSubmit={onSubmit}>
        <Field label="이벤트 제목" htmlFor="title">
          <input
            id="title"
            required
            value={form.title}
            onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
            className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-base text-ink shadow-sm"
            placeholder="예: Product Sync"
          />
        </Field>

        <div className="grid gap-5 md:grid-cols-2">
          <Field label="시작일" htmlFor="startDate">
            <input
              id="startDate"
              type="date"
              required
              value={form.startDate}
              onChange={(event) =>
                setForm((current) => ({ ...current, startDate: event.target.value }))
              }
              className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-base text-ink shadow-sm"
            />
          </Field>
          <Field label="종료일" htmlFor="endDate">
            <input
              id="endDate"
              type="date"
              required
              value={form.endDate}
              onChange={(event) =>
                setForm((current) => ({ ...current, endDate: event.target.value }))
              }
              className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-base text-ink shadow-sm"
            />
          </Field>
        </div>

        <Field label="타임존" htmlFor="timezone">
          <input
            id="timezone"
            required
            value={form.timezone}
            onChange={(event) => setForm((current) => ({ ...current, timezone: event.target.value }))}
            className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-base text-ink shadow-sm"
            placeholder="Asia/Seoul"
          />
        </Field>

        {(rangeError || error) && (
          <p className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error ?? rangeError}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-2xl bg-ink px-5 py-4 text-base font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-400"
        >
          {submitting ? "생성 중..." : "이벤트 만들기"}
        </button>
      </form>
    </section>
  );
}

function Field({
  label,
  htmlFor,
  children
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} className="block space-y-2">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      {children}
    </label>
  );
}
