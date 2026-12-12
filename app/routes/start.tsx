import { env } from "cloudflare:workers";
import { Form, redirect } from "react-router";
import { z } from "zod";
import { ChipIcon } from "~/components/chip-icon";
import { PageShell } from "~/components/page-shell";
import { getDb } from "~/db/client";
import { d1AccountsRepo } from "~/db/repo.server";
import { cleanHandle } from "~/lib/goal";
import { type ClaimResult, claimHandle, ensureUser } from "~/server/accounts";
import { getSignedInPerson } from "~/server/session.server";
import type { Route } from "./+types/start";

export type StartProps = { signedIn: boolean; handle: string; error: string | null };

type Refusal = Extract<ClaimResult, { ok: false }>["reason"];

const MESSAGES: Record<Refusal, string> = {
  empty: "Write the name you want after buymeagpu.com/, using letters, numbers, - or _.",
  "too-short": "Use at least 3 characters.",
  reserved: "That name is used by the site. Try another.",
  taken: "That name is taken. Try another.",
  "already-has-handle": "You already have a page.",
  "no-user": "Please log in again.",
};

export function claimErrorMessage(reason: Refusal): string {
  return MESSAGES[reason];
}

export function meta(): Route.MetaDescriptors {
  return [{ title: "Start your GPU goal · Buy me a GPU" }, { name: "robots", content: "noindex" }];
}

export async function loader({ request }: Route.LoaderArgs): Promise<StartProps> {
  const handle = cleanHandle(new URL(request.url).searchParams.get("handle") ?? "");
  const person = await getSignedInPerson(request);
  if (!person) return { signedIn: false, handle, error: null };
  const repo = d1AccountsRepo(getDb(env.DB));
  await ensureUser(repo, person, Date.now());
  if (await repo.findProfileByUser(person.id)) throw redirect("/dashboard");
  return { signedIn: true, handle, error: null };
}

const claimForm = z.object({ handle: z.string().max(100) });

export async function action({ request }: Route.ActionArgs): Promise<StartProps> {
  const person = await getSignedInPerson(request);
  if (!person) throw redirect("/start");
  const parsed = claimForm.safeParse(Object.fromEntries(await request.formData()));
  const input = parsed.success ? parsed.data.handle : "";
  const repo = d1AccountsRepo(getDb(env.DB));
  await ensureUser(repo, person, Date.now());
  const result = await claimHandle(repo, person.id, input, Date.now());
  if (result.ok) throw redirect("/dashboard");
  if (result.reason === "already-has-handle") throw redirect("/dashboard");
  return { signedIn: true, handle: cleanHandle(input), error: claimErrorMessage(result.reason) };
}

export function StartPage({ signedIn, handle, error }: StartProps): React.JSX.Element {
  return (
    <PageShell>
      {(openAuth) => (
        <section className="center" aria-labelledby="start-h">
          <div className="block panel">
            <ChipIcon size={56} />
            <h1 id="start-h" className="page-h">{handle ? `Claim buymeagpu.com/${handle}` : "Start your GPU goal"}</h1>
            {signedIn ? (
              <>
                <p className="lead">Choose the name for your page. You can't change it later.</p>
                <Form method="post" className="claim" noValidate>
                  <label htmlFor="claim-handle">buymeagpu.com/</label>
                  <input
                    id="claim-handle"
                    name="handle"
                    defaultValue={handle}
                    placeholder="yourname"
                    autoComplete="username"
                    spellCheck={false}
                    maxLength={30}
                    aria-describedby="claim-err"
                    aria-invalid={error ? true : undefined}
                  />
                  <button className="pill lg" type="submit">Claim my page</button>
                </Form>
                <p className="err" id="claim-err" role="status">{error ?? ""}</p>
              </>
            ) : (
              <>
                <p className="lead">Sign up with GitHub, Google or your email. It's free and takes less than a minute.</p>
                <button className="pill lg" type="button" onClick={() => openAuth(handle)}>Sign up to claim it</button>
              </>
            )}
          </div>
        </section>
      )}
    </PageShell>
  );
}

export default function Start({ loaderData, actionData }: Route.ComponentProps): React.JSX.Element {
  return <StartPage {...(actionData ?? loaderData)} />;
}
