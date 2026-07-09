import type { AgentStatus } from '../types/agent';

interface ControlBarProps {
  status: AgentStatus;
  onConnect: () => void;
  onDisconnect: () => void;
  onInterrupt: () => void;
}

export function ControlBar({
  status,
  onConnect,
  onDisconnect,
  onInterrupt,
}: ControlBarProps) {
  const isIdle = status === 'idle' || status === 'error';
  const isConnecting = status === 'connecting';
  const isSpeaking = status === 'speaking';

  return (
    <div
      className="flex-center"
      style={{
        gap: 'var(--sp-6)',
        position: 'relative',
        paddingTop: 'var(--sp-4)',
      }}
    >
      {isIdle ? (
        <button
          id="btn-start"
          onClick={onConnect}
          style={{
            minWidth: '56px',
            minHeight: '56px',
            borderRadius: '50%',
            border: 'none',
            background: 'linear-gradient(135deg, var(--clr-accent) 0%, var(--clr-accent-2) 100%)',
            color: 'white',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: 'var(--glow-accent)',
            transition: 'transform var(--t-fast)',
          }}
          onMouseDown={(e) => (e.currentTarget.style.transform = 'scale(0.95)')}
          onMouseUp={(e) => (e.currentTarget.style.transform = 'scale(1)')}
          onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
        >
          {/* Mic icon */}
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" x2="12" y1="19" y2="22" />
          </svg>
        </button>
      ) : (
        <button
          id="btn-stop"
          onClick={onDisconnect}
          disabled={isConnecting}
          className="surface"
          style={{
            minWidth: '56px',
            minHeight: '56px',
            borderRadius: '50%',
            color: 'white',
            cursor: isConnecting ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            transition: 'border-color var(--t-fast)',
            opacity: isConnecting ? 0.6 : 1,
          }}
          onMouseEnter={(e) => {
            if (!isConnecting) e.currentTarget.style.borderColor = 'var(--clr-danger)';
          }}
          onMouseLeave={(e) => {
            if (!isConnecting) e.currentTarget.style.borderColor = 'var(--clr-border)';
          }}
        >
          {/* Stop square icon */}
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <rect x="4" y="4" width="16" height="16" rx="2" />
          </svg>
        </button>
      )}

      {isSpeaking && (
        <button
          id="btn-interrupt"
          onClick={onInterrupt}
          style={{
            position: 'absolute',
            right: 0,
            padding: 'var(--sp-2) var(--sp-4)',
            borderRadius: 'var(--radius-full)',
            border: 'none',
            background: 'var(--clr-danger)',
            color: 'white',
            fontSize: '0.875rem',
            fontWeight: 500,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--sp-2)',
            animation: 'fade-in-up var(--t-fast)',
          }}
        >
          {/* Hand/stop icon */}
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M18 11V6a2 2 0 0 0-4 0v4" />
            <path d="M14 10V5a2 2 0 0 0-4 0v5" />
            <path d="M10 10.5V4a2 2 0 0 0-4 0v9.5" />
            <path d="M6 14.5V11a2 2 0 0 0-4 0v4.32a9 9 0 0 0 2.27 6L7 24l5.52-5.52" />
          </svg>
          Interrupt
        </button>
      )}
    </div>
  );
}
