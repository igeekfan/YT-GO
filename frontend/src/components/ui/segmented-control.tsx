import { cn } from "@/lib/utils"

interface Props<Value extends string> {
  value: Value
  options: ReadonlyArray<{ value: Value; label: string }>
  onChange: (value: Value) => void
  label: string
  disabled?: boolean
  className?: string
}

export function SegmentedControl<Value extends string>({ value, options, onChange, label, disabled, className }: Props<Value>) {
  return (
    <div role="group" aria-label={label} className={cn("inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg bg-muted p-[3px] max-sm:flex-wrap", className)}>
      {options.map(option => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
          className="h-[30px] flex-1 whitespace-nowrap rounded-md px-3 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-50 aria-pressed:bg-segment aria-pressed:font-medium aria-pressed:text-foreground aria-pressed:shadow-xs max-sm:h-[38px]"
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
