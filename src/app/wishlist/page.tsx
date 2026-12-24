import { WishlistView } from '@/components/wishlist-view'

export const metadata = {
  title: 'Обране',
  description: 'Ваші вподобані товари — додавайте їх у кошик або купуйте в один клік.',
}

export default function WishlistPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <h1 className="mb-8 text-3xl font-bold text-gray-900">Обране</h1>
      <WishlistView />
    </div>
  )
}
