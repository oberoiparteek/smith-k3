import type { AgentStatus } from '../types/agent';

interface OrbVisualizerProps {
  status: AgentStatus;
}

export function OrbVisualizer({ status }: OrbVisualizerProps) {
  return (
    <div
      role="img"
      aria-label={`Agent is ${status}`}
      style={{
        position: 'relative',
        width: '160px',
        height: '160px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Base Orb */}
      <div
        className={`orb-base orb--${status}`}
        style={{
          width: '160px',
          height: '160px',
          borderRadius: '50%',
          background: getOrbBackground(status),
          boxShadow: getOrbShadow(status),
          transition: 'all var(--t-normal)',
          animation: getOrbAnimation(status),
          zIndex: 2,
        }}
      />

      {/* Listening Rings */}
      {status === 'listening' && (
        <>
          <div
            className="animate-pulse"
            style={{
              position: 'absolute',
              width: '160px',
              height: '160px',
              borderRadius: '50%',
              border: '2px solid var(--clr-accent-2)',
              zIndex: 1,
            }}
          />
        </>
      )}

      {/* Thinking spinner overlay */}
      {status === 'thinking' && (
        <div
          className="animate-spin"
          style={{
            position: 'absolute',
            width: '180px',
            height: '180px',
            borderRadius: '50%',
            border: '4px dashed var(--clr-accent)',
            opacity: 0.5,
            zIndex: 3,
          }}
        />
      )}
    </div>
  );
}

function getOrbBackground(status: AgentStatus): string {
  switch (status) {
    case 'idle':
      return 'radial-gradient(circle, var(--clr-surface-2) 0%, var(--clr-bg) 100%)';
    case 'connecting':
      return 'radial-gradient(circle, var(--clr-text-muted) 0%, var(--clr-bg) 100%)';
    case 'ready':
      return 'radial-gradient(circle, var(--clr-accent) 0%, var(--clr-bg) 100%)';
    case 'listening':
      return 'radial-gradient(circle, var(--clr-accent-2) 0%, var(--clr-bg) 100%)';
    case 'thinking':
    case 'speaking':
      return 'radial-gradient(circle, var(--clr-accent) 0%, var(--clr-bg) 100%)';
    case 'error':
      return 'radial-gradient(circle, var(--clr-danger) 0%, var(--clr-bg) 100%)';
  }
}

function getOrbShadow(status: AgentStatus): string {
  switch (status) {
    case 'speaking':
      return 'var(--glow-accent)';
    case 'error':
      return 'var(--glow-danger)';
    default:
      return 'none';
  }
}

function getOrbAnimation(status: AgentStatus): string {
  switch (status) {
    case 'ready':
      return 'orb-breathe 2s infinite ease-in-out';
    case 'speaking':
      return 'orb-speak 1s infinite ease-in-out';
    default:
      return 'none';
  }
}
