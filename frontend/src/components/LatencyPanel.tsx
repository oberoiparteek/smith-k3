import type { LatencyMetrics } from '../types/agent';

interface LatencyPanelProps {
  metrics: LatencyMetrics;
}

export function LatencyPanel({ metrics }: LatencyPanelProps) {
  return (
    <details
      className="surface font-mono"
      style={{
        marginTop: 'var(--sp-4)',
        fontSize: '0.75rem',
        color: 'var(--clr-text-muted)',
        border: '1px solid var(--clr-border)',
        borderRadius: 'var(--radius-sm)',
        overflow: 'hidden',
      }}
    >
      <summary
        style={{
          padding: 'var(--sp-2) var(--sp-3)',
          cursor: 'pointer',
          userSelect: 'none',
          outline: 'none',
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--sp-2)',
          background: 'var(--clr-surface-2)',
        }}
      >
        <span style={{ color: getRttColor(metrics.totalRoundTripMs) }}>●</span>
        Telemetry Metrics
      </summary>
      <div
        style={{
          padding: 'var(--sp-3)',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--sp-2)',
          borderTop: '1px solid var(--clr-border)',
          background: 'var(--clr-surface)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>Audio → ASR:</span>
          <span style={{ color: metrics.audioInToAsrMs ? 'var(--clr-text)' : 'var(--clr-text-faint)' }}>
            {metrics.audioInToAsrMs ? `${metrics.audioInToAsrMs}ms` : '--'}
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>LLM TTFT:</span>
          <span style={{ color: metrics.llmTtftMs ? 'var(--clr-text)' : 'var(--clr-text-faint)' }}>
            {metrics.llmTtftMs ? `${metrics.llmTtftMs}ms` : '--'}
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>TTS Chunk:</span>
          <span style={{ color: metrics.ttsChunkMs ? 'var(--clr-text)' : 'var(--clr-text-faint)' }}>
            {metrics.ttsChunkMs ? `${metrics.ttsChunkMs}ms` : '--'}
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed var(--clr-border)', paddingTop: 'var(--sp-2)', marginTop: 'var(--sp-1)' }}>
          <span>Total RTT:</span>
          <span style={{ color: getRttColor(metrics.totalRoundTripMs), fontWeight: 600 }}>
            {metrics.totalRoundTripMs ? `${metrics.totalRoundTripMs}ms` : '--'}
          </span>
        </div>
      </div>
    </details>
  );
}

function getRttColor(ms?: number): string {
  if (!ms) return 'var(--clr-text-faint)';
  if (ms < 600) return 'var(--clr-accent-2)';
  if (ms <= 800) return 'var(--clr-warning)';
  return 'var(--clr-danger)';
}
