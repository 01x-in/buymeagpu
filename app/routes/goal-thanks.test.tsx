import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import { ThanksView } from "./goal-thanks";

describe("thanks page", () => {
  it("thanks the supporter, says the payment is being confirmed and links back", () => {
    const Stub = createRoutesStub([{ path: "/:handle/thanks", Component: () => <ThanksView handle="tina" gpuName="GeForce RTX 5090" /> }]);
    const html = renderToString(<Stub initialEntries={["/tina/thanks"]} />);
    const text = html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'");
    expect(text).toContain("Thank you for chipping in");
    expect(text).toContain("GeForce RTX 5090");
    expect(text).toContain("Stripe is confirming your payment");
    expect(html).toContain('href="/tina"');
  });
});
