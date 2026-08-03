export function BasicAppPage({ title }: { title: string }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-normal">{title}</h1>
      <div className="mt-6 min-h-40 rounded-lg border border-dashed" />
    </div>
  )
}
