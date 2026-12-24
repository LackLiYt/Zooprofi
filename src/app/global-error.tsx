'use client'

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="uk">
      <body className="flex min-h-screen items-center justify-center bg-white px-4 font-sans text-gray-900">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-bold">Критична помилка сторінки</h1>
          <p className="mt-2 text-sm text-gray-600">
            Будь ласка, перезавантажте сторінку або поверніться на головну.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="rounded-lg bg-[#F7A823] px-5 py-2.5 text-sm font-semibold text-[#2F3640]"
            >
              Оновити
            </button>
          </div>
        </div>
      </body>
    </html>
  )
}
