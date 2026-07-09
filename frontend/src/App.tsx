import { useVoiceAgent } from './hooks/useVoiceAgent'
import { OrbVisualizer } from './components/OrbVisualizer'
import { StatusBadge } from './components/StatusBadge'
import { TranscriptFeed } from './components/TranscriptFeed'
import { ControlBar } from './components/ControlBar'
import { LatencyPanel } from './components/LatencyPanel'

// If deploying split (e.g. Vercel frontend + HF backend), set VITE_WS_URL on Vercel.
// Otherwise, defaults to relative /ws for unified server build or local proxy.
const WS_URL = import.meta.env.VITE_WS_URL || '/ws'

export default function App() {
  const agent = useVoiceAgent(WS_URL)

  return (
    <div className="app-layout">
      <header className="app-header">
        <h1>Smith-K3</h1>
        <StatusBadge status={agent.status} />
      </header>

      <main className="app-main">
        <OrbVisualizer status={agent.status} />
        <TranscriptFeed entries={agent.transcript} />
      </main>

      <footer className="app-footer">
        <ControlBar
          status={agent.status}
          onConnect={agent.connect}
          onDisconnect={agent.disconnect}
          onInterrupt={agent.interrupt}
        />
        <LatencyPanel metrics={agent.metrics} />
      </footer>
    </div>
  )
}
