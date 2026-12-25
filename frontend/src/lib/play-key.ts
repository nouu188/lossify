import { audioOutput, releaseAudio } from "@/lib/audio"
import type { MusicKey } from "@/lib/music-key"

function pluck(
  ctx: AudioContext,
  frequency: number,
  at: number,
  length: number
) {
  const oscillator = new OscillatorNode(ctx, { type: "triangle", frequency })
  const gain = new GainNode(ctx, { gain: 0 })
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(0.22, at + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  oscillator.connect(gain).connect(ctx.destination)
  oscillator.start(at)
  oscillator.stop(at + length)
}

/** Like a pitch pipe: the first note, held, then the three notes of its chord. */
export async function playKey({ pitch, minor }: MusicKey): Promise<void> {
  const context = await audioOutput()
  // Around the middle of most voices: A3 up to G#4.
  const root = 220 * 2 ** (((pitch + 3) % 12) / 12)
  const now = context.currentTime + 0.03
  pluck(context, root, now, 1.6)
  const chord = [0, minor ? 3 : 4, 7]
  chord.forEach((step, i) =>
    pluck(context, root * 2 ** (step / 12), now + 1.2 + i * 0.22, 1.4)
  )
  releaseAudio()
}
