import { FC, useState } from "react";
import { QUIZ_QUESTIONS } from "components/quiz";
import { CursorGroup } from "./cursor-group";
import kit from "./kit.module.css";
import styles from "./quiz.module.css";

const isRight = (question: number, answer: number) => {
  const { correctAnswer } = QUIZ_QUESTIONS[question];
  return correctAnswer === "any" || correctAnswer === answer;
};

const verdict = (score: number) => {
  if (score === QUIZ_QUESTIONS.length) return "Perfect. Byte is reluctantly impressed.";
  if (score >= 3) return "You were paying attention. Mostly.";
  return "The scroll bar goes up as well, you know.";
};

/** Opens on the first question. A start screen is a door in front of a door. */
export const Quiz: FC = () => {
  const [answers, setAnswers] = useState<number[]>([]);
  const [current, setCurrent] = useState(0);
  const picked = answers[current];
  const answered = picked !== undefined;
  const finished = current === QUIZ_QUESTIONS.length;
  const score = answers.filter((answer, index) => isRight(index, answer)).length;

  const pick = (index: number) => {
    if (!answered) setAnswers([...answers, index]);
  };

  const restart = () => {
    setAnswers([]);
    setCurrent(0);
  };

  const progress = (
    <div className={styles.progress} aria-hidden="true">
      {QUIZ_QUESTIONS.map(({ prompt }, index) => {
        const given = answers[index];
        const state = given === undefined ? "next" : isRight(index, given) ? "right" : "wrong";
        return (
          <span
            key={prompt}
            data-state={given === undefined && index === current ? "now" : state}
          />
        );
      })}
    </div>
  );

  if (finished) {
    return (
      <div className={styles.quiz}>
        {progress}
        <h3>
          {score} out of {QUIZ_QUESTIONS.length}. {verdict(score)}
        </h3>
        <div className={styles.after}>
          <button type="button" className={`${kit.button} ${kit.outline}`} onClick={restart}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  const question = QUIZ_QUESTIONS[current];

  return (
    <div
      className={styles.quiz}
      onKeyDown={(event) => {
        const index = event.key.toLowerCase().charCodeAt(0) - 97;
        if (event.key.length === 1 && question.answers[index]) pick(index);
      }}
    >
      {progress}
      <h3>{question.prompt}</h3>
      <CursorGroup
        key={current}
        active={answered ? String(picked) : ""}
        label="Answers"
        className={styles.answers}
      >
        {(at) =>
          question.answers.map((answer, index) => (
            <button
              key={answer}
              type="button"
              data-cursor={index}
              data-at={at === String(index) || undefined}
              aria-pressed={picked === index}
              className={styles.answer}
              onClick={() => pick(index)}
            >
              <span>{String.fromCharCode(97 + index)}</span>
              {answer.replace(" — ", ", ")}
            </button>
          ))
        }
      </CursorGroup>
      <div className={styles.after} role="status">
        {answered
          ? <>
              <span>
                {isRight(current, picked)
                  ? "Correct."
                  : `Nope. It’s “${question.answers[question.correctAnswer as number].replace(
                      " — ",
                      ", "
                    )}”.`}
              </span>
              <button
                type="button"
                className={`${kit.button} ${kit.small}`}
                onClick={() => setCurrent(current + 1)}
              >
                {current === QUIZ_QUESTIONS.length - 1 ? "How did I do" : "Next"}
              </button>
            </>
          : null}
      </div>
    </div>
  );
};
