import React, { useState, useEffect } from "react";
import {
  Layers,
  Users,
  CheckCircle,
  XCircle,
  PlayCircle,
  MoreVertical,
  ChevronRight,
  ChevronDown,
  ExternalLink,
  Search,
  Filter,
  RefreshCcw,
  ArrowRight,
} from "lucide-react";
import { roundsApi } from "../api/rounds";
import { quizzesApi } from "../api/quizzes";
import { useEvent } from "../context/EventContext";
import { useToast } from "../context/ToastContext";
import { Button } from "../components/ui/button";

const Rounds = () => {
  const { selectedEvent } = useEvent();
  const { success, error } = useToast();
  const [rounds, setRounds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedRound, setSelectedRound] = useState(null);
  const [teams, setTeams] = useState([]);
  const [teamsLoading, setTeamsLoading] = useState(false);
  const [quizzes, setQuizzes] = useState([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    if (selectedEvent) {
      fetchRounds();
      fetchQuizzes();
    }
  }, [selectedEvent]);

  useEffect(() => {
    if (selectedRound && selectedEvent) {
      fetchTeams();
    }
  }, [selectedRound, statusFilter, selectedEvent]);

  const fetchRounds = async () => {
    try {
      setLoading(true);
      const res = await roundsApi.getAll(selectedEvent.slug);
      console.log("fetchRounds response:", res.data);
      // Backend returns { rounds: [], currentRound: N }
      const data = res.data?.data;
      const roundsList = Array.isArray(data) ? data : data?.rounds || [];

      setRounds(roundsList);

      // Update selected round data if already selected, otherwise pick first
      if (selectedRound) {
        const updated = roundsList.find(
          (r) => r.roundNumber === selectedRound.roundNumber,
        );
        if (updated) {
          console.log("Updating selectedRound to:", updated);
          setSelectedRound(updated);
        }
      } else if (roundsList.length > 0) {
        setSelectedRound(roundsList[0]);
      }
    } catch (err) {
      console.error("fetchRounds error:", err);
      error("Failed to fetch rounds");
    } finally {
      setLoading(false);
    }
  };

  const fetchQuizzes = async () => {
    try {
      const res = await quizzesApi.getAll(selectedEvent.slug);
      setQuizzes(res.data?.data || []);
    } catch (err) {
      console.error("Failed to fetch quizzes", err);
    }
  };

  const fetchTeams = async () => {
    try {
      setTeamsLoading(true);
      const res = await roundsApi.getTeams(
        selectedEvent.slug,
        selectedRound.roundNumber,
        statusFilter === "all" ? "" : statusFilter,
      );
      console.log("fetchTeams response:", res.data);
      let teamsData = res.data?.data || [];
      teamsData = teamsData.filter((t) => t.team?.teamId && t.team.teamName);
      console.log("teamsData:", teamsData);
      setTeams(teamsData);
    } catch (err) {
      console.error("fetchTeams error:", err);
      error("Failed to fetch teams");
    } finally {
      setTeamsLoading(false);
    }
  };

  const handleCloseRound = async (roundNum) => {
    const limit = prompt("Enter number of top teams to qualify:", "50");
    if (!limit) return;

    try {
      await roundsApi.closeRound(selectedEvent.slug, roundNum, parseInt(limit));
      success(`Round ${roundNum} closed and teams qualified`);
      fetchRounds();
    } catch (err) {
      error(err.response?.data?.error || "Failed to close round");
    }
  };

  const handlePromote = async (teamId, currentStatus) => {
    if (currentStatus === "eliminated") {
      error("Cannot promote an eliminated team");
      return;
    }
    try {
      await roundsApi.promoteTeam(
        selectedEvent.slug,
        selectedRound.roundNumber,
        teamId,
      );
      success("Team promoted successfully");
      fetchTeams();
      fetchRounds();
    } catch (err) {
      error(err.response?.data?.error || "Failed to promote team");
    }
  };

  const handleEliminate = async (teamId) => {
    try {
      await roundsApi.eliminateTeam(
        selectedEvent.slug,
        selectedRound.roundNumber,
        teamId,
      );
      success("Team eliminated successfully");
      fetchTeams();
      fetchRounds();
    } catch (err) {
      error("Failed to eliminate team");
    }
  };

  const handleLinkQuiz = async (roundNum, quizId) => {
    try {
      await roundsApi.linkQuiz(selectedEvent.slug, roundNum, quizId);
      success("Quiz linked to round");
      fetchRounds();
    } catch (err) {
      error("Failed to link quiz");
    }
  };

  const filteredTeams = teams.filter((t) => {
    const name = t.team?.teamName?.toLowerCase() || "";
    const id = t.team?.teamId?.toLowerCase() || "";
    const search = searchTerm.toLowerCase();
    return name.includes(search) || id.includes(search);
  });

  if (!selectedEvent) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] text-muted-foreground">
        <Layers className="h-12 w-12 mb-4 opacity-20" />
        <p>Please select an event to manage rounds</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Round Management
          </h1>
          <p className="text-muted-foreground">
            Manage qualifications and progression for {selectedEvent.title}
          </p>
        </div>
        <Button
          onClick={fetchRounds}
          variant="outline"
          size="sm"
          className="gap-2"
        >
          <RefreshCcw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Rounds Sidebar/List */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <div className="p-4 border-b border-border bg-secondary/30">
              <h3 className="font-semibold flex items-center gap-2 text-sm">
                <Layers className="h-4 w-4" />
                Event Rounds
              </h3>
            </div>
            <div className="divide-y divide-border">
              {rounds.map((round) => (
                <button
                  key={round.roundNumber}
                  onClick={() => setSelectedRound(round)}
                  className={`w-full p-4 text-left transition-colors hover:bg-secondary/50 flex flex-col gap-1 ${selectedRound?.roundNumber === round.roundNumber
                    ? "bg-secondary"
                    : ""
                    }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm">
                      Round {round.roundNumber}: {round.name}
                    </span>
                    <ChevronRight
                      className={`h-4 w-4 transition-transform ${selectedRound?.roundNumber === round.roundNumber ? "translate-x-1" : ""}`}
                    />
                  </div>
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-[10px] bg-blue-500/10 text-blue-500 px-1.5 py-0.5 rounded font-medium flex items-center gap-1">
                      <Users className="h-2.5 w-2.5" />
                      {round.teamCounts?.qualified || 0} Q
                    </span>
                    <span className="text-[10px] bg-red-500/10 text-red-500 px-1.5 py-0.5 rounded font-medium flex items-center gap-1">
                      <XCircle className="h-2.5 w-2.5" />
                      {round.teamCounts?.eliminated || 0} E
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {selectedRound && (
            <div className="bg-card border border-border rounded-xl p-4 space-y-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Round Config
              </h4>

              <div className="space-y-3">
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">Type</span>
                  <span className="text-sm font-medium capitalize">
                    {selectedRound.type}
                  </span>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">
                    Qualify Top
                  </span>
                  <span className="text-sm font-medium">
                    {selectedRound.qualifyTop || "Not set"}
                  </span>
                </div>

                {selectedRound.type === "quiz" && (
                  <div className="flex flex-col gap-2 pt-2">
                    <span className="text-xs text-muted-foreground">
                      Linked Quiz
                    </span>
                    <select
                      className="w-full bg-secondary/50 border border-border rounded-lg p-2 text-sm"
                      value={selectedRound.quizId || ""}
                      onChange={(e) =>
                        handleLinkQuiz(
                          selectedRound.roundNumber,
                          e.target.value,
                        )
                      }
                    >
                      <option value="">None</option>
                      {quizzes.map((q) => (
                        <option key={q._id} value={q._id}>
                          {q.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <Button
                  onClick={() => handleCloseRound(selectedRound.roundNumber)}
                  className="w-full mt-4"
                  variant="default"
                  disabled={
                    selectedEvent.currentRound > selectedRound.roundNumber
                  }
                >
                  {selectedEvent.currentRound > selectedRound.roundNumber
                    ? "Round Closed"
                    : "Close Round & Qualify"}
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Teams List Area */}
        <div className="lg:col-span-3 space-y-4">
          <div className="bg-card border border-border rounded-xl overflow-hidden flex flex-col h-full min-h-[600px]">
            <div className="p-4 border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-4 bg-secondary/10">
              <div className="flex items-center gap-4">
                <h3 className="font-semibold text-sm">
                  Teams in {selectedRound?.name || "Round"}
                </h3>
                <div className="flex bg-secondary/50 rounded-lg p-0.5 border border-border">
                  {["all", "eligible", "qualified", "eliminated"].map(
                    (status) => (
                      <button
                        key={status}
                        onClick={() => setStatusFilter(status)}
                        className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-all ${statusFilter === status
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                          }`}
                      >
                        {status}
                      </button>
                    ),
                  )}
                </div>
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search teams..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 pr-4 py-2 bg-secondary/50 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent md:w-64"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              <table className="w-full text-left">
                <thead className="sticky top-0 bg-card border-b border-border z-10">
                  <tr className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold">
                    <th className="px-6 py-3">Team Details</th>
                    <th className="px-6 py-3">Round Status</th>
                    <th className="px-6 py-3">Score/Rank</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {teamsLoading ? (
                    <tr>
                      <td colSpan="4" className="px-6 py-20 text-center">
                        <RefreshCcw className="h-8 w-8 animate-spin mx-auto text-muted-foreground opacity-20" />
                        <p className="mt-2 text-sm text-muted-foreground">
                          Loading teams...
                        </p>
                      </td>
                    </tr>
                  ) : filteredTeams.length === 0 ? (
                    <tr>
                      <td
                        colSpan="4"
                        className="px-6 py-20 text-center text-muted-foreground"
                      >
                        No teams found for this selection
                      </td>
                    </tr>
                  ) : (
                    filteredTeams.map((team) => {
                      return (
                        <tr
                          key={team._id}
                          className="hover:bg-secondary/20 transition-colors"
                        >
                          <td className="px-6 py-4">
                            <div className="flex flex-col">
                              <span className="font-medium text-sm text-foreground">
                                {team.team?.teamName}
                              </span>
                              <span className="text-[10px] text-muted-foreground font-mono">
                                {team.team?.teamId}
                              </span>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider ${team.status === "qualified"
                                ? "bg-green-500/10 text-green-500"
                                : team.status === "eliminated"
                                  ? "bg-red-500/10 text-red-500"
                                  : team.status === "eligible"
                                    ? "bg-blue-500/10 text-blue-500"
                                    : "bg-secondary text-muted-foreground"}`}
                            >
                              {team.status === "qualified" && (
                                <CheckCircle className="h-3 w-3" />
                              )}
                              {team.status === "eliminated" && (
                                <XCircle className="h-3 w-3" />
                              )}
                              {team.status || "Eligible"}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex flex-col">
                              <span className="text-sm font-medium">
                                {team.score || 0} pts
                              </span>
                              <span className="text-[10px] text-muted-foreground">
                                Rank: #{team.rank || "-"}
                              </span>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {team.status !== "qualified" &&
                                (team.status === "eliminated" ? (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled
                                    aria-disabled="true"
                                    className="h-8 w-8 p-0 text-muted-foreground opacity-40 cursor-not-allowed"
                                    title="Cannot promote an eliminated team"
                                  >
                                    <CheckCircle className="h-4 w-4" />
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-8 w-8 p-0 text-green-500 hover:text-green-600 hover:bg-green-500/10"
                                    title="Manually Promote"
                                    onClick={() =>
                                      handlePromote(team.teamId, team.status)
                                    }
                                  >
                                    <CheckCircle className="h-4 w-4" />
                                  </Button>
                                ))}
                              {team.status !== "eliminated" && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 w-8 p-0 text-red-500 hover:text-red-600 hover:bg-red-500/10"
                                  title="Manually Eliminate"
                                  onClick={() => handleEliminate(team.teamId)}
                                >
                                  <XCircle className="h-4 w-4" />
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-8 w-8 p-0"
                                title="Details"
                              >
                                <ArrowRight className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Rounds;
