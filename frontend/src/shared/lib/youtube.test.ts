import { describe, expect, it } from "vitest"

import { formatDuration, youtubeVideoId } from "@/shared/lib/youtube"

describe("youtubeVideoId", () => {
  it("reads the standard watch link", () => {
    expect(youtubeVideoId("https://www.youtube.com/watch?v=5qap5aO4i9A")).toBe(
      "5qap5aO4i9A"
    )
  })

  it("reads a short youtu.be link", () => {
    expect(youtubeVideoId("https://youtu.be/jgZkrA8E5do")).toBe("jgZkrA8E5do")
  })

  it("reads embed and shorts links", () => {
    expect(youtubeVideoId("https://www.youtube.com/embed/abc123XYZ_-")).toBe(
      "abc123XYZ_-"
    )
    expect(youtubeVideoId("https://youtube.com/shorts/abc123XYZ_-")).toBe(
      "abc123XYZ_-"
    )
  })

  it("keeps the id when extra query parameters are present", () => {
    expect(
      youtubeVideoId("https://www.youtube.com/watch?v=jgZkrA8E5do&t=42s")
    ).toBe("jgZkrA8E5do")
  })

  it("ignores a timestamp on a short link", () => {
    expect(youtubeVideoId("https://youtu.be/jgZkrA8E5do?t=42")).toBe(
      "jgZkrA8E5do"
    )
  })

  it("returns null for anything it cannot embed", () => {
    expect(youtubeVideoId(undefined)).toBeNull()
    expect(youtubeVideoId("")).toBeNull()
    expect(youtubeVideoId("not a url")).toBeNull()
    expect(youtubeVideoId("https://vimeo.com/12345")).toBeNull()
    expect(
      youtubeVideoId("https://www.youtube.com/results?search_query=x")
    ).toBeNull()
  })
})

describe("formatDuration", () => {
  it("formats minutes and seconds with a padded seconds field", () => {
    expect(formatDuration(258)).toBe("4:18")
    expect(formatDuration(268)).toBe("4:28")
    expect(formatDuration(605)).toBe("10:05")
  })

  it("returns null when there is no usable duration", () => {
    expect(formatDuration(undefined)).toBeNull()
    expect(formatDuration(0)).toBeNull()
    expect(formatDuration(-5)).toBeNull()
  })
})
