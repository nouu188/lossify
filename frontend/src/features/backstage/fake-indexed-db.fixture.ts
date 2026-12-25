/**
 * As much of IndexedDB as queue.ts uses: jsdom has none. One database, whose changes are there at once. `isFull`: nothing
 * more fits.
 */
export function fakeIndexedDb() {
  const rows = new Map<string, { id: string }>()
  const state = { isFull: false }
  const answer = <T>(result: T) => {
    const request = {
      result,
      onsuccess: null as null | (() => void),
      onupgradeneeded: null as null | (() => void),
    }
    queueMicrotask(() => {
      request.onupgradeneeded?.()
      request.onsuccess?.()
    })
    return request
  }
  const open = () =>
    answer({
      createObjectStore: () => undefined,
      close: () => undefined,
      transaction() {
        const transaction = {
          error: null as Error | null,
          oncomplete: null as null | (() => void),
          onabort: null as null | (() => void),
          objectStore: () => ({
            getAll: () => answer([...rows.values()]),
            get: (id: string) => answer(rows.get(id)),
            count: () => answer(rows.size),
            delete: (id: string) => answer(rows.delete(id)),
            put(row: { id: string }) {
              if (state.isFull) {
                transaction.error = new Error("QuotaExceededError")
                return answer(undefined)
              }
              rows.set(row.id, structuredClone(row))
              return answer(undefined)
            },
          }),
        }
        setTimeout(() =>
          transaction.error
            ? transaction.onabort?.()
            : transaction.oncomplete?.()
        )
        return transaction
      },
    })
  const deleteDatabase = () => rows.clear()
  return { rows, state, indexedDB: { open, deleteDatabase } }
}
