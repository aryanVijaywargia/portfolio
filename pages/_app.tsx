import { SiteAnalytics } from "components/_app/site-analytics";
import { ContextProviders } from "components/_stores/_context-providers";
import { LoadInitialData } from "components/_stores/_load-initial-data";
import { PortfolioModeProvider, usePortfolioMode } from "components/_stores/portfolio-mode-context";

import { BatTransition } from "components/batman/bat-transition";
import { isV2Route } from "components/v2/routes";
import { SEO } from "content/seo";
import { pagePathFromAsPath } from "lib/page-path";
import dynamic from "next/dynamic";
import { DefaultSeo } from "next-seo";
import { AppProps } from "next/app";
import { useRouter } from "next/router";
import { FC, PropsWithChildren, useEffect } from "react";
import "styles/tailwind.css";

/* The v1 chrome is split out of the shared _app chunk. The v2 routes, "/"
   included, never render it, and every byte of eager JS on "/" counts toward
   Lighthouse's mobile LCP. Pages that do render it still get it server-side. */
const Header = dynamic(() => import("components/layout/header").then((mod) => mod.Header));
const Footer = dynamic(() => import("components/layout/footer").then((mod) => mod.Footer));
const AmbientMessages = dynamic(
  () => import("components/ambient-messages").then((mod) => mod.AmbientMessages),
  { ssr: false }
);
const BatmanHeader = dynamic(
  () => import("components/layout/batman-header").then((mod) => mod.BatmanHeader),
  { ssr: false }
);
const BatmanFooter = dynamic(
  () => import("components/layout/batman-footer").then((mod) => mod.BatmanFooter),
  { ssr: false }
);
const BatScrollFollower = dynamic(
  () => import("components/batman/bat-scroll-follower").then((mod) => mod.BatScrollFollower),
  { ssr: false }
);

const Loaders: FC<PropsWithChildren> = ({ children }) => {
  return (
    <ContextProviders>
      <LoadInitialData>{children}</LoadInitialData>
    </ContextProviders>
  );
};

const AppShell: FC<{ pageProps: any; Component: any }> = ({ pageProps, Component }) => {
  const router = useRouter();
  const { showTransition } = usePortfolioMode();
  const isBatman = router.pathname === "/batman";
  // These pages supply their own chrome. Client errors retain the original route.
  const isV2 = isV2Route(router.pathname) || Component.hasOwnChrome;
  const canonicalPath = pagePathFromAsPath(router.asPath);

  // Resume is shared by the portfolio variants. Graphite is the public default,
  // while a themed link can explicitly keep Signal's palette.
  const requestedTheme = typeof router.query.theme === "string" ? router.query.theme : undefined;
  const v2Variant =
    requestedTheme === "signal" || requestedTheme === "graphite"
      ? requestedTheme
      : router.pathname === "/resume"
      ? "graphite"
      : undefined;

  // <body> paints the canvas behind the page and is an ancestor of the marker
  // below, so the skin has to be mirrored up for it to take. The portfolio
  // routes do this themselves; this covers the shared pages.
  useEffect(() => {
    const root = document.documentElement;
    const { body } = document;
    if (!v2Variant) return undefined;

    root.setAttribute("data-v2", "");
    root.setAttribute("data-v2-variant", v2Variant);
    body.setAttribute("data-v2", "");
    body.setAttribute("data-v2-variant", v2Variant);

    return () => {
      [root, body].forEach((el) => {
        el.removeAttribute("data-v2");
        el.removeAttribute("data-v2-variant");
      });
    };
  }, [v2Variant]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    // Initial scroll restoration runs in an inline <script> after <Main /> in
    // _document.tsx. This effect only wires up the save-on-unload side so the
    // inline script has data to read. The top of the page needs no restore,
    // so a position of 0 clears the entry instead of saving it.
    const saveScroll = () => {
      const key = `scrollPos:${window.location.pathname}`;
      if (window.scrollY > 0) sessionStorage.setItem(key, String(window.scrollY));
      else sessionStorage.removeItem(key);
    };
    window.addEventListener("pagehide", saveScroll);
    return () => {
      window.removeEventListener("pagehide", saveScroll);
    };
  }, []);

  return (
    <div
      data-portfolio-mode={isBatman ? "batman" : undefined}
      data-v2={v2Variant ? "" : undefined}
      data-v2-variant={v2Variant}
    >
      <DefaultSeo
        {...SEO}
        canonical={`${SEO.url}${canonicalPath}`}
        twitter={SEO.twitter}
        title={isBatman ? "Aryan Vijaywargia | The Dark Knight" : SEO.title}
        description={SEO.description}
        openGraph={SEO.openGraph}
      />
      {isV2 ? null : isBatman ? <BatmanHeader /> : <Header />}
      <main className="relative z-10 min-h-screen print:!mx-auto print:!w-[1024px]">
        <Component {...pageProps} />
      </main>
      {isV2 ? null : isBatman ? <BatmanFooter /> : <Footer />}
      {showTransition ? <BatTransition /> : null}
      {isBatman ? <BatScrollFollower /> : null}
      {!isV2 && !isBatman && router.pathname === "/graphite" ? <AmbientMessages /> : null}
      {router.isReady ? <SiteAnalytics route={router.pathname} path={canonicalPath} /> : null}
    </div>
  );
};

const App = ({ pageProps, Component }: AppProps) => {
  return (
    <Loaders>
      <PortfolioModeProvider>
        <AppShell pageProps={pageProps} Component={Component} />
        {/*<Stars />*/}
      </PortfolioModeProvider>
    </Loaders>
  );
};

export default App;
