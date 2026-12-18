import { ExternalLink, SectionHeader } from '@/components/ui'
import { PageContainer } from '@/layouts'

const REPO_URL = 'https://github.com/D-Indexer/Indexer-Frontend'

const ACR_URL = `${REPO_URL}/blob/main/docs/accessibility/acr.md`

const commitments = [
  'Every interactive control is reachable and operable with a keyboard alone, with a visible focus outline.',
  'Colour is never the only way information is conveyed; statuses pair colour with text and a badge label.',
  'Pages reflow to a 320 CSS pixel viewport without horizontal scrolling, and text can be zoomed to 200%.',
  'Motion respects the prefers-reduced-motion setting, and the app ships a high-contrast theme.',
  'Automated axe checks run in the test suite for the main flows, and manual checks cover the rest.',
] as const

/** Public accessibility statement, linked from the footer. */
export const AccessibilityPage = () => {
  return (
    <PageContainer>
      <SectionHeader
        eyebrow="Accessibility"
        title="Accessibility statement"
        description="Folder aims to meet WCAG 2.2 level AA. This page summarises our conformance status and how to report a barrier."
      />
      <section className="stack">
        <h2>Conformance status</h2>
        <p>
          Folder is <strong>partially conformant</strong> with WCAG 2.2 level AA. Partially conformant means
          some content does not fully conform, and the known gaps are listed in the{' '}
          <ExternalLink href={ACR_URL}>Accessibility Conformance Report</ExternalLink>.
        </p>
      </section>
      <section className="stack">
        <h2>What we do</h2>
        <ul>
          {commitments.map((commitment) => (
            <li key={commitment}>{commitment}</li>
          ))}
        </ul>
      </section>
      <section className="stack">
        <h2>Feedback</h2>
        <p>
          If you meet a barrier, please open an issue on the{' '}
          <ExternalLink href={`${REPO_URL}/issues`}>issue tracker</ExternalLink> describing the page, the
          assistive technology you use and what happened. We aim to respond within five working days.
        </p>
      </section>
    </PageContainer>
  )
}
