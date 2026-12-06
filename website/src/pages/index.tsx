import type { ReactNode } from 'react';
import Link from '@docusaurus/Link';
import useBaseUrl from '@docusaurus/useBaseUrl';
import CodeBlock from '@theme/CodeBlock';
import Heading from '@theme/Heading';
import Layout from '@theme/Layout';
import styles from './index.module.css';

const example = `test.for(
  cases([
    { euros: 1, served: false },
    { euros: 2, served: true },
  ]),
)('Paying for a coffee', scenario(), ({ euros, served }) => {
  When\`I pay \${euros} €\`;
  const paid = machine.pay(euros);
  Then\`the coffee \${served ? 'is served' : 'is refused'}\`;
  expect(paid).toBe(served);
});`;

const pytestGiven = 'https://nwilbert.github.io/pytest-given/latest';

export default function Home(): ReactNode {
  const report = useBaseUrl('/examples/coffeeshop.html');
  return (
    <Layout description="Narrated scenarios for TypeScript and JavaScript tests, reported with pytest-given">
      <div className="container">
        <header className={styles.hero}>
          <Heading as="h1">Given.js</Heading>
          <p className={styles.gwt}>
            <span>
              <b>Given</b> your Vitest tests,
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
          The tests stay plain Vitest tests: removing Given.js deletes the step lines and the{' '}
          <code>scenario()</code> argument, unwraps <code>cases(…)</code>, and nothing else changes.
        </p>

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
            <a href={`${pytestGiven}/delta-report/`}>delta report</a>,{' '}
            <a href={`${pytestGiven}/guide/citations/`}>citations</a> and agent skills work on it.
          </li>
        </ul>

        <Heading as="h3">Glossary</Heading>
        <p>
          A <Link to="/docs/narration/glossary">glossary</Link> defines the terms your team uses, in
          Markdown or in code, and the report links them wherever a step mentions them. From a
          Markdown glossary, Given.js generates a typed module of term handles, so a misspelled term
          is a type error.
        </p>

        <Heading as="h2">Example reports</Heading>
        <p>
          The <Link to="/examples">Examples</Link> page links the report of each example suite, with
          the test code behind it.
        </p>

        <Heading as="h2">Status and license</Heading>
        <p>
          Given.js is in development, and nothing is published yet. Vitest is the first runner. See{' '}
          <a href="https://github.com/nwilbert/given-js/blob/main/AGENTS.md">AGENTS.md</a> for
          development. Given.js is{' '}
          <a href="https://github.com/nwilbert/given-js/blob/main/LICENSE">MIT</a> licensed.
        </p>
      </main>
    </Layout>
  );
}
