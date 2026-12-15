Canvas "Lesson Deck App: Architecture & Milestone Plan" (https://cursor.com/canvas/store-02abf431-7579-41c9-b6cd-2c203b009649/5f47b6e8-694b-406e-a8f2-c16157708a6f):

import { Page, Section, Text, Table, TableOfContents, Diagram, CodeBlock, Steps, Rows, Callout, BulletList, LinkCards } from "grok/canvas";

const mermaid = `flowchart LR
  T[Teacher browser] --> APP[Next.js app on Vercel]
  APP --> AUTH[Supabase Auth: invite-only testers]
  APP --> DB[(Supabase Postgres: plans, decks, citations, jobs, RLS per tester)]
  APP --> FS[(Supabase Storage: PDFs, uploads, image copies)]
  APP --> JOB[Job runner: ingest, outline, decks, PDF]
  JOB --> PARSE[Parsers: links, PDF, text]
  JOB --> LLM[LLM interface: no-training provider]
  APP --> IMG[Openverse / Wikimedia Commons APIs]
  APP --> PDF[Headless Chromium on Vercel functions: PDF export]`;

export default function App() {
  return (
    <Page
      title="Lesson Deck App: Architecture & Milestone Plan"
      summary="Plan for the teacher-only clickable prototype: a teacher turns a link into linked, cited daily decks, edits and regenerates slides, and exports a PDF, plus a monthly cost estimate from current official pricing."
      width="column"
    >
      <Callout tone="info" lead="Updated Dec 15, 2026: Vercel and Supabase.">
        Diego decided to host on Vercel and use Supabase for Postgres, file storage and auth, in accounts he owns, replacing Grok Build hosting and the starter database. Auth moves to invite-only tester accounts (Diego plans to test with his mom). This page also records the image-source decisions. Also on Dec 15, 2026, Diego decided Homeroom is a teacher-only tool for generating and editing slides; student interaction is removed completely, not deferred.
      </Callout>

      <Callout tone="info" lead="The product is teacher-only.">
        Homeroom is a teacher-only tool for generating and editing slides; there is no student interaction. Done means one teacher goes from a pasted link to three linked, cited decks, edits and regenerates a slide, and exports a PDF. Out of scope: Google Slides export and animations.
      </Callout>

      <TableOfContents
        items={[
          { label: "Hero flows", id: "flows" },
          { label: "Recommended stack", id: "stack" },
          { label: "System diagram", id: "diagram" },
          { label: "Data model", id: "model" },
          { label: "LLM interface and citations", id: "llm" },
          { label: "Home screen and build box", id: "home" },
          { label: "Prompt fields", id: "prompt" },
          { label: "Images and attribution", id: "images" },
          { label: "Landing page design", id: "landing" },
          { label: "Prototype milestones", id: "milestones" },
          { label: "Privacy", id: "privacy" },
          { label: "Testing plan", id: "testing" },
          { label: "Cuts and stubs", id: "cuts" },
          { label: "Cost estimate", id: "cost" },
          { label: "Risks", id: "risks" },
          { label: "Conflicts reconciled", id: "conflicts" },
          { label: "Open decisions", id: "decisions" },
        ]}
      />

      <Section heading="Hero flows" id="flows" caption="Teacher flows, in priority order.">
        <Rows
          rows={[
            { meta: "1", title: "Plan to a week of decks", detail: "Paste links or upload PDF/text, pick 1-5 days. AI proposes a lesson-plan outline split across days; the teacher edits and approves; the app generates one linked deck per day. Home shows recent decks." },
            { meta: "2", title: "Sources on every slide", detail: "Every generated text claim gets a citation in speaker notes pointing to the source link or document. Every image needs a source line; a slide cannot show an image without one. Images come from four sources: openly licensed search (Openverse or Wikimedia Commons), images extracted from the teacher's uploads, AI-generated illustrations, and the teacher's own copyrighted images under the flagging rules below. No grabbing images from pasted web pages." },
            { meta: "3", title: "Preview editing", detail: "Select one or more slides and regenerate the selected text in the teacher's style (from a pasted sample) or in a proposed style the teacher approves first." },
            { meta: "4", title: "PDF export", detail: "Deck as PDF, with speaker notes and citations." },
          ]}
        />
      </Section>

      <Section heading="Recommended stack" id="stack" caption="Simple, cheap to run, built by cloud coding agents. Hosted on Vercel with Supabase, in accounts Diego owns (decided Dec 15, 2026).">
        <Table
          columns={["Area", "Recommendation", "Why"]}
          rows={[
            ["App", "Next.js + TypeScript, one codebase", "Teacher UI, API routes, and jobs in one project; familiar to coding agents."],
            ["Code", "GitHub repo owned by Diego", "Vercel deploys from it on every push. Note: a Vercel Hobby team cannot connect to a repo owned by a GitHub organization, so a personal repo fits best."],
            ["Hosting", "Vercel (Hobby to start)", "Diego's decision, Dec 15, 2026; replaces Grok Build hosting. Hobby is free but limited to personal or non-commercial use."],
            ["Database", "Supabase Postgres in Diego's account", "Relational data fits plans, decks, and citations. Row Level Security keeps each tester's plans and decks separate."],
            ["Teacher auth", "Supabase Auth with invite-only tester accounts; no public sign-up", "Replaces the single demo login. Each tester, such as Diego's mom, signs in to their own plans and decks."],
            ["File storage", "Supabase Storage", "Holds uploaded PDFs, image copies, and exported PDFs, with access rules per tester."],
            ["LLM", "One swappable interface; structured JSON output; no-training provider setting", "Change provider with one adapter; only teacher content is sent."],
            ["Parsing", "Readability-style fetch for links, PDF text extraction, plain-text upload", "Matches the prototype inputs: links, PDF, text. DOCX is cut."],
            ["Slide rendering", "Custom React renderer over a structured slide model (layouts and blocks)", "One renderer drives preview, editing, and PDF; citations attach to blocks."],
            ["Images", "Openverse API and Wikimedia Commons API; images extracted from uploads; AI-generated illustrations; teacher's own copyrighted images with flags", "Each source gets a source line; see Images and attribution."],
            ["PDF export", "Headless Chromium on Vercel serverless functions (@sparticuz/chromium + puppeteer-core) prints the preview slides plus notes; fallback is browser print-to-PDF", "PDF matches the preview; no second layout engine. Fit with Vercel's function limits is being checked early."],
            ["Jobs", "Job table in Postgres with a worker route", "Long generation runs without a queue service."],
          ]}
        />
      </Section>

      <Section heading="System diagram" id="diagram">
        <Diagram
          direction="vertical"
          nodes={[
            { id: "t", label: "Teacher browser", kind: "person" },
            { id: "app", label: "Next.js app", detail: "Vercel hosting" },
            { id: "auth", label: "Supabase Auth", detail: "Invite-only testers" },
            { id: "db", label: "Supabase Postgres", detail: "Plans, decks, citations, jobs; RLS per tester" },
            { id: "fs", label: "Supabase Storage", detail: "Uploads, image copies, PDFs" },
            { id: "job", label: "Job runner", detail: "Ingest, outline, decks, PDF" },
            { id: "parse", label: "Parsers", detail: "Links, PDF, text" },
            { id: "llm", label: "LLM interface", detail: "No-training provider" },
            { id: "img", label: "Openverse / Wikimedia APIs" },
            { id: "pdf", label: "PDF export", detail: "Chromium on Vercel functions" },
          ]}
          edges={[
            { from: "t", to: "app" },
            { from: "app", to: "auth" },
            { from: "app", to: "db" },
            { from: "app", to: "fs" },
            { from: "app", to: "job" },
            { from: "job", to: "parse" },
            { from: "job", to: "llm" },
            { from: "app", to: "img", label: "search" },
            { from: "app", to: "pdf" },
          ]}
        />
        <Section heading="Mermaid source" collapsible defaultOpen={false}>
          <CodeBlock language="mermaid">{mermaid}</CodeBlock>
        </Section>
      </Section>

      <Section heading="Data model" id="model" caption="Main tables and the links between them.">
        <Table
          columns={["Table", "Holds", "Links to"]}
          rows={[
            ["teachers", "One row per invited tester, linked to the Supabase Auth user; Row Level Security limits every other table to its owner", "Owns plans, sources, decks"],
            ["sources", "Link, PDF, or text; status; extracted text", "Teacher; lesson plan"],
            ["source_chunks", "Passage with stable id and locator (page, heading, or URL)", "Source"],
            ["lesson_plans", "Days (1-5), outline JSON, status draft/approved", "Sources; decks"],
            ["plan_days", "Day number, title, objectives, outline slides", "Lesson plan; one deck"],
            ["decks", "Title, day index, status", "Plan day; slides"],
            ["slides", "Order, layout, blocks, speaker notes, current version", "Deck"],
            ["slide_versions", "Earlier content for before/after and revert", "Slide"],
            ["citations", "Block to source chunk, with quote", "Slide block, source chunk"],
            ["images", "File, source line, title, author, license, source link, origin (openly licensed search, extracted from upload, AI-generated, teacher's own copyrighted), rights acknowledgment with timestamp for copyrighted uploads", "Slide image block"],
            ["style_profiles", "Pasted sample or approved proposed style description", "Teacher or lesson plan"],
            ["jobs", "Type, status, error, timestamps, token usage for cost tracking", "Plan, deck, or export"],
          ]}
        />
        <Text>Teacher content (sources, plans, decks) is kept until the teacher deletes it. The app stores only teacher content and tester accounts.</Text>
      </Section>

      <Section heading="LLM interface and citations" id="llm">
        <Text>
          All model calls go through one interface with a few operations: propose outline, generate day deck, propose style, and regenerate slides in a style. Each takes structured input and returns validated JSON. Provider settings such as no-training and retention options live in the adapter. Each call records its token usage so real costs can be compared with the estimate.
        </Text>
        <Steps
          steps={[
            { title: "Ingest", detail: "Fetch links, read PDFs and text, record per-source status so failures are visible, and keep going with the sources that worked." },
            { title: "Chunk", detail: "Split each source into passages with a stable chunk id and a locator such as page 4 or the source URL." },
            { title: "Outline", detail: "Given the chunks and number of days, the model proposes an outline split across days: day titles, objectives, and slide titles. The teacher edits and approves it." },
            { title: "Generate decks", detail: "One call per day, given the approved outline, the chunks with ids, and a short summary of neighbouring days so decks stay linked. Each text block returns the chunk ids it draws on." },
            { title: "Validate citations", detail: "Drop chunk ids that do not exist. Blocks with no valid citation are marked unsourced in speaker notes instead of being hidden." },
            { title: "Regenerate", detail: "Selected slides, plus the chunks they cite and the chosen style. Returns new blocks with fresh citations; the old version is saved for before/after and revert." },
          ]}
        />
        <Section heading="Citations in speaker notes">
          <BulletList
            items={[
              "Citations are stored per text block, and speaker notes are built from them: each claim followed by its source title, link or document, and locator.",
              "Hand edits keep a block's citations but mark them as possibly outdated.",
              "Text the teacher writes from scratch is labelled teacher-written and needs no citation.",
              "PDF export includes the speaker notes with citations and image attributions.",
            ]}
          />
        </Section>
      </Section>

      <Section heading="Home screen and build box" id="home" caption="Diego's decisions, Dec 15, 2026.">
        <Rows
          rows={[
            { meta: "Build box", title: "One deck / A week switch", detail: "A week means 1 to 5 days, with 5 preselected and a cap of 5. The button reads Build my deck or Build my week to match the switch." },
            { meta: "Build box", title: "What are you teaching?", detail: "One field where links and PDFs are welcome, with an attach icon for files." },
            { meta: "Build box", title: "Save to", detail: "The teacher picks a section to save the result in. Sections act as folders, and + New section creates one." },
            { meta: "Grid", title: "Cards and sections", detail: "A week shows as one card holding its linked daily decks; a single deck shows as its own card. Picking a section filters the grid." },
            { meta: "First visit", title: "Getting started", detail: "Try a sample lesson, three quiet steps, and a How it works link that stays on later visits." },
            { meta: "Return visit", title: "Pick up where you left off", detail: "Continue this week's plan comes first, then recent decks." },
            { meta: "After first deck", title: "Style sample", detail: "Only after the first deck, the app offers: Want future decks to sound like you?" },
            { meta: "While generating", title: "Named stages", detail: "Progress shows named stages (outline, sources, slides) with a time estimate." },
          ]}
        />
      </Section>

      <Section heading="Prompt fields" id="prompt" caption="What the teacher can set before building. Diego's decisions, Dec 15, 2026.">
        <Table
          columns={["Group", "Fields", "Notes"]}
          rows={[
            ["Always visible", "Topic; level/grade; deck or week plus number of days; class length in minutes; sources", "Class length sets the slide count."],
            ["More options", "Learning goals; prior knowledge; key vocabulary; slide language; text density; curriculum/standard; use only my sources vs may add general knowledge", "If learning goals are empty, the AI proposes them. Use only my sources is the default."],
            ["Fixed, not editable", "Citation rules; image attribution; the style sample when present; a structured output schema", "Keeps citations, attribution and output shape consistent on every deck."],
          ]}
        />
      </Section>

      <Section heading="Images and attribution" id="images">
        <BulletList
          items={[
            "Diego's image decisions (made before Dec 15, 2026): four image sources are allowed, and every image carries a source line under the image and in the PDF.",
            "1. Openly licensed search: Openverse and Wikimedia Commons through their APIs, filtered to openly licensed results (public domain, CC0, CC BY, CC BY-SA), with a source line (title, author, license, link). If any field is missing, the image cannot be placed. The model may suggest a search phrase per slide; the teacher picks the image.",
            "2. Images extracted from the teacher's uploads: ordinary code pulls the images out, AI writes a caption, and the teacher confirms it before the image is used. The source line names the uploaded document.",
            "3. AI-generated illustrations: made from a text description only, never from or by remixing uploaded copyrighted images, and labeled \"AI-generated illustration\".",
            "Dec 15, 2026: AI image generation is always on. Openverse and Wikimedia Commons come first, and an AI illustration is used when nothing fits.",
            "Every AI illustration carries the warning that diagrams and labels may be wrong.",
            "Each slide gets a Generate illustration button with an editable, pre-filled description.",
            "Monthly image cap per tester: recommended 50 AI illustrations per tester per month (see Cost estimate). The measured cost is still pending because the OpenAI account reported no credits remaining.",
            "4. The teacher's own copyrighted images: allowed for education use. The teacher answers a rights-status prompt and acknowledges it; the acknowledgment is saved with a timestamp. In the editor only, the image gets a red outline and a \"rights not verified\" badge. A warning appears before PDF export.",
            "The database and renderer refuse to show an image block without a source line.",
            "Copy chosen images into our storage (Supabase Storage) so decks keep working if a remote file moves, and serve them from our own domain.",
            "Still out: grabbing images from pasted web pages, and image-to-image remixes of copyrighted images.",
          ]}
        />
      </Section>

      <Section heading="Landing page design" id="landing">
        <Text>
          Diego wants to start from the landing page. figma bro has prepared two design directions and is waiting on Diego's pick. Once a direction is chosen, it gets built into Homeroom.
        </Text>
      </Section>

      <Section heading="Prototype milestones" id="milestones" caption="Diego's one-feature-at-a-time order: each feature is built, deployed to Vercel and reviewed by Diego before the next starts.">
        <Table
          columns={["Step", "Ships", "Status"]}
          rows={[
            ["Landing", "Landing page from the design Diego picks (two directions from figma bro are waiting on his choice).", "Waiting on Diego's pick"],
            ["1", "Home screen and sections, plus invite-only logins: build box, Save to sections, week and deck cards, first-visit and return-visit states; Supabase Auth with invite-only tester accounts and Row Level Security; repo in Diego's GitHub and Vercel deploy.", "In progress"],
            ["2", "Build box to outline: prompt fields (always visible, More options, fixed rules), reading links and PDFs, and a teacher-approved outline.", "Next"],
            ["3", "Deck generation with citations: one deck or a week of up to 5 linked daily decks, with citations in speaker notes and named generation stages with a time estimate.", "Planned"],
            ["4", "Images: open-license search (Openverse, Commons) plus always-on AI illustrations with the monthly cap per tester; images extracted from uploads; the teacher's own copyrighted images with rights prompt, timestamped acknowledgment, editor-only red outline and badge, and pre-export warning; mandatory source lines.", "Planned"],
            ["5", "Preview editing and regeneration: multi-select slides, regenerate, before/after and revert.", "Planned"],
            ["6", "PDF export of a deck with speaker notes, citations and image source lines, using Chromium on Vercel functions or browser print-to-PDF if the early check fails.", "Planned"],
            ["7", "Style sample: offered after the first deck (Want future decks to sound like you?), then used for regeneration in the teacher's style.", "Planned"],
          ]}
        />
      </Section>

      <Section heading="Testing plan" id="testing" caption="Diego's testing plan, Dec 15, 2026.">
        <Table
          columns={["Task", "What the tester does"]}
          rows={[
            ["T1", "Build a 3-day lesson and open day 2."],
            ["T2", "Base a lesson on a link and find a slide's source."],
            ["T3", "Edit a day-1 slide and export a PDF."],
            ["T4", "Come back and reopen yesterday's deck."],
          ]}
        />
        <BulletList
          items={[
            "All testers finish T1 and T2 without help.",
            "Median time to first deck: 5 minutes or less.",
            "SEQ (Single Ease Question) of 5.5 or higher per task.",
            "UMUX-Lite, converted to a SUS-equivalent score, of 68 or higher.",
          ]}
        />
      </Section>

      <Section heading="Privacy" id="privacy">
        <BulletList
          items={[
            "Teacher content goes to the LLM only through one swappable interface, on a provider setting that does not train on it.",
            "No third-party trackers or analytics.",
            "Only invited testers have accounts, and each tester sees only their own plans and decks.",
          ]}
        />
      </Section>

      <Section heading="Cuts and stubs" id="cuts">
        <Table
          columns={["Item", "Prototype treatment"]}
          rows={[
            ["Teacher accounts", "Supabase Auth, invite-only tester accounts; no public sign-up."],
            ["Link ingest", "Public HTML pages only; up to 3 links and 2 files per plan; size and time limits; paywalled or script-only pages are flagged as failed."],
            ["Uploads", "PDF and plain text only; no DOCX."],
            ["Manual structure entry", "Cut; the editable AI outline covers teacher control."],
            ["Presenter mode and problem marking", "Cut from the prototype; not in the hero flows or done criteria."],
            ["Regeneration styles", "One pasted sample per teacher and one proposed style with a short description; no style library or saved presets."],
            ["Images", "Teacher picks from search results; no automatic image placement by the model. No grabbing images from pasted web pages and no image-to-image remixes."],
            ["Recent decks", "List with title and last edited; thumbnails optional."],
            ["Google Slides export, animations", "Out of scope."],
          ]}
        />
      </Section>

      <Section heading="Cost estimate" id="cost" caption="Official list prices in USD: AI prices read on Dec 14, 2026; Vercel and Supabase prices read on Dec 15, 2026. Estimates, not quotes; excludes tax and retries beyond those stated.">
        <Section heading="Token assumptions">
          <BulletList
            items={[
              "Sources: 20,000 tokens of source text (range 10,000-30,000), sent in full to the outline call and to each day-deck call.",
              "Outline call: about 22,000 input and 2,500 output tokens.",
              "Day deck: 10-12 slides (11 assumed) with speaker notes and citations; about 25,000 input and 5,000 output tokens per day.",
              "Style proposal: about 3,000 input and 500 output tokens.",
              "Three-day plan: about 100,000 input and 18,000 output tokens; up to about 140,000 input with 30,000 source tokens.",
              "Five-day plan: about 150,000 input and 29,000 output tokens.",
              "One slide regeneration: about 8,000 input (slide, cited passages, style sample, instructions) and 800 output tokens.",
              "Light use: 1 teacher, 20 three-day plans per month, 6 regenerations per plan.",
              "Heavier testing: 10 teachers at the same rate, 200 plans and 1,200 regenerations per month.",
              "No prompt caching, batch discounts, or reasoning tokens counted; reasoning models that bill thinking tokens as output would cost more.",
            ]}
          />
        </Section>

        <Section heading="Model prices per million tokens">
          <Table
            columns={["Provider", "Model", "Tier", "Input", "Output"]}
            rows={[
              ["OpenAI", "gpt-6.1-terra", "Mid", "$1.00", "$5.00"],
              ["OpenAI", "gpt-6-luna", "Cheap", "$0.10", "$0.50"],
              ["Anthropic", "Claude Sonnet 5.5", "Mid", "$2.00", "$10.00"],
              ["Anthropic", "Claude Haiku 5.5", "Cheap", "$0.10", "$0.50"],
              ["Google Gemini (paid)", "Gemini 4 Hydrogen", "Mid", "$1.50", "$7.50"],
              ["Google Gemini (paid)", "Gemini 3.1 Flash-Lite", "Cheap", "$0.25", "$1.50"],
              ["xAI", "grok-4.7", "Mid", "$2.00", "$6.00"],
              ["xAI", "grok-4.3", "Cheap", "$1.25", "$2.50"],
            ]}
          />
          <BulletList
            items={[
              "Gemini paid tier: the pricing page marks paid-tier use as not used to improve Google's products; the free tier is marked as used.",
              "Gemini 3.8 Flash is $0.75 / $3.75 until Dec 31, 2026, then $1.50 / $7.50 from Jan 1, 2027.",
              "Anthropic notes its newer tokenizer produces about 30% more tokens for the same text, so Claude costs could run higher than estimated.",
              "xAI lists no cheaper text model than grok-4.3; grok-4.20 is priced the same ($1.25 / $2.50).",
            ]}
          />
        </Section>

        <Section heading="Cost per generation and per month">
          <Table
            columns={["Model", "3-day plan", "5-day plan", "1 regen", "Light / mo", "Heavier / mo"]}
            rows={[
              ["gpt-6.1-terra", "$0.19", "$0.30", "$0.012", "$5.24", "$52"],
              ["gpt-6-luna", "$0.019", "$0.030", "$0.001", "$0.52", "$5.24"],
              ["Claude Sonnet 5.5", "$0.38", "$0.59", "$0.024", "$10.48", "$105"],
              ["Claude Haiku 5.5", "$0.019", "$0.030", "$0.001", "$0.52", "$5.24"],
              ["Gemini 4 Hydrogen", "$0.29", "$0.44", "$0.018", "$7.86", "$79"],
              ["Gemini 3.1 Flash-Lite", "$0.052", "$0.081", "$0.003", "$1.42", "$14"],
              ["grok-4.7", "$0.31", "$0.47", "$0.021", "$8.66", "$87"],
              ["grok-4.3", "$0.17", "$0.26", "$0.012", "$4.84", "$48"],
            ]}
          />
          <Text>Monthly figures include 6 regenerations per plan. Light use with all 5-day plans and 10 regenerations each would be about $8.30 per month on gpt-6.1-terra.</Text>
        </Section>

        <Section heading="Other monthly costs">
          <Table
            columns={["Item", "Cost", "Notes"]}
            rows={[
              ["Vercel Hobby (hosting)", "$0/month", "Personal or non-commercial use only (Terms of Service, section 4). Includes 4 CPU-hours of Active CPU, 360 GB-hrs of provisioned memory, 1M function invocations and 100 GB data transfer per month. If a limit is exceeded, the feature can pause for about 30 days."],
              ["Vercel Pro (hosting)", "$20/month", "Includes $20 of usage credit. Needed for commercial use. Higher function limits: up to 800s duration and 4 GB memory, versus 300s and 2 GB on Hobby."],
              ["Vercel function limits relevant to Chromium PDF", "No separate fee", "Function bundle up to 250 MB uncompressed; large functions (beta, up to 5 GB) are on by default for new projects. Max duration 300s on Hobby. Max memory 2 GB on Hobby, 4 GB on Pro. Vercel's Chromium guide recommends 1,600 MB or more of memory. Request and response bodies are limited to 4.5 MB by default, which matters for large uploads and large PDFs. Whether the PDF export fits is being checked."],
              ["Supabase Free (Postgres, storage, auth)", "$0/month", "500 MB database per project, 1 GB file storage, 50,000 monthly active users, 5 GB egress, max file upload 50 MB, 2 active projects. Free projects pause after 1 week of inactivity."],
              ["Supabase Pro (Postgres, storage, auth)", "$25/month", "8 GB disk per project, 100 GB file storage, 100,000 monthly active users, 250 GB egress; first project included; projects never pause."],
              ["Openverse API", "$0", "Free; anonymous use is rate-limited (about 200 requests per day per third-party reports), higher with free registration."],
              ["Wikimedia Commons API", "$0", "Free; rate limits apply."],
            ]}
          />
        </Section>

        <Section heading="AI image cost and monthly cap">
          <Table
            columns={["Setting (1536x1024)", "Measured tokens", "Official estimate, output tokens", "Estimated output cost"]}
            rows={[
              ["Low quality", "Not measured: OpenAI returned \"no credits remaining\"", "664", "$0.0199"],
              ["Medium quality", "Not measured: OpenAI returned \"no credits remaining\"", "1,132", "$0.0340"],
            ]}
          />
          <BulletList
            items={[
              "gpt-image-1 was shut down on Oct 23, 2026 and is no longer available. The current image models are GPT-Image-2.6 Flare (fast everyday generation) and GPT-Image-2.6 Sunburst (detailed work); the estimates use GPT-Image-2.6.",
              "Prices: image output $30 per million tokens and text input $5 per million tokens. The output-token estimates come from the calculator in OpenAI's image generation guide and exclude the short text prompt, which adds well under $0.001 per image.",
              "Text generation for 2 testers at light use on gpt-6.1-terra: about $10.48 per month, or about $16.60 if every plan is 5 days with 10 regenerations. That leaves about $8.40 to $14.52 of the $25 budget for images.",
              "Recommended cap: 50 AI illustrations per tester per month. At the medium estimate, 2 testers at the cap cost about $3.40, for a total of about $13.90 to $20.00 with text, within $25. Re-check the cap once real token usage is measured.",
            ]}
          />
        </Section>

        <Section heading="Recommendation and spending cap">
          <BulletList
            items={[
              "Recommended: OpenAI gpt-6.1-terra as the default mid-tier model, the cheapest mid-tier option here (about $0.19 per three-day plan), with gpt-6-luna as the cheap fallback for bulk testing. Diego chose OpenAI; citation quality tests can still guide the choice between these two models.",
              "Total monthly estimate: about $0.50-$10.50 for light use and about $5-$105 for heavier testing on LLM costs, plus $0 for Vercel Hobby and Supabase Free, and $0 for image search APIs. On free tiers the platform cost is $0 while testing stays non-commercial. Upgrading both would add $45/month (Vercel Pro $20 + Supabase Pro $25).",
              "Suggested LLM spending cap: $25 per month for light prototype use, raised to $120 per month for heavier testing. Set it as a hard limit in the provider's billing settings.",
            ]}
          />
        </Section>

        <Section heading="Pricing sources">
          <LinkCards
            links={[
              { title: "OpenAI API pricing", site: "developers.openai.com", href: "https://developers.openai.com/api/docs/pricing" },
              { title: "OpenAI image generation guide (cost calculator)", site: "developers.openai.com", href: "https://developers.openai.com/api/docs/guides/image-generation#calculating-costs" },
              { title: "OpenAI GPT Image 1 model (shut down Oct 23, 2026)", site: "developers.openai.com", href: "https://developers.openai.com/api/docs/models/gpt-image-1" },
              { title: "OpenAI GPT-Image-2.6 Flare model", site: "developers.openai.com", href: "https://developers.openai.com/api/docs/models/gpt-image-2.6-flare" },
              { title: "Anthropic Claude pricing", site: "platform.claude.com", href: "https://platform.claude.com/docs/en/about-claude/pricing" },
              { title: "Gemini Developer API pricing", site: "ai.google.dev", href: "https://ai.google.dev/gemini-api/docs/pricing" },
              { title: "xAI API pricing", site: "docs.x.ai", href: "https://docs.x.ai/docs/pricing" },
              { title: "Vercel pricing (Hobby, Pro)", site: "vercel.com", href: "https://vercel.com/pricing" },
              { title: "Vercel Hobby plan and limits", site: "vercel.com", href: "https://vercel.com/docs/plans/hobby" },
              { title: "Vercel limits (function duration, memory, Git)", site: "vercel.com", href: "https://vercel.com/docs/limits" },
              { title: "Vercel Functions limits (bundle size, Chromium, body size)", site: "vercel.com", href: "https://vercel.com/docs/functions/limitations" },
              { title: "Vercel Terms of Service (Hobby is personal or non-commercial)", site: "vercel.com", href: "https://vercel.com/legal/terms" },
              { title: "Supabase pricing (Free, Pro)", site: "supabase.com", href: "https://supabase.com/pricing" },
              { title: "Openverse API", site: "api.openverse.org", href: "https://api.openverse.org/" },
            ]}
          />
        </Section>
      </Section>

      <Section heading="Risks" id="risks">
        <Table
          columns={["Risk", "Impact", "Mitigation"]}
          rows={[
            ["OpenAI key must be set on Vercel", "Without it, real generation cannot run.", "Diego adds OPENAI_API_KEY in the Vercel project's environment variables."],
            ["Citation accuracy", "Wrong or invented citations undermine the main differentiator.", "Cite only chunk ids from the teacher's sources; validate ids; flag unsourced claims."],
            ["Week generation quality and cost", "Up to 5 decks per plan multiplies calls and review time.", "One call per day; cap days at 5; log token usage per job and compare with the estimate."],
            ["Links that cannot be read", "Paywalls and script-heavy pages give thin sources.", "Show per-source status; let the teacher paste text instead."],
            ["Image license metadata gaps", "Missing author or license breaks attribution.", "Reject results without complete metadata; require fields on uploads."],
            ["Image relevance and safety", "Open libraries can return off-topic or unsuitable images.", "Teacher chooses every image."],
            ["Openverse rate limits", "Anonymous limits may throttle image search during testing.", "Register a free Openverse app for higher limits; cache search results."],
            ["Chromium PDF on Vercel", "The Chromium bundle may exceed the 250 MB function size, need more than 2 GB memory, or produce PDFs over the 4.5 MB response limit.", "Early feasibility check before feature 6 using @sparticuz/chromium + puppeteer-core (large functions or @sparticuz/chromium-min if too big); fallback is browser print-to-PDF from the preview."],
            ["Supabase free project pausing", "A free project pauses after 1 week of inactivity, which could surprise testers.", "Open the app regularly during testing, or move to Pro."],
            ["Tester data separation", "A missing Row Level Security rule could let one tester see another's plans.", "Enable RLS on every table and test with two accounts."],
            ["OpenAI credits", "The OpenAI account reported no credits remaining on Dec 15, 2026, so image cost could not be measured and real generation cannot run.", "Diego adds credits in OpenAI billing; then measure image tokens and confirm the monthly cap."],
            ["AI illustration accuracy", "Always-on AI illustrations can draw wrong diagrams or labels.", "Label them AI-generated illustration and warn that diagrams and labels may be wrong; cap monthly images per tester."],
            ["Price changes", "Gemini 3.8 Flash doubles on Jan 1, 2027; other prices can change.", "Recheck prices before committing; keep the provider swappable."],
          ]}
        />
      </Section>

      <Section heading="Conflicts reconciled" id="conflicts">
        <Table
          columns={["Topic", "Other page says", "Prototype plan"]}
          rows={[
            ["Week of decks", "MVP spec puts it in v1.1, after single-deck quality is proven.", "Prototype scope makes it hero flow 1; planned first. Single-day plans (1 day) still work."],
            ["Students", "MVP spec puts students in v2; prototype scope had a thin student view.", "The product is teacher-only; Diego removed student interaction completely on Dec 15, 2026."],
            ["Presenter problem marking", "MVP spec includes it in v1.", "Not in the prototype hero flows; cut."],
            ["Manual structure", "MVP spec includes manual slide structure in v1.", "Cut; editable AI outline only."],
            ["Style sample", "MVP spec suggests upload of a past deck plus a fallback questionnaire.", "Pasted sample only, plus an approved proposed style."],
            ["Missing image citation", "MVP spec says export is blocked or warned.", "Stronger: an image without complete attribution cannot be shown at all."],
            ["Competitors", "Landscape finds citations are white space and Chalkie is the closest week-of-decks rival.", "Supports the prototype priorities; no change needed."],
          ]}
        />
      </Section>

      <Section heading="Open decisions" id="decisions">
        <Rows
          rows={[
            { meta: "Waiting", title: "Landing page direction", detail: "figma bro has two design directions; Diego picks one before the landing page is built." },
            { meta: "Checking", title: "Chromium PDF on Vercel", detail: "Whether a Chromium PDF export fits Vercel's function limits (size, memory, duration, response size). Being checked now; browser print-to-PDF is the fallback." },
            { meta: "Needed", title: "Tester invites", detail: "Who gets invite-only tester accounts besides Diego and his mom." },
            { meta: "Confirm", title: "Free tiers", detail: "Whether to stay on Vercel Hobby and Supabase Free. Hobby is for personal or non-commercial use, and free Supabase projects pause after 1 week of inactivity." },
            { meta: "Blocked", title: "OpenAI credits", detail: "The account reported no credits remaining, so the image cost measurement and the cap check wait until Diego adds credits." },
            { meta: "Confirm", title: "Monthly image cap", detail: "Recommended 50 AI illustrations per tester per month, based on official cost estimates; confirm after measuring real usage." },
            { meta: "Proposed", title: "Find sources step", detail: "An optional step that finds extra sources through OpenAlex, Semantic Scholar and Wikipedia. Proposed but not approved by Diego; not built." },
            { meta: "Confirm", title: "Proposed cuts", detail: "Agree to cut presenter problem marking, manual structure, and DOCX uploads from the prototype." },
          ]}
        />
      </Section>
    </Page>
  );
}
