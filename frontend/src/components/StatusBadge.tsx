import type { AgentStatus } from '../types/agent';

interface StatusBadgeProps {
  status: AgentStatus;
}

const STATUS_LABEL: Record<AgentStatus, string> = {
  idle: 'Idle',
  connecting: 'Connecting…',
  ready: 'Ready',
  listening: 'Listening…',
  thinking: 'Thinking…',
  speaking: 'Speaking',
  error: 'Error',
};

export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span
      role="status"
      aria-live="polite"
      className="surface flex-center"
      style={{
        padding: 'var(--sp-1) var(--sp-3)',
        borderRadius: 'var(--radius-full)',
        gap: 'var(--sp-2)',
        fontSize: '0.875rem',
        fontWeight: 500,
        color: status === 'error' ? 'var(--clr-danger)' : 'var(--clr-text)',
      }}
    >
      <span
        style={{
          width: '8px',
          height: '8px',
          borderRadius: '50%',
          background: getDotColor(status),
          animation: getDotAnimation(status),
        }}
      />
      {STATUS_LABEL[status]}
    </span>
  );
}

function getDotColor(status: AgentStatus): string {
  switch (status) {
    case 'idle':
      return 'var(--clr-text-muted)';
    case 'connecting':
      return 'var(--clr-text-muted)';
    case 'ready':
      return 'var(--clr-accent)';
    case 'listening':
      return 'var(--clr-accent-2)';
    case 'thinking':
    case 'speaking':
      return 'var(--clr-accent)';
    case 'error':
      return 'var(--clr-danger)';
  }
}

function getDotAnimation(status: AgentStatus): string {
  switch (status) {
    case 'listening':
      return 'pulse-ring 1.5s infinite';
    case 'thinking':
      return 'pulse-ring 1s infinite';
    default:
      return 'none';
  }
}
