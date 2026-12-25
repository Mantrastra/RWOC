// @ts-nocheck
"use client";

import { motion } from "framer-motion";
import {
  BarChart3,
  FileText,
  Github,
  Loader2,
  LogOut,
  PlayCircle,
  Users,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { Button } from "../../../../components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../../../components/ui/card";
import { eventsApi } from "../../../../lib/events";
import { quizzesApi } from "../../../../lib/quizzes";
import { teamsApi } from "../../../../lib/teams";
import { useAuth } from "../../../../context/AuthContext";

export default function DashboardPage({ params }) {
  const unwrappedParams = use(params);
  const { slug } = unwrappedParams;
  const router = useRouter();
  const { logout } = useAuth();

  const [event, setEvent] = useState(null);
  const [team, setTeam] = useState(null);
  const [dashboardData, setDashboardData] = useState(null);
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem("teamToken");
    const storedTeam = localStorage.getItem("team");

    if (!token) {
      router.push(`/events/${slug}/login`);
      return;
    }

    if (storedTeam) {
      try {
        setTeam(JSON.parse(storedTeam));
      } catch (e) { }
    }

    const fetchData = async () => {
      try {
        // Fetch event
        const eventRes = await eventsApi.getBySlug(slug);
        setEvent(eventRes.data?.data || eventRes.data);

        // Fetch dashboard data
        try {
          const dashRes = await teamsApi.getDashboard(slug);
          const dashData = dashRes.data?.data || dashRes.data;
          setDashboardData(dashData);
          localStorage.setItem("dashboardData", JSON.stringify(dashData));
        } catch (e) {
          console.log("Dashboard data not available");
        }

        // Fetch quizzes
        try {
          const quizRes = await quizzesApi.getAll(slug);
          const quizList = quizRes.data?.data ?? quizRes.data ?? [];
          setQuizzes(Array.isArray(quizList) ? quizList : []);
        } catch (e) {
          console.log("Quizzes not available");
        }
      } catch (err) {
        setError("Failed to load dashboard");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [slug, router]);

  const handleLogout = () => {
    logout();
    router.push(`/events/${slug}`);
  };

  const teamCurrentRound =
    dashboardData?.roundStatuses?.reduce((max, r) => {
      if (
        r.status === "qualified" ||
        r.status === "eligible" ||
        r.status === "completed"
      ) {
        return Math.max(max, r.roundNumber);
      }
      return max;
    }, 1) || 1;

  console.log(teamCurrentRound)

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
      </div>
    );
  }

  const quickActions = [
    {
      href: `/events/${slug}/quizzes`,
      icon: PlayCircle,
      title: "Quizzes",
      description: "Take quizzes",
      color: "cyan",
      count: quizzes.length,
    },
    ...(teamCurrentRound >= 3
      ? [
        {
          href: `/events/${slug}/issues`,
          icon: Github,
          title: "Issues",
          description: "Solve issues",
          color: "green",
        },
      ]
      : []),
    ...(event?.leaderboardPublished || teamCurrentRound >= 2
      ? [
        {
          href: `/events/${slug}/leaderboard`,
          icon: BarChart3,
          title: "Leaderboard",
          description: "View rankings",
          color: "purple",
        },
      ]
      : []),
  ];

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute inset-0 bg-gradient-to-b from-black via-neutral-950 to-black" />
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-cyan-500/5 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 container max-w-5xl mx-auto space-y-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col md:flex-row md:items-center md:justify-between gap-4"
        >
          <div>
            <Link
              href={`/events/${slug}`}
              className="inline-flex items-center gap-2 text-cyan-400 hover:text-cyan-300 text-sm mb-2"
            >
              ← Back to {event?.title || "Event"}
            </Link>
            <h1 className="text-3xl font-bold text-white">
              {team?.teamName || "Team Dashboard"}
            </h1>
            <p className="text-neutral-400">{event?.title}</p>
          </div>
          <Button variant="outline" onClick={handleLogout}>
            <LogOut className="w-4 h-4" />
            Logout
          </Button>
        </motion.div>

        {/* Team Info Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <Card className="border-cyan-500/20 bg-gradient-to-r from-cyan-500/5 to-blue-500/5">
            <CardContent className="p-6">
              <div className="flex flex-col md:flex-row md:items-center gap-6">
                <div className="p-4 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-blue-500/10 border border-cyan-500/20">
                  <Users className="w-8 h-8 text-cyan-400" />
                </div>
                <div className="flex-1">
                  <h2 className="text-xl font-bold text-white mb-1">
                    {team?.teamName || "Your Team"}
                  </h2>
                  <p className="text-neutral-400">
                    {team?.collegeName || "College"}
                  </p>
                  {team?.teamId && (
                    <p className="text-sm text-neutral-500 mt-1">
                      Team ID: {team.teamId}
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div className="text-center p-3 rounded-xl bg-white/5">
                    <p className="text-2xl font-bold text-white">
                      {dashboardData?.points?.totalPoints || 0}
                    </p>
                    <p className="text-xs text-neutral-500">Points</p>
                  </div>
                  <div className="text-center p-3 rounded-xl bg-white/5">
                    <p className="text-2xl font-bold text-white">
                      {dashboardData?.rank || "-"}
                    </p>
                    <p className="text-xs text-neutral-500">Rank</p>
                  </div>
                  <div className="text-center p-3 rounded-xl bg-white/5">
                    <p className="text-2xl font-bold text-white">
                      {teamCurrentRound}
                    </p>
                    <p className="text-xs text-neutral-500">Round</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Tournament Progression */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
        >
          <Card className="border-cyan-500/20 bg-neutral-900/50 backdrop-blur-sm">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2 text-white font-bold">
                <Zap className="w-5 h-5 text-cyan-400" />
                Tournament Progression
              </CardTitle>
            </CardHeader>
            <CardContent className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
                {/* Connecting lines for desktop */}
                <div className="hidden md:block absolute top-[22px] left-[50px] right-[50px] h-[2px] bg-neutral-800 -z-10" />

                {(event?.rounds && event.rounds.length > 0
                  ? event.rounds.map((r) => r.roundNumber)
                  : [1, 2, 3]
                ).map((roundNum) => {
                  const statusDoc = dashboardData?.roundStatuses?.find(
                    (s) => s.roundNumber === roundNum,
                  );
                  const isQualified = statusDoc?.status === "qualified";
                  const isEliminated = statusDoc?.status === "eliminated";
                  const isEligible =
                    statusDoc?.status === "eligible" ||
                    statusDoc?.status === "completed";
                  const isActive = teamCurrentRound === roundNum;

                  let statusColor = "text-neutral-500";
                  let bgColor = "bg-neutral-900";
                  let borderColor = "border-neutral-800";
                  let statusText = "Locked";
                  let icon = roundNum.toString();

                  if (isQualified) {
                    statusColor = "text-green-400";
                    bgColor = "bg-green-500/10";
                    borderColor = "border-green-500/30";
                    statusText = "Qualified";
                    icon = "✓";
                  } else if (isEliminated) {
                    statusColor = "text-red-400";
                    bgColor = "bg-red-500/10";
                    borderColor = "border-red-500/30";
                    statusText = "Eliminated";
                    icon = "✕";
                  } else if (isActive || isEligible) {
                    statusColor = isActive
                      ? "text-cyan-400"
                      : "text-cyan-400/70";
                    bgColor = isActive ? "bg-cyan-500/20" : "bg-cyan-500/5";
                    borderColor = isActive
                      ? "border-cyan-500/50"
                      : "border-cyan-500/20";
                    statusText = isActive
                      ? "Current"
                      : statusDoc?.status === "completed"
                        ? "Completed"
                        : "Eligible";
                  }

                  return (
                    <div
                      key={roundNum}
                      className="flex flex-col items-center text-center space-y-3 relative"
                    >
                      <motion.div
                        initial={false}
                        animate={isActive ? { scale: [1, 1.1, 1] } : {}}
                        transition={{ repeat: Infinity, duration: 2 }}
                        className={`w-12 h-12 rounded-full flex items-center justify-center border-2 ${borderColor} ${bgColor} ${statusColor} font-bold text-lg z-10 transition-all duration-300 shadow-[0_0_15px_rgba(0,0,0,0.5)]`}
                      >
                        {icon}
                      </motion.div>
                      <div>
                        <p
                          className={`font-bold transition-colors ${statusColor}`}
                        >
                          Round {roundNum}
                        </p>
                        <p className="text-[10px] text-neutral-500 mt-1 uppercase tracking-widest font-semibold">
                          {statusText}
                        </p>
                        {statusDoc?.score !== undefined && (
                          <div className="mt-2 inline-block px-2 py-0.5 rounded-full bg-white/5 border border-white/10">
                            <p className="text-[10px] font-medium text-neutral-400">
                              Score:{" "}
                              <span className="text-white">
                                {statusDoc.score}
                              </span>
                            </p>
                          </div>
                        )}
                        {statusDoc?.rank !== undefined &&
                          statusDoc?.rank > 0 && (
                            <p className="text-[10px] text-neutral-500 mt-0.5 font-medium">
                              Rank: {statusDoc.rank}
                            </p>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {quickActions.map((action, i) => (
            const actionColorStyles = {
              cyan: {
                card: "hover:border-cyan-500/30",
                box: "bg-cyan-500/10 border-cyan-500/20",
                icon: "text-cyan-400",
              },
              green: {
                card: "hover:border-green-500/30",
                box: "bg-green-500/10 border-green-500/20",
                icon: "text-green-400",
              },
              purple: {
                card: "hover:border-purple-500/30",
                box: "bg-purple-500/10 border-purple-500/20",
                icon: "text-purple-400",
              },
            }[action.color] || {
              card: "hover:border-cyan-500/30",
              box: "bg-cyan-500/10 border-cyan-500/20",
              icon: "text-cyan-400",
            };
            return (
            <motion.div
              key={action.href}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 + i * 0.05 }}
            >
              <Link href={action.href}>
                <Card
                  className={`group ${actionColorStyles.card} transition-all cursor-pointer h-full`}
                >
                  <CardContent className="p-4 flex flex-col items-center text-center">
                    <div
                      className={`p-3 rounded-xl ${actionColorStyles.box} border mb-3`}
                    >
                      <action.icon
                        className={`w-6 h-6 ${actionColorStyles.icon}`}
                      />
                    </div>
                    <p className="font-medium text-white group-hover:text-cyan-400 transition-colors">
                      {action.title}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {action.description}
                    </p>
                    {action.count !== undefined && (
                      <span className="text-xs text-neutral-600 mt-1">
                        {action.count} available
                      </span>
                    )}
                  </CardContent>
                </Card>
              </Link>
            </motion.div>
            );
          })}
        </div>

        {/* Live Quiz Banner */}
        {/* Only show if in Quiz rounds (1 or 2) and not fully completed */}
        {(event?.currentRound === 1 || event?.currentRound === 2) && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
          >
            <Card className="border-cyan-500/20 overflow-hidden">
              <CardContent className="p-6">
                <div className="flex flex-col md:flex-row md:items-center gap-4">
                  <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/20">
                    <Zap className="w-6 h-6 text-cyan-400" />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-bold text-white">
                      {dashboardData?.roundStatuses?.find(
                        (r) =>
                          r.roundNumber === event.currentRound &&
                          (r.status === "completed" ||
                            r.status === "qualified"),
                      )
                        ? "Quiz Completed"
                        : "Join Live Quiz"}
                    </h3>
                    <p className="text-neutral-400 text-sm">
                      {dashboardData?.roundStatuses?.find(
                        (r) =>
                          r.roundNumber === event.currentRound &&
                          (r.status === "completed" ||
                            r.status === "qualified"),
                      )
                        ? "You have already completed this round. Wait for the results."
                        : "Enter a session code to join a real-time quiz"}
                    </p>
                  </div>
                  {!dashboardData?.roundStatuses?.find(
                    (r) =>
                      r.roundNumber === event.currentRound &&
                      (r.status === "completed" || r.status === "qualified"),
                  ) && (
                      <Link href={`/events/${slug}/quizzes`}>
                        <Button variant="premium">
                          <PlayCircle className="w-4 h-4" />
                          Join Now
                        </Button>
                      </Link>
                    )}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Recent Activity / Tips */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
        >
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Getting Started</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3 p-3 rounded-lg bg-white/[0.02]">
                <div className="w-8 h-8 rounded-full bg-cyan-500/10 flex items-center justify-center text-cyan-400 text-sm font-bold">
                  1
                </div>
                <p className="text-neutral-300">
                  Take available quizzes to earn points
                </p>
              </div>
              <div className="flex items-center gap-3 p-3 rounded-lg bg-white/[0.02]">
                <div className="w-8 h-8 rounded-full bg-green-500/10 flex items-center justify-center text-green-400 text-sm font-bold">
                  2
                </div>
                <p className="text-neutral-300">
                  Request issues and submit PRs to earn more points
                </p>
              </div>
              <div className="flex items-center gap-3 p-3 rounded-lg bg-white/[0.02]">
                <div className="w-8 h-8 rounded-full bg-orange-500/10 flex items-center justify-center text-orange-400 text-sm font-bold">
                  3
                </div>
                <p className="text-neutral-300">
                  Submit documentation for final evaluation
                </p>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
