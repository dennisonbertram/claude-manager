import React from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSlug from 'rehype-slug';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeHighlight from 'rehype-highlight';
import 'highlight.js/styles/github.css';

import { cn } from '../lib/utils';

type MarkdownViewerProps = {
  content: string;
  className?: string;
};

const MarkdownViewer: React.FC<MarkdownViewerProps> = ({ content, className }) => {
  const handleLinkClick = (event: React.MouseEvent<HTMLAnchorElement>, href?: string) => {
    if (!href) return;

    if (window.electronAPI?.openExternal) {
      event.preventDefault();
      window.electronAPI.openExternal(href).catch(error =>
        console.error('Failed to open external link:', error)
      );
    } else if (href.startsWith('http')) {
      event.preventDefault();
      window.open(href, '_blank', 'noopener,noreferrer');
    }
  };

  const components: Components = {
    table: ({ node, className, ...props }) => (
      <div className="overflow-x-auto">
        <table
          {...props}
          className={cn('min-w-full', className)}
        />
      </div>
    ),
    pre: ({ node, className, ...props }) => (
      <pre
        {...props}
        className={cn(
          className,
          'bg-muted/80 px-5 py-4 rounded-xl text-sm leading-7 border border-border shadow-sm'
        )}
      />
    ),
    code: ({ node, inline, className, children, ...props }) => {
      if (inline) {
        return (
          <code
            {...props}
            className={cn(className, 'bg-muted px-2 py-0.5 rounded-md text-sm font-medium')}
          >
            {children}
          </code>
        );
      }

      return (
        <code
          {...props}
          className={cn('hljs', className)}
        >
          {children}
        </code>
      );
    },
    a: ({ node, href, className, children, ...props }) => (
      <a
        {...props}
        href={href}
        className={cn(
          className,
          'text-blue-600 underline decoration-2 decoration-blue-500/60 underline-offset-4 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 transition-colors'
        )}
        onClick={(event) => handleLinkClick(event, href)}
      >
        {children}
      </a>
    )
  };

  return (
    <article className={cn('notion-prose', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[
          rehypeSlug,
          [rehypeAutolinkHeadings, { behavior: 'wrap' }],
          [rehypeHighlight, { detect: true, ignoreMissing: true }]
        ]}
        components={components}
      >
        {content || '*No content available*'}
      </ReactMarkdown>
    </article>
  );
};

export default MarkdownViewer;

