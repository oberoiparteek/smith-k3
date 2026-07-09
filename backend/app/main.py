import asyncio
import json
import logging
import time
from typing import Dict, Set

import numpy as np
from fastapi import FastAPI, WebSocket, WebSocketDisconnect

from .pipelines.vad import VADProcessor
from .pipelines.asr import ASRProcessor
from .pipelines.llm import LLMStreamer
from .pipelines.tts import TTSSynthesizer
from .config import settings
from .utils.telemetry import LatencyTracker

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("v2v-backend")

from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="Smith-K3 Voice-to-Voice AI Agent Backend")

# Allow Vercel frontend domains to make HTTP calls if necessary
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # For POC, allow all. In production, restrict to Vercel/domain.
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize pipeline processors globally to share model weights across connections
logger.info("Initializing pipeline processors...")
vad_processor = VADProcessor(threshold=settings.vad_threshold, sample_rate=settings.input_sample_rate)
asr_processor = ASRProcessor(model_size=settings.asr_model_size, device=settings.asr_device)
llm_streamer = LLMStreamer(
    endpoint_url=settings.llm_endpoint_url, 
    model_id=settings.llm_model_id, 
    api_key=settings.llm_api_key
)
tts_synthesizer = TTSSynthesizer(sample_rate=settings.output_sample_rate)
logger.info("Pipeline processors initialized successfully")


class ConnectionState:
    """
    Tracks all per-connection queues, async pipeline events, telemetry trackers, and task handles.
    """

    def __init__(self, websocket: WebSocket):
        self.websocket = websocket

        # ----- State flags -----
        self.is_speaking = False

        # ----- Per-stage cancellation events (replaces shared bool flag) -----
        self.llm_cancel = asyncio.Event()
        self.tts_cancel = asyncio.Event()

        # ----- Pipeline queues -----
        self.audio_in_queue: asyncio.Queue[bytes] = asyncio.Queue(maxsize=100)
        self.asr_buffer: list[bytes] = []
        self.asr_out_queue: asyncio.Queue[bytes] = asyncio.Queue()
        self.llm_queue: asyncio.Queue[str] = asyncio.Queue()
        self.tts_queue: asyncio.Queue[str] = asyncio.Queue()

        # ----- Latency telemetry tracker -----
        self.tracker = LatencyTracker()

        # ----- Async task handles -----
        self.tasks: Set[asyncio.Task] = set()

    def cancel_tasks(self) -> None:
        for task in self.tasks:
            if not task.done():
                task.cancel()
        self.tasks.clear()

    def reset_output_pipeline(self) -> None:
        """
        Atomically cancel downstream output and replace queues with fresh ones.
        """
        self.llm_cancel.set()
        self.tts_cancel.set()
        self.llm_queue = asyncio.Queue()
        self.tts_queue = asyncio.Queue()
        self.tracker.reset()


active_connections: Dict[str, ConnectionState] = {}


# ---------------------------------------------------------------------------
# Pipeline Workers
# ---------------------------------------------------------------------------

async def vad_worker(state: ConnectionState) -> None:
    """
    Voice Activity Detection worker.
    """
    logger.info("VAD worker started")
    try:
        while True:
            pcm_chunk = await state.audio_in_queue.get()
            try:
                # Use Silero VAD module
                is_speech = vad_processor.process_chunk(pcm_chunk)

                if is_speech:
                    if not state.is_speaking:
                        state.is_speaking = True
                        logger.info("Speech start detected")
                        # Start measuring round trip latency when user begins speaking
                        state.tracker.start_turn()
                        await state.websocket.send_json({"type": "server_vad_start"})

                        # If TTS/LLM output is in-flight, interrupt it cleanly
                        if not state.tts_queue.empty() or not state.llm_queue.empty():
                            logger.info("Interruption triggered — resetting output pipeline")
                            state.reset_output_pipeline()
                            await state.websocket.send_json({"type": "interrupt_playback"})

                    # Buffer raw PCM (accumulating for ASR)
                    state.asr_buffer.append(pcm_chunk)

                else:
                    if state.is_speaking:
                        state.is_speaking = False
                        logger.info("Speech end detected")
                        await state.websocket.send_json({"type": "server_vad_end"})

                        # Flush accumulated audio buffer to ASR worker
                        if state.asr_buffer:
                            full_utterance = b"".join(state.asr_buffer)
                            state.asr_buffer.clear()
                            state.tracker.mark_audio_received()
                            await state.asr_out_queue.put(full_utterance)

            finally:
                state.audio_in_queue.task_done()

    except asyncio.CancelledError:
        logger.info("VAD worker cancelled")
        raise


async def asr_worker(state: ConnectionState) -> None:
    """
    Speech-to-Text pipeline worker.
    """
    logger.info("ASR worker started")
    try:
        while True:
            utterance_pcm = await state.asr_out_queue.get()
            try:
                # Run ASR inference (Faster-Whisper)
                transcribed_text = asr_processor.transcribe(
                    utterance_pcm, 
                    sample_rate=settings.input_sample_rate
                )
                
                # Record telemetry
                state.tracker.mark_asr_done()
                logger.info(f"ASR result: {transcribed_text!r}")

                # Emit live ASR result preview to frontend
                await state.websocket.send_json({
                    "type": "telemetry",
                    "stage": "asr",
                    "text": transcribed_text,
                })

                if transcribed_text.strip():
                    # Send prompt to LLM
                    await state.llm_queue.put(transcribed_text)
                else:
                    logger.info("Empty transcription; ignoring prompt.")

            finally:
                state.asr_out_queue.task_done()

    except asyncio.CancelledError:
        logger.info("ASR worker cancelled")
        raise


async def llm_worker(state: ConnectionState) -> None:
    """
    LLM Streaming Engine worker.
    """
    logger.info("LLM worker started")
    try:
        while True:
            prompt = await state.llm_queue.get()
            try:
                state.llm_cancel.clear()
                state.tracker.start_llm()

                current_clause = ""
                
                # Stream tokens from LLM
                response_stream = llm_streamer.stream(
                    prompt, 
                    system_prompt=settings.llm_system_prompt
                )

                async for token in response_stream:
                    if state.llm_cancel.is_set():
                        logger.info("LLM generation cancelled mid-stream")
                        state.llm_cancel.clear()
                        current_clause = ""
                        break

                    state.tracker.mark_llm_first_token()
                    current_clause += token

                    # Emit clause on sentence/phrase boundaries for low-latency TTS
                    if token and token[-1] in {".", ",", "?", "!", "\n"}:
                        if current_clause.strip():
                            await state.tts_queue.put(current_clause.strip())
                        current_clause = ""

                # Flush any trailing text
                if current_clause.strip() and not state.llm_cancel.is_set():
                    await state.tts_queue.put(current_clause.strip())

            finally:
                state.llm_queue.task_done()

    except asyncio.CancelledError:
        logger.info("LLM worker cancelled")
        raise


async def tts_worker(state: ConnectionState) -> None:
    """
    Text-to-Speech Engine worker.
    """
    logger.info("TTS worker started")
    try:
        while True:
            text_clause = await state.tts_queue.get()
            try:
                if state.tts_cancel.is_set():
                    logger.info(f"TTS clause dropped due to interruption: {text_clause!r}")
                    state.tts_cancel.clear()
                    continue

                state.tracker.start_tts()

                # Generate speech using Kokoro / MeloTTS wrapper
                binary_pcm = tts_synthesizer.synthesize(text_clause)

                state.tracker.mark_tts_done()
                metrics = state.tracker.get_telemetry_dict()

                # Send telemetry update with latency stats
                await state.websocket.send_json({
                    "type": "telemetry",
                    "stage": "tts",
                    "metrics": metrics
                })

                # Stream audio bytes to frontend
                await state.websocket.send_bytes(binary_pcm)

            finally:
                state.tts_queue.task_done()

    except asyncio.CancelledError:
        logger.info("TTS worker cancelled")
        raise


# ---------------------------------------------------------------------------
# WebSocket Endpoint
# ---------------------------------------------------------------------------

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, token: str = None) -> None:
    # If security token is configured, check it before accepting connection
    if settings.api_token:
        if not token or token != settings.api_token:
            logger.warning(f"Unauthorized WebSocket connection attempt: token={token}")
            await websocket.close(code=4003) # 4003 is a standard WebSocket forbidden code
            return

    await websocket.accept()

    host = getattr(websocket.client, "host", None) or "unknown"
    port = getattr(websocket.client, "port", None) or 0
    client_id = f"{host}:{port}"
    logger.info(f"Client connected: {client_id}")

    state = ConnectionState(websocket)
    active_connections[client_id] = state

    # Start workers
    state.tasks.add(asyncio.create_task(vad_worker(state), name="vad"))
    state.tasks.add(asyncio.create_task(asr_worker(state), name="asr"))
    state.tasks.add(asyncio.create_task(llm_worker(state), name="llm"))
    state.tasks.add(asyncio.create_task(tts_worker(state), name="tts"))

    try:
        while True:
            message = await websocket.receive()

            if "bytes" in message and message["bytes"]:
                binary_data: bytes = message["bytes"]
                try:
                    await asyncio.wait_for(
                        state.audio_in_queue.put(binary_data),
                        timeout=0.1,
                    )
                except asyncio.TimeoutError:
                    logger.warning("audio_in_queue full — dropping incoming audio chunk")

            elif "text" in message and message["text"]:
                event = json.loads(message["text"])
                event_type = event.get("type")

                if event_type == "client_interrupt":
                    logger.info("Explicit client interrupt received")
                    state.reset_output_pipeline()
                    state.asr_buffer.clear()
                    while not state.audio_in_queue.empty():
                        try:
                            state.audio_in_queue.get_nowait()
                            state.audio_in_queue.task_done()
                        except asyncio.QueueEmpty:
                            break

    except WebSocketDisconnect:
        logger.info(f"Client disconnected: {client_id}")
    finally:
        state.cancel_tasks()
        active_connections.pop(client_id, None)


# ---------------------------------------------------------------------------
# Static File Serving (Hugging Face Spaces deployment)
# ---------------------------------------------------------------------------
import os
frontend_dist = os.path.join(os.path.dirname(__file__), "../../frontend/dist")
if os.path.isdir(frontend_dist):
    from starlette.staticfiles import StaticFiles
    logger.info(f"Mounting static frontend files from: {frontend_dist}")
    app.mount("/", StaticFiles(directory=frontend_dist, html=True), name="static")
else:
    logger.warning(f"Static frontend dist directory not found at '{frontend_dist}'. Running in api-only mode.")
