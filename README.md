---
title: Smith-K3 Voice AI Agent
emoji: 🎙️
colorFrom: indigo
colorTo: green
sdk: docker
app_port: 7860
pinned: false
---

# Voice-to-Voice AI Agent: Architectural Spec & Design Guide

This project outlines a low-latency, real-time Voice-to-Voice AI Agent hosted on Hugging Face. It integrates a **React (Vite + TypeScript) Frontend** for high-performance audio capture/playback and a **Python (FastAPI + Asyncio) Backend** orchestrating Speech-to-Text (ASR), Language Modeling (LLM), and Text-to-Speech (TTS) pipelines.

---

## 1. System Architecture & Flow

```
+-------------------------------------------------------------------------------------------------------+
|                                        CLIENT BROWSER (REACT)                                         |
|                                                                                                       |
|  [ Mic Input ] --> [ AudioWorkletProcessor ] --> [ 16/24kHz PCM Chunks (20-40ms) ] ---\               |
|                           (Downsampler)                                                | WebSocket    |
|                                                                                         +------------+ |
|  [ Speaker ]   <-- [ Jitter/Lookahead Buffer ] <-- [ Incoming PCM Chunks ] <----------/ (Binary Stream)
+-------------------------------------------------------------------------------------------------------+
                                                                                                |
                                                                                                v
+-------------------------------------------------------------------------------------------------------+
|                                        PYTHON BACKEND (FASTAPI)                                       |
|                                                                                                       |
|       +-------------------+        +--------------------+        +---------------------+              |
|  ---> | Silero VAD Engine |  --->  | ASR Pipeline       |  --->  | LLM Engine          |         ---\ |
|       | (Window 10-30ms)  |        | (Whisper Streaming)|        | (Streaming API)     |             | |
|       +-------------------+        +--------------------+        +---------------------+             | |
|                 |                                                                                    | |
|                 | (User Interruption Detected)                                                       | |
|                 v                                                                                    | |
|       [ Send Stop Signal ] <------- [ Reset Pipeline / Flush Client Queues ] <------- [ TTS Stream ] <-/
+-------------------------------------------------------------------------------------------------------+
```

---

## 2. Directory & Folder Structure

Here is the proposed folder structure optimized for separation of concerns, local development, and easy deployment to Hugging Face Spaces (via a multi-stage Docker build).

```text
smith-k3/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py            # FastAPI application entrypoint and WebSocket routing
│   │   ├── config.py          # Pipeline configuration, model sizes, and env vars
│   │   ├── pipelines/
│   │   │   ├── __init__.py
│   │   │   ├── vad.py         # Voice Activity Detection (Silero VAD)
│   │   │   ├── asr.py         # Speech-to-Text inference (Faster-Whisper)
│   │   │   ├── llm.py         # LLM client integration (HF endpoints or OpenAI/TGI compatible)
│   │   │   └── tts.py         # Text-to-Speech generation (MeloTTS / Kokoro)
│   │   └── utils/
│   │       ├── __init__.py
│   │       └── telemetry.py   # Latency logger & performance monitors (TTFT, ASR delay, etc.)
│   ├── Dockerfile             # Production container definitions for HF Spaces
│   ├── requirements.txt       # Python dependencies
│   └── run.py                 # Local server execution script
├── frontend/
│   ├── public/
│   │   └── worklets/          # Raw JS files copy-loaded by AudioContext
│   │       ├── recorder-worklet.js
│   │       └── player-worklet.js
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── AudioVisualizer.tsx   # Visual representation of speech & response amplitude
│   │   │   ├── ControlPanel.tsx      # Mic Toggle, Mute, Connection Settings, Latency Metrics
│   │   │   └── StatusIndicator.tsx   # UI indicator for Idle, Listening, Thinking, Speaking
│   │   ├── hooks/
│   │   │   ├── useAudioRecorder.ts   # Micro-hook to setup MediaStream & Recorder Worklet
│   │   │   └── useAudioPlayer.ts     # Micro-hook to feed PCM chunks into Player Worklet
│   │   ├── services/
│   │   │   └── websocket.ts          # WebSocket Connection manager & packet parsing (JSON / Binary)
│   │   ├── App.tsx                   # Main layout container
│   │   ├── index.css                 # Sleek UI themes, animations & layout definitions
│   │   └── main.tsx                  # React DOM mount point
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── compose.yaml               # Optional local multi-container development configuration
└── README.md                  # This file
```

---

## 3. Core Component Design & Specifications

### 3.1 Client-Side Audio Pipeline (React Assembly)

#### A. Downsampling with `AudioWorkletProcessor`
Rather than passing raw 44.1kHz or 48kHz stereo streams to the server, Client-side audio capture uses an `AudioWorkletNode` that runs on a separate audio rendering thread.
* **Input:** Stereo/Mono stream at the user's system sample rate (typically 48kHz).
* **Output:** 16kHz or 24kHz, 16-bit Mono PCM buffer.
* **Transmission Window:** Accumulates audio and dispatches `20ms to 40ms` payload chunks (e.g., 640 or 960 raw PCM samples at 16kHz) through the main thread's WebSocket.

#### B. Streaming Output Queue & Jitter Buffer
An `AudioWorkletProcessor` on the listener path keeps playback continuous.
* **Lookahead Jitter Buffer:** Incoming raw binary float arrays represent raw audio frames. A lookahead window of `30ms to 50ms` offsets latency spikes by keeping a minor backup cache of chunks. If the queue runs dry, it uses quick cross-fading or silence insertion to prevent pops or clicks.
* **Cancellation Support:** When an interruption signal is received (`type: "interrupt"` via WS), the player worklet immediately resets its internal cursor and clears its buffered audio queue.

### 3.2 Network & Transport Layer
A persistent WebSocket protocol multiplexes binary audio data alongside JSON event/control packets.

* **Upstream (Client to Server):**
  * Binary packets containing raw `16-bit Mono PCM`.
  * JSON packets containing user events: `{"type": "client_interrupt"}` or configuration overrides.
* **Downstream (Server to Client):**
  * Binary packets containing raw `16-bit / 24kHz Mono PCM` (synthesized TTS outputs).
  * JSON steering commands:
    * `{"type": "server_vad_start"}` => Server detected voice activity.
    * `{"type": "server_vad_end"}` => Server detected user stopped talking.
    * `{"type": "interrupt_playback"}` => Telling the client to immediately flush play queues.
    * `{"type": "telemetry", "metrics": {...}}` => Latency insights.

### 3.3 Backend Orchestration (FastAPI + Asyncio)

```
[WebSocket Client]
     ^      |
     |      +-- (PCM Raw Bytes) --> [VAD Worker Queue]  --> [Silero VAD]
     |                                                             | (Speech Start/End)
     |                                                             v
     |                             [ASR Worker Queue]  --> [Faster-Whisper]
     |                                                             | (Text Stream)
     |                                                             v
     |                             [LLM Worker Context] --> [Streaming LLM Engine]
     |                                                             | (Token Stream)
     |                                                             v
     +--------- (PCM Bytes) <------ [TTS Worker Queue]  <-- [MeloTTS / Kokoro Engine]
```

#### A. Voice Activity Detection (VAD)
* **Model:** Silero VAD (highly accurate, fast inference on CPU/GPU).
* **Window:** Processes standard window sizes of `512` samples (32ms at 16kHz).
* **State Machine:** Logs `speech_started` and `speech_ended` events. Once `speech_ended` is confirmed, it marks the boundary for the prompt. For lower latency, ASR decoding runs *continuously* in the background, but the engine only submits the consolidated text transcription to the LLM when VAD flags a conversational break.

#### B. Execution Pipeline
1. **ASR (faster-whisper):** Uses `CTranslate2` backend. Runs streaming chunk-decoding. The moment a full request context is available on voice completion, the script completes the prompt.
2. **LLM Engine:** Connects to a high-speed provider (e.g. vLLM or Hugging Face TGI) utilizing server-sent tokens.
3. **TTS Engine (MeloTTS / Bark):** Integrates text chunking. When the LLM outputs a complete clause/sentence (split by `,`, `.`, `!`, `?` or `\n`), the text is instantly converted into raw speech chunks and forwarded through the WebSocket.

### 3.4 Interruption Architecture
Handling interruptions gracefully is critical for a conversational feel.

1. **Detection:** While the backend is streaming TTS chunks to the client, the backend's VAD continues analyzing incoming client audio.
2. **Trigger:** If the VAD detects speech during output playback, the backend triggers an immediate cancellation:
   * **Discard Output:** The backend terminates current LLM token generation and purges the pending TTS input queue.
   * **Signal Client:** The backend sends a control frame: `{"type": "interrupt_playback"}`.
   * **React Response:** The client-side player immediately empties its audio worklet render buffer, avoiding overlapping audio feed.

---

## 4. Telemetry and Latency Budget

To maintain a natural conversation flow, the Target Turn-Around Latency must be **<800ms**.

| Pipeline Phase | Target Latency | Optimization Strategy |
|---|---|---|
| **Client Mic -> Client Network Send** | ~30ms | Direct AudioWorklet PCM packaging. |
| **Network Transit (Transmitting Input)**| ~40ms | Compressed or raw PCM via binary WebSockets. |
| **VAD Latency** | ~20ms | Low-overhead Silero VAD checks. |
| **ASR TTFT (Time to First Transcription)**| ~150ms | Whisper chunk decoding. |
| **LLM TTFT (Time to First Token)** | ~150ms | Stream-enabled LLM APIs (e.g., Llama-3-8B). |
| **TTS Chunk Generation Latency** | ~200ms | Synthesize sub-sentence chunks (clauses/phrases). |
| **Network Transit (Transmitting Output)**| ~40ms | Binary WebSocket chunks sent instantly. |
| **Lookahead playback buffer (Client)** | ~40ms | Lookahead queue offset on the player thread. |
| **Total Turn-Around Budget (RTT)** | **< 670ms - 800ms** | Keep steps asynchronous and overlapping. |

---

## 5. Deployment Setup on Hugging Face Spaces

To deploy this configuration on Hugging Face, run the entire app using a multi-stage `Dockerfile`.

1. **Docker Layout:**
   - **Frontend Stage:** Node environment to build the React application (`npm run build`). Outputs static files.
   - **Backend Stage:** Installs Python runtime, C++ system libraries (for whisper/VAD engines), and installs standard Python project requirements.
   - **Final Combine:** Serves static frontend files through FastAPI's static library (`StaticFiles`) on port `7860`.
2. **Special Hugging Face Variables:** Set the platform Space configuration in the `README.md` frontmatter metadata to launch correctly in a Docker space.
