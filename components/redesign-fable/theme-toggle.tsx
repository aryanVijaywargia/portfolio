import { useTheme } from "next-themes";
import { FC, useEffect, useState } from "react";
import styles from "./masthead.module.css";

export const ThemeToggle: FC = () => {
  const { resolvedTheme, setTheme } = useTheme();
  // The server cannot know the stored theme, so the label waits for the client.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const isDark = mounted && resolvedTheme === "dark";
  const next = isDark ? "Day" : "Night";

  return (
    <button
      type="button"
      className={styles.toggle}
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={`Switch to ${isDark ? "light" : "dark"} theme`}
    >
      <span className={styles.toggleMark} aria-hidden="true" />
      {next}
    </button>
  );
};
