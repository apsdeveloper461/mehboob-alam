"use client";

import { formatDistanceToNow } from "date-fns";
import { LaptopMinimal, LogOut, ShieldCheck, ShieldOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { disableTwoStep, finishEnrolment, makeRecoveryCodes, signOutDevice, signOutEverywhere, signOutOthers, startEnrolment, type Enrolment } from "@/app/admin/security-actions";
import { ConfirmDialog, CopyButton } from "@/components/blocks/actions";
import { Section } from "@/components/blocks/page";
import { StatusBadge } from "@/components/blocks/status";
import { CodeField, FormMessage, SubmitButton, TextField, ZodForm } from "@/components/form";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import type { Session } from "@/lib/auth";
import type { FormState } from "@/lib/forms";
import { appCodeSchema, secondStepSchema } from "@/lib/schemas/public";
import type { TwoStepStatus } from "@/lib/two-step";

const ago = (iso: string) => formatDistanceToNow(new Date(iso), { addSuffix: true });

/* ---------------------------------------------------------------- Devices */

export function Devices({ sessions }: { sessions: Session[] }) {
  const others = sessions.filter((s) => !s.current).length;
  return (
    <Section
      title="Signed-in devices"
      description="Each browser you sign in on stays signed in for 14 days. Sign out any you don't recognise, or that you no longer use."
      footer={
        <div className="flex flex-wrap gap-2">
          <ConfirmDialog
            trigger={
              <Button variant="outline" disabled={others === 0}>
                Sign out every other device
              </Button>
            }
            title="Sign out every other device?"
            description="Every browser except this one is signed out at its next click. This one stays signed in."
            confirmLabel="Sign them out"
            destructive
            onConfirm={signOutOthers}
          />
          <ConfirmDialog
            trigger={
              <Button variant="ghost">
                <LogOut data-icon="inline-start" />
                Sign out everywhere
              </Button>
            }
            title="Sign out everywhere, this device too?"
            description="Every browser is signed out, including this one, and you go back to the sign-in page."
            confirmLabel="Sign out everywhere"
            destructive
            onConfirm={signOutEverywhere}
          />
        </div>
      }
    >
      <ItemGroup className="gap-2">
        {sessions.map((s) => (
          <Item key={s.id} variant="outline">
            <ItemMedia variant="icon">
              <LaptopMinimal />
            </ItemMedia>
            <ItemContent>
              <ItemTitle className="flex flex-wrap items-center gap-2">
                {s.device}
                {s.current && <StatusBadge tone="success">This device</StatusBadge>}
                {s.twoStep && <StatusBadge tone="info">Two-step</StatusBadge>}
              </ItemTitle>
              <ItemDescription>
                Signed in {ago(s.createdAt)} · last active {ago(s.lastSeenAt)}
              </ItemDescription>
            </ItemContent>
            {!s.current && (
              <ItemActions>
                <ConfirmDialog
                  trigger={
                    <Button variant="outline" size="sm">
                      Sign out
                    </Button>
                  }
                  title={`Sign out ${s.device}?`}
                  description="That browser is signed out at its next click and has to sign in again."
                  confirmLabel="Sign it out"
                  destructive
                  onConfirm={() => signOutDevice(s.id)}
                />
              </ItemActions>
            )}
          </Item>
        ))}
      </ItemGroup>
    </Section>
  );
}

/* -------------------------------------------------------- Two-step sign-in */

function RecoveryCodes({ codes }: { codes: string[] }) {
  return (
    <Alert>
      <ShieldCheck aria-hidden="true" />
      <AlertTitle>Save these recovery codes now</AlertTitle>
      <AlertDescription className="flex flex-col gap-3">
        <p>If you lose your phone, each one signs you in once instead of a code. They won&rsquo;t be shown again. Keep them in your password manager.</p>
        <ul className="grid grid-cols-2 gap-x-6 gap-y-1 font-mono text-base text-foreground sm:grid-cols-5" aria-label="Recovery codes">
          {codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <CopyButton text={codes.join("\n")} label="Copy the codes" variant="outline" size="sm" className="self-start" />
      </AlertDescription>
    </Alert>
  );
}

const codesFrom = (state: FormState) => state.values?.recovery?.split(" ").filter(Boolean) ?? [];

export function TwoStep({ status, usedRecovery }: { status: TwoStepStatus; usedRecovery: boolean }) {
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [starting, start] = useTransition();
  const router = useRouter();
  /** Puts the recovery codes on screen first, then refreshes the page around them. */
  const showCodes = (state: FormState) => {
    setCodes(codesFrom(state));
    setEnrolment(null);
    router.refresh();
  };

  const begin = () =>
    start(async () => {
      const result = await startEnrolment();
      if ("error" in result) toast.error(result.error);
      else setEnrolment(result);
    });

  return (
    <Section
      title="Two-step sign-in"
      description="After your password, a 6-digit code from an authenticator app on your phone (Google Authenticator, 1Password, Authy or similar). Someone who learns your password still can't get in."
      action={status.on ? <StatusBadge tone="success">On</StatusBadge> : <StatusBadge tone="warning">Off</StatusBadge>}
    >
      <div className="flex flex-col gap-6">
        {usedRecovery && status.on && (
          <Alert>
            <ShieldCheck aria-hidden="true" />
            <AlertTitle>You signed in with a recovery code</AlertTitle>
            <AlertDescription>That code is used up. If your phone is lost, turn two-step sign-in off below with another recovery code, then set it up again on your new phone.</AlertDescription>
          </Alert>
        )}
        {status.on && !status.readable && (
          <Alert variant="destructive">
            <ShieldOff aria-hidden="true" />
            <AlertTitle>Codes from the app can&rsquo;t be checked</AlertTitle>
            <AlertDescription>The Supabase secret key has changed since this was set up. Recovery codes still work: use one below to turn it off, then set it up again.</AlertDescription>
          </Alert>
        )}

        {codes.length > 0 && <RecoveryCodes codes={codes} />}

        {status.on ? (
          <>
            <p className="text-muted-foreground">
              On since {new Date(status.since!).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. {status.recoveryLeft} of 10 recovery codes left.
            </p>
            <div className="grid gap-6 lg:grid-cols-2">
              <ZodForm schema={appCodeSchema} action={makeRecoveryCodes} onSuccess={showCodes} className="gap-4">
                <CodeField name="code" label="New recovery codes" description="Type a code from your app. The old recovery codes stop working." />
                <FormMessage />
                <SubmitButton variant="outline" pendingLabel="Making codes" className="self-start">
                  Make new recovery codes
                </SubmitButton>
              </ZodForm>
              <ZodForm schema={secondStepSchema} action={disableTwoStep} className="gap-4">
                <TextField name="code" label="Turn it off" description="Type a code from your app, or a recovery code." autoComplete="off" maxLength={20} />
                <FormMessage />
                <SubmitButton variant="destructive" pendingLabel="Turning off" className="self-start">
                  Turn off two-step sign-in
                </SubmitButton>
              </ZodForm>
            </div>
          </>
        ) : enrolment ? (
          <div className="grid gap-6 md:grid-cols-[auto_1fr] md:items-start">
            {/* The QR code is drawn on the server from the secret; it contains no script. */}
            <div className="size-44 rounded-lg border bg-white p-2 [&_svg]:size-full" aria-label="QR code for your authenticator app" role="img" dangerouslySetInnerHTML={{ __html: enrolment.qr }} />
            <div className="flex flex-col gap-4">
              <ol className="list-decimal pl-5 leading-relaxed text-muted-foreground marker:text-foreground">
                <li>In your authenticator app, add an account and scan this QR code.</li>
                <li>
                  Can&rsquo;t scan? Type this key instead: <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">{enrolment.secret}</code>
                </li>
                <li>Type the 6-digit code the app shows.</li>
              </ol>
              <ZodForm
                schema={appCodeSchema}
                action={finishEnrolment}
                onSuccess={showCodes}
                className="gap-4"
              >
                <CodeField name="code" label="Code from the app" autoFocus />
                <FormMessage />
                <div className="flex flex-wrap gap-2">
                  <SubmitButton pendingLabel="Checking">Turn on two-step sign-in</SubmitButton>
                  <Button type="button" variant="ghost" onClick={() => setEnrolment(null)}>
                    Cancel
                  </Button>
                </div>
              </ZodForm>
            </div>
          </div>
        ) : (
          <Button onClick={begin} disabled={starting} className="self-start">
            {starting ? <Spinner data-icon="inline-start" /> : <ShieldCheck data-icon="inline-start" />}
            Set up two-step sign-in
          </Button>
        )}
      </div>
    </Section>
  );
}
