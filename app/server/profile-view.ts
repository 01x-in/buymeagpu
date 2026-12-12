import type { Maker, ProfileChipIn, ProfileGoal, ProfilePerson, Title } from "~/components/profile/shared";
import type { ProfileDocument } from "~/lib/profile-document";
import { profileDocumentFromJson } from "~/lib/profile-document";

/** What the public page's query returns, before it is shaped for the page. */
export type ProfileViewRaw = {
  handle: string;
  userName: string;
  title: Title | null;
  firstName: string | null;
  lastName: string | null;
  gpuName: string;
  maker: "NVIDIA" | "AMD" | "Intel";
  vramGb: number;
  targetCents: number;
  raisedCents: number;
  supporters: number;
  publishedJson: string | null;
  latest: Array<{ supporterName: string | null; note: string | null; noteHidden: boolean; amountCents: number }>;
};

export type ProfileView = { person: ProfilePerson; doc: ProfileDocument | null; goal: ProfileGoal; latest: ProfileChipIn[] };

const MAKERS: Record<ProfileViewRaw["maker"], Maker> = { NVIDIA: "nvidia", AMD: "amd", Intel: "intel" };

function blankToNull(value: string | null): string | null {
  const v = value?.trim() ?? "";
  return v === "" ? null : v;
}

/** The person: the names from the editor, else the account's name split in two, else the handle. */
function personOf(raw: ProfileViewRaw): ProfilePerson {
  const first = blankToNull(raw.firstName);
  if (first) return { handle: raw.handle, title: raw.title, firstName: first, lastName: blankToNull(raw.lastName) };
  const [given, ...rest] = raw.userName.trim().split(/\s+/).filter(Boolean);
  return { handle: raw.handle, title: raw.title, firstName: given ?? raw.handle, lastName: rest.length ? rest.join(" ") : null };
}

/** Shapes the public page's data: a hidden note never leaves the server. */
export function buildProfileView(raw: ProfileViewRaw): ProfileView {
  const parsed = raw.publishedJson === null ? null : profileDocumentFromJson(raw.publishedJson);
  return {
    person: personOf(raw),
    doc: parsed?.ok ? parsed.data : null,
    goal: {
      gpuName: raw.gpuName,
      maker: MAKERS[raw.maker],
      vramGb: raw.vramGb,
      targetCents: raw.targetCents,
      raisedCents: raw.raisedCents,
      supporters: raw.supporters,
    },
    latest: raw.latest.map((c) => ({
      name: blankToNull(c.supporterName),
      note: c.noteHidden ? null : blankToNull(c.note),
      amountCents: c.amountCents,
    })),
  };
}
