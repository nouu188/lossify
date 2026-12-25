import { loadTexts } from "@/texts"

/** The form arrives when somebody opens it, and its texts with it: the page with all shows has only the core ones. */
export const loadShowForm = async () => {
  const [form] = await Promise.all([
    import("@/pages/show/show-form-dialog"),
    loadTexts("show"),
  ])
  return form
}
