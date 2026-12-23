import React, { useMemo } from 'react';
import katex from 'katex';

interface MathTexProps {
  latex: string;
  display?: boolean;
  className?: string;
}

export const MathTex: React.FC<MathTexProps> = ({ latex, display = false, className = '' }) => {
  const html = useMemo(() => {
    try {
      return katex.renderToString(latex, {
        displayMode: display,
        throwOnError: false,
        strict: false,
      });
    } catch {
      return null;
    }
  }, [latex, display]);

  if (!html) {
    return (
      <span className={`font-mono-code math-ltr ${className}`}>
        {latex}
      </span>
    );
  }

  return (
    <span
      className={`math-ltr inline-block align-middle ${display ? 'block w-full' : ''} ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
