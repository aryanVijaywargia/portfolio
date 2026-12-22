import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { BOARDS } from "content/boring/boards";
import { FACTS } from "content/boring/facts";
import { CONTACT } from "content/contact";
import { EXPERIENCE_JOURNEY } from "content/experience";

const ENTITIES: Record<string, string> = {
  "&lt;": "<",
  "&gt;": ">",
  "&amp;": "&",
  "&quot;": '"',
  "&apos;": "'",
};

/** Source text as a reader sees it: no tags or entities, and single spaces. */
const readable = (text: string) =>
  text
    .replace(/<\/?[a-z][^<>]*>/gi, "")
    .replace(/&\w+;/g, (entity) => ENTITIES[entity] ?? entity)
    .replace(/\s+/g, " ");

const facts = Object.entries(FACTS);

test("every quote and origin is in its source, word for word", () => {
  facts.forEach(([id, fact]) => {
    assert.equal(fact.id, id);
    const source = readable(readFileSync(fact.source, "utf8"));
    assert.ok(source.includes(fact.quote), `${id}: "${fact.quote}" is not in ${fact.source}`);
    if (fact.kind !== "contact") assert.ok(fact.origin, `${id} names no origin`);
    if (fact.origin) assert.ok(source.includes(fact.origin), `${id}: no "${fact.origin}"`);
    assert.doesNotMatch(fact.quote, /…|\.\.\./, `${id} joins two quotes`);
  });
});

test("a work quote comes from the employer it is credited to, and from nothing hidden", () => {
  facts.forEach(([id, { kind, source, origin, quote }]) => {
    if (source !== "content/experience.ts") return;
    const company = EXPERIENCE_JOURNEY.companies.find((entry) => entry.company === origin);
    assert.ok(company, `${id}: no company "${origin}"`);
    assert.equal(kind, company.kind === "education" ? "education" : "work");
    const shown = { ...company, achievements: company.achievements.filter((a) => !a.hidden) };
    assert.ok(JSON.stringify(shown).includes(quote), `${id} is hidden or is someone else's`);
  });
});

test("plain lines are short, and the phone number is nowhere", () => {
  facts.forEach(([id, { plain }]) => {
    assert.ok(plain.split(/\s+/).length <= 12, `${id} is too long`);
  });
  const everything = JSON.stringify([FACTS, BOARDS]);
  assert.ok(!everything.includes(CONTACT.contactInfo.phone));
});

test("the boards link to the résumé and the three contacts", () => {
  assert.deepEqual(
    BOARDS.map(({ href }) => href),
    [
      "/resume",
      `mailto:${CONTACT.contactInfo.email}`,
      CONTACT.socialLinks.github,
      CONTACT.socialLinks.linkedin,
    ]
  );
  assert.match(BOARDS[0].label, /Open to work/);
});
