"use client";

import { ArrowRightIcon, BriefcaseIcon, CalendarCheckIcon, DollarSignIcon, GlobeIcon, InboxIcon, MailIcon, PlusIcon, Trash2Icon, UserIcon, UsersIcon } from "lucide-react";
import { toast } from "sonner";
import { kitDemoAction } from "@/app/admin/kit-actions";
import { ActionButton, ConfirmDialog, CopyButton } from "@/components/blocks/actions";
import { AreaChartCard, BarChartCard, BarList, ColumnChart, DonutChartCard, LineChartCard } from "@/components/blocks/charts";
import { DatePicker, DateRangePicker } from "@/components/blocks/date-picker";
import { FoldingSection } from "@/components/blocks/folding-section";
import { SelectBox } from "@/components/blocks/select-box";
import { useState } from "react";
import { DataTable, SortHeader, type ColumnDef } from "@/components/blocks/data-table";
import { EmptyState, Section, StatCard, StatGrid } from "@/components/blocks/page";
import { CalendarSkeleton, DashboardSkeleton, SkeletonText } from "@/components/blocks/skeletons";
import { StatusBadge } from "@/components/blocks/status";
import { CheckboxField, DateField, PasswordField, RadioField, SelectField, SubmitButton, SwitchField, TextareaField, TextField, ZodForm } from "@/components/form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { kitDemoSchema } from "@/lib/kit-demo";

/** Every shared component on one page, with made-up data, to check the kit by eye. */

const months = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((month, i) => ({ month, leads: [12, 18, 15, 24, 31, 38][i], replies: [3, 5, 4, 8, 9, 13][i], won: [0, 1, 1, 2, 2, 4][i], revenue: [0, 600, 250, 1850, 1200, 3100][i] }));
const packages = [
  { name: "Fix & Finish", deals: 6 },
  { name: "Website + AI", deals: 9 },
  { name: "Custom App", deals: 3 },
  { name: "Care Plan", deals: 5 },
];

type Lead = { id: string; name: string; business: string; stage: "New" | "Replied" | "Proposal" | "Won" | "Lost"; value: number; next: string };
const leads: Lead[] = Array.from({ length: 26 }, (_, i) => ({
  id: String(i + 1),
  name: ["Sara Khan", "Omar Malik", "Lina Ortiz", "Ben Carter", "Aisha Noor", "Tom Reid"][i % 6] + (i > 5 ? ` ${i}` : ""),
  business: ["Bright Dental", "Malik Motors", "Ortiz Salon", "Carter Gym", "Noor Clinic", "Reid Cafe"][i % 6],
  stage: (["New", "Replied", "Proposal", "Won", "Lost"] as const)[i % 5],
  value: [250, 600, 1500, 600, 250][i % 5] * (1 + (i % 3)),
  next: `2027-01-${String((i % 27) + 1).padStart(2, "0")}`,
}));
const tone = { New: "neutral", Replied: "info", Proposal: "pending", Won: "success", Lost: "danger" } as const;
const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

const columns: ColumnDef<Lead, unknown>[] = [
  { accessorKey: "name", header: ({ column }) => <SortHeader column={column} label="Name" />, cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
  { accessorKey: "business", header: "Business" },
  { accessorKey: "stage", header: "Stage", cell: ({ row }) => <StatusBadge tone={tone[row.original.stage]}>{row.original.stage}</StatusBadge> },
  { accessorKey: "value", header: ({ column }) => <SortHeader column={column} label="Value" />, cell: ({ row }) => <span className="tabular-nums">{usd(row.original.value)}</span> },
  { accessorKey: "next", header: "Next step" },
];

const days = Array.from({ length: 14 }, (_, i) => ({ key: String(i), short: `${i + 1} Dec`, long: `${i + 1} December`, sent: [4, 7, 9, 3, 11, 8, 2, 10, 12, 6, 9, 5, 13, 8][i] }));

/** Controls that work outside a ZodForm: the shared dropdown and the date pickers. */
function Controls() {
  const [stage, setStage] = useState("");
  const [day, setDay] = useState("2027-01-06");
  const [range, setRange] = useState({ from: "2026-12-01", to: "2026-12-14" });
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Field>
        <FieldLabel htmlFor="kit-stage">SelectBox</FieldLabel>
        <SelectBox id="kit-stage" value={stage} onValueChange={setStage} options={[{ value: "", label: "Any stage" }, ...["New", "Replied", "Proposal", "Won"].map((s) => ({ value: s, label: s }))]} />
      </Field>
      <Field>
        <FieldLabel htmlFor="kit-day">DatePicker</FieldLabel>
        <DatePicker id="kit-day" value={day} onValueChange={setDay} />
      </Field>
      <Field>
        <FieldLabel htmlFor="kit-range">DateRangePicker</FieldLabel>
        <DateRangePicker id="kit-range" from={range.from} to={range.to} onValueChange={setRange} />
      </Field>
    </div>
  );
}

export function KitShowcase() {
  return (
    <div className="flex flex-col gap-8">
      <Section title="Buttons" description="shadcn variants plus the design system's tile buttons, which press down like a tile being set.">
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Default</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="destructive">Destructive</Button>
            <Button variant="link">Link</Button>
            <Button size="icon" variant="outline" aria-label="Add">
              <PlusIcon />
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-4 rounded-lg bg-night p-5">
            <Button variant="tile" size="xl">
              Book a free call
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
            <Button variant="tile-light" size="xl">
              See the prices
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Button variant="tile" size="xl">
              Book a free call
            </Button>
            <Button variant="line" size="xl">
              See my work
            </Button>
            <ActionButton variant="outline" action={async () => ({ ok: true, message: "Saved." })}>
              Action with toast
            </ActionButton>
            <CopyButton text="https://mehboobalam.vercel.app/hire" label="Copy link" />
          </div>
        </div>
      </Section>

      <Section title="Form kit" description="One Zod schema checks the form in the browser and again on the server. Try sending it empty.">
        <ZodForm schema={kitDemoSchema} action={kitDemoAction} feedback="toast" className="max-w-2xl">
          <FieldGroup>
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField name="name" label="Name" icon={UserIcon} autoComplete="name" />
              <TextField name="email" label="Email" type="email" icon={MailIcon} autoComplete="email" />
            </div>
            <PasswordField name="password" label="New password" autoComplete="new-password" description="At least 12 characters, with letters and numbers or symbols." />
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField name="website" label="Website" icon={GlobeIcon} inputMode="url" placeholder="yourbusiness.com" />
              <TextField name="budget" label="Budget" prefix="$" suffix="USD" inputMode="numeric" />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <SelectField
                name="package"
                label="Package"
                options={[
                  { value: "fix", label: "Fix & Finish" },
                  { value: "website", label: "Website + AI" },
                  { value: "app", label: "Custom App" },
                ]}
              />
              <DateField name="start" label="Start date" />
            </div>
            <RadioField
              name="contact"
              label="How should I get in touch?"
              orientation="horizontal"
              options={[
                { value: "email", label: "Email" },
                { value: "call", label: "A call" },
              ]}
            />
            <TextareaField name="notes" label="Notes" optional maxLength={500} rows={4} />
            <SwitchField name="newsletter" label="Monthly tips" description="One short email a month. Stop any time." />
            <CheckboxField name="terms" label="I agree to be contacted about this request." />
          </FieldGroup>
          <SubmitButton pendingLabel="Checking" className="self-start">
            Send
          </SubmitButton>
        </ZodForm>
      </Section>

      <Section title="Numbers and status">
        <div className="flex flex-col gap-6">
          <StatGrid>
            <StatCard label="New leads" value="38" icon={UsersIcon} trend={{ value: "23%", direction: "up" }} detail="This month, against last month" />
            <StatCard label="Calls booked" value="9" icon={CalendarCheckIcon} trend={{ value: "2", direction: "up" }} detail="8 is the monthly target" />
            <StatCard label="Revenue" value="$3,100" icon={DollarSignIcon} trend={{ value: "0%", direction: "flat" }} detail="Paid this month" />
            <StatCard label="Late invoices" value="1" icon={BriefcaseIcon} trend={{ value: "1", direction: "up", goodWhen: "down" }} detail="A reminder is waiting" />
          </StatGrid>
          <div className="flex flex-wrap gap-2">
            <StatusBadge tone="success">Paid</StatusBadge>
            <StatusBadge tone="warning">Due soon</StatusBadge>
            <StatusBadge tone="danger">Late</StatusBadge>
            <StatusBadge tone="info">Replied</StatusBadge>
            <StatusBadge tone="pending">Waiting</StatusBadge>
            <StatusBadge tone="neutral">Draft</StatusBadge>
            <Badge>Default</Badge>
            <Badge variant="outline">Outline</Badge>
          </div>
        </div>
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <AreaChartCard title="Leads and replies" description="Last six months" data={months} xKey="month" series={[{ key: "leads", label: "Leads" }, { key: "replies", label: "Replies" }]} />
        <BarChartCard title="Revenue" description="Paid each month" data={months} xKey="month" series={[{ key: "revenue", label: "Revenue" }]} format={usd} />
        <LineChartCard title="Deals won" data={months} xKey="month" series={[{ key: "won", label: "Won", color: 2 }]} />
        <DonutChartCard title="Deals by package" data={packages} nameKey="name" valueKey="deals" totalLabel="Deals" />
      </div>

      <Section title="Controls" description="The dropdown and date pickers for hand-built screens. Inside a ZodForm use SelectField and DateField.">
        <Controls />
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="ColumnChart" description="Columns inside a card you already have, with a target line and a table view.">
          <ColumnChart label="Messages sent each day" series={[{ key: "sent", label: "Messages" }]} data={days} target={{ value: 8, name: "Daily pace" }} height={180} />
        </Section>
        <Section title="BarList" description="A ranked list on one scale. Rows can link or filter.">
          <BarList rows={packages.map((p) => ({ key: p.name, label: p.name, value: p.deals }))} empty="No deals yet." />
        </Section>
      </div>

      <FoldingSection title="FoldingSection" description="A card that opens and closes, for long lists you edit one at a time.">
        <p className="text-muted-foreground">Templates and sequences use it.</p>
      </FoldingSection>

      <Section title="Data table" description="Search, sort, pages and a column picker. On phones each row becomes a card.">
        <DataTable
          data={leads}
          columns={columns}
          pageSize={8}
          searchPlaceholder="Search leads"
          searchText={(l) => `${l.name} ${l.business} ${l.stage}`}
          getRowId={(l) => l.id}
          card={(l) => (
            <Card size="sm">
              <CardHeader>
                <CardTitle>{l.name}</CardTitle>
                <CardDescription>{l.business}</CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between gap-3">
                <StatusBadge tone={tone[l.stage]}>{l.stage}</StatusBadge>
                <span className="font-medium tabular-nums">{usd(l.value)}</span>
              </CardContent>
            </Card>
          )}
        />
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Empty state">
          <EmptyState icon={InboxIcon} title="No leads yet" description="Add your first lead, or import a list you already have." action={<Button>Add a lead</Button>} />
        </Section>
        <Section title="Dialogs and toasts">
          <div className="flex flex-wrap gap-3">
            <ConfirmDialog
              trigger={
                <Button variant="destructive">
                  <Trash2Icon data-icon="inline-start" />
                  Delete lead
                </Button>
              }
              title="Delete Sara Khan?"
              description="Their history, emails and payments go too. This can't be undone."
              confirmLabel="Delete lead"
              onConfirm={async () => ({ ok: true, message: "Deleted. (Not really: this is the demo.)" })}
            />
            <Button variant="outline" onClick={() => toast.success("Saved.")}>
              Success toast
            </Button>
            <Button variant="outline" onClick={() => toast.error("That didn't work. Try again.")}>
              Error toast
            </Button>
          </div>
        </Section>
      </div>

      <Section title="Loading skeleton" description="What a page shows while its data loads. Every admin page has its own, drawn in its shape.">
        <Tabs defaultValue="skeleton">
          <TabsList>
            <TabsTrigger value="skeleton">Dashboard</TabsTrigger>
            <TabsTrigger value="text">Text</TabsTrigger>
            <TabsTrigger value="calendar">Calendar</TabsTrigger>
          </TabsList>
          <TabsContent value="skeleton" className="pt-4">
            <DashboardSkeleton />
          </TabsContent>
          <TabsContent value="text" className="flex flex-col gap-4 pt-4">
            <SkeletonText lines={1} size="display" className="w-72" />
            <SkeletonText lines={3} />
          </TabsContent>
          <TabsContent value="calendar" className="pt-4">
            <Card className="py-0">
              <CalendarSkeleton />
            </Card>
          </TabsContent>
        </Tabs>
      </Section>
    </div>
  );
}
