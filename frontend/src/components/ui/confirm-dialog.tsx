import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog"
import { useI18n } from "../../i18n/context"
import { Button } from "@/components/ui/button"
import { DialogFooter, overlayClass, panelClass } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

interface Props {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  onConfirm: () => void
  onOpenChange: (open: boolean) => void
}

export function ConfirmDialog({ open, title, description, confirmLabel, onConfirm, onOpenChange }: Props) {
  const { t } = useI18n()
  return (
    <AlertDialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay className={overlayClass} />
        <AlertDialogPrimitive.Content className={cn(panelClass, "sm:max-w-[420px]")}>
          <div className="space-y-1 px-5.5 pb-5 pt-4.5">
            <AlertDialogPrimitive.Title className="break-words text-[17px] font-semibold leading-normal">{title}</AlertDialogPrimitive.Title>
            <AlertDialogPrimitive.Description className="text-sm text-muted-foreground">{description}</AlertDialogPrimitive.Description>
          </div>
          <DialogFooter>
            <AlertDialogPrimitive.Cancel asChild><Button variant="outline">{t("action.cancel")}</Button></AlertDialogPrimitive.Cancel>
            <AlertDialogPrimitive.Action asChild><Button variant="destructive" onClick={onConfirm}>{confirmLabel}</Button></AlertDialogPrimitive.Action>
          </DialogFooter>
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  )
}
