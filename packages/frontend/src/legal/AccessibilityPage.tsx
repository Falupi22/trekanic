import { LegalPage } from "./LegalPage"
import { SITE } from "./site"

const AccessibilityPage = () => (
  <LegalPage title="Accessibility Statement">
    <p>
      We want everyone to be able to book a service with {SITE.name}. We aim to meet the Israeli Standard SI 5568, which
      is based on the Web Content Accessibility Guidelines (WCAG) 2.0 at level AA.
    </p>

    <h2>What we have done</h2>
    <ul>
      <li>Everything works with a keyboard, with a “skip to content” link and visible focus.</li>
      <li>Forms, buttons and dialogs have labels and error messages that screen readers announce.</li>
      <li>Light and dark modes, and a layout that works from small phones to wide screens.</li>
      <li>On phones the calendar switches to a list that is easier to read.</li>
      <li>The main pages are checked by automated accessibility tests (axe).</li>
    </ul>

    <h2>Known limitations</h2>
    <ul>
      <li>The site has not yet been audited by an independent accessibility expert.</li>
    </ul>

    <h2>Contact the accessibility coordinator</h2>
    <p>
      If something is hard to use, tell us and we will help you book and fix it. Accessibility coordinator:{" "}
      {SITE.operator}, <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>. We answer within 14 days.
    </p>
  </LegalPage>
)

export default AccessibilityPage
