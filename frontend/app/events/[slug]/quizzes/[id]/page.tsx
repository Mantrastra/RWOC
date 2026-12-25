// @ts-nocheck
"use client";

import { quizzesApi } from "@/lib/quizzes";
import { useQuizSocketV2 } from "@/lib/useQuizSocketV2";
import { motion } from "framer-motion";
import { AlertCircle, CheckCircle, Clock, Loader2, Send, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { use, useEffect, useRef, useState } from "react";
import { Button } from "../../../../../components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../../../../components/ui/card";

export default function QuizDetailPage({ params }) {
  const unwrappedParams = use(params);
  const { slug, id } = unwrappedParams;
  const [quiz, setQuiz] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [answers, setAnswers] = useState({});
  const [timeLeft, setTimeLeft] = useState(null);
  const [selectedOptionIndex, setSelectedOptionIndex] = useState(null);
  const [liveAnswerResult, setLiveAnswerResult] = useState(null);

  const answersRef = useRef(answers);
  const quizRef = useRef(quiz);
  const timeLeftRef = useRef(timeLeft);
  const expiresAtRef = useRef(null);
  const hasSubmittedRef = useRef(false);
  const redirectTimeoutRef = useRef(null);

  // Get team info for live quiz
  const team = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem("team") || "{}") : {};
  const teamId = team._id || team.id || "";

  // WebSocket v2 hook for live quizzes
  const {
    connected,
    connecting,
    quizState: liveState,
    currentQuestion: liveQuestion,
    leaderboard: liveLeaderboard,
    showLeaderboard,
    setShowLeaderboard,
    submitAnswer,
  } = useQuizSocketV2({
    quizId: quiz?.mode === "live" ? id : "",
    teamId: quiz?.mode === "live" ? teamId : "",
    onError: (err) => setError(err),
  });

  const getTimerStorageKey = () =>
    `quiz_timer_${slug}_${id}_${teamId || "anon"}`;

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    quizRef.current = quiz;
  }, [quiz]);

  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);

  useEffect(() => {
    return () => {
      if (redirectTimeoutRef.current) {
        clearTimeout(redirectTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("teamToken");
    if (!token) {
      window.location.href = `/events/${slug}/login`;
      return;
    }

    let cancelled = false;
    hasSubmittedRef.current = false;
    expiresAtRef.current = null;

    const fetchQuiz = async () => {
      try {
        const response = await quizzesApi.getById(slug, id);
        console.log("Quiz response:", response);
        const quizData = response.data?.data || response.data;
        console.log("Quiz data received:", quizData);
        console.log("Questions:", quizData?.questions);
        if (cancelled) return;
        setQuiz(quizData);

        if (quizData?.mode !== "live") {
          // Initialize answers for static quizzes
          const initialAnswers = {};
          quizData.questions?.forEach((q, idx) => {
            initialAnswers[idx] = "";
          });
          setAnswers(initialAnswers);

          // Set timer if available (persist deadline so expiry does not restart)
          if (quizData.timeLimit) {
            const totalSeconds = Math.max(0, Math.round(quizData.timeLimit * 60));
            const storageKey = getTimerStorageKey();
            let nextTimeLeft = totalSeconds;

            try {
              const savedRaw = localStorage.getItem(storageKey);
              const saved = savedRaw ? JSON.parse(savedRaw) : null;
              if (saved && typeof saved.expiresAt === "number") {
                expiresAtRef.current = saved.expiresAt;
                if (saved.submitted) {
                  hasSubmittedRef.current = true;
                  nextTimeLeft = 0;
                  if (saved.errorMessage) {
                    setError(saved.errorMessage);
                  } else {
                    setSuccess("Quiz submitted successfully!");
                  }
                } else {
                  nextTimeLeft = Math.max(
                    0,
                    Math.ceil((saved.expiresAt - Date.now()) / 1000),
                  );
                }
              } else {
                const expiresAt = Date.now() + totalSeconds * 1000;
                expiresAtRef.current = expiresAt;
                localStorage.setItem(
                  storageKey,
                  JSON.stringify({ expiresAt, submitted: false }),
                );
              }
            } catch {
              expiresAtRef.current = Date.now() + totalSeconds * 1000;
            }

            setTimeLeft(nextTimeLeft);
          }
        }
      } catch (err) {
        console.error("Failed to fetch quiz:", err);
        if (!cancelled) {
          setError("Failed to load quiz");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchQuiz();
    return () => {
      cancelled = true;
    };
  }, [slug, id]);

  const hasActiveTimer =
    quiz?.mode !== "live" && timeLeft !== null && timeLeft > 0;

  // Timer countdown (static quizzes)
  useEffect(() => {
    if (!hasActiveTimer) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === null || prev <= 1) {
          return 0;
        }
        if (expiresAtRef.current !== null) {
          const nextFromClock = Math.max(
            0,
            Math.ceil((expiresAtRef.current - Date.now()) / 1000),
          );
          return Math.min(prev - 1, nextFromClock);
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [hasActiveTimer]);

  // Auto-submit once when time runs out (static quizzes)
  useEffect(() => {
    if (quiz?.mode === "live") return;
    if (timeLeft === 0 && !hasSubmittedRef.current && !submitting && !success) {
      handleSubmit(true);
    }
  }, [quiz?.mode, timeLeft, submitting, success]);

  // Reset selected option when question changes
  useEffect(() => {
    if (liveQuestion) {
      setSelectedOptionIndex(null);
      setLiveAnswerResult(null);
    }
  }, [liveQuestion?.index]);

  const handleAnswerChange = (questionIndex, value) => {
    setAnswers((prev) => ({
      ...prev,
      [questionIndex]: value,
    }));
  };

  const handleSubmit = async (isAutoSubmit = false) => {
    const currentQuiz = quizRef.current;
    if (!currentQuiz || hasSubmittedRef.current || submitting || success) {
      return;
    }

    hasSubmittedRef.current = true;
    setSubmitting(true);
    setError(null);

    try {
      const currentAnswers = answersRef.current;
      console.log("Current answers:", currentAnswers);
      console.log("Quiz questions:", currentQuiz?.questions);

      // Format answers as array of indices for backend
      const formattedAnswers = (currentQuiz.questions || []).map((question, idx) => {
        const selectedOption = currentAnswers[idx];

        // Find the index of the selected option
        const optionText =
          typeof question.options?.[0] === "string"
            ? question.options
            : (question.options || []).map((opt) =>
              typeof opt === "string" ? opt : opt?.text,
            );

        const answerIndex = optionText.indexOf(selectedOption);
        console.log(
          `Q${idx}: selected="${selectedOption}", index=${answerIndex}`,
        );

        return answerIndex >= 0 ? answerIndex : -1;
      });

      console.log("Formatted answers:", formattedAnswers);

      await quizzesApi.submit(slug, id, formattedAnswers);
      setSuccess("Quiz submitted successfully!");
      if (timeLeftRef.current !== null) {
        setTimeLeft(0);
      }

      try {
        localStorage.setItem(
          getTimerStorageKey(),
          JSON.stringify({
            expiresAt: expiresAtRef.current ?? Date.now(),
            submitted: true,
          }),
        );
      } catch {}

      redirectTimeoutRef.current = setTimeout(() => {
        window.location.href = `/events/${slug}/quizzes`;
      }, 2000);
    } catch (err) {
      console.error("Submit error:", err);
      const errMessage = err.response?.data?.error || "Failed to submit quiz";
      setError(errMessage);

      if (isAutoSubmit || timeLeftRef.current === 0 || err.response?.status === 409) {
        try {
          localStorage.setItem(
            getTimerStorageKey(),
            JSON.stringify({
              expiresAt: expiresAtRef.current ?? Date.now(),
              submitted: err.response?.status === 409,
              errorMessage: err.response?.status === 409 ? errMessage : undefined,
            }),
          );
        } catch {}
      } else {
        hasSubmittedRef.current = false;
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleLiveSubmit = async () => {
    if (!liveQuestion) return;
    if (liveQuestion.hasAnswered) return;
    if (selectedOptionIndex === null || selectedOptionIndex === undefined) {
      setError("Please select an option");
      return;
    }

    try {
      const result = await submitAnswer(liveQuestion.index, selectedOptionIndex);
      setLiveAnswerResult(result);
    } catch (err) {
      setError(err.message || "Failed to submit answer");
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
      </div>
    );
  }

  if (error && !quiz) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4">
        <AlertCircle className="w-16 h-16 text-red-400 mb-4" />
        <h1 className="text-2xl font-bold text-white mb-2">Quiz Not Found</h1>
        <p className="text-neutral-400 mb-6">{error}</p>
        <Link href={`/events/${slug}/quizzes`}>
          <Button>Back to Quizzes</Button>
        </Link>
      </div>
    );
  }

  if (quiz?.mode === "live") {
    const liveStatus = liveState?.status || quiz?.status || "draft";
    return (
      <div className="relative min-h-screen py-8 px-4">
        <div className="fixed inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-gradient-to-b from-black via-neutral-950 to-black" />
        </div>

        <div className="relative z-10 container max-w-3xl mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-white">{quiz?.title}</h1>
              <p className="text-neutral-400 text-sm">
                Status: <span className="capitalize">{liveStatus}</span>
              </p>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 px-2 py-1 rounded bg-neutral-900 border border-neutral-800">
                {connected ? (
                  <Wifi className="w-4 h-4 text-green-400" />
                ) : (
                  <WifiOff className="w-4 h-4 text-red-400" />
                )}
                <span className={`text-xs ${connected ? 'text-green-400' : 'text-red-400'}`}>
                  {connected ? 'Connected' : connecting ? 'Connecting...' : 'Disconnected'}
                </span>
              </div>
              <Link href={`/events/${slug}/quizzes`}>
                <Button variant="outline">Back</Button>
              </Link>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded bg-red-500/10 text-red-400 text-sm">
              {error}
            </div>
          )}

          {!liveQuestion ? (
            <Card>
              <CardHeader>
                <CardTitle>Waiting for the host...</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-neutral-400 text-sm">
                  The quiz will start soon. Stay on this page.
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Question {liveQuestion.index + 1}</CardTitle>
                <p className="text-neutral-400 text-sm">
                  Time left: {liveQuestion.remainingTime ?? 0}s
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-white font-medium">
                  {liveQuestion.questionText}
                </p>
                {liveQuestion.questionImage && (
                  <img
                    src={liveQuestion.questionImage}
                    alt="Question"
                    className="max-h-64 rounded"
                  />
                )}

                <div className="grid gap-3">
                  {(liveQuestion.options || []).map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`text-left p-3 rounded border transition-colors ${selectedOptionIndex === idx
                        ? "border-cyan-400 bg-cyan-500/10"
                        : "border-neutral-700 hover:border-cyan-500/50"
                        }`}
                      onClick={() => {
                        if (liveQuestion.hasAnswered || liveQuestion.remainingTime === 0) return;
                        setSelectedOptionIndex(idx);
                      }}
                      disabled={liveQuestion.hasAnswered || liveQuestion.remainingTime === 0}
                    >
                      <span className="text-white">
                        {typeof opt === "string" ? opt : opt?.text}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3">
                  <Button
                    onClick={handleLiveSubmit}
                    disabled={
                      liveQuestion.hasAnswered ||
                      (liveQuestion.remainingTime === 0) ||
                      selectedOptionIndex === null
                    }
                  >
                    Submit Answer
                  </Button>
                  {liveQuestion.hasAnswered && (
                    <span className="text-green-400 text-sm">
                      Answer submitted
                    </span>
                  )}
                </div>

                {liveAnswerResult && (
                  <div className="text-sm text-neutral-300">
                    {liveAnswerResult.isCorrect ? "Correct!" : "Submitted"}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {(showLeaderboard || liveStatus === "completed") && (
            <Card>
              <CardHeader>
                <CardTitle>Leaderboard</CardTitle>
              </CardHeader>
              <CardContent>
                {liveLeaderboard.length === 0 ? (
                  <p className="text-neutral-400 text-sm">No scores yet</p>
                ) : (
                  <div className="space-y-2">
                    {liveLeaderboard.map((entry, index) => (
                      <div
                        key={entry?.teamId?._id || index}
                        className="flex items-center justify-between p-2 border border-neutral-800 rounded"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-neutral-400 text-sm">
                            #{index + 1}
                          </span>
                          <span className="text-white">
                            {entry?.teamId?.teamName || "Unknown"}
                          </span>
                        </div>
                        <span className="text-cyan-400 font-semibold">
                          {entry?.totalScore ?? 0} pts
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen py-8 px-4">
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute inset-0 bg-gradient-to-b from-black via-neutral-950 to-black" />
      </div>

      <div className="relative z-10 container max-w-3xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <Link
            href={`/events/${slug}/quizzes`}
            className="text-cyan-400 hover:text-cyan-300 text-sm mb-2 inline-block"
          >
            ← Back to Quizzes
          </Link>
          <h1 className="text-3xl font-bold text-white mb-2">{quiz?.title}</h1>
          {quiz?.description && (
            <p className="text-neutral-400">{quiz.description}</p>
          )}
        </motion.div>

        {/* Timer */}
        {timeLeft !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mb-6"
          >
            <Card
              className={
                timeLeft === 0
                  ? "border-red-500/30 bg-red-500/10"
                  : "border-cyan-500/20 bg-cyan-500/5"
              }
            >
              <CardContent className="p-4 flex items-center gap-3">
                <Clock
                  className={
                    timeLeft === 0
                      ? "w-5 h-5 text-red-400"
                      : "w-5 h-5 text-cyan-400"
                  }
                />
                <span className="text-white font-medium">
                  {timeLeft === 0
                    ? `Time Expired (${formatTime(0)})`
                    : `Time Remaining: ${formatTime(timeLeft)}`}
                </span>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Success Message */}
        {success && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 p-4 rounded-xl bg-green-500/10 border border-green-500/20 flex items-center gap-3"
          >
            <CheckCircle className="w-5 h-5 text-green-400" />
            <p className="text-green-400">{success}</p>
          </motion.div>
        )}

        {/* Questions */}
        <div className="space-y-6 mb-8">
          {quiz?.questions?.map((question, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
            >
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">
                    {idx + 1}.{" "}
                    {typeof question.questionText === "string"
                      ? question.questionText
                      : question.questionText?.text ||
                      question.text?.text ||
                      question.text ||
                      "Question"}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {question.options?.map((option, optIdx) => {
                      const optionText =
                        typeof option === "string"
                          ? option
                          : option?.text || JSON.stringify(option);
                      return (
                        <label
                          key={optIdx}
                          className={`flex items-center gap-3 p-3 rounded-lg border transition-all ${
                            submitting || Boolean(success) || timeLeft === 0
                              ? "cursor-not-allowed opacity-60"
                              : "cursor-pointer"
                          } ${answers[idx] === optionText
                            ? "border-cyan-500 bg-cyan-500/10"
                            : "border-neutral-700 hover:border-neutral-600"
                            }`}
                        >
                          <input
                            type="radio"
                            name={`question-${idx}`}
                            value={optionText}
                            checked={answers[idx] === optionText}
                            disabled={submitting || Boolean(success) || timeLeft === 0}
                            onChange={(e) =>
                              handleAnswerChange(idx, e.target.value)
                            }
                            className="text-cyan-500"
                          />
                          <span className="text-white">{optionText}</span>
                        </label>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* Submit Button */}
        <div className="sticky bottom-4">
          <Card className="border-cyan-500/20">
            <CardContent className="p-4">
              {error && <p className="text-red-400 text-sm mb-3">{error}</p>}
              <Button
                onClick={() => handleSubmit(false)}
                disabled={submitting || Boolean(success) || timeLeft === 0}
                className="w-full"
                size="lg"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4 mr-2" />
                    Submit Quiz
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
