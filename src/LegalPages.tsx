import type { ReactNode } from "react";

const OPERATOR = "BetaX (Pty) Ltd";
const REGISTRATION = "2020/940680/07";
const CONTACT = "servicedesk@betax.co.za";
const UPDATED = "24 December 2026";

function Shell({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return <main className="lg-shell">
    <header className="lg-head">
      <a className="lg-brand" href="/"><span>F</span><strong>FIXIT</strong></a>
      <nav aria-label="Legal pages"><a href="/privacy">Privacy policy</a><a href="/data-deletion">Delete your data</a></nav>
    </header>
    <article className="lg-body">
      <p className="lg-draft" role="note">Draft for review. This page has not been reviewed by a lawyer and may change before Fixit launches.</p>
      <h1>{title}</h1>
      <p className="lg-intro">{intro}</p>
      <p className="lg-meta">Last updated {UPDATED}</p>
      {children}
    </article>
    <footer className="lg-foot">© 2026 Fixit, operated by {OPERATOR} · South Africa</footer>
  </main>;
}

export function PrivacyPolicy() {
  return <Shell title="Privacy policy" intro="This page explains what personal information Fixit collects, why we collect it, who we share it with and the choices you have.">
    <h2>Who we are</h2>
    <p>Fixit is operated by {OPERATOR} (company registration {REGISTRATION}), a South African company. For the Protection of Personal Information Act, 2013 (POPIA), {OPERATOR} is the responsible party for the personal information processed through Fixit.</p>
    <p>Information Officer, {OPERATOR}. Contact: <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.</p>

    <h2>What we collect</h2>
    <ul>
      <li><b>Account details:</b> your name and email address, and a password if you sign up with email. If you sign in with Google, Microsoft or Facebook, that provider shares your name, email address and, where it has one, your profile picture with us.</li>
      <li><b>Your workspace:</b> whether you use Fixit as a client, an artisan or an installer, and the workspaces you belong to.</li>
      <li><b>Requests:</b> what you describe, the photos you upload, the area or room, wall lengths, unit counts, measurements and the options you pick.</li>
      <li><b>Work records:</b> quotes, accepted jobs, milestones, evidence of completed work, messages, invoices and payment records.</li>
      <li><b>Artisan and installer profiles:</b> trades, years of experience, pricing approach, service areas and verification records.</li>
      <li><b>Security records:</b> sign-ins and actions taken in Fixit, with a scrambled (hashed) version of your IP address and your browser type, so we can detect and investigate misuse.</li>
    </ul>

    <h2>How we use it</h2>
    <ul>
      <li>To run your account and show your requests, quotes and jobs to the right people.</li>
      <li>To work out an indicative price range for a kitchen. This range is a rough guide, not a quote.</li>
      <li>To generate work cards and picture mockups with OpenAI models when you ask for them.</li>
      <li>To keep Fixit secure, investigate problems and keep an audit trail of important actions.</li>
    </ul>
    <p>We do not sell your personal information, and Fixit does not use advertising trackers.</p>

    <h2>Model-generated work cards and mockups</h2>
    <p>When you ask for a generated work card or mockup, Fixit sends your request details and the photo you chose to OpenAI, whose language model drafts work cards and whose image-generation model produces mockups. For text drafts we switch off OpenAI's option to store responses. Picture mockups are made with OpenAI's image service under OpenAI's API terms. We send OpenAI a scrambled identifier instead of your name or email. The finished mockup is saved in your Fixit account.</p>

    <h2>Who we share it with</h2>
    <ul>
      <li><b>Other Fixit users:</b> artisans and installers who can quote on your request see its details and photos. Once you accept a quote, that artisan or installer sees what they need to do the job.</li>
      <li><b>Supabase:</b> stores Fixit's database, sign-in records and uploaded files. Fixit's Supabase project is hosted in Ireland.</li>
      <li><b>Vercel:</b> hosts the Fixit website and the services behind it. Vercel may process requests in the United States.</li>
      <li><b>OpenAI:</b> runs the models described above, in the United States.</li>
      <li><b>Google, Microsoft or Facebook:</b> only if you choose to sign in with one of them.</li>
      <li><b>Authorities:</b> where the law requires us to.</li>
    </ul>

    <h2>Information sent outside South Africa</h2>
    <p>Because these service providers are based outside South Africa, your information is processed in other countries. We use providers that commit to protecting it, as section 72 of POPIA expects.</p>

    <h2>How long we keep it</h2>
    <p>We keep your information while your account is open. Quotes, jobs, invoices and payment records may need to be kept for longer where the law requires it, for example for tax records. When we no longer need information, we delete it or remove what identifies you.</p>

    <h2>How we protect it</h2>
    <p>Each workspace can only see its own records, uploaded files are private and opened through short-lived links, and important actions are logged. No system is perfectly secure, so please tell us straight away if you think your account has been misused.</p>

    <h2>Your rights</h2>
    <p>Under POPIA you can ask to see the personal information we hold about you, ask us to correct or delete it, and object to how we use it. Email <a href={`mailto:${CONTACT}`}>{CONTACT}</a>. To delete your account and data, see <a href="/data-deletion">Delete your data</a>.</p>
    <p>If you are not happy with how we handle your request, you can complain to the Information Regulator (South Africa) at <a href="https://inforegulator.org.za" rel="noreferrer">inforegulator.org.za</a>.</p>

    <h2>Cookies and browser storage</h2>
    <p>Fixit stores a sign-in token in your browser so you stay signed in, and briefly remembers the page you were on while you sign in. We do not use advertising or analytics cookies.</p>

    <h2>Children</h2>
    <p>Fixit is meant for people aged 18 and over.</p>

    <h2>Changes to this policy</h2>
    <p>We will update the date at the top when this policy changes, and tell account holders about important changes.</p>
  </Shell>;
}

export function DataDeletion() {
  return <Shell title="Delete your data" intro="You can ask us to delete your Fixit account and the personal information linked to it at any time.">
    <h2>How to ask</h2>
    <ol>
      <li>Email <a href={`mailto:${CONTACT}?subject=Delete%20my%20Fixit%20data`}>{CONTACT}</a> from the email address on your Fixit account, with the subject "Delete my Fixit data".</li>
      <li>Tell us how you sign in: email and password, Google, Microsoft or Facebook.</li>
      <li>We may ask you to confirm the request, so that nobody else can delete your account.</li>
    </ol>
    <p>We will confirm when your data has been deleted, within 30 days of your request.</p>

    <h2>What we delete</h2>
    <ul>
      <li>Your account, name, email address and sign-in details.</li>
      <li>Your requests, photos, measurements and generated mockups.</li>
      <li>Your artisan or installer profile, if you have one.</li>
    </ul>

    <h2>What we may keep</h2>
    <p>Quotes, jobs, invoices and payment records that another Fixit user relies on, or that the law requires us to keep, such as tax records. Where we keep these, we remove what identifies you wherever we can. Security logs may also be kept to protect the service.</p>

    <h2>If you signed in with Facebook, Google or Microsoft</h2>
    <p>You can also remove Fixit's access in that account's settings: on Facebook under Settings, then Apps and websites; on Google under your Google Account's third-party connections; on Microsoft under your account's app permissions. Removing access stops the sign-in but does not delete what Fixit holds, so please also email us as above.</p>
  </Shell>;
}
