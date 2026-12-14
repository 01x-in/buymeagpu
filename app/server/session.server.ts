import { env } from "cloudflare:workers";
import type { SignedInPerson } from "./accounts";

/**
 * Who is signed in. Returns null until Clerk is wired in (milestone 2, once the Clerk keys exist):
 * then this reads getAuth(args).userId from @clerk/react-router/server and the person's name,
 * avatar and GitHub login from Clerk's user object.
 *
 * Local development only: with DEV_SIGNED_IN_USER=<users.id> in .dev.vars, `npm run dev` treats you as that
 * user, so the dashboard and the profile editor can be tried before Clerk. `import.meta.env.DEV` is false in
 * every build, so the bundler drops this branch from production and beta.
 */
export async function getSignedInPerson(_request: Request): Promise<SignedInPerson | null> {
  if (import.meta.env.DEV) {
    const id: unknown = Reflect.get(env, "DEV_SIGNED_IN_USER");
    if (typeof id === "string" && id !== "") return { id, name: "Local owner", avatarUrl: null, githubLogin: null };
  }
  return null;
}
