import { KeyboardEvent, useEffect, useRef } from "react";

/** Focus, Escape and page lock for the quiz warning. Spread the result on the dialog. */
export const useWarningDialog = (isOpen: boolean, onClose: () => void) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return undefined;

    const opener = document.activeElement as HTMLElement | null;
    // Not the terminal's fixed <body>: that would cancel the scroll back to the quiz.
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.querySelector("button")?.focus();

    return () => {
      document.body.style.overflow = previous;
      opener?.focus({ preventScroll: true });
    };
  }, [isOpen]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      // The terminal intro listens for Escape on the document.
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;

    const buttons = Array.from(ref.current?.querySelectorAll("button") ?? []);
    const edge = event.shiftKey ? buttons[0] : buttons[buttons.length - 1];
    const isInside = buttons.some((button) => button === document.activeElement);
    if (isInside && document.activeElement !== edge) return;
    event.preventDefault();
    (event.shiftKey ? buttons[buttons.length - 1] : buttons[0])?.focus();
  };

  return { ref, onKeyDown, role: "dialog", "aria-modal": true, tabIndex: -1 } as const;
};
