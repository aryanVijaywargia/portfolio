import { GloballyMountedProvider } from "components/_stores/is-globally-mounted-store";
import { TooltipProvider } from "components/_stores/tooltip-store";
import { LazyMotion } from "framer-motion";
import { whenIdle } from "lib/when-idle";
import { ThemeProvider } from "next-themes";
import { FC, PropsWithChildren } from "react";

/* The animation engine loads once hydration has settled instead of on every page's first
   payload. Components in the shared tree must use `m`, not `motion`: one
   `motion` import there pulls the whole engine back into the first payload. */
const loadMotionFeatures = () =>
  whenIdle()
    .then(() => import("./motion-features"))
    .then((mod) => mod.default);

export const ContextProviders: FC<PropsWithChildren<any>> = ({ children }) => {
  return (
    <GloballyMountedProvider>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <TooltipProvider>
          <LazyMotion features={loadMotionFeatures}>{children}</LazyMotion>
        </TooltipProvider>
      </ThemeProvider>
    </GloballyMountedProvider>
  );
};
