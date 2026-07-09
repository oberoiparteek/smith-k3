class PlayerWorklet extends AudioWorkletProcessor {
  constructor() {
    super();
    this.queue = [];
    this.currentChunk = null;
    this.currentChunkIndex = 0;

    this.port.onmessage = (event) => {
      const data = event.data;
      if (data instanceof ArrayBuffer) {
        // incoming PCM data from TTS (24kHz Mono 16-bit Int)
        const int16 = new Int16Array(data);
        const float32 = new Float32Array(int16.length);
        for (let i = 0; i < int16.length; i++) {
          float32[i] = int16[i] / 32768.0;
        }

        // Resample if browser forced sampleRate is different from 24000
        const sourceRate = 24000;
        const targetRate = sampleRate; // global audio context sample rate

        if (sourceRate === targetRate) {
          this.queue.push(float32);
        } else {
          const ratio = sourceRate / targetRate;
          const targetLength = Math.round(float32.length / ratio);
          const resampled = new Float32Array(targetLength);
          for (let i = 0; i < targetLength; i++) {
            const sourceIndex = i * ratio;
            const indexFloor = Math.floor(sourceIndex);
            const indexCeil = Math.min(float32.length - 1, indexFloor + 1);
            const weight = sourceIndex - indexFloor;
            resampled[i] = (1 - weight) * float32[indexFloor] + weight * float32[indexCeil];
          }
          this.queue.push(resampled);
        }
      } else if (data && data.type === 'clear') {
        this.queue = [];
        this.currentChunk = null;
        this.currentChunkIndex = 0;
      }
    };
  }

  process(inputs, outputs, parameters) {
    const output = outputs[0];
    if (!output || !output[0]) {
      return true;
    }

    const outputChannel = output[0];
    const len = outputChannel.length;

    let writeIndex = 0;

    while (writeIndex < len) {
      if (!this.currentChunk) {
        if (this.queue.length > 0) {
          this.currentChunk = this.queue.shift();
          this.currentChunkIndex = 0;
        } else {
          // Fill rest with silence
          while (writeIndex < len) {
            outputChannel[writeIndex++] = 0;
          }
          break;
        }
      }

      const chunkRemaining = this.currentChunk.length - this.currentChunkIndex;
      const writeRemaining = len - writeIndex;
      const toWrite = Math.min(chunkRemaining, writeRemaining);

      for (let i = 0; i < toWrite; i++) {
        outputChannel[writeIndex + i] = this.currentChunk[this.currentChunkIndex + i];
      }

      writeIndex += toWrite;
      this.currentChunkIndex += toWrite;

      if (this.currentChunkIndex >= this.currentChunk.length) {
        this.currentChunk = null;
      }
    }

    // Duplicate channel 0 to channel 1 if output is stereo
    if (output.length > 1) {
      for (let c = 1; c < output.length; c++) {
        const chan = output[c];
        for (let i = 0; i < len; i++) {
          chan[i] = outputChannel[i];
        }
      }
    }

    return true;
  }
}

registerProcessor('player-worklet', PlayerWorklet);
