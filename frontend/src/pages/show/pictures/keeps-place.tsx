import { Component, createRef, type ReactNode } from "react"

interface Was {
  id: string
  top: number
}

/**
 * While others send, pictures appear above the one somebody looks at, and it stays where it is. Browsers can do this by
 * themselves, except Safari, and not when a whole day comes in between. A class: only it hears of a change before the
 * page has it.
 */
export class KeepsPlace extends Component<{ children: ReactNode }> {
  box = createRef<HTMLDivElement>()

  tiles = () => [
    ...(this.box.current?.querySelectorAll<HTMLElement>("[data-docks]") ?? []),
  ]

  getSnapshotBeforeUpdate(): Was | null {
    // Its beginning is in view: what is new may be seen to come.
    if (!this.box.current || this.box.current.getBoundingClientRect().top >= 0)
      return null
    const first = this.tiles().find(
      (tile) => tile.getBoundingClientRect().top >= 0
    )
    return first?.dataset.docks
      ? { id: first.dataset.docks, top: first.getBoundingClientRect().top }
      : null
  }

  componentDidUpdate(_props: unknown, _state: unknown, was: Was | null) {
    const now =
      was && this.tiles().find((tile) => tile.dataset.docks === was.id)
    const moved = now ? now.getBoundingClientRect().top - was.top : 0
    if (Math.abs(moved) > 1)
      window.scrollBy({ top: moved, behavior: "instant" })
  }

  render() {
    return (
      <div ref={this.box} className="[overflow-anchor:none]">
        {this.props.children}
      </div>
    )
  }
}
