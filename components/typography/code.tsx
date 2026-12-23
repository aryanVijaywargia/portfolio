import clsx from "clsx";
import { highlightAll } from "prismjs";

import { FC, Fragment, useCallback, useEffect } from "react";

export type CodeGroupProps = {
  code: string | string[];
  /** Add a language's Prism import below when adding it here. */
  language: "tsx";
  className?: string;
  lineHighlight?: string;
  plugins?: ("line-numbers" | "highlight-keywords")[];
};

export const Code: FC<CodeGroupProps> = ({ language, plugins, lineHighlight, code, className }) => {
  const loadDependencies = useCallback(async () => {
    // Fixed paths only. A path built from `language` makes webpack bundle all of
    // Prism's 600 languages and list them in the script every page loads first.
    // tsx extends jsx and typescript, so both come first.
    // @ts-ignore
    await import("prismjs/components/prism-jsx");
    // @ts-ignore
    await import("prismjs/components/prism-typescript");
    // @ts-ignore
    await import("prismjs/components/prism-tsx");
    if (plugins?.includes("line-numbers")) {
      // @ts-ignore
      await import("prismjs/plugins/line-numbers/prism-line-numbers.js");
    }
    if (plugins?.includes("highlight-keywords")) {
      // @ts-ignore
      await import("prismjs/plugins/highlight-keywords/prism-highlight-keywords.js");
    }

    if (lineHighlight) {
      // @ts-ignore
      await import("prismjs/plugins/line-highlight/prism-line-highlight.js");
    }

    highlightAll();
  }, [lineHighlight, plugins]);

  useEffect(() => {
    loadDependencies();
  }, [loadDependencies]);

  return (
    <pre
      className={clsx(
        plugins,
        lineHighlight && "line-highlight",
        `language-${language}`,
        className
      )}
      data-line={lineHighlight}
      tabIndex={-1}
    >
      {(Array.isArray(code) ? code : [code]).map((code, index) => {
        return (
          <Fragment key={index}>
            <code className={`language-${language}`} data-selected-index={index}>
              {code}
            </code>
            {`\n`}
          </Fragment>
        );
      })}
    </pre>
  );
};
