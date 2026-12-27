import type { ReactNode } from 'react';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import CodeBlock from '@theme/CodeBlock';
import Heading from '@theme/Heading';
import Layout from '@theme/Layout';
import ThemedImage from '@theme/ThemedImage';
import styles from './index.module.css';

const example = `test('Cancelling a paid booking refunds it and notifies the guest', scenario(), () => {
  Given\`a \${Guest} has a confirmed \${Booking} they paid for\`;
  const stay: Stay = { guest: 'Alice', status: 'confirmed', paid: true };
  When\`the \${Guest} \${cancel.s} the \${Booking}\`;
  cancelBeforeArrival(stay);
  Then\`the \${BookingSystem} \${refund.s} the \${Payment} for the \${Booking}\`;
  expect(stay.refunded).toBe(true);
  Then\`the \${BookingSystem} sends a \${Confirmation} to the \${Guest}\`;
  expect(stay.notified).toEqual(['Alice']);
});`;

const pytestGiven = 'https://nwilbert.github.io/pytest-given/latest';

const examples = [
  ['coffeeshop', 'Coffeeshop', 'a tour of the core features.'],
  ['coffeeshop-js', 'Coffeeshop in JavaScript', 'the same suite without its types.'],
  [
    'hotel-booking',
    'Hotel booking',
    'a glossary declared in code, with sections and avoided words.',
  ],
  ['table-glossary', 'Table glossary', 'a Markdown glossary and its generated term handles.'],
  ['coffee-kiosk', 'Coffee kiosk', 'a web page under Playwright Test, on a desktop and a phone.'],
] as const;

export default function Home(): ReactNode {
  const reports = useBaseUrl('/examples');
  const report = `${reports}/coffeeshop.html`;
  const hotelReport = `${reports}/hotel-booking.html#scenario=hotel-booking/cancelling-a-paid-booking-refunds-it-and-notifies-the-guest`;
  return (
    <Layout description="Narrated scenarios for TypeScript and JavaScript tests, reported with pytest-given">
      <div className="container">
        <header className={styles.hero}>
          <Heading as="h1">Given.js</Heading>
          <p className={styles.gwt}>
            <span>
              <b>Given</b> your Vitest or Playwright tests,
            </span>
            <span>
              <b>when</b> you narrate them with <code>Given</code> / <code>When</code> /{' '}
              <code>Then</code>,
            </span>
            <span>
              <b>then</b> documentation and behavior fuse into one report.
            </span>
          </p>
          <p className={styles.punch}>What people and agents read is what the code does.</p>
          <div className={styles.actions}>
            <Link className={`button button--lg ${styles.primary}`} to="/docs/getting-started">
              Getting started
            </Link>
            <a
              className={`button button--lg ${styles.secondary}`}
              href={report}
              target="_blank"
              rel="noopener"
            >
              See a report
            </a>
          </div>
        </header>
      </div>
      <main className="container margin-bottom--lg">
        <CodeBlock language="ts">{example}</CodeBlock>
        <p>
          <code>Guest</code>, <code>Booking</code>, <code>cancel</code> and the rest are terms of
          the example's glossary, which the report links wherever a step names them; <code>.s</code>{' '}
          adds the -s ending.
        </p>
        <p>
          The tests stay plain Vitest or Playwright tests. To take Given.js out of one, you delete
          its step lines and the <code>scenario()</code> argument by hand, unwrap{' '}
          <code>named(…)</code> where a row has a case ID, and write out a term that a title names;
          nothing else in the test changes.
        </p>
        <figure className={styles.shot}>
          <a href={hotelReport} target="_blank" rel="noopener">
            <ThemedImage
              alt="The HTML report of the Hotel booking example: a sidebar of status filters and browse options beside a list of scenarios, one expanded to its Given, When and Then steps with glossary terms underlined."
              sources={{
                light: useBaseUrl('/img/report-screenshot-light.png'),
                dark: useBaseUrl('/img/report-screenshot-dark.png'),
              }}
              width={1120}
              height={588}
            />
          </a>
          <figcaption>
            The report generated from the Hotel booking example's tests: each scenario's steps as
            the test recorded them, with glossary terms linked.{' '}
            <a href={hotelReport} target="_blank" rel="noopener">
              Open the report
            </a>{' '}
            to filter, search and browse it.
          </figcaption>
        </figure>

        <Heading as="h2">Why Given.js?</Heading>
        <p>
          Engineers or their agents write normal tests, and Given.js turns them into documentation.
          It records the given/when/then steps written as lines of their own in ordinary test
          bodies, and writes the report JSON that <a href={`${pytestGiven}/`}>pytest-given</a>{' '}
          defines. pytest-given renders it as an interactive HTML report that stakeholders and
          domain experts can follow without opening the test suite, or as Markdown for pull request
          diffs and agents.
        </p>
        <ul>
          <li>
            Plain TypeScript or JavaScript: no Gherkin, no feature files, no step definitions.
          </li>
          <li>Typed values and term refs in the step text, highlighted in the report.</li>
          <li>
            A <code>test.for</code> scenario's cases merge into one scenario with a parameter table.
          </li>
          <li>
            The same report as pytest-given's, so its{' '}
            <a href={`${pytestGiven}/html-report/`}>HTML report</a>,{' '}
            <a href={`${pytestGiven}/delta-report/`}>delta report</a> and{' '}
            <a href={`${pytestGiven}/guide/citations/`}>citations</a> work on it.
          </li>
        </ul>

        <Heading as="h3">Written by agents, reviewed by people</Heading>
        <p>
          Most tests are no longer written by hand. A person describes the behavior they want, in a
          prompt or a spec, and an AI agent writes the tests along with the code. People review the
          narrated report first, and the test code behind it where it matters. For a change or a
          release, pytest-given's <a href={`${pytestGiven}/delta-report/`}>delta report</a> lists
          only the scenarios and glossary terms it added, removed or changed.{' '}
          <Link to="/docs/ai-agents">Working with AI agents</Link> explains how to set it up.
        </p>

        <Heading as="h3">Glossary</Heading>
        <p>
          A <Link to="/docs/narration/glossary">glossary</Link> defines the terms your team uses, in
          Markdown or in code, and the report links them wherever a step mentions them. From a
          Markdown glossary, Given.js generates a typed module of term handles, so a misspelled term
          is a type error.
        </p>

        <Heading as="h2">Example reports</Heading>
        <ul>
          {examples.map(([name, title, what]) => (
            <li key={name}>
              <a href={`${reports}/${name}.html`} target="_blank" rel="noopener">
                <b>{title}</b>
              </a>
              : {what}
            </li>
          ))}
        </ul>
        <p>
          The <Link to="/examples">Examples</Link> page links the test code behind each report.
        </p>

        <Heading as="h2">Status and license</Heading>
        <p>
          Given.js is at 0.x, so its API may still change between minor releases. It supports Vitest
          and Playwright Test. See{' '}
          <a href="https://github.com/nwilbert/given-js/blob/main/AGENTS.md">AGENTS.md</a> for
          development. Given.js is{' '}
          <a href="https://github.com/nwilbert/given-js/blob/main/LICENSE">MIT</a> licensed.
        </p>
      </main>
    </Layout>
  );
}
