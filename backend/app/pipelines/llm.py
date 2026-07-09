import asyncio
import logging
from typing import AsyncIterator

logger = logging.getLogger("v2v-backend")

class LLMStreamer:
    def __init__(self, endpoint_url=None, model_id="meta-llama/Llama-3.1-8B-Instruct", api_key=None):
        self.endpoint_url = endpoint_url
        self.model_id = model_id
        self.api_key = api_key
        self.client = None
        self.mock_mode = False

        if not endpoint_url and not api_key:
            logger.info("No LLM endpoint or API key provided. Operating in mock mode.")
            self.mock_mode = True
        else:
            try:
                # Use huggingface_hub's AsyncInferenceClient if available
                # This works natively with HF Serverless API or dedicated TGI endpoints (via endpoint_url)
                from huggingface_hub import AsyncInferenceClient
                self.client = AsyncInferenceClient(
                    model=endpoint_url or model_id,
                    token=api_key
                )
                logger.info(f"Initialized HF AsyncInferenceClient with model: {endpoint_url or model_id}")
            except Exception as e:
                logger.warning(f"Could not load AsyncInferenceClient: {e}. Falling back to mock mode.")
                self.mock_mode = True

    async def stream(self, prompt: str, system_prompt: str = "") -> AsyncIterator[str]:
        """
        Streams response tokens from LLM or falls back to mock token stream.
        """
        if self.mock_mode or not prompt:
            # Smart Mock stream that echoes back or says something realistic
            response_text = f"You said: '{prompt}'. As your Smith-K-three voice assistant, I am responding in real-time, streaming tokens back to minimize turn-around latency."
            if "hello" in prompt.lower() or "hi" in prompt.lower():
                response_text = "Hello! I am your real-time Voice assistant. How can I help you today?"
            elif "name" in prompt.lower():
                response_text = "My name is Smith-K-three. I am a low-latency voice-to-voice agent running on Hugging Face."
            
            # Yield tokens one by one
            tokens = response_text.split(" ")
            for i, token in enumerate(tokens):
                # Add trailing space except for the last one
                yield token + " " if i < len(tokens) - 1 else token
                await asyncio.sleep(0.06) # Pace matching normal conversational rate
            return

        try:
            # Combine system prompt and user prompt
            full_prompt = prompt
            if system_prompt:
                full_prompt = f"<|system|>\n{system_prompt}\n<|user|>\n{prompt}\n<|assistant|>\n"
            
            # Call Hugging Face text generation API
            # max_new_tokens=150 is good for voice agents to prevent long-winded answers
            response_stream = self.client.text_generation(
                full_prompt,
                max_new_tokens=150,
                stream=True
            )
            
            async for token in response_stream:
                yield token
        except Exception as e:
            logger.error(f"LLM stream exception: {e}")
            yield "Sorry, I encountered an error generating a response."
