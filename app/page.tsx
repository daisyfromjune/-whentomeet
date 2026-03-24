import { CreateEventForm } from "@/components/create-event-form";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-12 px-6 py-10 lg:px-10">
      <section className="grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
        <div className="space-y-8">
          <div className="inline-flex rounded-full border border-stone-300/70 bg-white/70 px-4 py-2 text-sm font-medium text-slate-600 shadow-sm">
            WhenToMeet Modern MVP
          </div>
          <div className="space-y-5">
            <h1 className="max-w-3xl text-5xl font-semibold leading-tight tracking-tight text-ink md:text-6xl">
              로그인 없이 바로 미팅 시간을 모으는 일정 보드
            </h1>
            <p className="max-w-2xl text-lg leading-8 text-slate-600">
              제목, 날짜 범위, 타임존만 정하면 공유 링크가 생성됩니다. 참가자는 이름만 입력하고 바로
              가능한 시간을 칠할 수 있습니다.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <FeatureCard title="빠른 생성" body="60초 이내 이벤트 생성과 공유 링크 발급." />
            <FeatureCard title="익명 참여" body="계정 없이 표시 이름만으로 Join." />
            <FeatureCard title="즉시 집계" body="겹치는 시간과 추천 슬롯을 바로 확인." />
          </div>
        </div>
        <CreateEventForm />
      </section>
    </main>
  );
}

function FeatureCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="glass-card rounded-3xl border border-stone-200/80 p-5 shadow-card">
      <p className="text-sm font-semibold uppercase tracking-[0.18em] text-coral">{title}</p>
      <p className="mt-3 text-sm leading-7 text-slate-600">{body}</p>
    </div>
  );
}
