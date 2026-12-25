// @ts-nocheck
"use client";

import { motion } from "framer-motion";
import { Award, Clock, Loader2, PlayCircle, XCircle, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { Spotlight } from "../../../../components/ui/aceternity";
import { Button } from "../../../../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../../../../components/ui/card";
import { Input } from "../../../../components/ui/input";
import { eventsApi } from "../../../../lib/events";
import { quizzesApi } from "../../../../lib/quizzes";
import { teamsApi } from "../../../../lib/teams";

const modeConfig = {
  static: { label: "Static Quiz", color: "bg-blue-600" },
  live: { label: "Live Quiz", color: "bg-cyan-600" },
};

const statusConfig = {
  draft: { label: "Coming Soon", color: "bg-neutral-600" },
  active: { label: "Active", color: "bg-green-600" },
  live: { label: "Live Now", color: "bg-cyan-600" },
  paused: { label: "Paused", color: "bg-yellow-600" },
  completed: { label: "Completed", color: "bg-purple-600" },
};

export default function QuizzesPage({ params }) {
  const unwrappedParams = use(params);
  const { slug } = unwrappedParams;
  const router = useRouter();
  const [event, setEvent] = useState(null);
  const [category, setCategory] = useState("All");
  const [quizzes, setQuizzes] = useState([]);
  const [teamCurrentRound, setTeamCurrentRound] = useState(1);
  const [loading, setLoading] = useState(true);
  const [sessionCode, setSessionCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState("");

  useEffect(() => {
    const token = localStorage.getItem("teamToken");
    if (!token) {
      router.push(`/events/${slug}/login`);
      return;
    }

    let ignore = false;

    // Clear the previous data
    setLoading(true);
    setEvent(null);
    setTeamCurrentRound(1);
    setQuizzes([]);

    const fetchData = async () => {
      try {
        const eventRes = await eventsApi.getBySlug(slug);
        if (ignore) return;
        const eventData = eventRes.data?.data || eventRes.data;
        setEvent(eventData);

        // Fetch team status
        try {
          const dashRes = await teamsApi.getDashboard(slug);
          if (ignore) return;
          const dashData = dashRes.data?.data || dashRes.data;
          const currentRound =
            dashData?.roundStatuses?.reduce((max, r) => {
              if (
                r.status === "qualified" ||
                r.status === "eligible" ||
                r.status === "completed"
              ) {
                return Math.max(max, r.roundNumber);
              }
              return max;
            }, 1) || 1;
          setTeamCurrentRound(currentRound);
        } catch (e) {
          if (ignore) return;
          console.error("Failed to fetch dashboard", e);
        }

        const quizRes = await quizzesApi.getAll(slug, category);
        if (ignore) return;
        const quizList = quizRes.data?.data ?? quizRes.data ?? [];
        setQuizzes(Array.isArray(quizList) ? quizList : []);
      } catch (err) {
        if (ignore) return;
        console.error("Failed to fetch data:", err);
      } finally {
        if (!ignore) setLoading(false);
      }
    };

    fetchData();

    return () => {
      ignore = true;
    };
  }, [slug, router, category]);


  const visibleQuizzes = quizzes
    .filter((quiz) => quiz.status !== "draft")
    .map((quiz) => {
      const linkedRound = event?.rounds?.find((r) => r.quizId === quiz._id);
      return {
        ...quiz,
        roundNumber: linkedRound ? linkedRound.roundNumber : 0,
      };
    })
    .filter((quiz) => {
      if (quiz.roundNumber > 0 && teamCurrentRound < quiz.roundNumber)
        return false;
      return true;
    });

  const handleJoinByCode = async (e) => {
    e.preventDefault();
    if (!sessionCode.trim()) return;

    setJoining(true);
    setJoinError("");

    try {
      const response = await quizzesApi.joinByCode(slug, sessionCode.trim());
      const quiz = response.data?.data || response.data;
      if (quiz?._id) {
        window.location.href = `/events/${slug}/quizzes/${quiz._id}`;
      }
    } catch (err) {
      setJoinError(err.response?.data?.error || "Invalid session code");
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="relative min-h-screen">
      <section className="relative py-16 overflow-hidden">
        <div className="absolute inset-0">
          <div className="absolute inset-0 bg-black" />
          <Spotlight
            className="-top-40 left-0 md:left-60 md:-top-20"
            fill="rgba(6, 182, 212, 0.05)"
          />
        </div>

        <div className="relative z-10 container max-w-5xl mx-auto px-4">
          {/* Header */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8"
          >
            <Link
              href={`/events/${slug}/dashboard`}
              className="text-cyan-400 hover:text-cyan-300 text-sm mb-2 inline-block"
            >
              ← Back to Dashboard
            </Link>
            <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">
              Quizzes
            </h1>
            <p className="text-neutral-400">{event?.title}</p>
            <label>Category <select value={category} onChange={e => setCategory(e.target.value)}>
              {["All", "Sports", "Politics"].map(name => <option key={name}>{name}</option>)}
            </select></label>
          </motion.div>

          {/* Join by Code - Only show if in Round 2 (Live Quiz) and team is eligible */}
          {event?.currentRound === 2 && teamCurrentRound === 2 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="mb-8"
            >
              <Card className="border-cyan-500/20 bg-gradient-to-r from-cyan-500/5 to-blue-500/5">
                <CardContent className="p-6">
                  <div className="flex flex-col md:flex-row md:items-center gap-4">
                    <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20">
                      <Zap className="w-6 h-6 text-cyan-400" />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg font-bold text-white">
                        Join Live Quiz
                      </h3>
                      <p className="text-neutral-400 text-sm">
                        Enter a session code to join
                      </p>
                    </div>
                    <form onSubmit={handleJoinByCode} className="flex gap-2">
                      <Input
                        placeholder="Enter code"
                        value={sessionCode}
                        onChange={(e) =>
                          setSessionCode(e.target.value.toUpperCase())
                        }
                        className="w-32 uppercase"
                      />
                      <Button
                        type="submit"
                        variant="premium"
                        disabled={joining}
                      >
                        {joining ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          "Join"
                        )}
                      </Button>
                    </form>
                  </div>
                  {joinError && (
                    <p className="text-red-400 text-sm mt-2">{joinError}</p>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}

          {/* Quizzes Grid */}
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
            </div>
          ) : visibleQuizzes.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {visibleQuizzes.map((quiz, i) => {
                const mode = modeConfig[quiz.mode] || modeConfig.static;
                const status = statusConfig[quiz.status] || statusConfig.draft;

                const isFuture =
                  quiz.scheduledAt && new Date() < new Date(quiz.scheduledAt);
                const isClosed =
                  quiz.endedAt && new Date() > new Date(quiz.endedAt);
                const isDisabled =
                  (quiz.status !== "active" && quiz.status !== "live") ||
                  isFuture || isClosed;

                return (
                  <motion.div
                    key={quiz._id}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.05 }}
                  >
                    <Card
                      className={`group hover:border-cyan-500/30 transition-all h-full flex flex-col`}
                    >
                      <CardHeader className="pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <CardTitle className="text-lg group-hover:text-cyan-400 transition-colors">
                            {quiz.title}
                          </CardTitle>
                          <div className="flex flex-col gap-1 items-end">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold text-white ${mode.color}`}
                            >
                              {mode.label}
                            </span>
                            {quiz.roundNumber > 0 && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-800 text-neutral-400 border border-neutral-700">
                                Round {quiz.roundNumber}
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold text-white ${isFuture ? "bg-orange-600" : isClosed ? "bg-purple-600" : status.color
                                }`}
                            >
                              {isFuture ? "Scheduled" : isClosed ? "Closed" : status.label}
                            </span>
                          </div>
                        </div>
                        <CardDescription className="line-clamp-2">
                          {quiz.description || "Test your knowledge!"}
                        </CardDescription>
                      </CardHeader>

                      <CardContent className="flex-1 pt-0">
                        <div className="flex flex-col gap-2">
                          <div className="flex items-center gap-4 text-sm text-neutral-500">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              {quiz.timeLimit || 30} min
                            </span>
                            <span className="flex items-center gap-1">
                              <Award className="w-3.5 h-3.5" />
                              {quiz.questionCount || quiz.questions?.length || 0} questions
                            </span>
                          </div>
                          {isFuture && (
                            <div className="text-xs font-medium text-orange-400 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              Starts at {new Date(quiz.scheduledAt).toLocaleString()}
                            </div>
                          )}
                          {!isFuture && isClosed && (
                            <div className="text-xs font-medium text-purple-400 flex items-center gap-1">
                              <XCircle className="w-3 h-3" />
                              Ended at {new Date(quiz.endedAt).toLocaleString()}
                            </div>
                          )}
                          {!isFuture && !isClosed && quiz.endedAt && (
                            <div className="text-xs font-medium text-green-400 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              Ends at {new Date(quiz.endedAt).toLocaleString()}
                            </div>
                          )}
                        </div>
                      </CardContent>

                      <CardFooter>
                        {!isDisabled ? (
                          <Link
                            href={`/events/${slug}/quizzes/${quiz._id}`}
                            className="w-full"
                          >
                            <Button variant="default" className="w-full">
                              <PlayCircle className="w-4 h-4" />
                              {quiz.status === "active"
                                ? "Start Quiz"
                                : "View Details"}
                            </Button>
                          </Link>
                        ) : (
                          <Button
                            variant="outline"
                            className="w-full cursor-not-allowed opacity-50"
                            disabled
                          >
                            <PlayCircle className="w-4 h-4" />
                            {isFuture ? `Starts at ${new Date(quiz.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : isClosed ? "Archived/Closed" : "Wait for Activation"}
                          </Button>
                        )}
                      </CardFooter>
                    </Card>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center py-20"
            >
              <PlayCircle className="w-16 h-16 text-neutral-700 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-white mb-2">
                No Quizzes Yet
              </h3>
              <p className="text-neutral-500">
                Quizzes will appear here when available
              </p>
            </motion.div>
          )}
        </div>
      </section>
    </div>
  );
}
