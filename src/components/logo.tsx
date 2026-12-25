import Image from 'next/image'

export function Logo({
  className = 'h-14 w-auto max-sm:h-10',
  preload = false,
}: {
  className?: string
  preload?: boolean
}) {
  return (
    <Image
      src="/zooprofi-blue.svg"
      alt="Zooprofi"
      width={1623}
      height={452}
      className={className}
      preload={preload}
    />
  )
}
