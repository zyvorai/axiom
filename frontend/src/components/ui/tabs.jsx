import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"

import { cn } from "@/lib/utils"

const Tabs = TabsPrimitive.Root

/**
 * The strip scrolls inside itself on a phone. Two things make that visible: an edge fade on the
 * side that still has hidden tabs (data-more-start / data-more-end, drawn in axiom-shell.css), and
 * the active tab scrolled into view whenever it changes. Neither makes the page itself scroll.
 */
const TabsList = React.forwardRef(({ className, ...props }, ref) => {
  const inner = React.useRef(null)
  const setRef = React.useCallback((node) => {
    inner.current = node
    if (typeof ref === "function") ref(node)
    else if (ref) ref.current = node
  }, [ref])
  React.useEffect(() => {
    const el = inner.current
    if (!el) return undefined
    const measure = () => {
      const max = el.scrollWidth - el.clientWidth
      el.toggleAttribute("data-more-start", el.scrollLeft > 2)
      el.toggleAttribute("data-more-end", max > 2 && el.scrollLeft < max - 2)
    }
    const reveal = () => {
      const active = el.querySelector('[role="tab"][data-state="active"], [role="tab"][aria-selected="true"]')
      if (!active || el.scrollWidth <= el.clientWidth) return
      // scroll only the strip (scrollIntoView could also scroll the page)
      const target = active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2
      el.scrollTo({ left: Math.max(0, target), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
    }
    measure()
    reveal()
    el.addEventListener("scroll", measure, { passive: true })
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => { measure(); reveal() })
    ro?.observe(el)
    const mo = new MutationObserver(() => { reveal(); measure() })
    mo.observe(el, { subtree: true, attributes: true, attributeFilter: ["data-state", "aria-selected"], childList: true })
    return () => {
      el.removeEventListener("scroll", measure)
      ro?.disconnect()
      mo.disconnect()
    }
  }, [])
  return (
    <TabsPrimitive.List
      ref={setRef}
      className={cn(
        "inline-flex h-auto max-w-full flex-nowrap items-end overflow-x-auto sm:flex-wrap [&>*]:shrink-0 gap-5 border-b border-border bg-transparent p-0 text-muted-foreground",
        className
      )}
      {...props} />
  )
})
TabsList.displayName = TabsPrimitive.List.displayName

const TabsTrigger = React.forwardRef(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      "inline-flex items-center justify-center gap-1.5 whitespace-nowrap border-b-2 border-transparent px-0 pb-2.5 pt-1 text-sm font-normal tracking-[-0.01em] text-muted-foreground shadow-none transition-colors duration-200 ease-apple hover:text-foreground focus-visible:outline-none focus-visible:ring-0 disabled:pointer-events-none disabled:text-[var(--disabled-text)] data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:font-medium data-[state=active]:text-foreground data-[state=active]:shadow-none",
      className
    )}
    {...props} />
))
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName

const TabsContent = React.forwardRef(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      "mt-6 ring-offset-background focus-visible:outline-none focus-visible:ring-0",
      className
    )}
    {...props} />
))
TabsContent.displayName = TabsPrimitive.Content.displayName

export { Tabs, TabsList, TabsTrigger, TabsContent }
