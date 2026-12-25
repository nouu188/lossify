import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useState, type ReactElement } from "react"
import {
  createMemoryRouter,
  MemoryRouter,
  RouterProvider,
  useNavigate,
} from "react-router-dom"
import { afterEach, expect, it, vi } from "vitest"

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import { stepBack } from "@/lib/step-back"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function Menu({ onPick }: { onPick?: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onClick={onPick}>Inside</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const LAYERS = {
  dialog: function OneDialog() {
    const [open, setOpen] = useState(false)
    return (
      <>
        <button onClick={() => setOpen(true)}>Open</button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogTitle>Inside</DialogTitle>
          </DialogContent>
        </Dialog>
      </>
    )
  },
  drawer: function OneDrawer() {
    const [open, setOpen] = useState(false)
    return (
      <>
        <button onClick={() => setOpen(true)}>Open</button>
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerContent>
            <DrawerTitle>Inside</DrawerTitle>
          </DrawerContent>
        </Drawer>
      </>
    )
  },
  menu: Menu,
  popover: () => (
    <Popover>
      <PopoverTrigger>Open</PopoverTrigger>
      <PopoverContent>Inside</PopoverContent>
    </Popover>
  ),
  select: () => (
    <Select>
      <SelectTrigger>Open</SelectTrigger>
      <SelectContent>
        <SelectItem value="a">Inside</SelectItem>
      </SelectContent>
    </Select>
  ),
}

/** The page is the second one in the history. */
function open(page: ReactElement) {
  const router = createMemoryRouter(
    [
      { path: "/", element: "Before" },
      { path: "/page", element: page },
    ],
    { initialEntries: ["/", "/page"] }
  )
  render(<RouterProvider router={router} />)
  return {
    back: () => act(() => router.navigate(-1)),
    path: () => router.state.location.pathname,
  }
}
const isGone = (what = "Inside") =>
  vi.waitFor(() => expect(screen.queryByText(what)).toBeNull())

it.each(Object.entries(LAYERS))(
  "closes a %s with Back and stays on the page",
  async (_, Layer) => {
    const { back, path } = open(<Layer />)
    fireEvent.click(screen.getByText(/^(Open|Menu)$/))
    await screen.findByText("Inside")
    await back()
    await isGone()
    expect(path()).toBe("/page")
    await back()
    expect(path()).toBe("/")
  }
)

it("closes what is on top first", async () => {
  const { back, path } = open(
    <Dialog defaultOpen>
      <DialogContent>
        <DialogTitle>Around</DialogTitle>
        <Menu />
      </DialogContent>
    </Dialog>
  )
  fireEvent.click(await screen.findByText("Menu"))
  await screen.findByText("Inside")
  await back()
  await isGone()
  expect(screen.getByText("Around")).toBeVisible()
  expect(path()).toBe("/page")
})

it("leaves Back to a picture that has its own entry in the history", async () => {
  const onOpenChange = vi.fn()
  const { back, path } = open(
    <Dialog open hasEntry onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Inside</DialogTitle>
      </DialogContent>
    </Dialog>
  )
  await screen.findByText("Inside")
  await back()
  expect(path()).toBe("/")
  expect(onOpenChange).not.toHaveBeenCalled()
})

it("does not hold up a step back that the app takes itself", async () => {
  const Leave = () => {
    const navigate = useNavigate()
    return <Menu onPick={() => stepBack(navigate)} />
  }
  const { path } = open(<Leave />)
  fireEvent.click(screen.getByText("Menu"))
  fireEvent.click(await screen.findByText("Inside"))
  await vi.waitFor(() => expect(path()).toBe("/"))
  // What a browser says once the step is done.
  fireEvent.popState(window)
})

it("watches for Back on Android alone, where a sheet does so too, and works without a history", async () => {
  const watching = new Set<{ onclose: (() => void) | null }>()
  vi.stubGlobal(
    "CloseWatcher",
    class {
      onclose: (() => void) | null = null
      constructor() {
        watching.add(this)
      }
      destroy() {
        watching.delete(this)
      }
    }
  )
  const show = async () => {
    render(
      <MemoryRouter>
        <Menu />
      </MemoryRouter>
    )
    fireEvent.click(screen.getByText("Menu"))
    await screen.findByText("Inside")
  }
  await show()
  expect(watching.size).toBe(0)
  cleanup()
  vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Linux; Android 16)" })
  await show()
  expect(watching.size).toBe(1)
  act(() => [...watching][0].onclose?.())
  await isGone()
  expect(watching.size).toBe(0)
})
