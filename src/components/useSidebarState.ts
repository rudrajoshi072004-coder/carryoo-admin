import { useState } from 'react'

export function useSidebarState() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  return {
    collapsed,
    mobileOpen,
    toggleCollapsed: () => setCollapsed((current) => !current),
    openMobile: () => setMobileOpen(true),
    closeMobile: () => setMobileOpen(false),
  }
}
