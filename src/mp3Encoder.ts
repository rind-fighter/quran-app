import { Mp3Encoder } from "@breezystack/lamejs";

const OUTPUT_SAMPLE_RATE = 44_100;
const OUTPUT_CHANNELS = 2;
const BITRATE_KBPS = 128;
const SAMPLES_PER_FRAME = 1_152;

type DecodedAudio = Pick<
  AudioBuffer,
  "numberOfChannels" | "length" | "sampleRate" | "getChannelData"
>;

export class Mp3AudioEncoder {
  private readonly encoder = new Mp3Encoder(
    OUTPUT_CHANNELS,
    OUTPUT_SAMPLE_RATE,
    BITRATE_KBPS
  );
  private finished = false;

  async append(
    audio: DecodedAudio,
    playbackRate: number
  ): Promise<Uint8Array[]> {
    if (this.finished)
      throw new Error("Cannot append audio after MP3 encoding is finished.");
    if (
      audio.length === 0 ||
      !Number.isFinite(playbackRate) ||
      playbackRate <= 0
    ) {
      throw new Error(
        "Cannot encode empty audio or an invalid playback speed."
      );
    }

    const leftChannel = audio.getChannelData(0);
    const rightChannel =
      audio.numberOfChannels > 1 ? audio.getChannelData(1) : leftChannel;
    const outputLength = Math.ceil(
      (audio.length * OUTPUT_SAMPLE_RATE) / (audio.sampleRate * playbackRate)
    );
    const chunks: Uint8Array[] = [];

    for (
      let outputOffset = 0;
      outputOffset < outputLength;
      outputOffset += SAMPLES_PER_FRAME
    ) {
      const frameLength = Math.min(
        SAMPLES_PER_FRAME,
        outputLength - outputOffset
      );
      const left = new Int16Array(frameLength);
      const right = new Int16Array(frameLength);

      for (let index = 0; index < frameLength; index += 1) {
        const sourcePosition = Math.min(
          ((outputOffset + index) * audio.sampleRate * playbackRate) /
            OUTPUT_SAMPLE_RATE,
          audio.length - 1
        );
        const firstSample = Math.floor(sourcePosition);
        const secondSample = Math.min(firstSample + 1, audio.length - 1);
        const fraction = sourcePosition - firstSample;
        left[index] = toPcm16(
          leftChannel[firstSample] +
            (leftChannel[secondSample] - leftChannel[firstSample]) * fraction
        );
        right[index] = toPcm16(
          rightChannel[firstSample] +
            (rightChannel[secondSample] - rightChannel[firstSample]) * fraction
        );
      }

      const encoded = this.encoder.encodeBuffer(left, right);
      if (encoded.length > 0) chunks.push(encoded);
      if (outputOffset + frameLength < outputLength) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      }
    }
    return chunks;
  }

  finish(): Uint8Array | null {
    if (this.finished) return null;
    this.finished = true;
    const finalChunk = this.encoder.flush();
    return finalChunk.length > 0 ? finalChunk : null;
  }
}

function toPcm16(sample: number): number {
  const clipped = Math.max(-1, Math.min(1, sample));
  return Math.round(clipped * (clipped < 0 ? 32_768 : 32_767));
}
