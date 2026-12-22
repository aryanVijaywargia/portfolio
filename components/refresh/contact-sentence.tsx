import { FC, useState } from "react";
import { V2_CONTACT_COMPOSER } from "content/v2";
import { ContactDetails, EMAIL_PATTERN } from "./contact-details";
import styles from "./contact.module.css";
import { CursorGroup } from "./cursor-group";
import kit from "./kit.module.css";

const { lead, intents, actions } = V2_CONTACT_COMPOSER;

type ChoicesProps = {
  label: string;
  options: readonly { label: string }[];
  chosen: number;
  onChoose: (index: number) => void;
};

/** Every option stays on screen; the block cursor sits on the one in the sentence. */
const Choices: FC<ChoicesProps> = ({ label, options, chosen, onChoose }) => (
  <CursorGroup active={String(chosen)} label={label} className={styles.choices}>
    {(at) =>
      options.map((option, index) => (
        <button
          key={option.label}
          type="button"
          data-cursor={index}
          data-at={at === String(index) || undefined}
          aria-pressed={chosen === index}
          onClick={() => onChoose(index)}
        >
          {option.label}
        </button>
      ))
    }
  </CursorGroup>
);

export const ContactSentence: FC = () => {
  const [intent, setIntent] = useState(0);
  const [action, setAction] = useState(0);
  const [email, setEmail] = useState("");
  const [extra, setExtra] = useState("");

  return (
    <div>
      <div className={styles.sentence}>
        <div>
          <p>{lead}</p>
          <Choices label="What you want" options={intents} chosen={intent} onChoose={setIntent} />
        </div>
        <div>
          <p>so</p>
          <Choices
            label="What happens next"
            options={actions}
            chosen={action}
            onChoose={setAction}
          />
        </div>
      </div>
      <form className={styles.letter} onSubmit={(event) => event.preventDefault()}>
        <h3>{intents[intent].subject}</h3>
        <p>
          Hi Aryan, I want to {intents[intent].label}. {actions[action].line}
        </p>
        <textarea
          rows={2}
          aria-label="Anything to add"
          placeholder="Anything to add? You don’t have to."
          value={extra}
          onChange={(event) => setExtra(event.target.value)}
        />
        <div className={styles.letterFoot}>
          <input
            type="email"
            aria-label="Your email"
            placeholder="Your email, so I can answer"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <button type="submit" className={kit.button} disabled={!EMAIL_PATTERN.test(email)}>
            Send it
          </button>
        </div>
      </form>
      <ContactDetails />
    </div>
  );
};
