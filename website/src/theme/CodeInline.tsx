import type { ComponentProps, ReactNode } from 'react';
import { Highlight } from 'prism-react-renderer';
import { usePrismTheme } from '@docusaurus/theme-common';
import CodeInline from '@theme-original/CodeInline';

// pymdownx's inline highlighting, which pytest-given's site has: `#!ts When`…`;` highlights the
// code after the marker as TypeScript, `#!py` as Python. Inline code without one stays plain.
const marker = /^#!(ts|js|py) /;
const languages: Record<string, string> = { ts: 'tsx', js: 'jsx', py: 'python' };

export default function CodeInlineWrapper(props: ComponentProps<'code'>): ReactNode {
  const { children } = props;
  const match = typeof children === 'string' ? marker.exec(children) : null;
  if (match === null || typeof children !== 'string') {
    return <CodeInline {...props} />;
  }
  return (
    <Highlighted
      code={children.slice(match[0].length)}
      language={languages[match[1] ?? 'ts'] ?? 'tsx'}
    />
  );
}

function Highlighted({ code, language }: { code: string; language: string }): ReactNode {
  const theme = usePrismTheme();
  return (
    <Highlight code={code} language={language} theme={theme}>
      {({ tokens, getTokenProps }) => (
        <code>
          {tokens.flat().map((token, key) => (
            // Only the token's colour: the code keeps the inline code's own background.
            <span key={key} style={{ color: getTokenProps({ token }).style?.color }}>
              {token.content}
            </span>
          ))}
        </code>
      )}
    </Highlight>
  );
}
