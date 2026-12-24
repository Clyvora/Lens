import { useState } from "react";
import type { ComponentProps } from "react";

export function ProfilePanel(props: ComponentProps<"details">) {
  const [open, setOpen] = useState(true);
  return (
    <details
      {...props}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    />
  );
}

export function PasteDialog(props: ComponentProps<"section">) {
  return <section {...props} />;
}

export function ConversionDialog(props: ComponentProps<"section">) {
  return <section {...props} />;
}
