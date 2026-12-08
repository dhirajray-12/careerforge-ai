# Career Desk

Open Career Desk from the workspace navigation. The dashboard uses personal application, resume, milestone and reminder counts.

## Applications

Record a company, role and status, then add a job link, contacts, location, salary or important dates. Use the board to drag between stages or change the card’s stage selector. The list supports search and stage filters, and the calendar shows the selected UTC month. Link a previously saved Job Match to show its score, or associate an uploaded resume version. Follow-up drafts open in Communications. CSV exports include up to 2,000 filtered records and protect cells with formula-like prefixes.

Each edit uses the current application revision. A conflicting edit returns 409. Status history retains up to 40 changes.

## Resume Builder

Start a draft from your profile and choose Classic or Modern. Add, edit or reorder sections through drag and drop or the arrow controls. The live preview updates as you type. The editor autosaves after a short pause, keeps up to 12 past revisions, and can restore or duplicate saved content. Exports use the saved revision. The writing assistant proposes editable text and requires an explicit **Use suggestion** action.

PDF and DOCX exports use a single-column layout with semantic section headings. The PDF uses built-in fonts. Check multilingual content in DOCX when the PDF font cannot render it.

## Communications and learning

Choose an outreach type and tone, add facts, optionally associate an application or resume, and generate an editable draft. Configure the existing OpenAI adapter for model-assisted drafts. Local mode supplies message templates. Drafts remain in CareerForge until you copy or download them.

Learning compares self-reported skills with required terms from a job description or a role catalog. Plans allocate estimated practice hours within your weekly budget. Save completion on individual milestones. Provider-assisted plans can use recent interview feedback. The app only saves resources and activities returned through its structured workflow, and local exercises use rule-based templates.

## Reminders

The Notifications page checks due interviews, follow-ups and the next unfinished learning milestone. Due dates use UTC calendar days. The collector considers dates from the previous 14 days and deduplicates notices by source and due date. Configure Redis to run the BullMQ scan every five minutes. In-app reminders update while the notification page is open.

Verified accounts can opt in to email reminders. Email delivery needs the existing mail adapter and Redis worker. The worker claims deliveries atomically and retries known delivery failures. A delivery interrupted after claiming is retained in that state for inspection to avoid duplicate mail.

## Verification

Run the MongoDB test suite with `TEST_MONGODB_URI`. Tests cover application ownership and revision conflicts, calendar filters and CSV handling, both resume exports, linked outreach, learning progress, reminder deduplication, verified email opt-in and account deletion. The real mail transport and Redis worker require configured services. See [OpenAPI](openapi.json) for request and response details.
