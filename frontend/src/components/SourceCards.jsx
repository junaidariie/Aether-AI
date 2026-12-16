import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, FileText } from 'lucide-react';
import { parseToolOutput, looksLikeToolFailure } from '../utils/parseToolResults';

function ImageCard({ item }) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  const inner = (
    <>
      <img src={item.image} alt={item.title} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      <figcaption>
        <span className="img-title">{item.title}</span>
        {item.attribution && <span className="muted small">{item.attribution}</span>}
        {item.domain && <span className="muted small">{item.domain}</span>}
      </figcaption>
    </>
  );
  return (
    <figure className="img-card">
      {item.page ? <a href={item.page} target="_blank" rel="noopener noreferrer" aria-label={`Open source page for ${item.title}`}>{inner}</a> : inner}
    </figure>
  );
}

export default function SourceCards({ timeline }) {
  const disclosureRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [panelStyle, setPanelStyle] = useState(null);

  const updatePanelPosition = useCallback(() => {
    const summary = disclosureRef.current?.querySelector('summary');
    if (!summary) return;

    const rect = summary.getBoundingClientRect();
    const margin = 12;
    const gap = 8;
    const width = Math.max(0, Math.min(440, window.innerWidth - margin * 2));
    const left = Math.min(
      Math.max(margin, rect.right - width),
      Math.max(margin, window.innerWidth - width - margin)
    );
    const desiredHeight = Math.min(440, window.innerHeight * 0.55);
    const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - gap - margin);
    const spaceAbove = Math.max(0, rect.top - gap - margin);
    const openAbove = spaceBelow < Math.min(desiredHeight, 240) && spaceAbove > spaceBelow;
    const availableHeight = openAbove ? spaceAbove : spaceBelow;
    const nextStyle = {
      position: 'fixed',
      left: `${left}px`,
      right: 'auto',
      width: `${width}px`,
      top: openAbove ? 'auto' : `${rect.bottom + gap}px`,
      bottom: openAbove ? `${window.innerHeight - rect.top + gap}px` : 'auto',
      maxHeight: `${Math.min(desiredHeight, availableHeight)}px`,
    };

    setPanelStyle((current) => (
      current && Object.keys(nextStyle).every((key) => current[key] === nextStyle[key])
        ? current
        : nextStyle
    ));
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    updatePanelPosition();
    window.addEventListener('resize', updatePanelPosition);
    window.addEventListener('scroll', updatePanelPosition, true);
    return () => {
      window.removeEventListener('resize', updatePanelPosition);
      window.removeEventListener('scroll', updatePanelPosition, true);
    };
  }, [isOpen, updatePanelPosition]);

  const { sources, images, documents } = useMemo(() => {
    const src = [];
    const img = [];
    const docs = [];
    const seen = new Set();
    for (const t of timeline) {
      if (t.kind !== 'tool' || t.output == null || looksLikeToolFailure(t.output)) continue;
      if (t.name === 'search_knowledge_base') {
        // The stream currently sends the Python representation of the tool result.
        // Read only the sources array, never the retrieved document body.
        const sourceBlock = String(t.output).split(/['"]sources['"]\s*:\s*\[/)[1]?.split(/\]\s*,\s*['"](?:count|documents|reason)['"]/)[0] || '';
        for (const match of sourceBlock.matchAll(/['"]source['"]\s*:\s*(['"])(.*?)\1\s*,\s*['"]page['"]\s*:\s*(\d+)[\s\S]*?['"]rerank_score['"]\s*:\s*([\d.eE+-]+)/g)) {
          const key = `${match[2]}:${match[3]}`;
          if (!seen.has(key)) { seen.add(key); docs.push({ name: match[2], page: Number(match[3]), score: Number(match[4]) }); }
        }
        continue;
      }
      for (const item of parseToolOutput(t.name, t.output).items) {
        const key = item.image || item.url;
        if (seen.has(key)) continue;
        seen.add(key);
        (item.kind === 'image' ? img : src).push(item);
      }
    }
    return { sources: src.slice(0, 12), images: img.slice(0, 12), documents: docs.slice(0, 12) };
  }, [timeline]);

  if (!sources.length && !images.length && !documents.length) return null;
  return (
    <details
      className="source-disclosure"
      ref={disclosureRef}
      onToggle={(event) => {
        const open = event.currentTarget.open;
        setIsOpen(open);
        if (open) updatePanelPosition();
        else setPanelStyle(null);
      }}
    >
      <summary>Sources ({documents.length + sources.length + images.length})</summary>
      <div className="sources" style={panelStyle || undefined}>
      {documents.length > 0 && <section className="document-sources" aria-label="PDF evidence">
        <h3 className="section-label">From your documents</h3>
        <div className="document-source-grid">{documents.map((doc) => <div className="document-source" key={`${doc.name}:${doc.page}`}>
          <span className="document-source-icon"><FileText size={18} aria-hidden="true" /></span>
          <span className="document-source-name" title={doc.name}>{doc.name}</span>
          <span className="document-source-page">p. {doc.page}</span>
          {Number.isFinite(doc.score) && <span className="document-source-score" title="Re-ranker relevance score; not a probability">Score {doc.score.toFixed(2)}</span>}
        </div>)}</div>
        <p className="muted small">Scores show re-ranker relevance, not the probability that an answer is correct.</p>
      </section>}
      {images.length > 0 && (
        <>
          <h3 className="section-label">Images from tool results</h3>
          <div className="img-grid">{images.map((it) => <ImageCard key={it.image} item={it} />)}</div>
          <p className="muted small">Check the license and attribution requirements before reusing an image.</p>
        </>
      )}
      {sources.length > 0 && (
        <>
          <h3 className="section-label">Sources returned by tools</h3>
          <div className="source-grid">
            {sources.map((s) => (
              <a key={s.url} className="source-card" href={s.url} target="_blank" rel="noopener noreferrer">
                <span className="source-domain">{s.domain}<ExternalLink size={12} aria-hidden="true" /></span>
                <span className="source-title">{s.title}</span>
                {(s.publisher || s.published) && <span className="muted small">{[s.publisher, s.published].filter(Boolean).join(' · ')}</span>}
                {s.description && <span className="source-desc">{s.description}</span>}
              </a>
            ))}
          </div>
        </>
      )}
    </div></details>
  );
}
