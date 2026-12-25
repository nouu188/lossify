import { cleanup, render, screen } from "@testing-library/react"
import { Provider } from "react-redux"
import { afterEach, expect, it } from "vitest"

import { store } from "@/app/store"
import { KeyPanel } from "@/pages/song/key-panel"
import { makeSong } from "@/pages/song/song.fixture"

afterEach(cleanup)

it("compares with the recording only when there is one", () => {
  const show = (recordingUrl: string | null) =>
    render(
      <Provider store={store}>
        <KeyPanel
          song={makeSong({ recordingUrl, recordingTone: "D" })}
          meId={null}
          nameOf={() => undefined}
        />
      </Provider>
    )
  show(null)
  expect(screen.queryByText(/^The recording is/)).not.toBeInTheDocument()
  cleanup()
  show("https://youtu.be/dQw4w9WgXcQ")
  expect(
    screen.getByText("The recording is in the same key.")
  ).toBeInTheDocument()
})
