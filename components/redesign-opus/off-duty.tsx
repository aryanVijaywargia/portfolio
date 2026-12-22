import { FC } from "react";
import { ABOUT } from "content/about";
import styles from "./off-duty.module.css";
import page from "./page.module.css";

/* Index into ABOUT.images. The Fuji photo opens the page, so it is not repeated. */
const PHOTOS = [
  { index: 3, file: "nara", width: 1800, height: 1350 },
  { index: 4, file: "himalaya", width: 1400, height: 1050 },
  { index: 2, file: "degree", width: 1200, height: 800 },
];

export const OffDuty: FC = () => (
  <section id="about" className={`${page.wrap} ${page.section}`}>
    <div className={styles.head}>
      <h2 className={page.h2}>Away from the keyboard</h2>
      <p className={page.lede}>
        I’m usually travelling, reading non-fiction suspiciously slowly, or balancing gym, swimming,
        and pretending I have a routine. I’m pretty sure AGI shows up eventually, so I’m trying my
        very best to understand where things are headed.
      </p>
    </div>
    <div className={styles.photos}>
      {PHOTOS.map(({ index, file, width, height }) => (
        <figure key={file} className={styles[file]}>
          <img
            src={`/redesign/opus/${file}.webp`}
            width={width}
            height={height}
            alt={ABOUT.images[index].alt}
            loading="lazy"
          />
          <figcaption>{ABOUT.images[index].tooltip}</figcaption>
        </figure>
      ))}
    </div>
  </section>
);
