import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  addTap,
  clickAfter,
  clickAfterChange,
  clicksDue,
  tempoOfTaps,
  type Click,
  type Pace,
} from "@/lib/metronome"

const first: Click = { bar: 0, beat: 0, click: 0, at: 10 }
const count = (pace: Pace, clicks: number) => {
  const all = [first]
  while (all.length < clicks) all.push(clickAfter(all[all.length - 1], pace))
  return all
}

describe("counting", () => {
  it("counts four quarter notes and starts the next bar", () => {
    const clicks = count({ tempo: 120, meter: "4/4" }, 5)
    expect(clicks.map((c) => c.beat)).toEqual([0, 1, 2, 3, 0])
    expect(clicks[4].bar).toBe(1)
    expect(clicks[4].at).toBeCloseTo(12)
  })
  it("counts 6/8 as two beats of three, the tempo being the dotted beat", () => {
    const clicks = count({ tempo: 60, meter: "6/8" }, 7)
    expect(clicks.map((c) => `${c.beat}.${c.click}`)).toEqual([
      "0.0",
      "0.1",
      "0.2",
      "1.0",
      "1.1",
      "1.2",
      "0.0",
    ])
    expect(clicks[3].at).toBeCloseTo(11)
    expect(clicks[6]).toMatchObject({ bar: 1 })
  })
  it("does not drift over a long song", () => {
    const clicks = count({ tempo: 97, meter: "4/4" }, 971)
    expect(clicks[970].at - 10).toBeCloseTo(600, 6)
  })
  it("starts a new bar when the bar gets shorter than where it was", () => {
    const last = { bar: 2, beat: 3, click: 0, at: 0 }
    expect(clickAfter(last, { tempo: 60, meter: "3/4" })).toMatchObject({
      bar: 3,
      beat: 0,
    })
  })
})

describe("clicksDue", () => {
  const pace = { tempo: 60, meter: "4/4" as const }
  it("hands over what comes before the horizon, once", () => {
    const step = clicksDue(first, pace, 9.9, 11.5)
    expect(step.due.map((c) => c.at)).toEqual([10, 11])
    expect(step.next.at).toBe(12)
    expect(clicksDue(step.next, pace, 11, 11.5).due).toEqual([])
  })
  it("skips what was slept through and stays on the grid", () => {
    const step = clicksDue(first, pace, 15.5, 16.2)
    expect(step.due.map((c) => [c.at, c.bar, c.beat])).toEqual([[16, 1, 2]])
  })
})

describe("clickAfterChange", () => {
  const four = (tempo: number): Pace => ({ tempo, meter: "4/4" })
  const at = (seconds: number, beat = 0, click = 0): Click => ({
    bar: 0,
    beat,
    click,
    at: seconds,
  })
  it("keeps a beat that a faster tempo would put into the past: it comes at once", () => {
    const next = clickAfterChange(at(0), four(60), four(120), 0.8)
    expect(next).toMatchObject({ bar: 0, beat: 1 })
    expect(next.at).toBeCloseTo(0.81)
  })
  it("drops only the small clicks that are over", () => {
    const next = clickAfterChange(
      at(0),
      { tempo: 40, meter: "6/8" },
      { tempo: 80, meter: "6/8" },
      0.4
    )
    expect(next).toMatchObject({ beat: 0, click: 2 })
    expect(next.at).toBeCloseTo(0.5)
  })
  it("counts from the start of the beat when the new one has other clicks in it", () => {
    const next = clickAfterChange(
      at(2 / 3, 0, 2),
      { tempo: 60, meter: "6/8" },
      four(60),
      0.7
    )
    expect(next).toMatchObject({ beat: 1, click: 0 })
    expect(next.at).toBeCloseTo(1)
  })
})

/** An audio clock that the test turns, and everything that was handed to it. */
class FakeAudio extends EventTarget {
  static clock = 5
  static latency = 0
  static all: FakeAudio[] = []
  static clicks: { at: number; from: FakeNode }[] = []
  /** What the browser says to a resume. */
  static answer: () => Promise<void> = () => Promise.resolve()
  state = "running"
  constructor() {
    super()
    FakeAudio.all.push(this)
  }
  get currentTime() {
    return FakeAudio.clock
  }
  get outputLatency() {
    return FakeAudio.latency
  }
  turn(state: string) {
    this.state = state
    this.dispatchEvent(new Event("statechange"))
  }
  suspend() {
    this.turn("suspended")
  }
  async resume() {
    await FakeAudio.answer()
    this.turn("running")
  }
}
class FakeNode {
  gain = new FakeParam()
  frequency = new FakeParam()
  to: unknown
  cutAt = Infinity
  connect(to: unknown) {
    this.to = to
    return to
  }
  disconnect() {
    this.cutAt = FakeAudio.clock
  }
  start(at: number) {
    FakeAudio.clicks.push({ at, from: this })
  }
  stop() {}
}
class FakeParam {
  setValueAtTime() {}
  linearRampToValueAtTime() {}
  exponentialRampToValueAtTime() {}
}

describe("startMetronome", () => {
  let shown: { beat: number; at: number }[]
  let refused: () => void

  beforeEach(() => {
    shown = []
    refused = vi.fn()
    Object.assign(FakeAudio, {
      clock: 5,
      latency: 0,
      all: [],
      clicks: [],
      answer: () => Promise.resolve(),
    })
    vi.stubGlobal("AudioContext", FakeAudio)
    vi.stubGlobal("OscillatorNode", FakeNode)
    vi.stubGlobal("GainNode", FakeNode)
    vi.resetModules()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const settle = () => vi.advanceTimersByTimeAsync(0)
  const wait = async (seconds: number) => {
    for (let ms = 0; ms < seconds * 1000; ms += 10) {
      if (FakeAudio.all.every((audio) => audio.state === "running"))
        FakeAudio.clock += 0.01
      await vi.advanceTimersByTimeAsync(10)
    }
  }
  /** Seconds after the first beat, of everything that reached the speaker. */
  const heard = () =>
    FakeAudio.clicks
      .filter(({ at, from }) => {
        for (let node: unknown = from; node instanceof FakeNode; node = node.to)
          if (node.cutAt <= at) return false
        return true
      })
      .map(({ at }) => +(at - 5.08).toFixed(2))
  const beats = () => shown.map(({ beat }) => beat)
  const begin = async (tempo: number, audible = true) => {
    const fresh = await import("@/lib/metronome")
    const run = fresh.startMetronome(
      { tempo, meter: "4/4" },
      {
        audible,
        onClick: ({ beat }) => shown.push({ beat, at: FakeAudio.clock - 5.08 }),
        onRefused: refused,
      }
    )
    await settle()
    return run
  }
  const four = (tempo: number): Pace => ({ tempo, meter: "4/4" })

  it("counts in silence without opening any audio", async () => {
    const run = await begin(60, false)
    await wait(3.2)
    expect(beats()).toEqual([0, 1, 2, 3])
    run.changePace(four(240))
    await wait(1.5)
    expect(beats().length).toBeGreaterThan(6)
    run.stop()
    const total = shown.length
    await wait(3)
    expect(shown).toHaveLength(total)
    expect(FakeAudio.all).toEqual([])
  })

  it("leaves no hole when the page stands still for a second", async () => {
    await begin(120)
    FakeAudio.clock += 1.2
    await wait(0.2)
    expect(heard()).toEqual([0, 0.5, 1, 1.5, 2, 2.5])
  })

  it("silences what was handed over already when it stops", async () => {
    const run = await begin(120)
    await wait(0.7)
    run.stop()
    await wait(2)
    expect(heard()).toEqual([0, 0.5])
    expect(beats()).toEqual([0, 1])
  })

  it("takes a new tempo from the next click on, without a stumble", async () => {
    const run = await begin(60)
    await wait(1.2)
    run.changePace(four(120))
    expect(heard()).toEqual([0, 1, 1.5, 2, 2.5])
  })

  it("loses no beat while somebody holds Faster", async () => {
    const run = await begin(60)
    await wait(0.9)
    for (let tempo = 61; tempo <= 160; tempo++) {
      run.changePace(four(tempo))
      await wait(0.07)
    }
    const all = beats()
    expect(all.length).toBeGreaterThan(12)
    expect(all).toEqual(all.map((_, i) => i % 4))
  })

  it("does not touch the clicks when told the tempo it already has", async () => {
    const run = await begin(60)
    await wait(1.2)
    const handed = FakeAudio.clicks.length
    run.changePace(four(60))
    expect(FakeAudio.clicks).toHaveLength(handed)
  })

  it("keeps the first beat when the tempo changes before it", async () => {
    const run = await begin(60)
    run.changePace(four(120))
    expect(heard()).toEqual([0, 0.5, 1, 1.5])
  })

  it("shows a beat when it is heard, not when it is played: some earphones are late", async () => {
    FakeAudio.latency = 0.25
    await begin(60)
    await wait(1.5)
    expect(shown.map(({ at }) => at)).toEqual([
      expect.closeTo(0.25, 1),
      expect.closeTo(1.25, 1),
    ])
  })

  it("goes on in the same bar when the sound is switched off and on", async () => {
    const run = await begin(60)
    await wait(1.5)
    run.changeSound(false)
    await wait(2)
    expect(heard()).toEqual([0, 1])
    run.changeSound(true)
    await wait(2)
    expect(beats()).toEqual([0, 1, 2, 3, 0, 1])
    expect(heard().slice(0, 4)).toEqual([
      0,
      1,
      expect.closeTo(4, 1),
      expect.closeTo(5, 1),
    ])
  })

  describe("while the audio opens", () => {
    let open: () => void
    beforeEach(() => {
      FakeAudio.answer = () => new Promise((resolve) => (open = resolve))
      const Real = FakeAudio
      vi.stubGlobal(
        "AudioContext",
        class extends Real {
          state = "suspended"
        }
      )
    })
    it("takes a new tempo", async () => {
      const run = await begin(60)
      run.changePace(four(120))
      open()
      await wait(0.2)
      expect(heard()).toEqual([0, 0.5, 1, 1.5])
    })
    it("can be stopped before the first beat", async () => {
      const run = await begin(60)
      run.stop()
      open()
      await wait(2)
      expect(FakeAudio.clicks).toEqual([])
      expect(shown).toEqual([])
    })
  })

  describe("when something stops the audio in the middle, as a phone call does", () => {
    it("wakes it up and goes on", async () => {
      await begin(60)
      await wait(1.2)
      FakeAudio.all[0].turn("interrupted")
      await wait(1)
      expect(FakeAudio.all[0].state).toBe("running")
      expect(beats()).toEqual([0, 1, 2])
      expect(refused).not.toHaveBeenCalled()
    })
    it("goes on in silence and says so when it cannot be woken", async () => {
      await begin(60)
      await wait(1.2)
      FakeAudio.answer = () => Promise.reject(new Error("InvalidStateError"))
      FakeAudio.all[0].turn("interrupted")
      await wait(3)
      expect(refused).toHaveBeenCalledTimes(1)
      expect(beats()).toEqual([0, 1, 2, 3, 0])
    })
  })

  it.each([
    [
      "says no",
      class {
        constructor() {
          throw new Error("NotAllowedError")
        }
      },
    ],
    [
      "never answers",
      class {
        state = "suspended"
        resume = () => new Promise(() => {})
        suspend() {}
      },
    ],
  ])(
    "counts on in silence when the browser %s to the sound",
    async (_name, context) => {
      vi.stubGlobal("AudioContext", context)
      await begin(60)
      await wait(1.6)
      expect(refused).toHaveBeenCalledTimes(1)
      await wait(3.2)
      expect(beats().slice(0, 4)).toEqual([0, 1, 2, 3])
    }
  )

  it("lets the audio rest a while after the last one who needs it", async () => {
    const first = await begin(60)
    first.stop()
    await wait(2)
    const second = await begin(60)
    await wait(8)
    expect(FakeAudio.all.map((audio) => audio.state)).toEqual(["running"])
    second.stop()
    await wait(5)
    expect(FakeAudio.all.map((audio) => audio.state)).toEqual(["suspended"])
  })
})

describe("tapping", () => {
  const tap = (times: number[]) => times.reduce<number[]>(addTap, [])
  it("evens out uneven fingers", () => {
    expect(tempoOfTaps(tap([0, 510, 990, 1500, 2000]))).toBe(120)
  })
  it("needs two taps and begins again after a pause", () => {
    expect(tempoOfTaps(tap([0]))).toBeNull()
    expect(tempoOfTaps(tap([0, 500, 1000, 9000]))).toBeNull()
    expect(tempoOfTaps(tap([0, 500, 1000, 9000, 10_000]))).toBe(60)
  })
  it("ignores a finger that bounces", () => {
    expect(tempoOfTaps(tap([0, 600, 1200, 1245, 1800]))).toBe(100)
  })
  it("begins again when a beat was left out, so one stop does not spoil the next try", () => {
    expect(tempoOfTaps(tap([0, 600, 1200, 3000, 3600]))).toBe(100)
  })
  it("stays within what a song can have", () => {
    expect(tempoOfTaps(tap([0, 210, 420]))).toBe(260)
    expect(tempoOfTaps(tap([0, 2150]))).toBe(30)
  })
})
