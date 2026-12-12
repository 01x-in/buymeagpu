import { env } from "cloudflare:workers";
import { redirect } from "react-router";
import { ProfileEditor } from "~/components/profile-editor/editor";
import editorCss from "~/components/profile-editor/editor.css?url";
import { OWN_STYLES_ROUTE } from "~/components/profile/kit";
import { getDb } from "~/db/client";
import { d1AccountsRepo, d1IdentityRepo, d1ProfilePagesRepo, listOwnerChipIns, type OwnerChipIn } from "~/db/repo.server";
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
        <ProfileEditor identity={identity} page={page} supporters={supporters} api="/dashboard/page/api" />
      </div>
    </>
  );
}

export default function EditPage({ loaderData }: Route.ComponentProps): React.JSX.Element {
  return <EditorScreen {...loaderData} />;
}
