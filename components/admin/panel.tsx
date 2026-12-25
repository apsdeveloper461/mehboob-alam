export function PageTitle({ title, children, actions }: { title: string; children?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div>
        <h1 className="display-sm text-4xl">{title}</h1>
        {children && <p className="mt-2 max-w-[62ch] text-base text-ink-soft">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </header>
  );
}

export function Panel({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="mb-6 rounded-lg bg-paper p-5 md:p-7">
      <h2 className="text-xl font-bold">{title}</h2>
      {hint && <p className="mt-1 max-w-[62ch] text-base text-ink-soft">{hint}</p>}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}
