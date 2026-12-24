import { useState } from 'react'
import type { MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { Moon, Sun } from 'lucide-react'

export function ThemeToggle() {
  const [theme, setTheme] = useState(() => globalThis.document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')
  const next = theme === 'dark' ? 'light' : 'dark'

  function toggle(event: MouseEvent<HTMLButtonElement>) {
    const page = globalThis.document
    const root = page.documentElement
    const apply = () => {
      root.dataset.theme = next
      page.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#171816' : '#fbfaf7')
      try { localStorage.setItem('clyvora-theme', next) } catch { /* The theme still works when storage is blocked. */ }
      flushSync(() => setTheme(next))
    }
    if (!page.startViewTransition || globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches) { apply(); return }
    const bounds = event.currentTarget.getBoundingClientRect()
    root.style.setProperty('--reveal-x', `${bounds.left + bounds.width / 2}px`)
    root.style.setProperty('--reveal-y', `${bounds.top + bounds.height / 2}px`)
    root.dataset.themeSwitch = ''
    void page.startViewTransition(apply).finished.finally(() => { delete root.dataset.themeSwitch })
  }

  return <button type="button" className="theme-toggle" onClick={toggle} aria-label={`Switch to ${next} theme`}>
    {theme === 'dark' ? <Sun size={19} strokeWidth={1.6} aria-hidden="true" /> : <Moon size={19} strokeWidth={1.6} aria-hidden="true" />}
  </button>
}
