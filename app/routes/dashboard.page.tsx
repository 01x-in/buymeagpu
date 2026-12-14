import { env } from "cloudflare:workers";
import { useCallback, useRef } from "react";
import { redirect } from "react-router";
import { type EditorIdentity, ProfileEditor } from "~/components/profile-editor/editor";
import { PreviewPane } from "~/components/profile-editor/preview-pane";
import editorCss from "~/components/profile-editor/editor.css?url";
import { OWN_STYLES_ROUTE } from "~/components/profile/kit";
import { getDb } from "~/db/client";
import { d1AccountsRepo, d1IdentityRepo, d1ProfilePagesRepo, listOwnerChipIns, type OwnerChipIn } from "~/db/repo.server";
import type { Draft } from "~/lib/editor-state";
import { SCROLL_MESSAGE, writePreviewDraft } from "~/lib/preview-bridge";
import { ensureUser } from "~/server/accounts";
import { editorGate } from "~/server/editor-http";
import type { Identity } from "~/server/profile-editor";
import { loadProfilePage, type ProfilePageState } from "~/server/profile-pages";
import { getSignedInPerson } from "~/server/session.server";
import type { Route } from "./+types/dashboard.page";

export type EditorLoaderData = { identity: Identity; page: ProfilePageState; supporters: OwnerChipIn[] };

export const handle = OWN_STYLES_ROUTE;

export const links: Route.LinksFunction = () => [{ rel: "stylesheet", href: editorCss }];

export function meta(): Route.MetaDescriptors {
  return [{ title: "Edit your page · Buy me a GPU" }, { name: "robots", content: "noindex" }];
}

export async function loader({ request }: Route.LoaderArgs): Promise<EditorLoaderData> {
  const person = await getSignedInPerson(request);
  const db = getDb(env.DB);
  if (person) await ensureUser(d1AccountsRepo(db), person, Date.now());
  const identity = person ? await d1IdentityRepo(db).find(person.id) : null;
  const gate = editorGate(person, identity);
  if ("redirect" in gate || !person || !identity) throw redirect("redirect" in gate ? gate.redirect : "/dashboard");
  const [page, supporters] = await Promise.all([loadProfilePage(d1ProfilePagesRepo(db), person.id), listOwnerChipIns(db, person.id)]);
  return { identity, page, supporters };
}

export function EditorScreen({ identity, page, supporters }: EditorLoaderData): React.JSX.Element {
  const frame = useRef<HTMLIFrameElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const first = useRef(true);
  // Hand the draft to the preview and reload it, half a second after the last change.
  const onDraftChange = useCallback((draft: Draft, typed: EditorIdentity): void => {
    if (first.current) {
      // the frame has not loaded yet: replace any draft an earlier visit left in this tab, without a reload
      first.current = false;
      writePreviewDraft(window.sessionStorage, draft, typed);
      return;
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      writePreviewDraft(window.sessionStorage, draft, typed);
      frame.current?.contentWindow?.location.reload();
    }, 500);
  }, []);
  const onFocusSection = useCallback((target: string): void => {
    frame.current?.contentWindow?.postMessage({ type: SCROLL_MESSAGE, target }, window.location.origin);
  }, []);
  return (
    <>
      <a className="skip" href="#editor">Skip to the form</a>
      <header className="bar">
        <a className="bar__logo" href="/"><img src="/favicon.svg" alt="" width={26} height={26} />Buy me a GPU</a>
        <span className="bar__sep" aria-hidden="true">/</span>
        <h1 className="bar__title">Edit your page</h1>
        <a className="bar__back" href="/dashboard">Dashboard</a>
        <span className="bar__spacer" />
        <a className="btn btn--quiet" href={`/${identity.handle}`}>View your page</a>
      </header>
      <div id="editor">
        <ProfileEditor
          identity={identity}
          page={page}
          supporters={supporters}
          api="/dashboard/page/api"
          onDraftChange={onDraftChange}
          onFocusSection={onFocusSection}
          preview={<PreviewPane ref={frame} handle={identity.handle} src="/dashboard/page/preview" />}
        />
      </div>
    </>
  );
}

export default function EditPage({ loaderData }: Route.ComponentProps): React.JSX.Element {
  return <EditorScreen {...loaderData} />;
}
