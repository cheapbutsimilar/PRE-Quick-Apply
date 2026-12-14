import { Fragment } from 'react';

/** Render text with matched character positions in semibold white. */
export function Highlight({ text, positions }: { text: string; positions: readonly number[] }) {
  if (positions.length === 0) return <>{text}</>;
  const set = new Set(positions);
  const chunks: { s: string; hit: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const hit = set.has(i);
    const last = chunks[chunks.length - 1];
    if (last && last.hit === hit) last.s += text[i];
    else chunks.push({ s: text[i], hit });
  }
  return (
    <>
      {chunks.map((c, i) =>
        c.hit ? (
          <b key={i} className="font-semibold text-white">
            {c.s}
          </b>
        ) : (
          <Fragment key={i}>{c.s}</Fragment>
        ),
      )}
    </>
  );
}
