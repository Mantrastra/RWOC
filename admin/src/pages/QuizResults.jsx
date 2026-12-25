import { ChevronRight, Trophy, Trash2, Zap, Edit2, Info, Users, CheckCircle2, Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { IconBox, OutlineButton } from "../components/ui/aceternity";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import Modal from "../components/common/Modal";
import { quizzesApi } from "../api/quizzes";
import { useEvent } from "../context/EventContext";
import { useToast } from "../context/ToastContext";

const QuizResults = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { eventSlug } = useEvent();
  const { error: showError, success } = useToast();
  const [results, setResults] = useState([]);
  const [statusFilter, setStatusFilter] = useState("all"); // all, attempted, not_attempted
  const [loading, setLoading] = useState(true);
  const [promoting, setPromoting] = useState(false);

  // Edit State
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [selectedResult, setSelectedResult] = useState(null);
  const [editForm, setEditForm] = useState({
    score: 0,
    correctAnswers: 0,
  });
  const [savingResult, setSavingResult] = useState(false);

  useEffect(() => {
    fetchResults();
  }, [id, eventSlug]);

  const fetchResults = async () => {
    if (!eventSlug) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await quizzesApi.getResults(eventSlug, id);
      const data = res.data?.data ?? res.data;
      setResults(Array.isArray(data) ? data : data?.results || []);
    } catch (error) {
      console.error(error);
      showError("Failed to fetch results");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (teamId) => {
    if (!confirm("Are you sure you want to delete this result?")) return;
    try {
      await quizzesApi.deleteResult(eventSlug, id, teamId);
      success("Result deleted successfully");
      await fetchResults(); // Refresh report so team stays listed as Not Attempted
    } catch (error) {
      console.error(error);
      showError("Failed to delete result");
    }
  };

  const handleEdit = (result) => {
    setSelectedResult(result);
    setEditForm({
      score: result.totalScore ?? result.score ?? 0,
      correctAnswers: result.correctAnswers || 0,
    });
    setEditModalOpen(true);
  };

  const handleEditSubmit = async () => {
    if (!selectedResult) return;
    setSavingResult(true);
    try {
      await quizzesApi.updateResultScore(
        eventSlug,
        id,
        selectedResult.teamId._id,
        parseInt(editForm.score),
        parseInt(editForm.correctAnswers),
      );
      success("Score updated successfully");
      setEditModalOpen(false);
      fetchResults(); // Refresh list to update ranks
    } catch (err) {
      console.error(err);
      showError("Failed to update score");
    } finally {
      setSavingResult(false);
    }
  };

  const handlePromote = async () => {
    const limit = prompt("How many top teams to promote to Round 2?", "25");
    if (!limit) return;

    setPromoting(true);
    try {
      const res = await quizzesApi.promoteTeams(eventSlug, id, parseInt(limit));
      success(
        `Successfully promoted ${res.data?.data?.qualified || limit} teams to Round 2!`,
      );
    } catch (error) {
      console.error(error);
      showError(
        "Failed to promote teams: " +
          (error.response?.data?.error || error.message),
      );
    } finally {
      setPromoting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="relative w-14 h-14">
          <div className="absolute inset-0 rounded-full border-2 border-muted" />
          <div className="absolute inset-0 rounded-full border-2 border-[rgb(var(--accent-rgb))] border-t-transparent animate-spin" />
        </div>
        <p className="text-muted-foreground mt-4">Loading results...</p>
      </div>
    );
  }

  const attemptedCount = results.filter((r) => r.hasAttempted !== false).length;
  const notAttemptedCount = results.length - attemptedCount;
  const filteredResults = results.filter((r) => {
    const hasAttempted = r.hasAttempted !== false;
    if (statusFilter === "attempted") return hasAttempted;
    if (statusFilter === "not_attempted") return !hasAttempted;
    return true;
  });

  return (
    <div className="space-y-8 page-enter">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-4">
          <IconBox>
            <Trophy className="h-6 w-6" />
          </IconBox>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Quiz Results</h1>
            <p className="text-muted-foreground mt-0.5">
              View participant scores, participation status, and rankings
            </p>
          </div>
        </div>
        <OutlineButton onClick={() => navigate("/quizzes")}>
          <ChevronRight className="h-4 w-4 rotate-180" />
          Back to Quizzes
        </OutlineButton>
      </div>

      {/* Participation Summary & Filter */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-secondary/50 border border-border text-sm">
            <Users className="h-4 w-4 text-muted-foreground" />
            <span className="text-muted-foreground">Total Teams:</span>
            <span className="font-semibold text-foreground">{results.length}</span>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-green-500/10 border border-green-500/20 text-sm">
            <CheckCircle2 className="h-4 w-4 text-green-500" />
            <span className="text-green-500">Attempted:</span>
            <span className="font-semibold text-green-500">{attemptedCount}</span>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-sm">
            <Clock className="h-4 w-4 text-amber-500" />
            <span className="text-amber-500">Not Attempted:</span>
            <span className="font-semibold text-amber-500">{notAttemptedCount}</span>
          </div>
        </div>

        <div className="flex bg-secondary/50 rounded-lg p-0.5 border border-border">
          {[
            { value: "all", label: "All Teams" },
            { value: "attempted", label: "Attempted" },
            { value: "not_attempted", label: "Not Attempted" },
          ].map((tab) => (
            <button
              key={tab.value}
              onClick={() => setStatusFilter(tab.value)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                statusFilter === tab.value
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col md:flex-row justify-end items-end gap-2 mb-4">
        <div className="text-sm text-muted-foreground max-w-md text-right flex items-start gap-2 bg-secondary/50 p-3 rounded-lg border border-border">
          <Info className="h-4 w-4 mt-0.5 flex-shrink-0 text-blue-500" />
          <p>
            Promoting teams will select the top N participants based on their
            current rank and score, marking them as qualified for Round 2. Be
            sure to finalize scores before running this action.
          </p>
        </div>
        <Button
          onClick={handlePromote}
          disabled={promoting || attemptedCount === 0}
          className="bg-purple-600 hover:bg-purple-700 text-white h-auto py-3"
        >
          <Zap className="h-4 w-4 mr-2" />
          {promoting ? "Promoting..." : "Promote Top Teams to Round 2"}
        </Button>
      </div>

      <div className="table-premium overflow-hidden">
        <table className="w-full">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Team Name</th>
              <th>College</th>
              <th>Status</th>
              <th>Score</th>
              <th>Correct Ans</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredResults.map((result, index) => {
              const hasAttempted = result.hasAttempted !== false;
              const rank = hasAttempted ? (result.rank ?? index + 1) : null;
              return (
                <tr key={result._id || result.teamId?._id || index}>
                  <td className="font-medium">
                    {hasAttempted ? (
                      <span
                        className={`rank-badge ${
                          rank === 1
                            ? "rank-1"
                            : rank === 2
                              ? "rank-2"
                              : rank === 3
                                ? "rank-3"
                                : "rank-other"
                        }`}
                      >
                        {rank}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </td>
                  <td className="font-medium text-foreground">
                    {result.teamId?.teamName || "Unknown Team"}
                  </td>
                  <td className="text-muted-foreground">
                    {result.teamId?.collegeName || "-"}
                  </td>
                  <td>
                    {hasAttempted ? (
                      <span className="px-2.5 py-1 rounded-full bg-green-500/10 text-green-500 font-medium text-xs">
                        Attempted
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-500 font-medium text-xs">
                        Not Attempted
                      </span>
                    )}
                  </td>
                  <td>
                    {hasAttempted ? (
                      <span className="px-3 py-1 rounded-full bg-green-500/10 text-green-500 font-semibold text-sm">
                        {result.totalScore ?? result.score ?? 0}
                      </span>
                    ) : (
                      <span className="text-muted-foreground text-sm">-</span>
                    )}
                  </td>
                  <td className="text-muted-foreground">
                    {hasAttempted
                      ? `${result.correctAnswers ?? 0} / ${result.total ?? "-"}`
                      : `- / ${result.total ?? "-"}`}
                  </td>
                  <td className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => handleEdit(result)}
                        className="p-2 hover:bg-secondary rounded-lg text-muted-foreground hover:text-foreground transition-colors"
                        title="Edit Score"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      {hasAttempted && (
                        <button
                          onClick={() => handleDelete(result.teamId?._id)}
                          className="p-2 hover:bg-red-500/10 rounded-lg text-muted-foreground hover:text-red-500 transition-colors"
                          title="Delete Result"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filteredResults.length === 0 && (
              <tr>
                <td colSpan={7} className="text-center py-16">
                  <div className="empty-state">
                    <div className="empty-state-icon">
                      <Trophy className="h-8 w-8" />
                    </div>
                    <p className="text-muted-foreground">
                      {results.length === 0
                        ? "No teams found for this event"
                        : "No teams match the selected filter"}
                    </p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Edit Score Modal */}
      <Modal
        isOpen={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="Edit Team Score"
      >
        <div className="space-y-4 py-2">
          <p className="text-sm text-muted-foreground">
            Manually adjusting the score for{" "}
            <span className="font-semibold text-foreground">
              {selectedResult?.teamId?.teamName}
            </span>
            . Rank will be recalculated automatically.
          </p>

          <div className="space-y-2">
            <label className="text-sm font-medium">Total Score</label>
            <Input
              type="number"
              value={editForm.score}
              onChange={(e) =>
                setEditForm({ ...editForm, score: e.target.value })
              }
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Correct Answers Count</label>
            <Input
              type="number"
              value={editForm.correctAnswers}
              onChange={(e) =>
                setEditForm({ ...editForm, correctAnswers: e.target.value })
              }
            />
          </div>

          <div className="flex justify-end pt-4 gap-3">
            <Button variant="outline" onClick={() => setEditModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleEditSubmit} disabled={savingResult}>
              {savingResult ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default QuizResults;
