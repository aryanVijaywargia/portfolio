import Image from "next/image";
import { CSSProperties, FC, useState } from "react";
import { ABOUT } from "content/about";
import { V2_SECTION_HEADINGS } from "content/v2";
import { typeset } from "./figures";
import page from "./page.module.css";
import styles from "./about.module.css";

export const About: FC = () => {
  const [detailed, setDetailed] = useState(false);
  const [inColour, setInColour] = useState(false);

  return (
    <section id="about" className={`${page.wrap} ${page.section}`}>
      <div className={page.sectionHead}>
        <h2 className={page.h2}>{typeset(V2_SECTION_HEADINGS.about)}</h2>
        <div className={page.headNote}>{ABOUT.descriptions.brief}</div>
      </div>

      <div className={styles.body}>
        <div className={styles.prose}>
          {detailed ? ABOUT.descriptions.detailed : ABOUT.descriptions.standard}
        </div>
        <div className={styles.controls}>
          <button
            type="button"
            className={styles.textButton}
            aria-pressed={detailed}
            onClick={() => setDetailed((value) => !value)}
          >
            {detailed ? "Shorter version" : "Longer version"}
          </button>
          <button
            type="button"
            className={styles.textButton}
            aria-pressed={inColour}
            onClick={() => setInColour((value) => !value)}
          >
            {inColour ? "Photos in two inks" : "Photos in colour"}
          </button>
        </div>
      </div>

      <ul className={styles.plates} data-colour={inColour || undefined}>
        {ABOUT.images.map(({ src, alt, tooltip }) => (
          <li
            key={src.src}
            className={styles.plate}
            style={{ "--ratio": src.width / src.height } as CSSProperties}
          >
            <figure>
              <div className={styles.print}>
                <Image
                  src={src}
                  alt={alt}
                  layout="fill"
                  objectFit="cover"
                  sizes="(min-width: 820px) 22vw, (min-width: 520px) 50vw, 100vw"
                />
              </div>
              <figcaption className={`${page.aside} ${styles.caption}`}>{tooltip}</figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </section>
  );
};
