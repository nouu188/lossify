import { fireEvent } from "@testing-library/react"

/** As somebody types a date: it counts once the field is left. */
export function enterDate(field: HTMLElement, text: string) {
  fireEvent.change(field, { target: { value: text } })
  fireEvent.blur(field)
}

/** Into a time field whose list is closed: "19:30", "1930" */
export function typeTime(field: HTMLElement, text: string) {
  for (const key of text) fireEvent.keyDown(field, { key })
}

/** From a list that is open. It takes no click without a press. */
export function press(option: HTMLElement) {
  fireEvent.pointerDown(option)
  fireEvent.click(option)
}
