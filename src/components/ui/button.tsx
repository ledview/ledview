import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-[6px] border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-colors duration-150 outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)] hover:opacity-90",
        outline:
          "border-border bg-card text-foreground hover:bg-muted",
        secondary:
          "border-border bg-secondary text-secondary-foreground hover:opacity-90",
        ghost:
          "hover:bg-muted text-foreground",
        destructive:
          "border-[var(--bad)]/40 bg-transparent text-[var(--bad)] hover:bg-[var(--bad)]/10",
        link: "text-[var(--accent)] underline-offset-4 hover:underline border-0",
      },
      size: {
        default: "min-h-[40px] h-10 gap-2 px-4 text-[14px]",
        xs: "min-h-[40px] h-10 gap-1.5 px-3 text-[13px]",
        sm: "min-h-[40px] h-10 gap-1.5 px-3 text-[13px]",
        lg: "min-h-[44px] h-11 gap-2 px-5 text-[15px]",
        icon: "size-10 min-h-[40px] min-w-[40px]",
        "icon-xs": "size-10 min-h-[40px] min-w-[40px]",
        "icon-sm": "size-10 min-h-[40px] min-w-[40px]",
        "icon-lg": "size-11 min-h-[44px] min-w-[44px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
