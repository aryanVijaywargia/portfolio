import { FC, useCallback } from "react";
import { V2_SECTION_HEADINGS } from "content/v2";
import { useAchievementActions } from "components/achievements";
import { Experience } from "components/refresh/experience";
import { V2Heading, V2Section, V2SectionHeader } from "components/v2/primitives";

export const V2Experience: FC = () => {
  const { trackAchievementEvent } = useAchievementActions();

  const handleSelect = useCallback(
    (id: string) => trackAchievementEvent({ type: "experience:expanded", id }),
    [trackAchievementEvent]
  );

  return (
    <V2Section id="experience" label="Experience">
      <V2SectionHeader section="experience" />
      <V2Heading className="mb-8">{V2_SECTION_HEADINGS.experience}</V2Heading>
      <Experience onSelect={handleSelect} />
    </V2Section>
  );
};
