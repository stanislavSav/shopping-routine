/**
 * Section heading in the reference idiom: a monospaced index, a bold title, and a
 * muted one-line description on the same row.
 *
 * The index is optional. Give one only where a view has several sections, so the
 * numbers mean something.
 */
export function SectionLabel({
  index,
  title,
  description,
}: {
  index?: number;
  title: string;
  description?: string;
}) {
  return (
    <h2 className="section">
      {index !== undefined && <span className="idx">{String(index).padStart(2, '0')}</span>}
      <span className="title">{title}</span>
      {description && <span className="desc">{description}</span>}
    </h2>
  );
}
