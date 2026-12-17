'use client'

export default function ErrorPage() {
  return (
    <main className="min-h-screen bg-[#FFFBF5] px-6 py-24 text-center text-[#1A1A1A]">
      <h1 className="text-3xl font-black">This page couldn’t load</h1>
      <p className="my-5">If you just paid, check for a receipt before ordering again.</p>
      <button className="rounded-full bg-black px-6 py-3 text-white" onClick={() => window.location.reload()}>
        Reload page
      </button>
    </main>
  )
}
