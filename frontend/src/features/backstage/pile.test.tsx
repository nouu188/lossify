import { cleanup, fireEvent, render } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"

import { Pile } from "@/features/backstage/pile"

afterEach(cleanup)

it("keeps an empty print for a picture that does not load", () => {
  const { container } = render(<Pile pictures={["/1.jpg", "/2.jpg"]} />)
  const [lost, there] = container.querySelectorAll("img")
  fireEvent.error(lost)
  expect(lost).not.toBeVisible()
  expect(lost.parentElement).toBeVisible()
  expect(there).toBeVisible()
})
