import { env } from "cloudflare:workers";
import { useEffect, useState } from "react";
import { redirect } from "react-router";
import { KIT_ROUTE, kitLinks } from "~/components/profile/kit";
import { ProfilePage } from "~/components/profile/profile-page";
import type { ProfileChipIn, ProfileGoal, ProfilePerson } from "~/components/profile/shared";
import { getDb } from "~/db/client";
import { d1IdentityRepo, d1ProfilePagesRepo, getProfileView } from "~/db/repo.server";
import { acceptsScrollMessage, type PreviewIdentity, readPreviewDraft } from "~/lib/preview-bridge";
import type { ProfileDocument } from "~/lib/profile-document";
import { editorGate } from "~/server/editor-http";
import { loadProfilePage } from "~/server/profile-pages";
import { buildProfileView } from "~/server/profile-view";
import { getSignedInPerson } from "~/server/session.server";
import type { Route } from "./+types/dashboard.page.preview";

export type PreviewData =
  | { state: "no-goal" }
  | { state: "ok"; person: ProfilePerson; goal: ProfileGoal; latest: ProfileChipIn[]; draft: ProfileDocument | null };

export const handle = KIT_ROUTE;

export const links: Route.LinksFunction = () => kitLinks();

export function meta(): Route.MetaDescriptors {
  return [{ title: "Preview · Buy me a GPU" }, { name: "robots", content: "noindex" }];
}

/** Only this site may frame the preview, and it is never cached: it shows a private draft. */
export function headers(): Record<string, string> {
  return { "X-Frame-Options": "SAMEORIGIN", "Content-Security-Policy": "frame-ancestors 'self'", "Cache-Control": "no-store" };
}

export async function loader({ request }: Route.LoaderArgs): Promise<PreviewData> {
  const person = await getSignedInPerson(request);
  const db = getDb(env.DB);
  const identity = person ? await d1IdentityRepo(db).find(person.id) : null;
  const gate = editorGate(person, identity);
  if ("redirect" in gate || !person || !identity) throw redirect("redirect" in gate ? gate.redirect : "/dashboard");
  const [raw, page] = await Promise.all([getProfileView(db, identity.handle), loadProfilePage(d1ProfilePagesRepo(db), person.id)]);
  if (!raw) return { state: "no-goal" };
  const view = buildProfileView(raw);
  return { state: "ok", person: view.person, goal: view.goal, latest: view.latest, draft: page.draft ?? page.published };
}

const SCROLL_KEY = "bmag-preview-scroll";

/** The person as typed in the editor, falling back to the saved one for names left empty. */
export function previewPerson(saved: ProfilePerson, typed: PreviewIdentity | null): ProfilePerson {
  if (!typed) return saved;
  const first = typed.firstName?.trim() || saved.firstName;
  const title = typed.title === "Dr" || typed.title === "Prof" || typed.title === "Mr" || typed.title === "Mrs" || typed.title === "Ms" || typed.title === "Miss" || typed.title === "Mx" ? typed.title : null;
  return { handle: typed.handle.trim() || saved.handle, title, firstName: first, lastName: typed.lastName?.trim() || null };
}

export function PreviewScreen(data: PreviewData): React.JSX.Element {
  const [state, setState] = useState<{ doc: ProfileDocument | null; identity: PreviewIdentity | null; ready: boolean }>({
    doc: data.state === "ok" ? data.draft : null,
    identity: null,
    ready: false,
  });

  useEffect(() => {
    if (data.state !== "ok") return;
    const read = readPreviewDraft(window.sessionStorage, data.draft);
    setState({ doc: read.doc, identity: read.identity, ready: true });
  }, [data]);

  useEffect(() => {
    if (!state.ready) return;
    // keep the reader's place across the reloads the editor triggers
    const y = Number(window.sessionStorage.getItem(SCROLL_KEY) ?? 0);
    requestAnimationFrame(() => window.scrollTo(0, y));
    let t: ReturnType<typeof setTimeout> | undefined;
    const onScroll = (): void => {
      clearTimeout(t);
      t = setTimeout(() => window.sessionStorage.setItem(SCROLL_KEY, String(window.scrollY)), 120);
    };
    const onMessage = (event: MessageEvent): void => {
      const target = acceptsScrollMessage(event, window.location.origin, window.parent);
      if (!target) return;
      const el = target === "top" ? null : document.getElementById(target);
      window.scrollTo({ top: el ? el.offsetTop : 0, behavior: "smooth" });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("message", onMessage);
    };
  }, [state.ready]);

  if (data.state === "no-goal") {
    return (
      <main id="top" className="section">
        <div className="wrap stack-4">
          <h1>Pick your card first</h1>
          <p>Your page shows once you choose a card on your dashboard.</p>
        </div>
      </main>
    );
  }
  // inert: the preview is a picture of the page; its links and form must not act inside the editor
  return (
    <div inert>
      <ProfilePage
        person={previewPerson(data.person, state.identity)}
        doc={state.doc}
        goal={data.goal}
        latest={data.latest}
        acceptingPayments
        chipInError={null}
        kitScripts={state.ready}
      />
    </div>
  );
}

export default function Preview({ loaderData }: Route.ComponentProps): React.JSX.Element {
  return <PreviewScreen {...loaderData} />;
}
