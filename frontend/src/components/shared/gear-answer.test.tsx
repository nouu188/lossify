import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { afterEach, expect, it, vi } from "vitest"

import { GearAnswer } from "@/components/shared/gear-answer"
import type { GearAnswer as Answer, WriterDto } from "@/contracts/api"
import { inVietnamese } from "@/test/languages"

afterEach(cleanup)

const button = (name: string) => screen.getByRole("button", { name })

/** Saves at once, as the page shows it. */
function open(
  mine: { answer: Answer; setBy: WriterDto | null } | null,
  isTaking = false
) {
  const onAnswer = vi.fn()
  function Saved() {
    const [own, setOwn] = useState(mine)
    return (
      <GearAnswer
        thing="Cajon"
        mine={own}
        isTaking={isTaking}
        onAnswer={(answer) => {
          onAnswer(answer)
          setOwn({ answer, setBy: null })
        }}
      />
    )
  }
  render(<Saved />)
  return onAnswer
}

it("asks with one tap, says what was said, and the keyboard stays there", () => {
  const onAnswer = open(null)
  expect(
    screen.getByRole("group", { name: "Can you bring Cajon?" })
  ).toBeVisible()
  // Nothing takes the focus on arrival, and nothing looks chosen.
  expect(document.body).toHaveFocus()
  expect(button("I can bring it")).toHaveAttribute("aria-pressed", "false")
  fireEvent.click(button("I can bring it"))
  expect(onAnswer).toHaveBeenCalledWith("yes")
  expect(screen.getByText("You're bringing it")).toBeVisible()
  expect(button("Change")).toHaveFocus()
  expect(button("Change")).toHaveAccessibleDescription("You're bringing it")
})

it("changes an answer, and the same one again is no news", () => {
  const onAnswer = open({ answer: "yes", setBy: null })
  fireEvent.click(button("Change"))
  expect(button("I can bring it")).toHaveFocus()
  fireEvent.click(button("I can bring it"))
  expect(onAnswer).not.toHaveBeenCalled()
  expect(button("Change")).toHaveFocus()
  fireEvent.click(button("Change"))
  fireEvent.click(button("I can't"))
  expect(onAnswer).toHaveBeenCalledWith("no")
  expect(screen.getByText("You can't bring it")).toBeVisible()
})

it("says who wrote the answer down, until the person says it themselves", () => {
  const onAnswer = open({
    answer: "yes",
    setBy: { memberId: "lan", name: "Lan" },
  })
  expect(
    screen.getByText("Lan added your answer: You can bring it")
  ).toBeVisible()
  fireEvent.click(button("Change"))
  fireEvent.click(button("I can bring it"))
  expect(onAnswer).toHaveBeenCalledWith("yes")
  expect(screen.getByText("You're bringing it")).toBeVisible()
})

it("lets somebody take what is open, without a no that nobody asked for", () => {
  inVietnamese()
  open(null, true)
  expect(screen.getAllByRole("button")).toHaveLength(1)
  expect(button("Mang được")).not.toHaveAttribute("aria-pressed")
})
