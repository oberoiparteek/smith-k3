import { useEffect, useRef } from 'react';
import type { TranscriptEntry } from '../types/agent';

interface TranscriptFeedProps {
  entries: TranscriptEntry[];
}

export function TranscriptFeed({ entries }: TranscriptFeedProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [entries]);

  if (entries.length === 0) {
    return (
      <div
        className="text-muted"
        style={{
          fontStyle: 'italic',
          textAlign: 'center',
          marginTop: 'var(--sp-6)',
        }}
      >
        Start speaking to begin…
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        maxHeight: '280px',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--sp-4)',
        padding: 'var(--sp-2)',
      }}
    >
      {entries.map((entry) => (
        <div
          key={entry.id}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: entry.role === 'user' ? 'flex-end' : 'flex-start',
            animation: 'fade-in-up var(--t-fast)',
          }}
        >
          <div
            className="surface"
            style={{
              padding: 'var(--sp-3) var(--sp-4)',
              borderRadius: 'var(--radius-md)',
              background:
                entry.role === 'user' ? 'var(--clr-surface-2)' : 'var(--clr-surface)',
              borderBottomRightRadius: entry.role === 'user' ? '4px' : 'var(--radius-md)',
              borderBottomLeftRadius: entry.role === 'agent' ? '4px' : 'var(--radius-md)',
              maxWidth: '85%',
              lineHeight: 1.5,
            }}
          >
            {entry.text}
            {entry.isPartial && (
              <span
                style={{
                  display: 'inline-block',
                  width: '8px',
                  height: '16px',
                  background: 'var(--clr-text-muted)',
                  marginLeft: '4px',
                  verticalAlign: 'middle',
                  animation: 'blink-cursor 1s step-end infinite',
                }}
              />
            )}
          </div>
          <div
            className="text-muted"
            style={{
              fontSize: '0.75rem',
              marginTop: 'var(--sp-1)',
              padding: '0 var(--sp-1)',
            }}
          >
            {new Date(entry.timestamp).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
