import { useEffect, useState } from "react";

/** The section that currently covers the middle of the screen. */
export const useActiveSection = <Id extends string>(ids: readonly Id[]) => {
  const [active, setActive] = useState<Id>(ids[0]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setActive(entry.target.id as Id);
        });
      },
      { rootMargin: "-50% 0px -50% 0px" }
    );
    ids.forEach((id) => {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    });
    return () => observer.disconnect();
  }, [ids]);

  return active;
};
