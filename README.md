# Homeroom

Homeroom is a teacher-side prototype for turning a few public pages or files into a multi-day lesson outline and a linked slide deck for each day.

A teacher pastes up to three public https links and uploads up to two PDFs or `.txt` files, then picks 1 to 5 days. Homeroom reads only the pages it was given, stores the text as source chunks, and drafts an outline the teacher can edit. Approving the outline writes one deck per day. Every slide title and bullet keeps a structured citation back to a source chunk, and those citations are also written into the speaker notes.

## Run locally

```bash
npm install
npm run dev
```

Local data lives in `.pglite`. There is no OpenAI key on this machine, so lesson drafts use the built-in sample planner, which arranges the extracted source text and still attaches real citations. The usage page stays at zero until OpenAI runs.

Set `OPENAI_API_KEY` for the published app in App Secrets. The model defaults to `gpt-6.1-terra`. Override it with `OPENAI_MODEL`.

## Later, not in this increment

Image search and uploads, selective regeneration in a teacher's style, PDF export, a student view, and Google Slides. The database tables for those are reserved and unused.
