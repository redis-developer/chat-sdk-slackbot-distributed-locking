import styles from "./page.module.css";

const setupSteps = [
  {
    body: "Install deps, copy the env file, update it with your OPENAI_API_KEY, and start Redis locally.",
    command: "pnpm install\ncp .env.example .env.local\ndocker compose up -d redis",
    title: "1. Start the local stack",
  },
  {
    body: "Run the app and expose it with a tunnel so Slack can reach the webhook route.",
    command: "pnpm dev\nlt --port 3000",
    title: "2. Run the app",
  },
  {
    body: "Paste `slack-manifest.yml` into Slack, then replace the placeholder URL with your tunnel URL.",
    command:
      "https://your-domain.com/api/webhooks/slack\nSLACK_BOT_TOKEN=...\nSLACK_SIGNING_SECRET=...",
    title: "3. Install the Slack app",
  },
  {
    body: "Mention the bot in a support thread and confirm the triage reply appears in Slack. Use the Markdown tutorial for the full architecture and reliability walkthrough.",
    command: "@triage-bot billing access broke after renewal",
    title: "4. Trigger a triage run",
  },
];

export default function Home() {
  return (
    <main className={styles.page}>
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <p className={styles.eyebrow}>Setup</p>
          <h1 className={styles.heroTitle}>Slack support triage bot</h1>
          <p className={styles.sectionLead}>
            Run the bot in four steps. Set up the bot, connect Slack, and validate the triage flow in
            Slack.
          </p>
        </div>

        <div className={styles.setupGrid}>
          {setupSteps.map((step) => (
            <article className={styles.setupCard} key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
              <pre className={styles.codeBlock}>
                <code>{step.command}</code>
              </pre>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
