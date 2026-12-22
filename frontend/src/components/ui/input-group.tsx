import * as React from "react"
import { cn } from "@/lib/utils"

/** Bordered field that hosts an input together with icons and inline actions. */
const InputGroup = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement> & { invalid?: boolean }>(
  ({ className, invalid, ...props }, ref) => (
    <div
      ref={ref}
      data-invalid={invalid || undefined}
      className={cn("flex min-h-9 w-full min-w-0 items-center gap-2 rounded-lg border border-input bg-card pl-3 pr-[3px] text-sm transition-[border-color,box-shadow] duration-150 hover:border-muted-foreground has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/15 has-[input:disabled]:opacity-50 data-[invalid]:border-destructive data-[invalid]:has-[input:focus-visible]:ring-destructive/20 max-sm:min-h-11 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground", className)}
      {...props}
    />
  )
)
InputGroup.displayName = "InputGroup"

const InputGroupInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn("h-[30px] w-0 min-w-0 flex-1 text-ellipsis bg-transparent text-sm outline-hidden placeholder:text-muted-foreground disabled:cursor-not-allowed", className)}
      {...props}
    />
  )
)
InputGroupInput.displayName = "InputGroupInput"

const InputGroupButton = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { iconOnly?: boolean }>(
  ({ className, iconOnly, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn("inline-flex h-7 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md text-[13px] font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 max-sm:h-9 [&>svg]:size-4", iconOnly ? "w-7 text-muted-foreground hover:bg-accent hover:text-foreground max-sm:w-9" : "bg-secondary px-2.5 hover:bg-border", className)}
      {...props}
    />
  )
)
InputGroupButton.displayName = "InputGroupButton"

export { InputGroup, InputGroupInput, InputGroupButton }
