import { FC } from "react";
import { V2_SECTION_HEADINGS } from "content/v2";
import { ContactPrompt } from "components/refresh/contact-prompt";
import kit from "components/refresh/kit.module.css";
import { V2Heading, V2Section, V2SectionHeader } from "components/v2/primitives";
import { V2ContactComposer } from "components/v2/sections/contact.composer";

export const V2Contact: FC = () => (
  <V2Section id="contact" label="Contact">
    <V2SectionHeader section="contact" />
    <V2Heading className="mb-7">{V2_SECTION_HEADINGS.contact}</V2Heading>

    {/* A phone builds one sentence by tapping; anything wider has a keyboard's
        worth of room, so it gets asked instead. */}
    <V2ContactComposer className="v2sm:hidden" />
    <div className={`${kit.kit} hidden v2sm:block`}>
      <ContactPrompt />
    </div>
  </V2Section>
);
