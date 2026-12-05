import { describe, expect, it } from "vitest";
import { Mp3AudioEncoder } from "./mp3Encoder";

function createTone(sampleCount: number) {
  const samples = Float32Array.from(
    { length: sampleCount },
    (_, index) => Math.sin((index / 44_100) * Math.PI * 2 * 440) * 0.2
  );
  return {
    length: samples.length,
    numberOfChannels: 1,
    sampleRate: 44_100,
    getChannelData: () => samples,
  };
}

describe("Mp3AudioEncoder", () => {
  it("encodes consecutive audio buffers into one MP3 stream", async () => {
    const encoder = new Mp3AudioEncoder();
    const first = await encoder.append(createTone(44_100), 1);
    const second = await encoder.append(createTone(22_050), 1);
    const finalChunk = encoder.finish();
    const output = [...first, ...second, ...(finalChunk ? [finalChunk] : [])];

    expect(output.length).toBeGreaterThan(0);
    expect(
      output.reduce((length, chunk) => length + chunk.length, 0)
    ).toBeGreaterThan(10_000);
    expect(encoder.finish()).toBeNull();
  });

  it("applies playback speed by changing encoded audio duration", async () => {
    const slowEncoder = new Mp3AudioEncoder();
    const slow = await slowEncoder.append(createTone(22_050), 0.5);
    const slowFinal = slowEncoder.finish();
    const fastEncoder = new Mp3AudioEncoder();
    const fast = await fastEncoder.append(createTone(22_050), 2);
    const fastFinal = fastEncoder.finish();
    const slowLength = slow.reduce(
      (sum, chunk) => sum + chunk.length,
      slowFinal?.length ?? 0
    );
    const fastLength = fast.reduce(
      (sum, chunk) => sum + chunk.length,
      fastFinal?.length ?? 0
    );

    expect(slowLength).toBeGreaterThan(fastLength);
  });
});
