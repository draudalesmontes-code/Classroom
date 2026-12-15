Canvas "Teacher Deck App: MVP Spec" (https://cursor.com/canvas/store-02abf431-7579-41c9-b6cd-2c203b009649/c65fc221-075d-460f-893d-b3b92f3cf84f):

import { Page, Section, Text, Table, TableOfContents, BulletList, Rows, Steps, Callout, LinkCards } from "grok/canvas";

export default function App() {
  return (
    <Page
      title="Teacher Deck App: MVP Spec"
      summary="A teacher-only tool for generating and editing slides, proven first by a starter prototype, that turns up to 3 public links and 2 files into linked, cited daily decks, with preview editing, style-aware regeneration, and PDF export."
      width="column"
    >
      <TableOfContents
        items={[
          { label: "1. Problem and target user", id: "problem" },
          { label: "Research and differentiators", id: "research" },
          { label: "2. Core user stories", id: "stories" },
          { label: "Starter prototype", id: "prototype" },
          { label: "Proposed home design", id: "home" },
          { label: "3. MVP scope", id: "scope" },
          { label: "Image sources", id: "images" },
          { label: "Stack, AI provider, and cost", id: "ai" },
          { label: "4. Roadmap", id: "roadmap" },
          { label: "5. Key risks and assumptions", id: "risks" },
          { label: "Before a real launch", id: "launch" },
          { label: "6. Product decisions", id: "decisions" },
          { label: "Changelog", id: "changelog" },
        ]}
      />

      <Callout lead="v1 in one line">
        A teacher gives a topic, public links, or files, approves an AI-proposed outline split across days, gets linked, cited daily decks, edits them in preview with style-aware regeneration, and exports a PDF.
      </Callout>

      <Section heading="1. Problem and target user" id="problem">
        <Text>
          Teachers spend hours turning source material (readings, links, curricula) into slide decks, then more time formatting and sourcing images. The app should cut that prep time while keeping the teacher in control of structure, voice, and sources. Assumption: the target user is an individual teacher in K-12 or higher education who builds their own decks. By decision on 2026-12-15, the product is a teacher-only tool for generating and editing slides.
        </Text>
      </Section>

      <Section heading="Research and differentiators" id="research">
        <BulletList
          items={[
            "Sources on every slide: no competitor advertises automatic source citations for slide text plus image attribution.",
            "A week of linked decks from one plan: only Chalkie offers comparable lesson series.",
          ]}
        />
        <LinkCards
          links={[
            { title: "Competitor landscape: AI slide-deck apps for teachers", site: "Edu Researcher", href: "https://cursor.com/canvas/store-02abf431-7579-41c9-b6cd-2c203b009649/386d3a07-6cee-4a9e-8945-2a45bb01932f" },
            { title: "Student privacy research (background only)", site: "Edu Researcher", href: "https://cursor.com/canvas/store-02abf431-7579-41c9-b6cd-2c203b009649/b6c53584-3f5b-495f-9a97-194977e2f249" },
            { title: "Starter prototype plan", site: "Lesson App Builder", href: "https://cursor.com/canvas/store-02abf431-7579-41c9-b6cd-2c203b009649/5f47b6e8-694b-406e-a8f2-c16157708a6f" },
          ]}
        />
      </Section>

      <Section heading="2. Core user stories" id="stories">
        <Section heading="Home and lesson plan">
          <Table
            columns={["Story", "Acceptance criteria", "Phase"]}
            rows={[
              ["As a teacher, I create a lesson plan from links and uploaded files.", "Up to 3 public links and 2 files (PDF or plain text); shows which sources were read and flags any that failed.", "v1"],
              ["As a teacher, I jump back to recent slides from home.", "Home lists recent decks with title and last edited; one click opens preview.", "v1"],
              ["As a teacher, I generate linked decks for several days from one lesson plan.", "Teacher picks days from today up to a week; AI proposes an outline split across days; teacher edits and approves; one linked deck per day, each editable separately.", "v1 (moved from v1.1)"],
            ]}
          />
        </Section>
        <Section heading="Deck building">
          <Table
            columns={["Story", "Acceptance criteria", "Phase"]}
            rows={[
              ["As a teacher, I get an AI-proposed structure.", "Before generating slides, the app shows an editable outline (slide titles and purpose); teacher can reorder, add, remove, then approve.", "v1"],
              ["As a teacher, I define the structure manually.", "Teacher enters or pastes slide titles/sections; generated slides follow that order exactly.", "Later (cut from prototype)"],
            ]}
          />
        </Section>
        <Section heading="Preview-mode editing">
          <Table
            columns={["Story", "Acceptance criteria", "Phase"]}
            rows={[
              ["As a teacher, I select one or more slides to edit.", "Multi-select in preview; actions apply only to the selection; unselected slides stay unchanged.", "v1"],
              ["As a teacher, I regenerate selected text in my own style.", "Style comes from a single pasted style sample; result shown before/after and can be reverted.", "v1"],
              ["As a teacher, I regenerate in a proposed style that I approve.", "App proposes a style with a short description; nothing is applied until the teacher approves.", "v1"],
              ["As a teacher, I see sources for claims in speaker notes.", "Speaker notes list sources per slide, traceable to the input links/files; unsupported claims are flagged.", "v1"],
              ["As a teacher, every slide image has a source line.", "No image is shown without its source line; source depends on image type (see Image sources).", "v1"],
              ["As a teacher, I add animations from a spec.", "Teacher describes the animation in plain language; preview plays it.", "Later"],
            ]}
          />
        </Section>
        <Section heading="Export">
          <Table
            columns={["Story", "Acceptance criteria", "Phase"]}
            rows={[
              ["As a teacher, I export to PDF.", "PDF matches preview layout; includes speaker notes and citations; warns first if the deck has images flagged \"rights not verified\".", "v1"],
              ["As a teacher, I export to Google Slides.", "Deck appears in the teacher's Google Drive as editable slides with notes and citations preserved.", "Later"],
            ]}
          />
        </Section>
        <Section heading="Presenting">
          <Table
            columns={["Story", "Acceptance criteria", "Phase"]}
            rows={[
              ["As a teacher, I mark problem sections while presenting.", "In present mode, one tap flags the current slide (optional short note) without interrupting the class; flags appear on the deck afterwards for editing.", "Later (cut from prototype)"],
            ]}
          />
        </Section>
      </Section>

      <Section heading="Starter prototype" id="prototype">
        <Text>
          Built by Lesson App Builder and teacher-only. Plan: https://cursor.com/canvas/store-02abf431-7579-41c9-b6cd-2c203b009649/5f47b6e8-694b-406e-a8f2-c16157708a6f
        </Text>
        <BulletList
          items={[
            "Done means a pasted link becomes 3 linked, cited daily decks, plus preview editing, regeneration in the teacher's style or an approved proposed style, and PDF export.",
            "Inputs: public pages only, up to 3 links and 2 files (PDF or plain text).",
            "Cut from the prototype: presenter problem marking, DOCX uploads, Google sign-in, manual outline entry, Google Slides export, and animations.",
            "Testing uses invite-only tester accounts (Diego and his mom).",
          ]}
        />
      </Section>

      <Section heading="Proposed home design" id="home" caption="Proposed 2026-12-15. Pending Diego's OK and Edu Researcher's intuitiveness review.">
        <Rows
          rows={[
            { lead: "1", title: "\"What are you teaching?\" box", detail: "One big box for a topic, links, or files, plus days from today up to a week. One button: \"Build my lesson\"." },
            { lead: "2", title: "\"Try a sample lesson\"", detail: "A one-click example." },
            { lead: "3", title: "Getting-started steps", detail: "Three small steps that disappear after the first deck." },
            { lead: "4", title: "\"Show me your style\" card", detail: "Optional." },
            { lead: "5", title: "Returning users", detail: "See \"Continue this week's plan\" and recent decks." },
          ]}
        />
      </Section>

      <Section heading="3. MVP scope" id="scope">
        <Table
          columns={["Feature", "Scope", "Rationale"]}
          rows={[
            ["Home: create from links and files", "In v1", "Entry point of the core loop; needed to prove input-to-deck quality."],
            ["Home: recent slides", "In v1", "Cheap, and teachers return to decks repeatedly."],
            ["Week of linked decks from one plan", "In v1", "Moved from v1.1: a key differentiator (only Chalkie is close), and the prototype's hero flow."],
            ["Single-day plan (one deck)", "In v1", "Same flow with 1 day selected."],
            ["AI-proposed editable outline", "In v1", "Teacher control over structure is core to trust."],
            ["Manual outline entry", "Later", "Cut from the prototype; the editable AI outline covers teacher control."],
            ["Preview editing with slide selection", "In v1", "Teachers will always need to fix AI output."],
            ["Regenerate in teacher's or approved proposed style", "In v1", "Voice matching is a key part of the editing experience."],
            ["Sources in speaker notes on every slide", "In v1", "Top differentiator: no competitor advertises it."],
            ["Source line on every slide image", "In v1", "Reduces copyright and attribution risk from day one."],
            ["PDF export", "In v1", "Decided: PDF comes first; universal, no third-party integration."],
            ["\"Find sources\" step (OpenAlex, Semantic Scholar, Wikipedia)", "Proposed", "Not approved; would help teachers who start from a topic rather than their own sources."],
            ["Mark problem sections while presenting", "Later", "Cut from the prototype; not needed to prove the core flows."],
            ["DOCX uploads, Google sign-in", "Later", "Cut from the prototype; PDF and text cover inputs, and invite-only accounts cover access."],
            ["Google Slides export", "Later", "Needs Google OAuth and fidelity work; PDF covers the first release."],
            ["Animations from specs", "Later", "Polish, not needed to validate core value."],
          ]}
        />
        <Text>Out of scope by decision: student interaction and quizzes.</Text>
      </Section>

      <Section heading="Image sources" id="images" caption="Decided 2026-12-14. Every slide image needs a source line.">
        <Table
          columns={["Source", "Rule"]}
          rows={[
            ["Openly licensed search", "Openverse or Wikimedia Commons; source line carries title, author, license, and link."],
            ["Images from the teacher's uploaded docs", "AI captions them and suggests where they go; the teacher confirms each one."],
            ["AI-generated illustrations", "Made from text only, never by remixing copyrighted images; labeled \"AI-generated illustration\", with a warning that diagrams and labels can be wrong."],
            ["Teacher's own copyrighted images for education use", "Teacher picks a rights status and ticks an acknowledgment saved with a timestamp. Editor only: red outline and \"rights not verified\" badge. Teacher gets a heads-up before exporting a PDF with flagged images."],
            ["Still out", "Grabbing images from pasted web pages, and image-to-image remixes of copyrighted images."],
          ]}
        />
      </Section>

      <Section heading="Stack, AI provider, and cost" id="ai">
        <BulletList
          items={[
            "Stack (2026-12-15): Vercel hosting plus Supabase (Postgres, storage, auth) in Diego's own accounts, replacing Grok Build.",
            "Access: invite-only tester accounts (Diego and his mom) through Supabase auth.",
            "AI provider: OpenAI on a paid API key, capped at about $25/month.",
            "API data isn't used for training by default.",
            "Builder estimate: about $0.50 to $10/month at light use.",
            "Image generation cost per image hasn't been measured yet.",
          ]}
        />
      </Section>

      <Section heading="4. Roadmap" id="roadmap">
        <Steps
          steps={[
            { title: "Phase 1: Starter prototype and teacher MVP (v1)", detail: "Goal: a pasted link becomes linked, cited daily decks that the teacher edits in their own voice and exports as PDF. Includes home, week-of-decks, editable AI outline, preview editing, sources on every slide, and PDF export, tested by invite-only testers." },
            { title: "Phase 2: Fit into existing tools (v1.1)", detail: "Goal: broaden inputs and outputs. Candidates: Google Slides export, DOCX uploads, Google sign-in, manual outline entry, presenter problem marking, animations." },
            { title: "Phase 3: Polish and scale for teachers (Later)", detail: "Goal: make weekly deck creation faster and more reliable for more teachers, informed by tester feedback and any approved proposals such as the home design or the find-sources step." },
          ]}
        />
      </Section>

      <Section heading="5. Key risks and assumptions" id="risks">
        <Table
          columns={["Risk or assumption", "Why it matters", "Mitigation"]}
          rows={[
            ["Citation accuracy", "AI may cite sources that don't support a claim or invent references, undermining the main differentiator.", "Cite only from the teacher's inputs; validate source references; flag unsupported claims for review."],
            ["Image copyright", "Citations alone don't grant usage rights; teacher-owned copyrighted images are unverified; AI diagrams can be wrong.", "Use the decided image sources; label and badge as specified; add a rights-holder report flow and a lawyer's review of the acknowledgment before launch."],
            ["AI cost", "Week generation and regenerations multiply model calls; image generation cost is unmeasured.", "OpenAI paid key capped at about $25/month; log cost per plan; measure image cost early."],
            ["Style matching quality", "One style sample may not capture a teacher's voice well.", "Before/after view and revert; teacher can replace the sample."],
            ["Input handling", "Links may be paywalled or unreadable; only public pages are supported.", "Show per-source status; let teachers proceed with partial inputs."],
            ["Stack move to Vercel and Supabase", "PDF rendering and storage behavior may differ from the Grok Build plan.", "Test PDF export early on Vercel."],
            ["Assumption: individual teachers first", "Schools and districts buy differently.", "Validate with individual teachers, starting with the invite-only testers."],
          ]}
        />
      </Section>

      <Section heading="Before a real launch" id="launch">
        <BulletList
          items={[
            "A way for rights holders to report an image.",
            "A lawyer's review of the image-rights acknowledgment wording.",
          ]}
        />
      </Section>

      <Section heading="6. Product decisions" id="decisions">
        <Rows
          rows={[
            { lead: "1", title: "Launch segment: K-12 or higher education?", detail: "Still open. Recommendation: start with secondary K-12 and higher-ed teachers as one teacher-only audience.", status: { label: "Open" } },
            { lead: "2", title: "Where do deck images come from?", detail: "Openly licensed search, images from teacher docs, text-only AI illustrations, and teacher-owned images with an acknowledgment (see Image sources).", status: { label: "Resolved", tone: "success" } },
            { lead: "3", title: "How is the teacher's style captured?", detail: "A single pasted style sample.", status: { label: "Resolved", tone: "success" } },
            { lead: "4", title: "Is Google Slides export required at launch?", detail: "No. PDF comes first; Google Slides is Later.", status: { label: "Resolved", tone: "success" } },
            { lead: "5", title: "AI provider and budget", detail: "OpenAI on a paid API key, capped at about $25/month.", status: { label: "Resolved", tone: "success" } },
            { lead: "6", title: "Week of decks and student view in the prototype", detail: "Week-of-decks moves into v1. Superseded on 2026-12-15: student interaction is removed from the product entirely.", status: { label: "Resolved", tone: "success" } },
            { lead: "7", title: "Student interaction", detail: "Removed entirely on 2026-12-15: the product is a teacher-only tool for generating and editing slides, with no student interaction and no quizzes.", status: { label: "Resolved", tone: "success" } },
            { lead: "8", title: "Stack and testers", detail: "Vercel plus Supabase in Diego's own accounts; invite-only tester accounts (Diego and his mom).", status: { label: "Resolved", tone: "success" } },
            { lead: "9", title: "Proposed home design", detail: "See Proposed home design. Waiting on Diego's OK and Edu Researcher's intuitiveness review.", status: { label: "Proposed" } },
            { lead: "10", title: "\"Find sources\" step", detail: "OpenAlex, Semantic Scholar, and Wikipedia. Proposed, not approved.", status: { label: "Proposed" } },
          ]}
        />
      </Section>

      <Section heading="Changelog" id="changelog">
        <BulletList
          items={[
            "2026-12-14: Folded in Edu Researcher findings and Diego's decisions: week-of-decks moved to v1, starter prototype scoped teacher-side, image sources and OpenAI provider set, style capture, images, and PDF-first marked resolved.",
            "2026-12-15: Removed all student interaction and quizzes by decision; stack moved to Vercel plus Supabase with invite-only testers; added the proposed home design and the proposed find-sources step.",
          ]}
        />
      </Section>
    </Page>
  );
}
