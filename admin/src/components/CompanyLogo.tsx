import { useState } from 'react'

const hostOf = (url: string | null | undefined) => {
  if (!url) return null
  try {
    return new URL(url.includes('://') ? url : `https://${url}`).hostname
  } catch {
    return null
  }
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z0-9]/.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?'

/**
 * Company logo looked up from the company website, falling back to the
 * company's initials when no logo is found.
 */
export default function CompanyLogo({ website, name, size = 40 }: { website: string | null | undefined; name: string; size?: number }) {
  const host = hostOf(website)
  const [failedHost, setFailedHost] = useState<string | null>(null)
  const showLogo = host && failedHost !== host

  return (
    <span
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 font-semibold text-slate-500 ring-1 ring-slate-200"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {showLogo ? (
        <img
          src={`https://www.google.com/s2/favicons?domain=${host}&sz=128`}
          alt=""
          className="size-full bg-white object-contain p-1"
          // The lookup returns a small generic globe when it has no logo for the site
          onLoad={(e) => e.currentTarget.naturalWidth < 32 && setFailedHost(host)}
          onError={() => setFailedHost(host)}
        />
      ) : (
        initials(name)
      )}
    </span>
  )
}
