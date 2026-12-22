import { Dialog, Tab } from "@headlessui/react";
import type { QualityLevel } from "components/boring/render/quality";
import { BOARDS } from "content/boring/boards";
import { FACTS } from "content/boring/facts";
import { JOB_TITLES } from "content/boring/jobs";
import type { MissionId, MissionView } from "lib/boring/contract";
import type { WorldData } from "lib/boring/map/world-types";
import type { GameSettings } from "lib/boring/state/settings";
import Link from "next/link";
import { FC, useRef } from "react";

import styles from "./game.module.scss";

type PauseMenuProps = {
  source: WorldData["source"];
  jobs: Pick<MissionView, "active" | "done" | "facts">;
  settings: GameSettings;
  quality: QualityLevel;
  onSettings: (settings: GameSettings) => void;
  onResume: () => void;
  onLeaveJob: () => void;
  onRestart: () => void;
  onExit: () => void;
};

const TABS = ["About Aryan", "Controls", "Settings", "Credits"];
const QUALITIES: GameSettings["quality"][] = ["auto", "high", "medium", "low"];
/** Contact details have their own links above the list. */
const FINDABLE = Object.values(FACTS).filter(({ kind }) => kind !== "contact");

const CONTROLS = [
  ["W A S D or arrows", "Move, or drive"],
  ["Mouse", "Look around"],
  ["Shift", "Sprint"],
  ["E or Enter", "Use, or get in and out"],
  ["Q and F", "Search, when a job asks for it"],
  ["C", "Look behind while driving"],
  ["Space", "Handbrake"],
  ["R", "Back to the last checkpoint"],
  ["T", "Skip the drive to the next job"],
  ["N", "Namaste: greet someone, or ask a driver for a ride"],
  ["P or Esc", "Pause"],
];

export const PauseMenu: FC<PauseMenuProps> = ({
  source,
  jobs,
  settings,
  quality,
  onSettings,
  onResume,
  onLeaveJob,
  onRestart,
  onExit,
}) => {
  const resume = useRef<HTMLButtonElement>(null);
  const { active, done, facts } = jobs;
  return (
    // The shell handles Escape together with P, so closing is not left to the dialog.
    <Dialog open onClose={() => undefined} initialFocus={resume} className={styles.pause}>
      <Dialog.Panel className={styles.panel}>
        <header>
          <Dialog.Title>Paused</Dialog.Title>
          <div className={styles.actions}>
            <button ref={resume} type="button" className={styles.primary} onClick={onResume}>
              Resume
            </button>
            {active
              ? <button type="button" onClick={onLeaveJob}>
                  Leave this job
                </button>
              : null}
            <button type="button" onClick={onExit}>
              Exit to portfolio
            </button>
          </div>
        </header>
        <Tab.Group>
          <Tab.List className={styles.tabs}>
            {TABS.map((tab) => (
              <Tab key={tab}>{tab}</Tab>
            ))}
          </Tab.List>
          <Tab.Panels className={styles.tabPanel}>
            <Tab.Panel>
              <div className={styles.actions}>
                {BOARDS.map(({ fact, label, href }) => (
                  <a key={fact} href={href} target="_blank" rel="noreferrer">
                    {label}
                  </a>
                ))}
              </div>
              <ul className={styles.facts}>
                {FINDABLE.map(({ id, plain, quote, origin }) => (
                  <li key={id} data-found={facts.includes(id)}>
                    {facts.includes(id)
                      ? <>
                          <strong>{plain}</strong>
                          <span>
                            {quote} · {origin}
                          </span>
                        </>
                      : <span>Not found yet</span>}
                  </li>
                ))}
              </ul>
              <p>
                Jobs done:{" "}
                {done.length ? done.map((id: MissionId) => JOB_TITLES[id]).join(", ") : "none yet"}.
                Everything is also in the{" "}
                <Link href="/boring/dossier">
                  <a>text version</a>
                </Link>
                .
              </p>
            </Tab.Panel>
            <Tab.Panel>
              <dl className={styles.controls}>
                {CONTROLS.map(([keys, action]) => (
                  <div key={keys}>
                    <dt>{keys}</dt>
                    <dd>{action}</dd>
                  </div>
                ))}
              </dl>
            </Tab.Panel>
            <Tab.Panel>
              <fieldset className={styles.choices}>
                <legend>Picture quality</legend>
                {QUALITIES.map((value) => (
                  <label key={value}>
                    <input
                      type="radio"
                      name="quality"
                      checked={settings.quality === value}
                      onChange={() => onSettings({ ...settings, quality: value })}
                    />
                    {value === "auto"
                      ? `Automatic (${quality} now)`
                      : value[0].toUpperCase() + value.slice(1)}
                  </label>
                ))}
              </fieldset>
              <p>Choose a lower one if the game is not smooth.</p>
              <fieldset className={styles.choices}>
                <legend>Comfort</legend>
                <label>
                  <input
                    type="checkbox"
                    checked={!settings.muted}
                    onChange={() => onSettings({ ...settings, muted: !settings.muted })}
                  />
                  Sound
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={settings.largeText}
                    onChange={() => onSettings({ ...settings, largeText: !settings.largeText })}
                  />
                  Larger text
                </label>
              </fieldset>
              <p>The camera moves less if your device is set to reduce motion.</p>
              <div className={styles.actions}>
                <button type="button" onClick={onRestart}>
                  Start over and forget progress
                </button>
              </div>
            </Tab.Panel>
            <Tab.Panel>
              <p>
                Map data{" "}
                <a href={source.licenseUrl} target="_blank" rel="noreferrer">
                  {source.attribution}
                </a>
                , used under the Open Database License. The city is compressed to about a fifth of
                its real size, so distances are not real.
              </p>
              <p>
                Models, sounds and signs were made for this game. Landmarks are simplified, and the
                shops and people are fictional.
              </p>
            </Tab.Panel>
          </Tab.Panels>
        </Tab.Group>
      </Dialog.Panel>
    </Dialog>
  );
};
