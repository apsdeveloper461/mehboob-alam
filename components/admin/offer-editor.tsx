"use client";

import { saveSection } from "@/app/admin/actions";
import { sectionSchemas, type Offer, type OfferPackage } from "@/lib/content/schema";
import { Editor, Lines, SelectField, SwitchField, TagsField, TextArea, TextField, useField } from "./form";
import { Panel } from "./panel";
import { Sortable } from "./sortable";

/** Everything on /hire: the packages and prices, and the words around them. */
export function OfferEditor({ initial, base }: { initial: Offer; base: string }) {
  return (
    <Editor initial={initial} base={base} schema={sectionSchemas.offer} save={(b, v) => saveSection("offer", b, v)}>
      <Panel title="Top of the page" hint="The heading also goes into the page title in search results.">
        <TextField path="title" label="Heading" />
        <TextArea path="intro" label="Introduction" rows={2} />
        <TextArea path="description" label="Description for search results" rows={2} counter={155} />
        <TextField path="homeLine" label="Line on the home page" hint="Shown under the services on the home page, beside the button to this page. Empty hides it." />
      </Panel>
      <Panel title="Above the packages">
        <TextField path="packagesHeading" label="Heading" />
        <TextArea path="packagesIntro" label="Introduction" rows={2} />
        <TextField path="launchNote" label="Launch price note" hint="Shown in bold. Empty hides it." />
        <TextField path="mainLabel" label="Label on the main package" hint="Shown on the package marked as the one most clients start with." />
        <TextField path="chooseLabel" label="Word before a package name for screen readers" hint={'Clicking anywhere on a package opens the form with it picked. Screen readers announce the link as, for example, "Choose Website + AI".'} />
      </Panel>
      <Panel title="First paid step for bigger projects" hint="The box above the packages.">
        <PlanFields path="productPlan" />
        <TextField path="productPlan.credit" label="What happens to the money" />
      </Panel>
      <Groups />
      <Panel title="Monthly plans" hint="The two boxes under the packages. Their prices are also offered in the CRM.">
        <TextField path="ongoingHeading" label="Heading" />
        <h3 className="pt-2 text-base font-semibold">Care plan</h3>
        <PlanFields path="carePlan" />
        <h3 className="pt-2 text-base font-semibold">Monthly developer</h3>
        <PlanFields path="monthlyDeveloper" />
      </Panel>
      <Clients />
      <Panel title="Free website check">
        <TextField path="checkHeading" label="Heading" />
        <TextArea path="checkIntro" label="Introduction" rows={2} />
      </Panel>
      <Steps />
      <Panel title="Booking and recent work">
        <TextField path="bookHeading" label="Booking heading" />
        <TextArea path="bookIntro" label="Booking introduction" rows={2} hint="The call length itself is set on Cal.com." />
        <TextField path="proofHeading" label="Recent work heading" />
      </Panel>
      <Questions />
    </Editor>
  );
}

function PlanFields({ path }: { path: string }) {
  return (
    <div className="space-y-4">
      <TextField path={`${path}.name`} label="Name" />
      <TextArea path={`${path}.gets`} label="What the client gets" rows={2} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField path={`${path}.price`} label="Price now" hint='For example "$150" or "from $1,500 a month".' />
        <TextField path={`${path}.regular`} label="Regular price" hint="Shown crossed out. Empty hides it." />
      </div>
    </div>
  );
}

const newPackage = (): OfferPackage => ({
  id: `package-${crypto.randomUUID().slice(0, 4)}`,
  name: "",
  audience: "",
  gets: "",
  includes: [],
  time: "",
  price: "",
  regular: "",
  payment: "half",
  main: false,
});

function Groups() {
  const [groups, set] = useField<Offer["groups"]>("groups");
  return (
    <Panel
      title="Packages"
      hint="Each group is a list on the page. The CRM, proposals, the contact form and the email agents use these names and prices too, so a renamed package is no longer matched on older leads."
    >
      <Sortable items={groups} onChange={set} noun="group" label={(g) => g.title} addLabel="Add a group" max={4} create={() => ({ title: "", intro: "", packages: [newPackage()] })}>
        {(_, g) => (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <TextField path={`groups.${g}.title`} label="Group name" />
              <TextField path={`groups.${g}.intro`} label="Line beside it" />
            </div>
            <Packages group={g} />
          </div>
        )}
      </Sortable>
    </Panel>
  );
}

function Packages({ group }: { group: number }) {
  const path = `groups.${group}.packages`;
  const [packages, set] = useField<OfferPackage[]>(path);
  return (
    <div className="border-l-4 border-line pl-4">
      <h3 className="mb-3 text-base font-semibold">Packages in this group</h3>
      <Sortable items={packages} onChange={set} noun="package" label={(p) => p.name} addLabel="Add a package" max={8} create={newPackage}>
        {(_, i) => (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <TextField path={`${path}.${i}.name`} label="Name" />
              <TextField path={`${path}.${i}.id`} label="Link name" hint="Lowercase with hyphens. The page links to it as /hire#link-name." />
            </div>
            <TextField path={`${path}.${i}.audience`} label="Who it is for" />
            <TextArea path={`${path}.${i}.gets`} label="What the client gets" rows={2} />
            <Lines path={`${path}.${i}.includes`} label="What is included" hint="One point per line, up to 8." />
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <TextField path={`${path}.${i}.price`} label="Price now" hint='Start with "from " for a starting price.' />
              <TextField path={`${path}.${i}.regular`} label="Regular price" hint="Shown crossed out." />
              <TextField path={`${path}.${i}.time`} label="Time to deliver" />
              <SelectField
                path={`${path}.${i}.payment`}
                label="Payment"
                options={[
                  ["half", "Half to start, half on delivery"],
                  ["thirds", "Three parts"],
                ]}
              />
            </div>
            <SwitchField path={`${path}.${i}.main`} label="Most clients start here" hint="Adds the label set above the packages." />
          </div>
        )}
      </Sortable>
    </div>
  );
}

function Clients() {
  const [clients, set] = useField<Offer["clients"]>("clients");
  const [groups] = useField<Offer["groups"]>("groups");
  const options: [string, string][] = [["", "No link"], ...groups.flatMap((g) => g.packages.map((p) => [p.id, p.name || p.id] as [string, string]))];
  return (
    <Panel title="Who I build for" hint="Each card names a kind of client, their problem and the package that answers it.">
      <TextField path="clientsHeading" label="Heading" />
      <TextArea path="clientsIntro" label="Introduction" rows={2} />
      <TagsField path="industries" label="Fields worked in" hint="Added after the introduction as one sentence." />
      <Sortable items={clients} onChange={set} noun="card" label={(c) => c.who} addLabel="Add a card" max={9} create={() => ({ who: "", problem: "", package: "" })}>
        {(_, i) => (
          <div className="grid gap-4 md:grid-cols-[1fr_1.5fr_1fr]">
            <TextField path={`clients.${i}.who`} label="Client" />
            <TextField path={`clients.${i}.problem`} label="Their problem" />
            <SelectField path={`clients.${i}.package`} label="Package" options={options} />
          </div>
        )}
      </Sortable>
    </Panel>
  );
}

function Steps() {
  const [steps, set] = useField<Offer["steps"]>("steps");
  return (
    <Panel title="How a project runs" hint="Numbered in this order.">
      <TextField path="stepsHeading" label="Heading" />
      <Sortable items={steps} onChange={set} noun="step" label={(s) => s.title} addLabel="Add a step" max={6} create={() => ({ title: "", body: "" })}>
        {(_, i) => (
          <div className="space-y-4">
            <TextField path={`steps.${i}.title`} label="Step" />
            <TextArea path={`steps.${i}.body`} label="Description" rows={2} />
          </div>
        )}
      </Sortable>
    </Panel>
  );
}

function Questions() {
  const [questions, set] = useField<Offer["questions"]>("questions");
  return (
    <Panel title="Questions clients ask">
      <TextField path="questionsHeading" label="Heading" />
      <Sortable items={questions} onChange={set} noun="question" label={(q) => q.q} addLabel="Add a question" max={12} create={() => ({ q: "", a: "" })}>
        {(_, i) => (
          <div className="space-y-4">
            <TextField path={`questions.${i}.q`} label="Question" />
            <TextArea path={`questions.${i}.a`} label="Answer" rows={3} />
          </div>
        )}
      </Sortable>
    </Panel>
  );
}
