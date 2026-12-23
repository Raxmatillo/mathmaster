export default function Placeholder({ title }: { title: string }) {
  return (
    <section>
      <h1 className="text-3xl font-extrabold">{title}</h1>
      <div aria-hidden className="my-6 max-w-xl rounded-2xl bg-fg p-4">
        <div className="border-t-4 border-dashed border-sun" />
      </div>
      <p>Bu boʻlim hali tayyor emas.</p>
    </section>
  )
}
