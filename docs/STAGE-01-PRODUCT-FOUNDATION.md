# VIRGINS Dating App — Stage 1: Product foundation

Status: proposed requirements; not a production implementation or legal clearance.

## Mission
An adult-only, intentional dating community for people who voluntarily identify as virgins or are currently practising celibacy, with an emphasis on long-term relationships and respect for personal boundaries. No manufactured engagement or pay-to-reveal matches.

## Membership and matching
- 18+ only; establish a proportionate age and identity assurance process before launch.
- Members voluntarily attest to virginity or current celibacy and agreement to respect others' boundaries. Self-declaration is not independently verified. No invasive examinations, sexual-history evidence, intimate photos, or AI inference.
- Let members choose whom they wish to meet, including men or women, and apply mutual preferences. Do not impose identity-policing or blanket protected-characteristic exclusion without qualified legal review; keep all copy respectful.
- Do not require reasons for celibacy, details of prior sexual experiences, or minimum duration. Allow preference changes and private visibility controls. Do not shame people whose circumstances change.
- Verification badge describes age/identity assurance only, never virginity.
- MVP discovery: real, eligible, active profiles; mutual likes create matches; matched users can exchange messages free; visible block/report/unmatch controls. Never simulate matches or inflate counts.

## Product and commercial principles
Free: account, discovery, likes, mutual matches, basic messaging, reporting, blocking, safety tools, deletion.
Optional paid features, after validation: enhanced profile customisation and additional convenience features. No mandatory payment to reveal a match, no hidden renewal, no paid safety features. Disclose prices, renewal, cancellation, and restore-purchase flows. No sale or advertising targeting of intimate data.

## Technical starting point
Existing package.json declares React 18, Vite, TypeScript, Expo/React Native, Express, Mongoose and Socket.IO; dependencies alone do not establish working services. Audit current source, builds, secret exposure, database and auth before selecting or migrating infrastructure. Keep secrets server-side; no Gemini key in frontend or public repo. Prefer web-first MVP, then mobile; provisional UK pilot.

## Privacy and safety launch gates
- Conduct UK GDPR DPIA and document Article 6 basis and Article 9 condition before collection of sex-life data; assess freely given, specific explicit consent and withdrawal with counsel.
- Treat eligibility attestation and matching preferences as sensitive, private by default. Minimise data; separate eligibility from profile, encrypt in transit and at rest, implement scoped access and auditable administrative access, deletion and retention. Never log intimate values or send to third-party AI/analytics.
- Apply rate limits, anti-enumeration and anti-scraping, account takeover safeguards, abuse detection, reporting and human escalation. No exact location disclosure; no minors or explicit images. Provide scam warnings and safety resources.
- Review UK Equality Act, online safety applicability and consumer subscription requirements with counsel. Review Apple user-generated content, discriminatory content and dating differentiation rules before app submission.
- References: https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/lawful-basis/a-guide-to-lawful-basis/special-category-data/ ; https://www.who.int/publications/i/item/WHO-RHR-18.15 ; https://developer.apple.com/app-store/review/guidelines/ ; https://www.equalityhumanrights.com/guidance/codes-practice/code-practice-services-public-functions-and-associations/chapter-two

## Delivery roadmap
1. Product foundation (this specification).
2. Existing-code audit, reproducible builds, architecture, secrets and threat model.
3. Authentication, age assurance, onboarding, consent and privacy.
4. Profiles, discovery, reciprocal preference matching and real likes.
5. Mutual matches, real-time chat and notifications.
6. Trust and safety, moderation, reporting and admin console.
7. Premium convenience features and transparent billing.
8. Responsive web QA, accessibility, security and closed UK pilot.
9. iOS and Android clients, store review and phased release.

## Minimum acceptance tests before pilot
- Under-18 accounts cannot use dating functionality; pending assurance cannot appear in discovery.
- A match is created only by two actual eligible users expressing reciprocal interest; duplicate requests are idempotent.
- Free matched members can message without subscription; blocked members cannot view or message each other.
- Eligibility information is inaccessible to other users by default and absent from logs/analytics; withdrawal and deletion work.
- Reports enter moderation queue and have audited resolution; test accounts clearly labelled and segregated from production.
- No hard-coded credentials; build and security checks pass; independent review of sensitive data and moderation processes.
