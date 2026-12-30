import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { Check, Copy } from 'lucide-react';
import { normalizeAiRichText } from '../utils/announcements';

interface RichAiContentProps {
  content: string;
  compact?: boolean;
  className?: string;
}

const CodeBlockWithCopy: React.FC<{ children?: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => {
  const [copied, setCopied] = useState(false);
  const rawText = String(children ?? '').replace(/\n$/, '');

  const handleCopy = () => {
    try {
      void navigator.clipboard.writeText(rawText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard denial
    }
  };

  return (
    <div className="group relative my-3 overflow-hidden rounded-2xl border border-[#E5CAD7] bg-[#181824] text-zinc-100 shadow-xs dark:border-[#303042] dark:bg-[#0D0D14]">
      <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-1.5 text-[10px] font-bold tracking-wide text-zinc-400">
        <span>{className ? className.replace('language-', '').toUpperCase() : 'TEXT / FORMULA'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-[12.5px] leading-relaxed whitespace-pre">
        <code className={className}>{children}</code>
      </pre>
    </div>
  );
};

/**
 * Safely renders pasted AI content (Khmer, Unicode math, emojis, colored emoji numbers,
 * tables, headings, code blocks, and LaTeX `$$...$$` / `\[...\]` / `\(...\)`) without
 * dangerouslySetInnerHTML or mangling USD prices like `$5.00 - $10.00`.
 */
export const RichAiContent: React.FC<RichAiContentProps> = ({
  content,
  compact = false,
  className = '',
}) => {
  const normalized = normalizeAiRichText(content);

  return (
    <div
      className={`rich-ai-content break-words text-[#2A1822] dark:text-zinc-100 ${
        compact ? 'text-[13px] leading-[1.68]' : 'text-[15px] leading-[1.82] sm:text-[15.5px]'
      } ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: false }]]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false, trust: false }]]}
        skipHtml
        components={{
          h1: ({ children }) => (
            <h1 className="mt-4 mb-2 text-xl font-bold leading-[1.35] tracking-tight text-[#140A10] first:mt-0 sm:text-2xl dark:text-white">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-4 mb-2 text-lg font-bold leading-[1.38] tracking-tight text-[#140A10] first:mt-0 sm:text-xl dark:text-white">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-3.5 mb-1.5 text-[16px] font-bold leading-[1.4] text-[#26111D] first:mt-0 sm:text-[17px] dark:text-pink-100">
              {children}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="mt-3 mb-1 text-[15px] font-bold leading-[1.45] text-[#351828] first:mt-0 dark:text-zinc-100">
              {children}
            </h4>
          ),
          p: ({ children }) => (
            <p className="my-2.5 whitespace-pre-wrap break-words first:mt-0 last:mb-0">{children}</p>
          ),
          ul: ({ children }) => (
            <ul className="my-2.5 list-disc space-y-1.5 pl-5 marker:text-[#D81B68] dark:marker:text-[#FF70AB]">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2.5 list-decimal space-y-1.5 pl-5 marker:font-bold marker:text-[#D81B68] dark:marker:text-[#FF70AB]">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="whitespace-pre-wrap leading-relaxed">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="my-3 rounded-r-2xl border-l-4 border-[#FF4D94] bg-[#FFF5F9] px-4 py-2.5 text-[#5C2340] dark:border-[#FF70AB] dark:bg-[#231520] dark:text-pink-100">
              {children}
            </blockquote>
          ),
          strong: ({ children }) => (
            <strong className="font-bold text-[#140A10] dark:text-white">{children}</strong>
          ),
          em: ({ children }) => (
            <em className="italic text-[#3A1E2E] dark:text-zinc-200">{children}</em>
          ),
          del: ({ children }) => (
            <del className="line-through opacity-70">{children}</del>
          ),
          hr: () => <hr className="my-5 border-t border-[#EED0DE] dark:border-[#303044]" />,
          a: ({ href, children }) => {
            const safeHref = typeof href === 'string' && /^https?:\/\//i.test(href.trim()) ? href.trim() : undefined;
            if (!safeHref) return <span>{children}</span>;
            return (
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[#0284C7] underline decoration-[#0284C7]/40 underline-offset-2 hover:text-[#0369A1] dark:text-sky-400 dark:hover:text-sky-300"
              >
                {children}
              </a>
            );
          },
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-2xl border border-[#EAC0D4] dark:border-[#2F2F42]">
              <table className="w-full min-w-[320px] border-collapse text-left text-xs sm:text-sm">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-[#FFF0F6] text-[#7D1844] dark:bg-[#261826] dark:text-pink-200">
              {children}
            </thead>
          ),
          th: ({ children }) => (
            <th className="border-b border-[#EAC0D4] px-3 py-2 font-extrabold dark:border-[#343449]">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-b border-[#F5DCE7] px-3 py-2 align-top dark:border-[#262638]">
              {children}
            </td>
          ),
          code: ({ className: codeClass, children }) => {
            const isBlock = Boolean(codeClass) || String(children ?? '').includes('\n');
            if (isBlock) {
              return <CodeBlockWithCopy className={codeClass}>{children}</CodeBlockWithCopy>;
            }
            return (
              <code className="rounded-md border border-[#F0CFE0] bg-[#FFF4F8] px-1.5 py-0.5 font-mono text-[0.9em] font-semibold text-[#B31253] dark:border-[#3A2838] dark:bg-[#261926] dark:text-pink-300">
                {children}
              </code>
            );
          },
          pre: ({ children }) => <>{children}</>,
        }}
      >
        {normalized}
      </ReactMarkdown>
    </div>
  );
};
