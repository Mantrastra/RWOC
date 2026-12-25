import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createSubmissionGuard,
  isDuplicateSubmissionError,
} from "./quizSubmissionGuard.js";

/**
 * Simulates the static/live quiz submission lifecycle with both the frontend
 * guard and the backend single-attempt constraint (unique quizId+teamId).
 */
function createMockQuizHarness() {
  const attempts = new Map(); // key: `${quizId}:${teamId}` -> result
  const results = [];

  const backendSubmit = async ({ quizId, teamId, answers, correctAnswers, shouldFail }) => {
    await new Promise((resolve) => setTimeout(resolve, 10));
    if (shouldFail) {
      const err = new Error("Internal server error");
      err.response = { status: 500, data: { error: "Failed to save quiz submission" } };
      throw err;
    }

    const key = `${quizId}:${teamId}`;
    if (attempts.has(key)) {
      const err = new Error("Conflict");
      err.response = {
        status: 409,
        data: { error: "You have already attempted this quiz." },
      };
      throw err;
    }

    const score = answers.reduce(
      (total, ans, idx) => total + (ans === correctAnswers[idx] ? 10 : 0),
      0,
    );
    const result = { quizId, teamId, answers, score, total: correctAnswers.length };
    attempts.set(key, result);
    results.push(result);
    return { status: 200, data: result };
  };

  return {
    backendSubmit,
    getAttemptCount: () => results.length,
    getAttemptsFor: (quizId, teamId) =>
      results.filter((r) => r.quizId === quizId && r.teamId === teamId),
    getResults: () => results,
  };
}

describe("Issue #26 duplicate quiz submission scenarios", () => {
  it("1. normal quiz submission creates exactly one attempt", async () => {
    const harness = createMockQuizHarness();
    const guard = createSubmissionGuard();

    assert.equal(guard.tryStart(), true);
    const res = await harness.backendSubmit({
      quizId: "quiz-1",
      teamId: "team-1",
      answers: [0, 1],
      correctAnswers: [0, 1],
    });
    guard.markCompleted();

    assert.equal(res.status, 200);
    assert.equal(harness.getAttemptCount(), 1);
    assert.equal(guard.isCompleted(), true);
  });

  it("2. double-clicking Submit does not create two attempts", async () => {
    const harness = createMockQuizHarness();
    const guard = createSubmissionGuard();
    let backendCalls = 0;

    const handleSubmit = async () => {
      if (!guard.tryStart()) return "blocked";
      backendCalls += 1;
      const res = await harness.backendSubmit({
        quizId: "quiz-1",
        teamId: "team-1",
        answers: [0, 1],
        correctAnswers: [0, 1],
      });
      guard.markCompleted();
      return res;
    };

    const outcomes = await Promise.all([handleSubmit(), handleSubmit()]);
    assert.equal(backendCalls, 1);
    assert.equal(outcomes[1], "blocked");
    assert.equal(harness.getAttemptCount(), 1);
  });

  it("3. repeated identical requests do not create additional attempts", async () => {
    const harness = createMockQuizHarness();
    const guard = createSubmissionGuard();

    // First request succeeds
    await harness.backendSubmit({
      quizId: "quiz-1",
      teamId: "team-1",
      answers: [0, 1],
      correctAnswers: [0, 1],
    });

    // Repeated identical request hits backend 409 and locks guard
    assert.equal(guard.tryStart(), true);
    await assert.rejects(
      () =>
        harness.backendSubmit({
          quizId: "quiz-1",
          teamId: "team-1",
          answers: [0, 1],
          correctAnswers: [0, 1],
        }),
      (err) => {
        assert.equal(isDuplicateSubmissionError(err), true);
        guard.markCompleted();
        return true;
      },
    );

    assert.equal(harness.getAttemptCount(), 1);
    assert.equal(guard.isLocked(), true);
    assert.equal(guard.tryStart(), false);
  });

  it("4. concurrent duplicate requests do not create additional attempts", async () => {
    const harness = createMockQuizHarness();

    const responses = await Promise.allSettled([
      harness.backendSubmit({
        quizId: "quiz-1",
        teamId: "team-1",
        answers: [0, 1],
        correctAnswers: [0, 1],
      }),
      harness.backendSubmit({
        quizId: "quiz-1",
        teamId: "team-1",
        answers: [0, 1],
        correctAnswers: [0, 1],
      }),
      harness.backendSubmit({
        quizId: "quiz-1",
        teamId: "team-1",
        answers: [0, 1],
        correctAnswers: [0, 1],
      }),
    ]);

    const fulfilled = responses.filter((r) => r.status === "fulfilled");
    const rejected = responses.filter((r) => r.status === "rejected");

    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 2);
    for (const r of rejected) {
      assert.equal(isDuplicateSubmissionError(r.reason), true);
    }
    assert.equal(harness.getAttemptCount(), 1);
  });

  it("5. legitimate new quiz submissions create new attempts (different quiz or team)", async () => {
    const harness = createMockQuizHarness();

    // Team 1 attempts Quiz 1
    await harness.backendSubmit({
      quizId: "quiz-1",
      teamId: "team-1",
      answers: [0, 1],
      correctAnswers: [0, 1],
    });
    // Same team attempts a different quiz (Quiz 2)
    await harness.backendSubmit({
      quizId: "quiz-2",
      teamId: "team-1",
      answers: [1, 0],
      correctAnswers: [1, 1],
    });
    // Different team attempts Quiz 1
    await harness.backendSubmit({
      quizId: "quiz-1",
      teamId: "team-2",
      answers: [0, 0],
      correctAnswers: [0, 1],
    });

    assert.equal(harness.getAttemptCount(), 3);
    assert.equal(harness.getAttemptsFor("quiz-1", "team-1").length, 1);
    assert.equal(harness.getAttemptsFor("quiz-2", "team-1").length, 1);
    assert.equal(harness.getAttemptsFor("quiz-1", "team-2").length, 1);
  });

  it("6. failed submissions do not increment attempt counts and allow retry", async () => {
    const harness = createMockQuizHarness();
    const guard = createSubmissionGuard();

    assert.equal(guard.tryStart(), true);
    await assert.rejects(
      () =>
        harness.backendSubmit({
          quizId: "quiz-1",
          teamId: "team-1",
          answers: [0, 1],
          correctAnswers: [0, 1],
          shouldFail: true,
        }),
      (err) => {
        assert.equal(isDuplicateSubmissionError(err), false);
        guard.release();
        return true;
      },
    );

    assert.equal(harness.getAttemptCount(), 0);
    assert.equal(guard.isLocked(), false);

    // Retry after transient failure succeeds once
    assert.equal(guard.tryStart(), true);
    await harness.backendSubmit({
      quizId: "quiz-1",
      teamId: "team-1",
      answers: [0, 1],
      correctAnswers: [0, 1],
      shouldFail: false,
    });
    guard.markCompleted();
    assert.equal(harness.getAttemptCount(), 1);
  });

  it("7. existing quiz scoring and result generation continue working", async () => {
    const harness = createMockQuizHarness();
    const res = await harness.backendSubmit({
      quizId: "quiz-1",
      teamId: "team-1",
      answers: [0, 2, 1],
      correctAnswers: [0, 1, 1],
    });

    assert.equal(res.data.score, 20);
    assert.equal(res.data.total, 3);
    assert.deepEqual(res.data.answers, [0, 2, 1]);
  });

  it("8. reset allows a new quiz or live question while keeping completed guards locked", () => {
    const guard = createSubmissionGuard();
    assert.equal(guard.tryStart(), true);
    guard.markCompleted();
    assert.equal(guard.tryStart(), false);

    // Moving to a new quiz or next live question resets cleanly
    guard.reset();
    assert.equal(guard.isLocked(), false);
    assert.equal(guard.tryStart(), true);
    assert.equal(guard.tryStart(), false);
  });
});

describe("isDuplicateSubmissionError", () => {
  it("detects HTTP 409 Conflict responses", () => {
    assert.equal(
      isDuplicateSubmissionError({ response: { status: 409 } }),
      true,
    );
  });

  it("detects already-attempted and already-submitted messages", () => {
    assert.equal(
      isDuplicateSubmissionError({
        response: { data: { error: "You have already attempted this quiz." } },
      }),
      true,
    );
    assert.equal(
      isDuplicateSubmissionError(new Error("Answer already submitted")),
      true,
    );
  });

  it("returns false for transient errors and nullish values", () => {
    assert.equal(
      isDuplicateSubmissionError({
        response: { status: 500, data: { error: "Internal server error" } },
      }),
      false,
    );
    assert.equal(isDuplicateSubmissionError(new Error("Network Error")), false);
    assert.equal(isDuplicateSubmissionError(null), false);
  });
});
