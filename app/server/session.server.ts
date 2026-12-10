import type { SignedInPerson } from "./accounts";

/**
 * Who is signed in. Returns null until Clerk is wired in (milestone 2, once the Clerk keys exist):
 * then this reads getAuth(args).userId from @clerk/react-router/server and the person's name,
 * avatar and GitHub login from Clerk's user object.
 */
export async function getSignedInPerson(_request: Request): Promise<SignedInPerson | null> {
  return null;
}
