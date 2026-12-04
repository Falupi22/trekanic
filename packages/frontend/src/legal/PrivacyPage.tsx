import { LegalPage } from "./LegalPage"
import { SITE } from "./site"

const PrivacyPage = () => (
  <LegalPage title="Privacy Policy">
    <p>
      {SITE.name} is an online booking system for a bicycle service workshop. It is operated by {SITE.operator} (
      {SITE.country}). This policy explains what we collect, why, and your rights. Questions or requests:{" "}
      <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.
    </p>

    <h2>What we collect</h2>
    <ul>
      <li>
        <b>Your account</b>: your email address and a securely hashed password. Accounts are created by the workshop; we
        never store your password in readable form.
      </li>
      <li>
        <b>Your appointments</b>: the service you booked, the date and time, the mechanic, and the description you
        write. Please do not include sensitive details in the description.
      </li>
      <li>
        <b>Alert history</b>: changes to your appointments (booked, moved, cancelled), shown in the app.
      </li>
      <li>
        <b>Sign-in</b>: a session cookie (<code>trekanic.sid</code>) that keeps you signed in for up to 7 days.
      </li>
      <li>
        <b>Technical data</b>: server logs with IP address and errors, used for security and troubleshooting.
      </li>
      <li>
        <b>Analytics, only if you accept</b>: Google Analytics records which pages are viewed and when someone signs in
        or books, without your email or any other personal details. It is off until you click Accept, and you can change
        your choice at any time with “Cookie settings” at the bottom of the page.
      </li>
    </ul>

    <h2>Why we use it</h2>
    <ul>
      <li>
        To book, change and cancel your appointments and to tell you about changes (needed to provide the service).
      </li>
      <li>To keep the system secure and working.</li>
      <li>With your consent only: to understand how the site is used and improve it (analytics).</li>
    </ul>
    <p>We do not sell your data or show ads.</p>

    <h2>Who else processes it</h2>
    <ul>
      <li>
        <b>Hosting</b>: the website is hosted by Vercel, and the server and database by our hosting providers. They
        store the data for us only.
      </li>
      <li>
        <b>Google (Gmail)</b>: sends you an email when the workshop changes or cancels your appointment.
      </li>
      <li>
        <b>Google Analytics</b>: only if you accept analytics cookies.
      </li>
    </ul>
    <p>
      Some of these providers are outside Israel, so your data may be transferred abroad under their data protection
      terms.
    </p>

    <h2>Cookies and storage</h2>
    <ul>
      <li>
        <code>trekanic.sid</code>: keeps you signed in. Necessary; set only when you sign in.
      </li>
      <li>
        <code>analytics-consent</code> (stored in your browser): remembers whether you accepted analytics.
      </li>
      <li>
        <code>_ga</code>, <code>_ga_*</code>: Google Analytics, only after you accept. They last up to 2 years and are
        deleted when you decline.
      </li>
    </ul>

    <h2>How long we keep it</h2>
    <ul>
      <li>Account and appointments: while your account exists.</li>
      <li>Alert history: 180 days, then deleted automatically.</li>
      <li>Sign-in sessions: up to 7 days of inactivity.</li>
      <li>Analytics data: 2 months.</li>
    </ul>

    <h2>Your rights</h2>
    <p>
      You can ask to see, correct or delete your data, or to stop analytics. Email{" "}
      <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a> from the address on your account; we answer within
      30 days. When we delete an account, its appointments, alerts and sessions are deleted with it. You may also
      complain to the Privacy Protection Authority in Israel, or to your local data protection authority.
    </p>

    <h2>Security</h2>
    <p>
      Passwords are hashed, traffic is encrypted (HTTPS), sign-in attempts are limited, and only the workshop's staff
      can see all appointments. If a data breach puts your data at risk, we will tell you and the authorities as the law
      requires.
    </p>

    <h2>Changes</h2>
    <p>We will update this page and its date when this policy changes.</p>
  </LegalPage>
)

export default PrivacyPage
