"use client";

import Link from "next/link";
import { EyeOffIcon, MailIcon, MapPinnedIcon, PhoneIcon, SearchIcon, UserPlusIcon } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { addFoundLeadsAction, saveFinderLimitAction, searchFinderAction, skipPlaceAction } from "@/app/admin/finder-actions";
import { EmptyState } from "@/components/blocks/page";
import { SelectBox } from "@/components/blocks/select-box";
import { StatusBadge } from "@/components/blocks/status";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import type { AddReport, FinderRow, FinderSearch, SiteFindings } from "@/lib/crm/finder";
import { REGIONS } from "@/lib/crm/finder-parse";

type Check = { state: "waiting" } | { state: "checking" } | { state: "done"; findings: SiteFindings } | { state: "failed"; error: string; blocked?: boolean };
type Row = FinderRow & { check: Check | null; added?: boolean };
type Search = { id: number; what: string; place: string; region: string; next: string };

const REGION_KEY = "finder-region";

type CheckAnswer = { ok: true; findings: SiteFindings } | { ok: false; error: string };
/** Reads one website through the finder's route, so several can run at once. */
async function readSite(website: string): Promise<CheckAnswer> {
  try {
    const response = await fetch("/admin/crm/finder/check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ website }) });
    return (await response.json()) as CheckAnswer;
  } catch {
    return { ok: false, error: "The check didn't finish." };
  }
}
const AT_ONCE = 4;
const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/** Whether a row can be added: it has a website, the CRM doesn't know it, and its site has been read. */
const ready = (row: Row) => !row.leadId && !row.added && (row.check?.state === "done" || row.check?.state === "failed");

export function LeadFinder({ used: usedAtStart, limit, sequences, recent }: { used: number; limit: number; sequences: { id: number; name: string }[]; recent: FinderSearch[] }) {
  const [what, setWhat] = useState("");
  const [place, setPlace] = useState("");
  const [region, setRegion] = useState("GB");
  const [search, setSearch] = useState<Search | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [hidden, setHidden] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [emailChoice, setEmailChoice] = useState<Record<string, string>>({});
  const [used, setUsed] = useState(usedAtStart);
  const [error, setError] = useState("");
  const [sequenceId, setSequenceId] = useState("");
  const [report, setReport] = useState<AddReport | null>(null);
  const [searching, startSearch] = useTransition();
  const [adding, startAdd] = useTransition();
  // Each search gets a number, so site checks from an older search can't land on a newer one.
  const round = useRef(0);

  useEffect(() => {
    const saved = localStorage.getItem(REGION_KEY);
    if (saved !== null && (saved === "" || REGIONS.some((r) => r[0] === saved))) setRegion(saved);
  }, []);

  const patch = (placeId: string, change: Partial<Row>) => setRows((all) => all.map((r) => (r.placeId === placeId ? { ...r, ...change } : r)));

  async function checkSites(list: Row[], forRound: number) {
    const queue = list.filter((r) => r.check?.state === "waiting");
    let next = 0;
    const worker = async () => {
      while (next < queue.length) {
        const row = queue[next++];
        if (round.current !== forRound) return;
        patch(row.placeId, { check: { state: "checking" } });
        const answer = await readSite(row.website);
        if (round.current !== forRound) return;
        if (answer.ok && answer.findings.ok) {
          patch(row.placeId, { check: { state: "done", findings: answer.findings } });
          // Businesses with an email are ticked for you; untick any you don't want.
          if (answer.findings.emails.length) setSelected((s) => new Set(s).add(row.placeId));
        } else if (answer.ok) patch(row.placeId, { check: { state: "failed", error: answer.findings.error ?? "", blocked: answer.findings.blocked } });
        else patch(row.placeId, { check: { state: "failed", error: answer.error } });
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, worker));
  }

  const toRows = (found: FinderRow[]): Row[] => found.map((r) => ({ ...r, check: r.website && !r.leadId ? { state: "waiting" } : null }));

  function runSearch(input: { what: string; place: string; region: string }) {
    setError("");
    setReport(null);
    startSearch(async () => {
      const answer = await searchFinderAction(input);
      if (!answer.ok) return setError(answer.error);
      const mine = ++round.current;
      const fresh = toRows(answer.rows);
      setSearch({ id: answer.searchId, ...input, next: answer.nextPageToken });
      setRows(fresh);
      setHidden(answer.hidden);
      setSelected(new Set());
      setEmailChoice({});
      setUsed(answer.used);
      localStorage.setItem(REGION_KEY, input.region);
      void checkSites(fresh, mine);
    });
  }

  function loadMore() {
    if (!search?.next) return;
    setError("");
    startSearch(async () => {
      const answer = await searchFinderAction({ what: search.what, place: search.place, region: search.region, pageToken: search.next, searchId: search.id });
      if (!answer.ok) return setError(answer.error);
      const known = new Set(rows.map((r) => r.placeId));
      const fresh = toRows(answer.rows.filter((r) => !known.has(r.placeId)));
      setSearch({ ...search, next: answer.nextPageToken });
      setRows((all) => [...all, ...fresh]);
      setHidden((h) => h + answer.hidden);
      setUsed(answer.used);
      void checkSites(fresh, round.current);
    });
  }

  function hide(row: Row) {
    startAdd(async () => {
      const answer = await skipPlaceAction(row.placeId);
      if (!answer.ok) return void toast.error(answer.error);
      setRows((all) => all.filter((r) => r.placeId !== row.placeId));
      setSelected((s) => {
        const next = new Set(s);
        next.delete(row.placeId);
        return next;
      });
      setHidden((h) => h + 1);
      toast.success(`${row.name} won't show again.`);
    });
  }

  function addSelected() {
    if (!search) return;
    const picked = rows.filter((r) => selected.has(r.placeId) && ready(r));
    const leads = picked.map((r) => {
      if (r.check?.state === "done") {
        const f = r.check.findings;
        return {
          placeId: r.placeId,
          business: f.business || host(f.link),
          link: f.link,
          email: emailChoice[r.placeId] ?? f.emails[0] ?? "",
          phone: f.phone,
          score: f.score,
          problems: f.problems.map((p) => ({ title: p.title, detail: p.detail })),
        };
      }
      const failed = r.check?.state === "failed" ? r.check : null;
      return {
        placeId: r.placeId,
        business: host(r.website),
        link: r.website,
        email: "",
        phone: "",
        score: failed?.blocked ? null : 0,
        problems: failed?.blocked ? [] : [{ title: "The site couldn't be reached", detail: failed?.error || "It didn't answer when checked." }],
      };
    });
    startAdd(async () => {
      const answer = await addFoundLeadsAction({ leads, what: search.what, place: search.place, region: search.region, sequenceId: sequenceId ? Number(sequenceId) : null });
      if (!answer.ok) return void toast.error(answer.error);
      const done = new Set(answer.report.addedPlaceIds);
      setRows((all) => all.map((r) => (done.has(r.placeId) ? { ...r, added: true } : r)));
      setSelected(new Set());
      setReport(answer.report);
      const { added, started } = answer.report;
      toast.success(`${added} lead${added === 1 ? "" : "s"} added${started ? `, ${started} started on the sequence` : ""}.`);
    });
  }

  const pickable = rows.filter(ready);
  const picked = pickable.filter((r) => selected.has(r.placeId));
  const withEmail = pickable.filter((r) => r.check?.state === "done" && r.check.findings.emails.length);
  const checking = rows.filter((r) => r.check?.state === "waiting" || r.check?.state === "checking").length;
  const full = used >= limit;

  return (
    <div className="flex flex-col gap-6">
      <form
        className="rounded-xl border bg-card p-4 sm:p-5"
        onSubmit={(e) => {
          e.preventDefault();
          runSearch({ what, place, region });
        }}
      >
        <FieldGroup className="gap-4">
          <div className="grid gap-4 md:grid-cols-[1fr_1fr_14rem]">
            <Field>
              <FieldLabel htmlFor="finder-what">Kind of business</FieldLabel>
              <Input id="finder-what" value={what} onChange={(e) => setWhat(e.target.value)} placeholder="Dentists" maxLength={80} required />
            </Field>
            <Field>
              <FieldLabel htmlFor="finder-place">Town or area</FieldLabel>
              <Input id="finder-place" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Manchester" maxLength={80} required />
            </Field>
            <Field>
              <FieldLabel htmlFor="finder-region">Country</FieldLabel>
              <SelectBox id="finder-region" value={region} onValueChange={setRegion} options={[{ value: "", label: "Anywhere" }, ...REGIONS.map(([value, label]) => ({ value, label }))]} />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={searching || full}>
              {searching ? <Spinner data-icon="inline-start" /> : <SearchIcon data-icon="inline-start" />}
              {searching ? "Searching" : "Find businesses"}
            </Button>
            <Usage used={used} limit={limit} />
            <LimitDialog limit={limit} />
          </div>
          {recent.length > 0 && !search && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">Search again:</span>
              {recent.map((r) => (
                <Button
                  key={r.id}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setWhat(r.what);
                    setPlace(r.place);
                    setRegion(r.region);
                  }}
                >
                  {r.what} in {r.place}
                </Button>
              ))}
            </div>
          )}
        </FieldGroup>
      </form>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>The search didn&rsquo;t work</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!search && !error && (
        <EmptyState
          icon={MapPinnedIcon}
          title="Find businesses to contact"
          description="Search a kind of business in a town. Each one's website is read for an email and checked for problems, so you can pick who to add and what to say."
        />
      )}

      {search && (
        <section aria-labelledby="finder-results" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="finder-results" className="text-lg font-bold">
                {rows.length} {search.what} in {search.place}
              </h2>
              <p className="text-sm text-muted-foreground">
                {checking > 0 ? `Reading ${checking} website${checking === 1 ? "" : "s"}…` : `${withEmail.length} with an email, ${rows.filter((r) => !r.website).length} without a website.`}
                {hidden > 0 && ` ${hidden} hidden because you said no before.`}
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" disabled={!withEmail.length} onClick={() => setSelected(new Set(withEmail.map((r) => r.placeId)))}>
              Tick all with an email
            </Button>
          </div>

          {rows.length === 0 ? (
            <EmptyState icon={SearchIcon} title="Nothing new here" description="Google found no businesses you haven't seen. Try a nearby town or another word for the business." />
          ) : (
            <ItemGroup className="gap-2">
              {rows.map((row) => (
                <ResultRow
                  key={row.placeId}
                  row={row}
                  checked={selected.has(row.placeId)}
                  onCheck={(on) =>
                    setSelected((s) => {
                      const next = new Set(s);
                      if (on) next.add(row.placeId);
                      else next.delete(row.placeId);
                      return next;
                    })
                  }
                  email={emailChoice[row.placeId]}
                  onEmail={(email) => setEmailChoice((c) => ({ ...c, [row.placeId]: email }))}
                  onHide={() => hide(row)}
                  busy={adding}
                />
              ))}
            </ItemGroup>
          )}

          {search.next && (
            <Button type="button" variant="outline" className="self-center" onClick={loadMore} disabled={searching || full}>
              {searching && <Spinner data-icon="inline-start" />}
              Show 20 more
            </Button>
          )}

          <p className="text-xs text-muted-foreground">
            Businesses from Google Maps. Only what each business&rsquo;s own website says is saved with a lead: Google&rsquo;s terms don&rsquo;t allow keeping its names, phone numbers or addresses, so
            the CRM keeps just Google&rsquo;s place ID, to never show you the same business twice.
          </p>

          <div className="sticky bottom-3 z-10 flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-lg sm:flex-row sm:items-end">
            <Field className="sm:max-w-xs">
              <FieldLabel htmlFor="finder-sequence">Then</FieldLabel>
              <SelectBox
                id="finder-sequence"
                value={sequenceId}
                onValueChange={setSequenceId}
                options={[{ value: "", label: "Just add them" }, ...sequences.map((s) => ({ value: String(s.id), label: `Start "${s.name}"` }))]}
              />
            </Field>
            <Button type="button" onClick={addSelected} disabled={adding || !picked.length} className="sm:ml-auto">
              {adding ? <Spinner data-icon="inline-start" /> : <UserPlusIcon data-icon="inline-start" />}
              Add {picked.length || ""} to leads
            </Button>
          </div>
          {sequenceId && (
            <FieldDescription>
              Start a sequence only for companies. In the UK, sole traders and partnerships need consent before automatic email: add those without one and write to them yourself.
            </FieldDescription>
          )}

          {report && (report.duplicates.length > 0 || report.problems.length > 0 || report.notStarted.length > 0) && (
            <Alert>
              <AlertTitle>
                Added {report.added}. Some weren&rsquo;t{report.notStarted.length ? " started or" : ""} added.
              </AlertTitle>
              <AlertDescription>
                <ul className="list-disc pl-5">
                  {report.duplicates.map((d) => (
                    <li key={`d-${d}`}>{d}: already in the CRM</li>
                  ))}
                  {[...report.problems, ...report.notStarted].map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}
        </section>
      )}
    </div>
  );
}

function Usage({ used, limit }: { used: number; limit: number }) {
  return (
    <div className="flex min-w-48 flex-1 flex-col gap-1.5 sm:max-w-xs">
      <Progress value={Math.min(100, (used / limit) * 100)} aria-label="Searches used this month" />
      <span className="text-xs text-muted-foreground">
        {used.toLocaleString("en-US")} of {limit.toLocaleString("en-US")} searches used this month. Each shows up to 20 businesses.
      </span>
    </div>
  );
}

function ResultRow({
  row,
  checked,
  onCheck,
  email,
  onEmail,
  onHide,
  busy,
}: {
  row: Row;
  checked: boolean;
  onCheck: (on: boolean) => void;
  email?: string;
  onEmail: (email: string) => void;
  onHide: () => void;
  busy: boolean;
}) {
  const id = `pick-${row.placeId}`;
  const check = row.check;
  return (
    <Item variant="outline" size="sm" className="items-start">
      <ItemMedia className="pt-0.5">
        <Checkbox id={id} checked={checked && ready(row)} disabled={!ready(row)} onCheckedChange={(v) => onCheck(Boolean(v))} aria-label={`Add ${row.name}`} />
      </ItemMedia>
      <ItemContent className="min-w-0 gap-1.5">
        <ItemTitle className="flex-wrap">
          <label htmlFor={id}>{row.name}</label>
          {row.added && <StatusBadge tone="success">Added</StatusBadge>}
          {!row.added && row.leadId && (
            <Badge asChild variant="secondary">
              <Link href={`/admin/crm/leads/${row.leadId}`}>In the CRM</Link>
            </Badge>
          )}
        </ItemTitle>
        <ItemDescription className="line-clamp-1">{row.address}</ItemDescription>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {row.website ? (
            <a href={row.website} target="_blank" rel="noopener noreferrer" className="truncate underline underline-offset-2">
              {host(row.website)}
            </a>
          ) : (
            <span className="text-muted-foreground">No website</span>
          )}
          {row.phone && (
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <PhoneIcon aria-hidden className="size-3.5" />
              {row.phone}
            </span>
          )}
        </div>
        {check && <Findings check={check} email={email} onEmail={onEmail} />}
        {!row.website && !row.leadId && <p className="text-sm text-muted-foreground">No website to read, so no email. If they look right, call them from Google Maps and add them yourself.</p>}
      </ItemContent>
      <ItemActions className="self-start">
        <Button asChild variant="ghost" size="icon" aria-label={`Open ${row.name} in Google Maps`} title="Open in Google Maps">
          <a href={row.mapsUrl} target="_blank" rel="noopener noreferrer">
            <MapPinnedIcon />
          </a>
        </Button>
        {!row.leadId && !row.added && (
          <Button type="button" variant="ghost" size="icon" onClick={onHide} disabled={busy} aria-label={`Not a fit: hide ${row.name}`} title="Not a fit: don't show again">
            <EyeOffIcon />
          </Button>
        )}
      </ItemActions>
    </Item>
  );
}

function Findings({ check, email, onEmail }: { check: Check; email?: string; onEmail: (email: string) => void }) {
  if (check.state === "waiting" || check.state === "checking")
    return (
      <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> {check.state === "waiting" ? "Waiting to read the website" : "Reading the website"}
      </span>
    );
  if (check.state === "failed")
    return check.blocked ? (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <StatusBadge tone="neutral">Not read</StatusBadge>
        <span className="text-muted-foreground">{check.error}</span>
      </div>
    ) : (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <StatusBadge tone="danger">Site check 0/100</StatusBadge>
        <span className="text-muted-foreground">{check.error || "The site couldn't be reached."} A broken site is a good reason to get in touch.</span>
      </div>
    );
  const f = check.findings;
  const score = f.score ?? 0;
  const tone = score >= 80 ? "success" : score >= 50 ? "warning" : "danger";
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={tone}>Site check {score}/100</StatusBadge>
        {f.emails.length === 0 ? (
          <span className="text-muted-foreground">No email on their site</span>
        ) : f.emails.length === 1 ? (
          <span className="inline-flex min-w-0 items-center gap-1">
            <MailIcon aria-hidden className="size-3.5 shrink-0" />
            <span className="truncate">{f.emails[0]}</span>
          </span>
        ) : (
          <SelectBox size="sm" value={email ?? f.emails[0]} onValueChange={onEmail} options={f.emails.map((e) => ({ value: e, label: e }))} aria-label="Email to use" />
        )}
      </div>
      {f.problems.length > 0 && <p className="text-muted-foreground">{f.problems.map((p) => p.title).join(", ")}</p>}
    </div>
  );
}

function LimitDialog({ limit }: { limit: number }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(String(limit));
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="link" size="sm" className="px-0">
          Change the limit
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Monthly search limit</DialogTitle>
          <DialogDescription>
            Google gives 1,000 of these searches free each month. Past that it charges for each one (its list price is about $35 per 1,000), so the finder stops at this number.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            // The dialog sits inside the search form in React's tree, so its submit mustn't reach that form.
            e.stopPropagation();
            start(async () => {
              const answer = await saveFinderLimitAction(value);
              if (!answer.ok) return void toast.error(answer.error);
              toast.success("Limit saved.");
              setOpen(false);
            });
          }}
        >
          <Field>
            <FieldLabel htmlFor="finder-limit">Searches a month</FieldLabel>
            <Input id="finder-limit" type="number" inputMode="numeric" min={1} max={100000} value={value} onChange={(e) => setValue(e.target.value)} required />
          </Field>
          <DialogFooter className="mt-4">
            <Button type="submit" disabled={pending}>
              {pending && <Spinner data-icon="inline-start" />}
              Save limit
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
