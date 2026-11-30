import katex from 'katex';
import 'katex/dist/katex.min.css';

const MATH_TOKEN_RE = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;

export function MathText({ text }: { text: string }) {
  if (!text.includes('$')) return <>{text}</>;
  const parts = text.split(MATH_TOKEN_RE);

  return (
    <>
      {parts.map((part, index) => {
        if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) {
          const expr = part.slice(2, -2);
          const html = katex.renderToString(expr, { displayMode: true, throwOnError: false });
          return <span key={index} className="math-display" dangerouslySetInnerHTML={{ __html: html }} />;
        }
        if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
          const expr = part.slice(1, -1);
          const html = katex.renderToString(expr, { displayMode: false, throwOnError: false });
          return <span key={index} className="math-inline" dangerouslySetInnerHTML={{ __html: html }} />;
        }
        return <span key={index}>{part}</span>;
      })}
    </>
  );
}
