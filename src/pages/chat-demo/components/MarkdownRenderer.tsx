import React from 'react';
import { Streamdown } from 'streamdown';

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content, className = '' }) => {
  return (
    <div className={`markdown-renderer streamdown-renderer ${className}`}>
      <Streamdown>{content || ''}</Streamdown>
    </div>
  );
};

export default MarkdownRenderer;
