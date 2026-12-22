import { FC, FormEvent, useEffect, useRef, useState } from "react";
import { useAchievementActions } from "components/achievements";
import { QUIZ_QUESTIONS } from "components/quiz";
import css from "../fable.module.css";
import { useBallHit, usePlay } from "../play/playground";
import { Heading, prefersReducedMotion } from "./shared";

type QuizPhase = "intro" | "questions" | "result";

/** One answer. It is a target: click it, or throw the ball at it. */
const Answer: FC<{
  index: number;
  text: string;
  selected: boolean;
  onPick: () => void;
}> = ({ index, text, selected, onPick }) => {
  const ref = useRef<HTMLLabelElement>(null);
  useBallHit(ref, (deliberate) => deliberate && onPick());

  return (
    <label
      ref={ref}
      className={css.answer}
      data-solid="nudge"
      data-on={selected ? "true" : undefined}
    >
      <input
        type="radio"
        name="quiz-answer"
        className={css.srOnly}
        checked={selected}
        onChange={onPick}
      />
      <span className={css.answerKey} aria-hidden="true">
        {String.fromCharCode(65 + index)}
      </span>
      <span>{text}</span>
    </label>
  );
};

/**
 * The closing quiz. Same questions, same achievement events and the same
 * scroll-away guard as the live site; here Byte does the shouting.
 */
export const Quiz: FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const play = usePlay();
  const { trackAchievementEvent } = useAchievementActions();

  const [phase, setPhase] = useState<QuizPhase>("intro");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [warningOpen, setWarningOpen] = useState(false);
  const [warningCount, setWarningCount] = useState(0);
  const backRef = useRef<HTMLButtonElement>(null);

  // Scrolling away mid-quiz is treated as looking up the answers: the reader
  // is pulled back to the section and told why.
  useEffect(() => {
    if (phase !== "questions" || warningOpen) return undefined;

    let handling = false;
    const onScroll = () => {
      const top = sectionRef.current?.offsetTop;
      if (typeof top !== "number") return;
      if (window.scrollY > top - 300 || handling) return;

      handling = true;
      window.scrollTo({ top, behavior: prefersReducedMotion() ? "auto" : "smooth" });
      trackAchievementEvent({ type: "quiz:scroll-cheat" });
      setWarningCount((count) => count + 1);
      setWarningOpen(true);
      play.bark("HEY. eyes on your own paper.");
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [phase, warningOpen, trackAchievementEvent, play]);

  useEffect(() => {
    if (warningOpen) backRef.current?.focus();
  }, [warningOpen]);

  const scrollIntoView = () => {
    window.requestAnimationFrame(() => {
      sectionRef.current?.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "start",
      });
    });
  };

  const start = () => {
    setQuestionIndex(0);
    setSelectedAnswer(null);
    setScore(0);
    setPhase("questions");
    scrollIntoView();
    play.say("you can answer with the ball. throw it at one.", 2600, 1);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (selectedAnswer === null) return;

    const question = QUIZ_QUESTIONS[questionIndex];
    const isCorrect = question.correctAnswer === "any" || selectedAnswer === question.correctAnswer;
    const nextScore = score + (isCorrect ? 1 : 0);
    setScore(nextScore);

    if (questionIndex === QUIZ_QUESTIONS.length - 1) {
      trackAchievementEvent({ type: "quiz:completed" });
      if (nextScore === QUIZ_QUESTIONS.length) {
        trackAchievementEvent({ type: "quiz:perfect-score" });
        play.command("goodboy");
      }
      setPhase("result");
      scrollIntoView();
      return;
    }

    setQuestionIndex((current) => current + 1);
    setSelectedAnswer(null);
  };

  const question = QUIZ_QUESTIONS[questionIndex];
  const total = QUIZ_QUESTIONS.length;
  const resultCopy =
    score === total
      ? "Perfect. Byte is reluctantly impressed, and this unlocks bragging rights."
      : score >= 4
      ? "You were paying attention. Mostly."
      : "The answers were all in the scroll. A second lap may help.";

  return (
    <div className={css.band}>
      <section ref={sectionRef} id="quiz" className={css.section} data-section="quiz">
        <div className={css.quiz}>
          <Heading title="Were you paying attention?" />

          {phase === "intro"
            ? <>
                <p className={css.lede}>
                  {total} questions about the page you just scrolled. It is open-book, technically,
                  but scrolling back up to check counts as cheating, and Byte is keeping score.
                </p>
                <button type="button" className={css.btnPrimary} onClick={start}>
                  Start the quiz
                </button>
              </>
            : null}

          {phase === "questions"
            ? <form className={css.quizForm} onSubmit={submit}>
                <p className={css.quizCount}>
                  <span>
                    {questionIndex + 1} of {total}
                  </span>
                  <span className={css.quizBar} aria-hidden="true">
                    <i style={{ transform: `scaleX(${(questionIndex + 1) / total})` }} />
                  </span>
                </p>
                <fieldset className={css.quizSet}>
                  <legend className={css.quizPrompt}>{question.prompt}</legend>
                  <div className={css.answers}>
                    {question.answers.map((answer, index) => (
                      <Answer
                        key={`${questionIndex}-${answer}`}
                        index={index}
                        text={answer}
                        selected={selectedAnswer === index}
                        onPick={() => setSelectedAnswer(index)}
                      />
                    ))}
                  </div>
                </fieldset>
                <button type="submit" className={css.btnPrimary} disabled={selectedAnswer === null}>
                  {questionIndex === total - 1 ? "Finish" : "Next"}
                </button>
              </form>
            : null}

          {phase === "result"
            ? <>
                <p className={css.quizScore}>
                  <b>{score}</b> out of {total}
                </p>
                <p className={css.lede}>{resultCopy}</p>
                <button type="button" className={css.btnGhost} onClick={start}>
                  Try again
                </button>
              </>
            : null}

          <p className={`${css.hint} ${css.quizNote}`}>
            Results unlock trophies. The shelf is right below, or run <code>achievements</code> in
            the terminal.
          </p>
        </div>

        {warningOpen
          ? <div
              className={css.scrim}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="quiz-warning"
            >
              <div className={css.warning}>
                <p className={css.warningTag}>Nice try.</p>
                <p id="quiz-warning" className={css.warningBody}>
                  The answers are further up the page, which is exactly why you are staying down
                  here. Finish the quiz first.
                </p>
                <div className={css.warningActions}>
                  <button
                    ref={backRef}
                    type="button"
                    className={css.btnPrimary}
                    onClick={() => setWarningOpen(false)}
                  >
                    Back to the quiz
                  </button>
                  {warningCount >= 2
                    ? <button
                        type="button"
                        className={css.btnGhost}
                        onClick={() => {
                          trackAchievementEvent({ type: "quiz:confessed-cheat" });
                          setWarningOpen(false);
                          setPhase("intro");
                          setQuestionIndex(0);
                          setSelectedAnswer(null);
                          setScore(0);
                          scrollIntoView();
                        }}
                      >
                        I give up, I&apos;m a cheater
                      </button>
                    : null}
                </div>
              </div>
            </div>
          : null}
      </section>
    </div>
  );
};
