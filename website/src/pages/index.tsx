import type { ReactNode } from 'react';
import Link from '@docusaurus/Link';
import Layout from '@theme/Layout';

export default function Home(): ReactNode {
  return (
    <Layout description="Narrated scenarios for TypeScript and JavaScript tests">
      <main className="container margin-vert--xl">
        <h1>Given.js</h1>
        <Link to="/docs/getting-started">Getting started</Link>
      </main>
    </Layout>
  );
}
