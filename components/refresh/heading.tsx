import { useInView, useReducedMotion } from "framer-motion";
import { FC, useEffect, useRef, useState } from "react";
import styles from "./kit.module.css";

const TYPE_MS = 32;
const HOLD_MS = 5200;

type HeadingProps = { title: string; asides: readonly string[] };

/** A section heading, and the thing I would mutter while showing it to you. */
export const Heading: FC<HeadingProps> = ({ title, asides }) => {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const calm = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState(0);
  const text = asides[index];
  const shown = calm ? text : text.slice(0, typed);

  const next = () => {
    setTyped(0);
    setIndex((current) => (current + 1) % asides.length);
  };

  useEffect(() => {
    if (!inView || calm) return undefined;
    const done = typed >= text.length;
    const timer = window.setTimeout(
      () => (done ? next() : setTyped(typed + 1)),
      done ? HOLD_MS : TYPE_MS
    );
    return () => window.clearTimeout(timer);
    // `next` only calls setters, so it does not need to retrigger the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, calm, typed, text]);

  return (
    <div ref={ref} className={styles.heading}>
      <h2>{title}</h2>
      <button type="button" className={styles.aside} onClick={next} aria-label={text}>
        {shown}
        <i />
      </button>
    </div>
  );
};
