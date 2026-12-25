import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Calendar,
  ChevronLeft,
  Users,
  Trophy,
  Target,
  FileCheck,
  Zap,
  Clock,
  Settings,
  Plus,
  Edit2,
  Trash2,
  BarChart2,
  List,
} from "lucide-react";
import { eventsApi } from "../api/events";
import { IconBox, OutlineButton } from "../components/ui/aceternity";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import StatusBadge from "../components/common/StatusBadge";
import Modal from "../components/common/Modal";
import { useToast } from "../context/ToastContext";
import { useEvent } from "../context/EventContext";
import { useAuth } from "../context/AuthContext";

const EventDetails = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { selectEvent } = useEvent();
  const { isSuperAdmin } = useAuth();
  const { success, error: showError } = useToast();

  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rounds, setRounds] = useState([]);

  // Modal States
  const [isRoundModalOpen, setRoundModalOpen] = useState(false);
  const [editingRound, setEditingRound] = useState(null);
  const [roundForm, setRoundForm] = useState({
    name: "",
    type: "quiz",
    startDate: "",
    endDate: "",
    qualifyTop: 0,
    roundNumber: 1,
  });

  useEffect(() => {
    fetchEventDetails();
  }, [slug]);

  const toLocalISOString = (date) => {
    if (!date) return "";
    const d = new Date(date);
    const offset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - offset).toISOString().slice(0, 16);
  };

  const fetchEventDetails = async () => {
    setLoading(true);
    try {
      const res = await eventsApi.getBySlug(slug);
      let eventData = res.data?.data || res.data;
      setEvent(eventData);
      setRounds(eventData.rounds || []);

      // Also update context if this is the active event
      selectEvent(eventData);
    } catch (err) {
      console.error(err);
      showError("Failed to fetch event details");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenRoundModal = (round = null) => {
    if (round) {
      setEditingRound(round);
      setRoundForm({
        name: round.name,
        type: round.type,
        startDate: toLocalISOString(round.startDate),
        endDate: toLocalISOString(round.endDate),
        qualifyTop: round.qualifyTop || 0,
        roundNumber: round.roundNumber,
      });
    } else {
      setEditingRound(null);
      const nextRoundNum =
        rounds.length > 0
          ? Math.max(...rounds.map((r) => r.roundNumber)) + 1
          : 1;
      setRoundForm({
        name: `Round ${nextRoundNum}`,
        type: "quiz",
        startDate: "",
        endDate: "",
        qualifyTop: 0,
        roundNumber: nextRoundNum,
      });
    }
    setRoundModalOpen(true);
  };

  const handleSaveRound = async () => {
    try {
      let updatedRounds = [...rounds];
      const newRound = {
        ...roundForm,
        startDate: roundForm.startDate
          ? new Date(roundForm.startDate).toISOString()
          : null,
        endDate: roundForm.endDate
          ? new Date(roundForm.endDate).toISOString()
          : null,
      };

      if (editingRound) {
        updatedRounds = updatedRounds.map((r) =>
          r.roundNumber === editingRound.roundNumber ? newRound : r,
        );
      } else {
        updatedRounds.push(newRound);
      }

      // Sort by round number
      updatedRounds.sort((a, b) => a.roundNumber - b.roundNumber);

      await eventsApi.update(event._id, { rounds: updatedRounds });
      setRounds(updatedRounds);
      success(`Round ${editingRound ? "updated" : "added"} successfully`);
      setRoundModalOpen(false);
      fetchEventDetails(); // Refresh to ensure sync
    } catch (err) {
      console.error(err);
      showError("Failed to save round configuration");
    }
  };

  const handleDeleteRound = async (roundNumber) => {
    if (!confirm("Are you sure you want to delete this round configuration?"))
      return;
    try {
      const updatedRounds = rounds.filter((r) => r.roundNumber !== roundNumber);
      await eventsApi.update(event._id, { rounds: updatedRounds });
      setRounds(updatedRounds);
      success("Round deleted successfully");
    } catch (err) {
      console.error(err);
      showError("Failed to delete round");
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <div className="relative w-14 h-14">
          <div className="absolute inset-0 rounded-full border-2 border-muted" />
          <div className="absolute inset-0 rounded-full border-2 border-[rgb(var(--accent-rgb))] border-t-transparent animate-spin" />
        </div>
        <p className="text-muted-foreground mt-4">Loading event details...</p>
      </div>
    );
  }

  if (!event) return <div className="text-center py-20">Event not found</div>;

  return (
    <div className="space-y-8 page-enter">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <OutlineButton onClick={() => navigate("/events")} className="mb-4">
            <ChevronLeft className="h-4 w-4 mr-2" />
            Back to Events
          </OutlineButton>
          <div className="flex items-center gap-4">
            <IconBox size="lg">
              <Calendar className="h-8 w-8" />
            </IconBox>
            <div>
              <h1 className="text-3xl font-bold text-foreground">
                {event.title}
              </h1>
              <div className="flex items-center gap-3 mt-1">
                <StatusBadge status={event.status} />
                <span className="text-muted-foreground ml-2 text-sm font-mono">
                  /{event.slug}
                </span>
              </div>
            </div>
          </div>
        </div>
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => navigate(`/analytics`)}>
            {" "}
            {/* Ideally pass event slug */}
            <BarChart2 className="h-4 w-4 mr-2" />
            Analytics
          </Button>
          <Button onClick={() => navigate(`/quizzes`)}>
            <List className="h-4 w-4 mr-2" />
            Manage Quizzes
          </Button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          {
            label: "Registered Teams",
            value: event.team_count || 0,
            icon: Users,
            color: "text-blue-500",
            bg: "bg-blue-500/10",
          },
          {
            label: "Active Quizzes",
            value: event.quiz_count || 0,
            icon: Trophy,
            color: "text-purple-500",
            bg: "bg-purple-500/10",
          },
          {
            label: "Issues/Tasks",
            value: event.issue_count || 0,
            icon: Target,
            color: "text-orange-500",
            bg: "bg-orange-500/10",
          },
          {
            label: "Submissions",
            value: event.submission_count || 0,
            icon: FileCheck,
            color: "text-green-500",
            bg: "bg-green-500/10",
          },
        ].map((stat, i) => (
          <div key={i} className="p-4 rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between mb-2">
              <div className={`p-2 rounded-lg ${stat.bg} ${stat.color}`}>
                <stat.icon className="h-4 w-4" />
              </div>
              <span className="text-2xl font-bold">{stat.value}</span>
            </div>
            <p className="text-sm text-muted-foreground">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Rounds Configuration */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">Competition Rounds</h2>
          <Button size="sm" onClick={() => handleOpenRoundModal()}>
            <Plus className="h-4 w-4 mr-2" />
            Add Round
          </Button>
        </div>

        {rounds.length === 0 ? (
          <div className="border border-dashed border-border rounded-xl p-8 text-center bg-secondary/20">
            <div className="mx-auto w-12 h-12 rounded-full bg-secondary flex items-center justify-center mb-3">
              <Zap className="h-6 w-6 text-muted-foreground" />
            </div>
            <p className="text-muted-foreground">No rounds configured yet.</p>
            <p className="text-xs text-muted-foreground mt-1">
              Define the flow of your event (Quiz, Coding Phase, etc.)
            </p>
          </div>
        ) : (
          <div className="grid gap-4">
            {rounds.map((round) => (
              <div
                key={round.roundNumber}
                className="group relative flex items-center gap-4 p-4 rounded-xl border border-border bg-card hover:shadow-md transition-all"
              >
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-secondary flex items-center justify-center font-bold text-muted-foreground">
                  {round.roundNumber}
                </div>

                <div className="flex-1 grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
                  <div>
                    <h3 className="font-semibold text-foreground">
                      {round.name}
                    </h3>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-bold">
                      {round.type}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Clock className="h-4 w-4" />
                    <div className="flex flex-col">
                      {round.startDate ? (
                        <span>
                          Start:{" "}
                          {new Date(round.startDate).toLocaleDateString()}
                        </span>
                      ) : (
                        <span>No start date</span>
                      )}
                      {round.endDate && (
                        <span className="text-xs">
                          End: {new Date(round.endDate).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-sm">
                    {round.qualifyTop > 0 ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                        Top {round.qualifyTop} Qualify
                      </span>
                    ) : (
                      <span className="text-muted-foreground text-xs">
                        No qualification limit
                      </span>
                    )}
                  </div>

                  {/* Quick Actions based on type */}
                  <div className="flex gap-2 justify-end md:justify-start">
                    {round.type === "quiz" && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8"
                        onClick={() => navigate("/quizzes")}
                      >
                        View Quizzes
                      </Button>
                    )}
                    {round.type === "issues" && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8"
                        onClick={() => navigate("/issues")}
                      >
                        View Issues
                      </Button>
                    )}
                    {round.type === "submission" && isSuperAdmin && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8"
                        onClick={() => navigate("/submissions")}
                      >
                        View Subs
                      </Button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 border-l border-border pl-4">
                  <button
                    onClick={() => handleOpenRoundModal(round)}
                    className="p-2 hover:bg-secondary rounded-lg text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteRound(round.roundNumber)}
                    className="p-2 hover:bg-red-500/10 rounded-lg text-muted-foreground hover:text-red-500 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Round Modal */}
      <Modal
        isOpen={isRoundModalOpen}
        onClose={() => setRoundModalOpen(false)}
        title={editingRound ? "Edit Round" : "Add Round"}
      >
        <div className="space-y-4 py-2">
          <div className="grid grid-cols-4 gap-4">
            <div className="col-span-1 space-y-2">
              <label className="text-sm font-medium">No.</label>
              <Input
                type="number"
                value={roundForm.roundNumber}
                onChange={(e) =>
                  setRoundForm({
                    ...roundForm,
                    roundNumber: parseInt(e.target.value),
                  })
                }
              />
            </div>
            <div className="col-span-3 space-y-2">
              <label className="text-sm font-medium">Round Name</label>
              <Input
                value={roundForm.name}
                onChange={(e) =>
                  setRoundForm({ ...roundForm, name: e.target.value })
                }
                placeholder="e.g. Qualification Quiz"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Type</label>
            <select
              value={roundForm.type}
              onChange={(e) =>
                setRoundForm({ ...roundForm, type: e.target.value })
              }
              className="w-full px-4 py-2 bg-secondary/50 border border-border rounded-lg"
            >
              <option value="quiz">Quiz Phase</option>
              <option value="issues">Issues / PRs Phase</option>
              <option value="submission">Final Submission</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Start Date</label>
              <Input
                type="datetime-local"
                value={roundForm.startDate}
                onChange={(e) =>
                  setRoundForm({ ...roundForm, startDate: e.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">End Date</label>
              <Input
                type="datetime-local"
                value={roundForm.endDate}
                onChange={(e) =>
                  setRoundForm({ ...roundForm, endDate: e.target.value })
                }
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              Qualification Limit (Top N)
            </label>
            <Input
              type="number"
              value={roundForm.qualifyTop}
              onChange={(e) =>
                setRoundForm({
                  ...roundForm,
                  qualifyTop: parseInt(e.target.value),
                })
              }
              placeholder="0 for unlimited"
            />
            <p className="text-xs text-muted-foreground">
              Number of teams that will proceed to the next round.
            </p>
          </div>

          <div className="flex justify-end pt-4 gap-3">
            <Button variant="outline" onClick={() => setRoundModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveRound}>Save Round</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default EventDetails;
