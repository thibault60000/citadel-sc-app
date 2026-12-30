import { useEffect, useState } from 'react'
import type { DesktopBundle } from '@core/lib/pack'
import { loadBundle } from './api'
import { useSettings } from './store'

export function useBundle(): DesktopBundle | null {
  const [{ site, lang }] = useSettings()
  const [bundle, setBundle] = useState<DesktopBundle | null>(null)
  useEffect(() => {
    loadBundle(site, lang)
      .then(setBundle)
      .catch(() => setBundle(null))
  }, [site, lang])
  return bundle
}
