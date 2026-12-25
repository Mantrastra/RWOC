// @ts-nocheck
"use client";

import { quizzesApi } from "@/lib/quizzes";
import { useQuizSocketV2 } from "@/lib/useQuizSocketV2";
import { motion } from "framer-motion";
import { AlertCircle, Award, CheckCircle, Clock, Loader2, Send, Trophy, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState } from "react";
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
  const [completionState, setCompletionState] = useState(null);
  const [selectedOptionIndex, setSelectedOptionIndex] = useState(null);
  const [liveAnswerResult, setLiveAnswerResult] = useState(null);

  const answersRef = useRef(answers);
  const quizRef = useRef(quiz);
  const submitAttemptedRef = useRef(false);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    quizRef.current = quiz;
  }, [quiz]);

  // Get team info for live quiz
  const team = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem("team") || "{}") : {};
  const teamId = team._id || team.id || "";

  const handleSocketError = useCallback((err) => {
    setError(err);
  }, []);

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
    onError: handleSocketError,
  });

  useEffect(() => {
    const token = localStorage.getItem("teamToken");
    if (!token) {
      window.location.href = `/events/${slug}/login`;
      return;
    }

    submitAttemptedRef.current = false;
    setCompletionState(null);
    setSuccess(null);
    setError(null);

    const fetchQuiz = async () => {
      try {
        const response = await quizzesApi.getById(slug, id);
        const quizData = response.data?.data || response.data;
        setQuiz(quizData);
        quizRef.current = quizData;

        if (quizData?.mode !== "live") {
          setAnswers({});
          answersRef.current = {};

          // Compute initial countdown from timeLimit and/or endedAt
          const limitSeconds =
            quizData?.timeLimit && quizData.timeLimit > 0
              ? quizData.timeLimit * 60
              : null;
          const endSeconds = quizData?.endedAt
            ? Math.max(
                0,
                Math.floor(
                  (new Date(quizData.endedAt).getTime() - Date.now()) / 1000
                )
              )
            : null;

          if (limitSeconds !== null && endSeconds !== null) {
            setTimeLeft(Math.min(limitSeconds, endSeconds));
          } else if (limitSeconds !== null) {
            setTimeLeft(limitSeconds);
          } else if (endSeconds !== null) {
            setTimeLeft(endSeconds);
          } else {
            setTimeLeft(null);
          }
        }
      } catch (err) {
        console.error("Failed to fetch quiz:", err);
        setError(err.response?.data?.error || "Failed to load quiz");
      } finally {
        setLoading(false);
      }
    };

    fetchQuiz();
  }, [slug, id]);

  const isTimerActive =
    quiz?.mode !== "live" &&
    timeLeft !== null &&
    timeLeft > 0 &&
    !completionState;

  // Single countdown timer (static quizzes)
  useEffect(() => {
    if (!isTimerActive) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === null || prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isTimerActive]);

  // Reset selected option when question changes
  useEffect(() => {
    if (liveQuestion) {
      setSelectedOptionIndex(null);
      setLiveAnswerResult(null);
    }
  }, [liveQuestion?.index]);

  const handleAnswerChange = (questionIndex, optionIndex) => {
    setAnswers((prev) => ({
      ...prev,
      [questionIndex]: optionIndex,
    }));
  };

  const handleSubmit = useCallback(
    async ({ expired = false } = {}) => {
      if (submitAttemptedRef.current) return;
      const activeQuiz = quizRef.current;
      if (!activeQuiz?.questions) return;

      submitAttemptedRef.current = true;
      setSubmitting(true);
      setError(null);

      try {
        const currentAnswers = answersRef.current;
        const formattedAnswers = activeQuiz.questions.map((_, idx) => {
          const selected = currentAnswers[idx];
          return typeof selected === "number" && selected >= 0 ? selected : -1;
        });

        const response = await quizzesApi.submit(slug, id, formattedAnswers);
        const resultData = response.data?.data || response.data || {};

        setSuccess(
          expired
            ? "Time expired! Your quiz attempt has been submitted."
            : "Quiz submitted successfully!"
        );
        setCompletionState({
          expired,
          score: resultData.score,
          total: resultData.total ?? activeQuiz.questions.length,
          results: Array.isArray(resultData.results) ? resultData.results : null,
          alreadySubmitted: false,
        });
      } catch (err) {
        console.error("Submit error:", err);
        const status = err.response?.status;
        const message =
          err.response?.data?.error ||
          err.response?.data?.message ||
          "Failed to submit quiz";

        if (status === 409) {
          // Attempt was already recorded; finish cleanly into completion flow
          setSuccess("Your quiz attempt has already been submitted.");
          setCompletionState({
            expired,
            score: null,
            total: activeQuiz.questions.length,
            results: null,
            alreadySubmitted: true,
          });
          return;
        }

        if (expired) {
          // Finish the attempt once on expiry even if backend rejects late submission
          setCompletionState({
            expired: true,
            score: null,
            total: activeQuiz.questions.length,
            results: null,
            alreadySubmitted: false,
            submitError: message,
          });
          setError(message);
          return;
        }

        // Allow manual retry on transient errors
        submitAttemptedRef.current = false;
        setError(message);
      } finally {
        setSubmitting(false);
      }
    },
    [slug, id]
  );

  // Auto-submit exactly once when static quiz timer expires
  useEffect(() => {
    if (quiz?.mode === "live") return;
    if (timeLeft === 0 && !completionState && !submitAttemptedRef.current) {
      handleSubmit({ expired: true });
    }
  }, [quiz?.mode, timeLeft, completionState, handleSubmit]);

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

        {/* Completion Flow */}
        {completionState ? (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <Card className="border-cyan-500/20 bg-neutral-900/70">
              <CardHeader className="text-center space-y-3">
                <div className="mx-auto w-14 h-14 rounded-2xl bg-green-500/10 border border-green-500/20 flex items-center justify-center">
                  <CheckCircle className="w-8 h-8 text-green-400" />
                </div>
                <CardTitle className="text-2xl text-white">
                  {completionState.expired
                    ? "Time Expired — Quiz Completed"
                    : "Quiz Completed"}
                </CardTitle>
                <p className="text-neutral-400 text-sm">
                  {completionState.submitError
                    ? completionState.submitError
                    : success || "Your quiz attempt has been recorded."}
                </p>
              </CardHeader>
              <CardContent className="space-y-6">
                {completionState.score !== null && completionState.score !== undefined && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-white/5 border border-white/10 text-center">
                      <p className="text-xs uppercase tracking-wider text-neutral-400 mb-1">
                        Total Score
                      </p>
                      <p className="text-3xl font-bold text-cyan-400">
                        {completionState.score}
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-white/5 border border-white/10 text-center">
                      <p className="text-xs uppercase tracking-wider text-neutral-400 mb-1">
                        Questions
                      </p>
                      <p className="text-3xl font-bold text-white flex items-center justify-center gap-2">
                        <Award className="w-6 h-6 text-cyan-400" />
                        {completionState.results
                          ? `${completionState.results.filter((r) => r.isCorrect).length} / ${completionState.total}`
                          : completionState.total}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <Link href={`/events/${slug}/quizzes`} className="flex-1">
                    <Button variant="outline" className="w-full">
                      Back to Quizzes
                    </Button>
                  </Link>
                  <Link href={`/events/${slug}/leaderboard`} className="flex-1">
                    <Button className="w-full">
                      <Trophy className="w-4 h-4 mr-2" />
                      View Leaderboard
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ) : (
          <>
            {/* Timer */}
            {timeLeft !== null && timeLeft > 0 && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="mb-6"
              >
                <Card className="border-cyan-500/20 bg-cyan-500/5">
                  <CardContent className="p-4 flex items-center gap-3">
                    <Clock className="w-5 h-5 text-cyan-400" />
                    <span className="text-white font-medium">
                      Time Remaining: {formatTime(timeLeft)}
                    </span>
                  </CardContent>
                </Card>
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
                              className={`flex items-center gap-3 p-3 rounded-lg border transition-all cursor-pointer ${answers[idx] === optIdx
                                ? "border-cyan-500 bg-cyan-500/10"
                                : "border-neutral-700 hover:border-neutral-600"
                                }`}
                            >
                              <input
                                type="radio"
                                name={`question-${idx}`}
                                value={optIdx}
                                checked={answers[idx] === optIdx}
                                onChange={() => handleAnswerChange(idx, optIdx)}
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
                    onClick={() => handleSubmit({ expired: false })}
                    disabled={submitting || !!completionState}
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
          </>
        )}
      </div>
    </div>
  );
}
