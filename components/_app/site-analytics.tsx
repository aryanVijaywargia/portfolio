// The React entry points support Next 12; /next requires Next 13+.
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { FC, useEffect, useState } from "react";
import { applyOptOutFromUrl, dropIfOptedOut, isAnalyticsOptedOut } from "./analytics-opt-out";

const isProductionDeployment =
  process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_VERCEL_ENV === "production";
const observabilityConfig = process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG;

type SiteAnalyticsProps = {
  route: string;
  path: string;
};

export const SiteAnalytics: FC<SiteAnalyticsProps> = ({ route, path }) => {
  // Decided after mount so SSR and hydration never touch localStorage.
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (!isProductionDeployment) return;
    const toggled = applyOptOutFromUrl();
    if (toggled !== null) {
      // Visible confirmation for phones, where there is no DevTools console.
      window.alert(toggled ? "Analytics OFF for this browser." : "Analytics ON for this browser.");
    }
    setEnabled(!isAnalyticsOptedOut());
  }, []);

  if (!isProductionDeployment || !enabled) return null;

  return (
    <>
      <Analytics
        route={route}
        path={path}
        configString={observabilityConfig}
        beforeSend={dropIfOptedOut}
      />
      <SpeedInsights route={route} configString={observabilityConfig} beforeSend={dropIfOptedOut} />
    </>
  );
};
