import { RefObject, useEffect } from "react";

const EXCUSE_EVENT = "quiz:excuse-scroll";

/** How far above the section the reader may drift before it counts as leaving. */
const ESCAPE_DISTANCE = 300;

/** Call before the page itself scrolls the reader away from the quiz, such as to open Byte. */
export const excuseQuizScroll = () => window.dispatchEvent(new Event(EXCUSE_EVENT));

/**
 * Pulls the reader back when they scroll up out of a running quiz.
 *
 * Only armed once the section has been reached: the quiz can be started while
 * it is still scrolling into view, and after a trip to Byte the reader has to
 * come back before leaving counts again.
 */
export const useScrollGuard = (
  sectionRef: RefObject<HTMLElement | null>,
  isActive: boolean,
  onEscape: () => void
) => {
  useEffect(() => {
    if (!isActive) return undefined;

    const isAway = () => window.scrollY <= (sectionRef.current?.offsetTop ?? 0) - ESCAPE_DISTANCE;

    let armed = !isAway();
    let excused = false;

    const handleScroll = () => {
      // The terminal locks the page by fixing <body>, which reads as a jump to 0.
      if (document.body.style.position === "fixed") return;

      if (!isAway()) {
        if (!excused) armed = true;
        return;
      }

      excused = false;
      if (!armed) return;

      armed = false;
      window.scrollTo({ top: sectionRef.current?.offsetTop, behavior: "smooth" });
      onEscape();
    };

    const handleExcuse = () => {
      armed = false;
      excused = true;
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener(EXCUSE_EVENT, handleExcuse);
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener(EXCUSE_EVENT, handleExcuse);
    };
  }, [sectionRef, isActive, onEscape]);
};
