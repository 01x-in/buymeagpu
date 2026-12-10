Use the design-taste-frontend skill to build the landing page for Buy Me a GPU (buymeagpu.com), a crowdfunding page for one GPU for open-source maintainers, ML engineers and indie hackers. An engineer picks a real graphics card from our catalog as their goal, and the people who use their code chip in toward it. The money goes straight to the engineer's own payout account, and the engineer buys the card.

What it does on screen: an engineer's GPU goal page. It shows the card they picked (name, VRAM, today's price from a retailer), how much is funded out of the goal with the number of supporters, and a box where a supporter picks an amount ($5 / $25 / $100 / custom), sees what that covers of the card (for example "$25 covers 1 GB of VRAM" or "about 1.4% of the card"), adds a name and a note, and sends it. A second view is the catalog: about 8 cards to choose from, each with VRAM, price and a "Set as my goal" button.
Our own screens: none: build the UI as live HTML.
The integrations and tools it works with: GitHub (sign-in, so supporters can see whose page it is), Stripe (payouts go directly to the engineer; we never hold the money), GPU retailers' listings for the catalog and a daily price check, and a README badge in Markdown and HTML.
Plans and the one main action: free to start for engineers; no other pricing on the page yet. Main action: [Start my GPU goal] at https://buymeagpu.com/start
Brand: white and black with green #76b900, used for fills and buttons only; text green is a darker #4d7a00 so it passes contrast. Fonts Outfit (headings and body) and JetBrains Mono (prices, code). Logo: none yet as a file; the current mark is a small black GPU card with two green fans, in index.html.
Stack: plain HTML, a single index.html in this folder (replace the current page).

Show the product in one app window across the page, with our real names and numbers, and keep to one effect. Run the checks and the finish gate, then give me the report.

Fixes to carry over from the last review of the current page:
- Hero: the goal page in its app window next to the headline (under it on phones), and one hard fact on the first screen, such as a card's live price and how much of it is funded. Only the hero on the first screen at 820 too.
- Copy: headings that name things (not "Built for people who ship." or "Questions? Answered."); buttons as a verb and an object; at most two hero actions. Write it straight, as a real product: no parody, jokes or gags anywhere (none of the old lines like "6–8 business quarters", "preempted mid-sentence", "5% of your FLOPs" or fake checkout messages), and no "parody" notice in the footer.
- No invented proof: drop "Loved by 40,000+ engineers", the star rating and the made-up testimonials until there are real ones.
- Bugs: the hidden toast must not peek at the bottom of the screen; nothing may scroll sideways at 320px.
- One system: one h2 size, one main button height, card rows on the page's left and right edges, split columns top-aligned.
- Access: visible labels on every field (not placeholders), a visible focus ring from the first Tab stop, a skip link, tap targets 44px tall (the Markdown/HTML tabs), and the logo linking to the home page.
- Head: a share image (1200x630) beside the page as share.jpg.
- Keep the README badge section, with snippets that fill in the engineer's handle.
