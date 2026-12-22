import { Dialog, Tab } from "@headlessui/react";
import type { QualityLevel } from "components/boring/render/quality";
import type { WorldData } from "lib/boring/map/world-types";
import type { GameSettings } from "lib/boring/state/settings";
import Link from "next/link";
import { FC, useRef } from "react";

import styles from "./game.module.scss";

type PauseMenuProps = {
  world: WorldData;
  visited: ReadonlySet<string>;
  destination: string | null;
  settings: GameSettings;
  quality: QualityLevel;
  onDestination: (landmark: string | null) => void;
  onSettings: (settings: GameSettings) => void;
  onResume: () => void;
  onExit: () => void;
};

const TABS = ["Places", "Controls", "Settings", "Credits"];
const QUALITIES: GameSettings["quality"][] = ["auto", "high", "medium", "low"];

const CONTROLS = [
  ["W A S D or arrows", "Walk, or steer and use the pedals"],
  ["Shift", "Run"],
  ["Space", "Handbrake"],
  ["E or Enter", "Get in or out of a vehicle"],
  ["N", "Namaste: greet someone, or ask a driver for a ride"],
  ["Q and C", "Turn the camera"],
  ["+ and −", "Zoom"],
  ["R", "Go back to the last safe spot on the road"],
  ["P or Esc", "Pause and resume"],
];

export const PauseMenu: FC<PauseMenuProps> = ({
  world,
  visited,
  destination,
  settings,
  quality,
  onDestination,
  onSettings,
  onResume,
  onExit,
}) => {
  const resume = useRef<HTMLButtonElement>(null);
  const places = world.landmarks.filter(({ radius }) => radius > 0);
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
              <p>
                Pick a place and arrows on the road will lead you there. You have visited{" "}
                {visited.size} of {places.length}.
              </p>
              <ul className={styles.places}>
                {places.map(({ id, name, district }) => (
                  <li key={id}>
                    <button
                      type="button"
                      aria-pressed={destination === id}
                      onClick={() => onDestination(destination === id ? null : id)}
                    >
                      <b>{name}</b>
                      <small>
                        {world.districts.find((entry) => entry.id === district)?.name}
                        {visited.has(id) ? " · visited" : ""}
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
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
              <p>
                To borrow a vehicle, face a driver who is passing slowly and press N. They may say
                yes or no. If they say yes, wait for them to park and hand you the keys.
              </p>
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
              <p>Low draws less far, with fewer people and vehicles and no shadows.</p>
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
            </Tab.Panel>
            <Tab.Panel>
              <p>
                Map data{" "}
                <a href={world.source.licenseUrl} target="_blank" rel="noreferrer">
                  {world.source.attribution}
                </a>
                , used under the Open Database License. The city is compressed to about a fifth of
                its real size, so distances are not real.
              </p>
              <p>
                Models, sounds and signs were made for this game. Landmarks are simplified and only
                there to help you find your way. The shops and kiosks are fictional.
              </p>
              <p>
                <Link href="/boring/dossier">
                  <a>Read about Aryan&apos;s work as text</a>
                </Link>
              </p>
            </Tab.Panel>
          </Tab.Panels>
        </Tab.Group>
      </Dialog.Panel>
    </Dialog>
  );
};
