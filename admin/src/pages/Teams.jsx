import { ChevronRight, Users, Edit2, Trash2, Copy, KeyRound, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { IconBox, OutlineButton } from "../components/ui/aceternity";
import { teamsApi } from "../api/teams";
import { useEvent } from "../context/EventContext";
import { useToast } from "../context/ToastContext";
import Modal from "../components/common/Modal";
import ConfirmDialog from "../components/common/ConfirmDialog";
import EmptyState from "../components/common/EmptyState";
import { Input } from "../components/ui/input";
import { Button } from "../components/ui/button";
import { eventsApi } from "../api/events";

const Teams = () => {
  const navigate = useNavigate();
  const { eventSlug, selectedEvent } = useEvent();
  const { success, error: showError } = useToast();
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  // Edit/Delete state
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [editForm, setEditForm] = useState({
    teamName: "",
    collegeName: "",
    teamLeaderName: "",
    teamLeaderEmail: "",
    teamLeaderPhone: "",
  });

  // Copy Teams State
  const [isCopyModalOpen, setCopyModalOpen] = useState(false);
  const [allEvents, setAllEvents] = useState([]);
  const [sourceEventId, setSourceEventId] = useState("");
  const [sourceTeams, setSourceTeams] = useState([]);
  const [selectedTeamIds, setSelectedTeamIds] = useState([]);
  const [isLoadingSourceTeams, setIsLoadingSourceTeams] = useState(false);
  const [isCopying, setIsCopying] = useState(false);

  const fetchTeams = async () => {
    setLoading(true);
    if (!eventSlug) {
      setLoading(false);
      return;
    }
    try {
      const res = await teamsApi.getAll(eventSlug);
      setTeams(res.data?.data || res.data || []);
    } catch (error) {
      console.error(error);
      showError("Failed to fetch teams");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTeams();
  }, [eventSlug]);

  const handleEdit = (team) => {
    setSelectedTeam(team);
    setEditForm({
      teamName: team.teamName,
      collegeName: team.collegeName,
      teamLeaderName: team.teamLeader?.name || "",
      teamLeaderEmail: team.teamLeader?.email || "",
      teamLeaderPhone:
        team.teamLeader?.phoneNumber || team.teamLeader?.phone || "",
    });
    setEditModalOpen(true);
  };

  const handleEditSubmit = async () => {
    if (!selectedTeam) return;
    setActionLoading(true);
    try {
      await teamsApi.update(eventSlug, selectedTeam._id, {
        teamName: editForm.teamName,
        collegeName: editForm.collegeName,
        teamLeader: {
          ...selectedTeam.teamLeader,
          name: editForm.teamLeaderName,
          email: editForm.teamLeaderEmail,
          phoneNumber: editForm.teamLeaderPhone,
        },
      });
      success("Team updated successfully");
      setEditModalOpen(false);
      fetchTeams();
    } catch (err) {
      console.error(err);
      showError("Failed to update team");
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteClick = (team) => {
    setSelectedTeam(team);
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!selectedTeam) return;
    setActionLoading(true);
    try {
      await teamsApi.delete(eventSlug, selectedTeam._id);
      success("Team deleted successfully");
      setDeleteDialogOpen(false);
      fetchTeams();
    } catch (err) {
      console.error(err);
      showError("Failed to delete team");
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetPassword = async (team) => {
    if (!confirm(`Reset password for "${team.teamName}"? A new password will be sent to ${team.teamLeader?.email}`)) {
      return;
    }
    try {
      await teamsApi.resetPassword(eventSlug, team._id);
      success(`Password reset successfully. New credentials sent to ${team.teamLeader?.email}`);
    } catch (err) {
      console.error(err);
      showError(err.response?.data?.error || "Failed to reset password");
    }
  };

  const handleOpenCopyModal = async () => {
    try {
      const res = await eventsApi.getAll();
      const otherEvents = (res.data?.data || res.data || []).filter(
        (e) => e._id !== selectedEvent?._id
      );
      setAllEvents(otherEvents);
      setAllEvents(otherEvents);
      setSourceEventId("");
      setSourceTeams([]);
      setSelectedTeamIds([]);
      setCopyModalOpen(true);
    } catch (error) {
      showError("Failed to fetch events for copying");
    }
  };

  useEffect(() => {
    const fetchSourceTeams = async () => {
      if (!sourceEventId) {
        setSourceTeams([]);
        return;
      }
      setIsLoadingSourceTeams(true);
      try {
        const sourceSlug = allEvents.find(e => e._id === sourceEventId)?.slug;
        if (sourceSlug) {
          const res = await teamsApi.getAll(sourceSlug);
          const teams = res.data?.data || res.data || [];
          setSourceTeams(teams);
          // Auto-select all by default
          setSelectedTeamIds(teams.map(t => t._id));
        }
      } catch (error) {
        showError("Failed to fetch teams from source event");
      } finally {
        setIsLoadingSourceTeams(false);
      }
    };

    if (isCopyModalOpen) {
      fetchSourceTeams();
    }
  }, [sourceEventId, isCopyModalOpen]);

  const toggleTeamSelection = (teamId) => {
    setSelectedTeamIds(prev =>
      prev.includes(teamId)
        ? prev.filter(id => id !== teamId)
        : [...prev, teamId]
    );
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedTeamIds(sourceTeams.map(t => t._id));
    } else {
      setSelectedTeamIds([]);
    }
  };

  const handleCopyTeams = async () => {
    if (!sourceEventId) {
      showError("Please select a source event");
      return;
    }
    if (selectedTeamIds.length === 0) {
      showError("Please select at least one team");
      return;
    }
    setIsCopying(true);
    try {
      const res = await eventsApi.copyTeamsToEvent(sourceEventId, selectedEvent._id, {
        teamIds: selectedTeamIds
      });
      if (res.data?.success) {
        success(`Successfully copied ${res.data.data?.teamsCopied || 0} teams`);
        setCopyModalOpen(false);
        fetchTeams();
      } else {
        showError(res.data?.error || "Failed to copy teams");
      }
    } catch (error) {
      showError(error.response?.data?.error || "Failed to copy teams");
    } finally {
      setIsCopying(false);
    }
  };

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filteredTeams = normalizedSearch
    ? teams.filter((team) =>
        [
          team.teamName,
          team.teamId,
          team.collegeName,
          team.teamLeader?.name,
          team.teamLeader?.email,
        ].some((field) =>
          String(field || "").toLowerCase().includes(normalizedSearch)
        )
      )
    : teams;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <div className="relative w-14 h-14">
          <div className="absolute inset-0 rounded-full border-2 border-muted" />
          <div className="absolute inset-0 rounded-full border-2 border-[rgb(var(--accent-rgb))] border-t-transparent animate-spin" />
        </div>
        <p className="text-muted-foreground mt-4">Loading teams...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6 sm:space-y-8 page-enter">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="relative">
            <IconBox className="relative z-10">
              <Users className="h-5 w-5 sm:h-6 sm:w-6" />
            </IconBox>
            <div className="absolute -top-1 -right-1 w-3 h-3 bg-[rgb(var(--accent-rgb))] rounded-full animate-pulse" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-foreground flex items-center gap-2">
              Registered Teams
              {selectedEvent && (
                <span className="text-xs sm:text-sm font-normal text-muted-foreground">
                  for {selectedEvent.title}
                </span>
              )}
            </h1>
            <p className="text-muted-foreground text-xs sm:text-sm mt-0.5">
              All participants and their details
            </p>
          </div>
        </div>
        <div className="flex gap-2 sm:gap-3">
          <Button variant="outline" onClick={handleOpenCopyModal} className="text-xs sm:text-sm relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[rgba(var(--accent-rgb),0.1)] to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-500" />
            <Copy className="h-4 w-4 sm:mr-2 relative z-10" />
            <span className="hidden sm:inline relative z-10">Copy Teams from Another Event</span>
            <span className="sm:hidden relative z-10">Copy Teams</span>
          </Button>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          placeholder="Search by team name, ID, college, or leader..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-10 pr-4 py-2 sm:py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)] transition-all text-sm"
        />
      </div>

      {/* Teams Grid - Card Layout like Events */}
      {teams.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No teams found"
          description="No teams have registered for this event yet."
          action={{
            label: "Copy Teams",
            onClick: handleOpenCopyModal,
          }}
        />
      ) : filteredTeams.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching teams"
          description={`No teams match "${searchTerm.trim()}".`}
          action={{
            label: "Clear Search",
            onClick: () => setSearchTerm(""),
          }}
        />
      ) : (
        <div className="grid gap-3 sm:gap-4 grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
          {filteredTeams.map((team) => (
            <div
              key={team._id}
              className="bg-card border rounded-xl p-4 sm:p-5 transition-all hover:shadow-lg cursor-pointer group"
            >
              {/* Header */}
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[rgba(var(--accent-rgb),0.1)] flex items-center justify-center">
                    <Users className="h-5 w-5 text-[rgb(var(--accent-rgb))]" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground line-clamp-1">
                      {team.teamName}
                    </h3>
                    <p className="text-xs text-muted-foreground font-mono">
                      {team.teamId}
                    </p>
                  </div>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => handleResetPassword(team)}
                    className="p-1.5 hover:bg-amber-500/10 rounded-lg text-muted-foreground hover:text-amber-500 transition-colors group"
                    title="Reset Password"
                  >
                    <KeyRound className="h-4 w-4 group-hover:scale-110 transition-transform" />
                  </button>
                  <button
                    onClick={() => handleEdit(team)}
                    className="p-1.5 hover:bg-secondary rounded-lg text-muted-foreground hover:text-foreground transition-colors group"
                    title="Edit Team"
                  >
                    <Edit2 className="h-4 w-4 group-hover:scale-110 transition-transform" />
                  </button>
                  <button
                    onClick={() => handleDeleteClick(team)}
                    className="p-1.5 hover:bg-red-500/10 rounded-lg text-muted-foreground hover:text-red-500 transition-colors group"
                    title="Delete Team"
                  >
                    <Trash2 className="h-4 w-4 group-hover:scale-110 transition-transform" />
                  </button>
                </div>
              </div>

              {/* Content */}
              <div className="space-y-3">
                {/* College */}
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-secondary/50 flex items-center justify-center flex-shrink-0">
                    <span className="text-xs font-bold text-muted-foreground">🎓</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground">College</p>
                    <p className="text-sm font-medium truncate">{team.collegeName}</p>
                  </div>
                </div>

                {/* Leader */}
                <div className="flex items-center gap-2">
                  {team.teamLeader?.photo ? (
                    <img
                      src={team.teamLeader.photo}
                      alt={team.teamLeader.name}
                      className="w-8 h-8 rounded-full object-cover border border-border"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center text-xs font-bold border border-border">
                      {team.teamLeader?.name?.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground">Leader</p>
                    <p className="text-sm font-medium truncate">{team.teamLeader?.name}</p>
                  </div>
                </div>

                {/* Phone */}
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-secondary/50 flex items-center justify-center flex-shrink-0">
                    <span className="text-xs font-bold text-muted-foreground">📱</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground">Phone</p>
                    <p className="text-sm font-medium truncate">{team.teamLeader?.phoneNumber || team.teamLeader?.phone}</p>
                  </div>
                </div>

                {/* Members */}
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[rgba(var(--accent-rgb),0.1)] flex items-center justify-center flex-shrink-0">
                    <Users className="h-4 w-4 text-[rgb(var(--accent-rgb))]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground">Members</p>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-[rgba(var(--accent-rgb),0.1)] text-[rgb(var(--accent-rgb))] font-medium text-xs">
                        {team.members?.length || 0} members
                      </span>
                      <div className="flex -space-x-1">
                        {team.members?.slice(0, 3).map((member, i) => (
                          <div
                            key={i}
                            className="relative group"
                            title={member.name}
                          >
                            {member.photo ? (
                              <img
                                src={member.photo}
                                alt={member.name}
                                className="w-5 h-5 rounded-full object-cover border border-background"
                              />
                            ) : (
                              <div className="w-5 h-5 rounded-full bg-secondary flex items-center justify-center text-[8px] font-bold border border-background text-muted-foreground">
                                {member.name?.charAt(0).toUpperCase()}
                              </div>
                            )}
                          </div>
                        ))}
                        {team.members?.length > 3 && (
                          <div className="w-5 h-5 rounded-full bg-muted flex items-center justify-center text-[8px] font-bold border border-background">
                            +{team.members.length - 3}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit Modal */}
      <Modal
        isOpen={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="Edit Team"
      >
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <label className="text-sm font-medium">Team Name</label>
            <Input
              value={editForm.teamName}
              onChange={(e) =>
                setEditForm({ ...editForm, teamName: e.target.value })
              }
              placeholder="Enter team name"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">College Name</label>
            <Input
              value={editForm.collegeName}
              onChange={(e) =>
                setEditForm({ ...editForm, collegeName: e.target.value })
              }
              placeholder="Enter college name"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Leader Name</label>
              <Input
                value={editForm.teamLeaderName}
                onChange={(e) =>
                  setEditForm({ ...editForm, teamLeaderName: e.target.value })
                }
                placeholder="Leader name"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Leader Phone</label>
              <Input
                value={editForm.teamLeaderPhone}
                onChange={(e) =>
                  setEditForm({ ...editForm, teamLeaderPhone: e.target.value })
                }
                placeholder="Leader phone"
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Leader Email</label>
            <Input
              value={editForm.teamLeaderEmail}
              onChange={(e) =>
                setEditForm({ ...editForm, teamLeaderEmail: e.target.value })
              }
              placeholder="Leader email"
            />
          </div>

          <div className="flex justify-end pt-4 gap-3">
            <Button variant="outline" onClick={() => setEditModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleEditSubmit} disabled={actionLoading}>
              {actionLoading ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={handleDeleteConfirm}
        title="Delete Team"
        message={`Are you sure you want to delete "${selectedTeam?.teamName}"? This action cannot be undone.`}
        confirmText="Delete Team"
        loading={actionLoading}
        variant="danger"
      />

      {/* Copy Teams Modal */}
      <Modal
        isOpen={isCopyModalOpen}
        onClose={() => setCopyModalOpen(false)}
        title="Copy Teams From Another Event"
      >
        <div className="space-y-4 py-2">
          <div className="p-3 bg-cyan-500/10 border border-cyan-500/20 rounded-lg">
            <p className="text-sm text-cyan-400">
              Copying teams to: <strong>{selectedEvent?.title}</strong>
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Select Source Event</label>
            <select
              value={sourceEventId}
              onChange={(e) => setSourceEventId(e.target.value)}
              className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
            >
              <option value="">-- Choose an event --</option>
              {allEvents.map((event) => (
                <option key={event._id} value={event._id}>
                  {event.title} ({event.slug})
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">
              Select the event you want to migrate teams from.
            </p>
          </div>

          {sourceEventId && (
            <div className="space-y-3">
              <div className="flex justify-between items-center px-1">
                <label className="text-sm font-medium">
                  Select Teams ({selectedTeamIds.length}/{sourceTeams.length})
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="selectAll"
                    className="w-4 h-4 rounded border-border"
                    checked={sourceTeams.length > 0 && selectedTeamIds.length === sourceTeams.length}
                    onChange={handleSelectAll}
                  />
                  <label htmlFor="selectAll" className="text-xs text-muted-foreground">Select All</label>
                </div>
              </div>

              <div className="max-h-[300px] overflow-y-auto border border-border rounded-xl bg-secondary/30 divide-y divide-border scrollbar-premium">
                {isLoadingSourceTeams ? (
                  <div className="flex flex-col items-center justify-center py-10 gap-3">
                    <div className="w-8 h-8 rounded-full border-2 border-muted border-t-[rgb(var(--accent-rgb))] animate-spin" />
                    <p className="text-xs text-muted-foreground">Fetching teams...</p>
                  </div>
                ) : sourceTeams.length === 0 ? (
                  <div className="text-center py-10">
                    <p className="text-sm text-muted-foreground">No teams found in this event.</p>
                  </div>
                ) : (
                  sourceTeams.map((team) => (
                    <div
                      key={team._id}
                      className="p-3 flex items-center gap-3 hover:bg-secondary/50 transition-colors cursor-pointer group"
                      onClick={() => toggleTeamSelection(team._id)}
                    >
                      <input
                        type="checkbox"
                        checked={selectedTeamIds.includes(team._id)}
                        onChange={() => { }} // Handled by div onClick
                        className="w-4 h-4 rounded border-border pointer-events-none"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground truncate group-hover:text-[rgb(var(--accent-rgb))] transition-colors">
                          {team.teamName}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {team.collegeName} • {team.teamId}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg flex gap-3">
            <div className="flex-shrink-0 mt-0.5">
              <svg className="h-5 w-5 text-amber-500" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
            </div>
            <div>
              <p className="text-xs text-amber-500 font-medium">Important Note</p>
              <p className="text-xs text-amber-500/80 mt-0.5">
                New credentials (IDs & Passwords) will be generated for all copied teams.
                Emails with new login details will be sent automatically.
              </p>
            </div>
          </div>

          <div className="flex justify-end pt-4 gap-3 border-t border-border">
            <Button
              variant="outline"
              onClick={() => setCopyModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={handleCopyTeams}
              disabled={isCopying || !sourceEventId || selectedTeamIds.length === 0}
            >
              {isCopying ? "Copying..." : "Start Copy"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default Teams;
