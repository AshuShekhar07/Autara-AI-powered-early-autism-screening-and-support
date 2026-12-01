import { useEffect, useRef } from 'react'
import Lenis from 'lenis'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

/** True when the visitor asked their device for less motion (or the browser can't tell us). */
export function prefersReducedMotion() {
  try {
    return !window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return true
  }
}

/**
 * Smooth scrolling (Lenis) + scroll-driven animations (GSAP ScrollTrigger) for a marketing page.
 *
 *   const { rootRef, scrollTo } = useScrollStory((root) => { ...gsap timelines scoped to root... })
 *
 * - `setup(root)` runs inside a gsap.context, so everything it creates is undone on unmount.
 * - With "reduce motion" (or no matchMedia, e.g. tests) nothing is animated and content is shown as-is:
 *   every animation must use gsap.from / fromTo so the un-animated page is complete and readable.
 * - `scrollTo('#id')` uses Lenis when active, otherwise the browser's own scroll.
 */
export function useScrollStory(setup) {
  const rootRef = useRef(null)
  const lenisRef = useRef(null)

  useEffect(() => {
    const root = rootRef.current
    if (!root || prefersReducedMotion()) return undefined
    gsap.registerPlugin(ScrollTrigger)   // only when animating (needs window.matchMedia)

    const lenis = new Lenis({ duration: 1.1, smoothWheel: true, easing: (t) => Math.min(1, 1.001 - 2 ** (-10 * t)) })
    lenisRef.current = lenis
    lenis.on('scroll', ScrollTrigger.update)
    const tick = (time) => lenis.raf(time * 1000)
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)

    const ctx = gsap.context(() => setup?.(root), root)
    // images and web fonts change the layout after first paint
    const refresh = () => ScrollTrigger.refresh()
    window.addEventListener('load', refresh)
    document.fonts?.ready?.then(refresh).catch(() => {})

    return () => {
      window.removeEventListener('load', refresh)
      ctx.revert()
      gsap.ticker.remove(tick)
      lenis.destroy()
      lenisRef.current = null
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function scrollTo(target) {
    const el = typeof target === 'string' ? document.querySelector(target) : target
    if (!el) return
    if (lenisRef.current) lenisRef.current.scrollTo(el, { offset: -72 })
    else el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' })
  }

  return { rootRef, scrollTo }
}
