import { useRouter } from "next/router";

/**
 * Rewrites a leading "/index" to "/".
 *
 * When ISR regenerates pages/index.tsx, Next 12 renders it with
 * router.asPath "/index". Anything built from asPath during that render
 * (the canonical URL, analytics paths, and next/link hash hrefs, which
 * resolve against asPath) then carries "/index" into the cached HTML.
 */
export const normalizeAsPath = (asPath: string): string =>
  asPath.replace(/^\/index(?=$|[?#])/, "/");

/** The normalized asPath without its query string or hash. */
export const pagePathFromAsPath = (asPath: string): string =>
  normalizeAsPath(asPath).split(/[?#]/)[0] || "/";

/** The current page's path, safe to use in canonicals, links and analytics. */
export const usePagePath = (): string => pagePathFromAsPath(useRouter().asPath);
