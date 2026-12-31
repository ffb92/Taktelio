import { cn } from "@/lib/utils"

// Umschalter auf Basis eines echten Buttons: role="switch" und aria-checked
// genügen Screenreadern, Leertaste und Enter lösen den Button nativ aus.
// Der Button selbst ist 44 px hoch (Trefferfläche am Handy), die sichtbare
// Kapsel darin bleibt 24 px hoch.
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
        "group inline-flex h-11 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-45",
        className
      )}
      {...props}
    >
      <span
        data-slot="switch-track"
        aria-hidden="true"
        className="flex h-6 w-11 items-center rounded-full border border-transparent bg-muted-foreground/35 p-0.5 transition-colors group-data-[state=checked]:bg-primary"
      >
        <span
          data-slot="switch-thumb"
          className="pointer-events-none block size-5 origin-left rounded-full bg-card shadow-sm transition-transform duration-200 ease-out group-active:scale-x-125 group-data-[state=checked]:translate-x-5 group-data-[state=checked]:origin-right group-data-[state=unchecked]:translate-x-0"
        />
      </span>
    </button>
  )
}

export { Switch }
