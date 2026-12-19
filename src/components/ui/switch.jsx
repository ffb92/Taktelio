import { cn } from "@/lib/utils"

// Umschalter auf Basis eines echten Buttons: role="switch" und aria-checked
// genügen Screenreadern, Leertaste und Enter lösen den Button nativ aus.
function Switch({
  className,
  checked = false,
  onCheckedChange,
  disabled = false,
  ...props
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      data-slot="switch"
      data-state={checked ? "checked" : "unchecked"}
      disabled={disabled}
      onClick={() => onCheckedChange?.(!checked)}
      className={cn(
        "group inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-transparent bg-muted-foreground/35 p-0.5 transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-45 data-[state=checked]:bg-primary",
        className
      )}
      {...props}
    >
      <span
        data-slot="switch-thumb"
        aria-hidden="true"
        className="pointer-events-none block size-5 origin-left rounded-full bg-card shadow-sm transition-transform duration-200 ease-out group-active:scale-x-125 data-[state=checked]:translate-x-5 data-[state=checked]:origin-right data-[state=unchecked]:translate-x-0"
        data-state={checked ? "checked" : "unchecked"}
      />
    </button>
  )
}

export { Switch }
