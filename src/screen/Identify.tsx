export function Identify({ n }: { n: number }) {
  return (
    <div className="scr-identify" aria-hidden="true">
      <span>{n}</span>
    </div>
  )
}
