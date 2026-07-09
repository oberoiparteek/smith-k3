class RecorderWorklet extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.targetSampleRate = (options && options.processorOptions && options.processorOptions.targetSampleRate) || 16000;
    this.bufferSize = 2048;
    this.buffer = new Float32Array(this.bufferSize);
    this.bufferWriteIndex = 0;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    if (!input || !input[0]) {
      return true;
    }

    const inputChannel = input[0]; // Mono processing
    for (let i = 0; i < inputChannel.length; i++) {
      this.buffer[this.bufferWriteIndex++] = inputChannel[i];
      if (this.bufferWriteIndex >= this.bufferSize) {
        this.downsampleAndPost();
        this.bufferWriteIndex = 0;
      }
    }

    return true;
  }

  downsampleAndPost() {
    // sampleRate is a global variable inside AudioWorkletGlobalScope containing the AudioContext's sample rate.
    const sourceRate = sampleRate;
    const targetRate = this.targetSampleRate;
    
    if (sourceRate === targetRate) {
      const int16PCM = this.floatTo16BitPCM(this.buffer);
      this.port.postMessage(int16PCM.buffer, [int16PCM.buffer]);
      return;
    }

    const ratio = sourceRate / targetRate;
    const targetLength = Math.round(this.bufferSize / ratio);
    const resampled = new Float32Array(targetLength);

    for (let i = 0; i < targetLength; i++) {
      const sourceIndex = i * ratio;
      const indexFloor = Math.floor(sourceIndex);
      const indexCeil = Math.min(this.bufferSize - 1, indexFloor + 1);
      const weight = sourceIndex - indexFloor;
      resampled[i] = (1 - weight) * this.buffer[indexFloor] + weight * this.buffer[indexCeil];
    }

    const int16PCM = this.floatTo16BitPCM(resampled);
    this.port.postMessage(int16PCM.buffer, [int16PCM.buffer]);
  }

  floatTo16BitPCM(float32Array) {
    const buffer = new ArrayBuffer(float32Array.length * 2);
    const view = new DataView(buffer);
    for (let i = 0; i < float32Array.length; i++) {
      let s = Math.max(-1, Math.min(1, float32Array[i]));
      // Convert to 16-bit signed integer
      view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }
    return new Int16Array(buffer);
  }
}

registerProcessor('recorder-worklet', RecorderWorklet);
