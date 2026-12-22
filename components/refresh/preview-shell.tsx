import clsx from "clsx";
import { FC, PropsWithChildren, useEffect } from "react";
import { AchievementProvider } from "components/achievements";
import { V2Container } from "components/v2/primitives";
import { V2VariantProvider } from "components/v2/variant";
import styles from "./gallery.module.css";
import kit from "./kit.module.css";

type PreviewShellProps = PropsWithChildren<{ title: string; intro: string }>;

/** The live site's colours and type, around things that are not live yet. */
export const PreviewShell: FC<PreviewShellProps> = ({ title, intro, children }) => {
  // The page canvas belongs to <body>, which sits outside the token scope.
  useEffect(() => {
    document.body.setAttribute("data-v2", "");
    document.body.setAttribute("data-v2-variant", "graphite");
    return () => {
      document.body.removeAttribute("data-v2");
      document.body.removeAttribute("data-v2-variant");
    };
  }, []);

  return (
    <V2VariantProvider variant="graphite">
      <AchievementProvider>
        <div data-v2="" data-v2-variant="graphite" className={clsx(kit.kit, styles.page)}>
          <V2Container>
            <div className={styles.intro}>
              <h1>{title}</h1>
              <p>{intro}</p>
            </div>
            {children}
          </V2Container>
        </div>
      </AchievementProvider>
    </V2VariantProvider>
  );
};
