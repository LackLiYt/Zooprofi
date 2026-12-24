import Image from "next/image";

// Щоб замінити лого: поклади будь-який svg/png у public/ і зміни шлях тут.
// logo-light показується у світлій темі, logo-dark — у темній.
const LOGO_LIGHT = "/logo-light.svg";
const LOGO_DARK = "/logo-dark.svg";

export function Logo({
  className = "h-16 w-auto max-sm:h-14",
  priority = false,
}: {
  className?: string;
  priority?: boolean;
}) {
  return (
    <>
      <Image
        src={LOGO_LIGHT}
        alt="Zooprofi"
        width={400}
        height={100}
        className={`${className} dark:hidden`}
        priority={priority}
      />
      <Image
        src={LOGO_DARK}
        alt="Zooprofi"
        width={400}
        height={100}
        className={`${className} hidden dark:block`}
        priority={priority}
      />
    </>
  );
}
