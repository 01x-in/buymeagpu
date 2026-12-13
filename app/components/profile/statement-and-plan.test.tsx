import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ProfileGoal, ProfilePerson } from "./shared";
import { splitsIntoLetters, Statement } from "./statement-and-plan";

const person: ProfilePerson = { handle: "layla", title: null, firstName: "Layla", lastName: null };
const goal: ProfileGoal = { gpuName: "GeForce RTX 4090", maker: "nvidia", vramGb: 24, targetCents: 159_900, raisedCents: 0, supporters: 0 };
const rows = { today: { label: "Laptop GPU", value: "Small models" }, funded: { label: "RTX 4090", value: "Full fine-tunes" } };

function statement(heading: string): string {
  return renderToString(<Statement person={person} compare={{ heading, ...rows }} goal={goal} pronoun="her" />);
}

describe("the statement heading", () => {
  it("animates letter by letter in scripts whose letters stand alone", () => {
    expect(splitsIntoLetters("From 8 GB to 24 GB")).toBe(true);
    expect(splitsIntoLetters("De 8 Go à 24 Go")).toBe(true);
    expect(splitsIntoLetters("С 8 ГБ до 24 ГБ")).toBe(true);
    expect(statement("From 8 GB to 24 GB")).toContain('data-moment="letters-assemble"');
  });

  it("stands as written in joining scripts, which split letters would break apart", () => {
    expect(splitsIntoLetters("من 8 إلى 24 جيجابايت")).toBe(false);
    expect(splitsIntoLetters("8 से 24 जीबी")).toBe(false);
    const html = statement("من 8 إلى 24 جيجابايت");
    expect(html).not.toContain("data-moment");
    expect(html).toContain("من 8 إلى 24 جيجابايت");
  });
});
