import clsx from "clsx";
import { FC, ReactNode, useEffect, useRef, useState } from "react";
import styles from "./cursor-group.module.css";

type Box = { x: number; y: number; width: number; height: number };

type CursorGroupProps = {
  /** The `data-cursor` value of the selected child, where the block rests. */
  active: string;
  label?: string;
  as?: "div" | "nav";
  className?: string;
  /** Receives the key currently under the block, so that item can invert its text. */
  children: (at: string) => ReactNode;
};

const keyOf = (target: EventTarget) =>
  (target as HTMLElement).closest<HTMLElement>("[data-cursor]")?.dataset.cursor;

/**
 * A set of choices sharing one terminal block cursor. It sits on the selected
 * item, moves to whatever is pointed at, and returns when the pointer leaves.
 */
export const CursorGroup: FC<CursorGroupProps> = ({
  active,
  label,
  as: Tag = "div",
  className,
  children,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const at = pointed ?? active;

  useEffect(() => {
    const group = ref.current;
    if (!group) return undefined;
    const measure = () => {
      const item = group.querySelector<HTMLElement>(`[data-cursor="${at}"]`);
      setBox(
        item && {
          x: item.offsetLeft,
          y: item.offsetTop,
          width: item.offsetWidth,
          height: item.offsetHeight,
        }
      );
    };
    // Also reports once on its own, so there is no forced layout on mount.
    const observer = new ResizeObserver(measure);
    observer.observe(group);
    return () => observer.disconnect();
  }, [at]);

  return (
    <Tag
      ref={ref}
      aria-label={label}
      className={clsx(styles.group, className)}
      onPointerOver={(event) => {
        // A finger has no hover, so its block would stay behind after a tap.
        if (event.pointerType === "mouse") setPointed(keyOf(event.target) ?? null);
      }}
      onPointerLeave={() => setPointed(null)}
      onFocus={(event) => {
        if ((event.target as HTMLElement).matches(":focus-visible")) {
          setPointed(keyOf(event.target) ?? null);
        }
      }}
      onBlur={() => setPointed(null)}
    >
      {box
        ? <span
            aria-hidden="true"
            className={styles.block}
            style={{
              width: box.width,
              height: box.height,
              transform: `translate(${box.x}px, ${box.y}px)`,
            }}
          />
        : null}
      {children(at)}
    </Tag>
  );
};
