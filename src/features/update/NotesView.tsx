// Las notas de una versión, como texto con títulos y viñetas (sin HTML ajeno).
import type { Inline, NoteBlock } from '../../core/release-notes';

function InlineText({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((part, index) => {
        if (part.kind === 'bold') return <strong key={index}>{part.text}</strong>;
        if (part.kind === 'code') return <code key={index} className="bg-surface px-1 text-[0.85em]">{part.text}</code>;
        if (part.kind === 'link')
          return (
            <a key={index} href={part.href} target="_blank" rel="noreferrer" className="underline">
              {part.text}
            </a>
          );
        return <span key={index}>{part.text}</span>;
      })}
    </>
  );
}

export function NotesView({ blocks }: { blocks: NoteBlock[] }) {
  return (
    <div className="grid gap-1.5 text-sm" data-novedades="">
      {blocks.map((block, index) => {
        if (block.kind === 'heading')
          return (
            <h3 key={index} className="mt-2 text-sm font-semibold first:mt-0">
              <InlineText parts={block.text} />
            </h3>
          );
        if (block.kind === 'item')
          return (
            <p key={index} className="relative pl-4 before:absolute before:left-0 before:content-['•']">
              <InlineText parts={block.text} />
            </p>
          );
        return (
          <p key={index}>
            <InlineText parts={block.text} />
          </p>
        );
      })}
    </div>
  );
}
