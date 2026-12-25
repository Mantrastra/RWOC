import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Calendar,
  Plus,
  Search,
  Edit,
  Trash2,
  Eye,
  Play,
  Pause,
  Archive,
  MoreVertical,
  Users,
  FileText,
  GitBranch,
  FileCheck,
  ExternalLink,
  Clock,
  CheckCircle,
  XCircle,
  Copy,
} from "lucide-react";
import { useEvent } from "../context/EventContext";
import { useToast } from "../context/ToastContext";
import { Button } from "../components/ui/button";
import Modal from "../components/common/Modal";
import ConfirmDialog from "../components/common/ConfirmDialog";
import StatusBadge from "../components/common/StatusBadge";
import { eventsApi } from "../api/events";
import {
  LoadingSpinner,
  LoadingSkeleton,
} from "../components/common/LoadingState";
import EmptyState from "../components/common/EmptyState";

const Events = () => {
  const navigate = useNavigate();
  const {
    events,
    loading,
    createEvent,
    updateEvent,
    deleteEvent,
    refreshEvents,
    selectEvent,
    selectedEvent,
  } = useEvent();
  const { success, error: showError } = useToast();

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [isCreateModalOpen, setCreateModalOpen] = useState(false);
  const [isEditModalOpen, setEditModalOpen] = useState(false);
  const [isDeleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedEventForAction, setSelectedEventForAction] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [openDropdown, setOpenDropdown] = useState(null);
  const [isCopyModalOpen, setCopyModalOpen] = useState(false);
  const [copyWithTeams, setCopyWithTeams] = useState(false);
  const [copySlug, setCopySlug] = useState("");
  const [copyPrefix, setCopyPrefix] = useState("");

  const toLocalISOString = (date) => {
    if (!date) return "";
    const d = new Date(date);
    const offset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - offset).toISOString().slice(0, 16);
  };

  // Form state
  const [formData, setFormData] = useState({
    title: "",
    slug: "",
    description: "",
    idPrefix: "RWOC",
    maxMembersPerTeam: 3,
    registration_start: "",
    registration_end: "",
    start_date: "",
    end_date: "",
  });

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClick = () => setOpenDropdown(null);
    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, []);

  // Generate slug from title
  const generateSlug = (title) => {
    return title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
  };

  // Filter events (ensure events is always an array)
  const filteredEvents = (Array.isArray(events) ? events : []).filter(
    (event) => {
      const matchesSearch =
        event.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        event.slug?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus =
        statusFilter === "all" || event.status === statusFilter;
      return matchesSearch && matchesStatus;
    },
  );

  // Handle form input change
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => {
      const updated = { ...prev, [name]: value };
      // Auto-generate slug from title
      if (name === "title" && !isEditModalOpen) {
        updated.slug = generateSlug(value);
      }
      return updated;
    });
  };

  // Open create modal
  const handleOpenCreate = () => {
    setFormData({
      title: "",
      slug: "",
      description: "",
      idPrefix: "RWOC",
      maxMembersPerTeam: 3,
      registration_start: "",
      registration_end: "",
      start_date: "",
      end_date: "",
    });
    setCreateModalOpen(true);
  };

  // Open edit modal
  const handleOpenEdit = (event) => {
    setSelectedEventForAction(event);
    console.log(event);
    setFormData({
      title: event.title,
      slug: event.slug,
      description: event.description || "",
      idPrefix: event.idPrefix || "RWOC",
      maxMembersPerTeam: event.maxMembersPerTeam || 3,
      registration_start: toLocalISOString(event.registrationStart),
      registration_end: toLocalISOString(event.registrationEnd),
      start_date: toLocalISOString(event.eventStart),
      end_date: toLocalISOString(event.eventEnd),
    });
    setEditModalOpen(true);
    setOpenDropdown(null);
  };

  // Open delete dialog
  const handleOpenDelete = (event) => {
    setSelectedEventForAction(event);
    setDeleteDialogOpen(true);
    setOpenDropdown(null);
  };

  // Create event
  const handleCreate = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    const payload = {
      ...formData,
      registrationStart: formData.registration_start
        ? new Date(formData.registration_start).toISOString()
        : null,
      registrationEnd: formData.registration_end
        ? new Date(formData.registration_end).toISOString()
        : null,
      eventStart: formData.start_date
        ? new Date(formData.start_date).toISOString()
        : null,
      eventEnd: formData.end_date
        ? new Date(formData.end_date).toISOString()
        : null,
    };

    // Clean up local form state keys used only in the frontend
    delete payload.registration_start;
    delete payload.registration_end;
    delete payload.start_date;
    delete payload.end_date;

    const result = await createEvent(payload);

    setIsSubmitting(false);

    if (result.success) {
      success("Event created successfully");
      setCreateModalOpen(false);
    } else {
      showError(result.error || "Failed to create event");
    }
  };

  // Update event
  const handleUpdate = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    const payload = {
      ...formData,
      registrationStart: formData.registration_start
        ? new Date(formData.registration_start).toISOString()
        : null,
      registrationEnd: formData.registration_end
        ? new Date(formData.registration_end).toISOString()
        : null,
      eventStart: formData.start_date
        ? new Date(formData.start_date).toISOString()
        : null,
      eventEnd: formData.end_date
        ? new Date(formData.end_date).toISOString()
        : null,
    };

    // Clean up local form state keys used only in the frontend
    delete payload.registration_start;
    delete payload.registration_end;
    delete payload.start_date;
    delete payload.end_date;

    const result = await updateEvent(selectedEventForAction._id, payload);

    setIsSubmitting(false);

    if (result.success) {
      success("Event updated successfully");
      setEditModalOpen(false);
    } else {
      showError(result.error || "Failed to update event");
    }
  };

  // Delete event
  const handleDelete = async () => {
    const result = await deleteEvent(selectedEventForAction._id);

    if (result.success) {
      success("Event deleted successfully");
      setDeleteDialogOpen(false);
    } else {
      showError(result.error || "Failed to delete event");
    }
  };

  // Update event status
  const handleStatusChange = async (event, newStatus) => {
    const result = await updateEvent(event._id, { status: newStatus });
    if (result.success) {
      success(
        `Event ${newStatus === "active" ? "activated" : newStatus === "completed" ? "completed" : "archived"}`,
      );
    } else {
      showError(result.error || "Failed to update status");
    }
    setOpenDropdown(null);
  };

  // Select event
  const handleSelectEvent = (event) => {
    selectEvent(event);
    success(`Selected event: ${event.title}`);
  };

  // Open copy modal
  const handleOpenCopy = (event) => {
    setSelectedEventForAction(event);
    setCopySlug(event.slug + "-copy");
    setCopyPrefix(event.idPrefix || "RWOC");
    setCopyWithTeams(false);
    setCopyModalOpen(true);
    setOpenDropdown(null);
  };

  // Copy event
  const handleCopyEvent = async () => {
    if (!copySlug.trim()) {
      showError("Please enter a slug for the new event");
      return;
    }

    setIsSubmitting(true);
    try {
      const apiCall = copyWithTeams
        ? eventsApi.copyEventWithTeams(selectedEventForAction._id, copySlug, copyPrefix)
        : eventsApi.copyEvent(selectedEventForAction._id, copySlug, copyPrefix);

      const response = await apiCall;
      if (response.data?.success) {
        success(
          copyWithTeams
            ? `Event copied with ${response.data.data?.teamsCopied || 0} teams`
            : "Event copied successfully"
        );
        setCopyModalOpen(false);
        refreshEvents();
      } else {
        showError(response.data?.error || "Failed to copy event");
      }
    } catch (err) {
      console.error(err);
      showError(err.response?.data?.error || "Failed to copy event");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Format date
  const formatDate = (dateString) => {
    if (!dateString) return "Not set";
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <LoadingSkeleton className="h-8 w-32" />
          <LoadingSkeleton className="h-10 w-32" />
        </div>
        <div className="grid gap-3 sm:gap-4 grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <LoadingSkeleton key={i} className="h-48 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">Events</h1>
          <p className="text-muted-foreground text-xs sm:text-sm mt-1">
            Manage your competition events
          </p>
        </div>
        <Button onClick={handleOpenCreate} className="flex items-center gap-2 text-xs sm:text-sm">
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">Create Event</span>
          <span className="sm:hidden">Create</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search events..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 sm:py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)] transition-all text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 sm:px-4 py-2 sm:py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)] transition-all text-sm"
        >
          <option value="all">All Status</option>
          <option value="draft">Draft</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {/* Events Grid */}
      {filteredEvents.length === 0 ? (
        <EmptyState
          variant="events"
          action={{
            label: "Create Event",
            onClick: handleOpenCreate,
          }}
        />
      ) : (
        <div className="grid gap-3 sm:gap-4 grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
          {filteredEvents.map((event) => (
            <div
              key={event._id}
              onClick={() => navigate(`/events/${event.slug}`)}
              className={`bg-card border rounded-xl p-3 sm:p-4 lg:p-5 transition-all hover:shadow-lg cursor-pointer ${selectedEvent?._id === event._id
                ? "border-[rgb(var(--accent-rgb))] ring-2 ring-[rgba(var(--accent-rgb),0.2)]"
                : "border-border hover:border-border/80"
                }`}
            >
              {/* Header */}
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[rgba(var(--accent-rgb),0.1)] flex items-center justify-center">
                    <Calendar className="h-5 w-5 text-[rgb(var(--accent-rgb))]" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground line-clamp-1">
                      {event.title}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      /{event.slug}
                    </p>
                  </div>
                </div>
                <div className="relative">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenDropdown(
                        openDropdown === event._id ? null : event._id,
                      );
                    }}
                    className="p-1.5 hover:bg-secondary rounded-lg text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>

                  {/* Dropdown Menu */}
                  {openDropdown === event._id && (
                    <div className="absolute right-0 mt-1 w-48 bg-card border border-border rounded-xl shadow-xl z-50 overflow-hidden">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEdit(event);
                        }}
                        className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                      >
                        <Edit className="h-4 w-4" />
                        Edit
                      </button>
                      {event.status === "draft" && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStatusChange(event, "active");
                          }}
                          className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-green-400 hover:bg-green-500/10 transition-colors"
                        >
                          <Play className="h-4 w-4" />
                          Activate
                        </button>
                      )}
                      {event.status === "active" && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStatusChange(event, "completed");
                          }}
                          className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-blue-400 hover:bg-blue-500/10 transition-colors"
                        >
                          <CheckCircle className="h-4 w-4" />
                          Complete
                        </button>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStatusChange(event, "archived");
                        }}
                        className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-orange-400 hover:bg-orange-500/10 transition-colors"
                      >
                        <Archive className="h-4 w-4" />
                        Archive
                      </button>
                      <div className="border-t border-border" />
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenCopy(event);
                        }}
                        className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-cyan-400 hover:bg-cyan-500/10 transition-colors"
                      >
                        <Copy className="h-4 w-4" />
                        Copy Event
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenDelete(event);
                        }}
                        className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-red-400 hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Description */}
              {event.description && (
                <p className="text-sm text-muted-foreground line-clamp-2 mb-4">
                  {event.description}
                </p>
              )}

              {/* Status & Dates */}
              <div className="flex items-center justify-between mb-4">
                <StatusBadge status={event.status} type="event" />
                <div className="text-xs text-muted-foreground">
                  {formatDate(event.eventStart)} - {formatDate(event.eventEnd)}
                </div>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-4 gap-2 pt-4 border-t border-border">
                <div className="text-center">
                  <div className="text-lg font-semibold text-foreground">
                    {event.team_count || 0}
                  </div>
                  <div className="text-xs text-muted-foreground">Teams</div>
                </div>
                <div className="text-center">
                  <div className="text-lg font-semibold text-foreground">
                    {event.quiz_count || 0}
                  </div>
                  <div className="text-xs text-muted-foreground">Quizzes</div>
                </div>
                <div className="text-center">
                  <div className="text-lg font-semibold text-foreground">
                    {event.issue_count || 0}
                  </div>
                  <div className="text-xs text-muted-foreground">Issues</div>
                </div>
                <div className="text-center">
                  <div className="text-lg font-semibold text-foreground">
                    {event.submission_count || 0}
                  </div>
                  <div className="text-xs text-muted-foreground">Subs</div>
                </div>
              </div>

              <div className="flex gap-2 mt-4">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelectEvent(event);
                  }}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition-all ${selectedEvent?._id === event._id
                    ? "bg-[rgba(var(--accent-rgb),0.15)] text-[rgb(var(--accent-rgb))] cursor-default"
                    : "bg-secondary/50 hover:bg-secondary text-muted-foreground hover:text-foreground"
                    }`}
                  disabled={selectedEvent?._id === event._id}
                >
                  {selectedEvent?._id === event._id
                    ? "✓ Selected"
                    : "Select Event"}
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(`/events/${event.slug}`);
                  }}
                  className="shrink-0 px-4 py-2.5 rounded-xl text-sm font-medium bg-secondary/50 hover:bg-secondary text-foreground transition-all"
                >
                  <Eye className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Create New Event"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Title *
            </label>
            <input
              type="text"
              name="title"
              value={formData.title}
              onChange={handleInputChange}
              placeholder="Winter of Code 2024"
              required
              className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Slug *
            </label>
            <input
              type="text"
              name="slug"
              value={formData.slug}
              onChange={handleInputChange}
              placeholder="woc-2024"
              required
              className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
            />
            <p className="text-xs text-muted-foreground">
              URL-friendly identifier
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Team ID Prefix
            </label>
            <input
              type="text"
              name="idPrefix"
              value={formData.idPrefix}
              onChange={handleInputChange}
              placeholder="RWOC"
              className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
            />
            <p className="text-xs text-muted-foreground">
              Prefix for user credentials (e.g., RWOC will result in RWOC0001)
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Max Members Per Team (including leader)
            </label>
            <input
              type="number"
              name="maxMembersPerTeam"
              value={formData.maxMembersPerTeam}
              onChange={handleInputChange}
              min="1"
              max="10"
              className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Description
            </label>
            <textarea
              name="description"
              value={formData.description}
              onChange={handleInputChange}
              placeholder="Event description..."
              rows={3}
              className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)] resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Registration Start
              </label>
              <input
                type="datetime-local"
                name="registration_start"
                value={formData.registration_start}
                onChange={handleInputChange}
                className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Registration End
              </label>
              <input
                type="datetime-local"
                name="registration_end"
                value={formData.registration_end}
                onChange={handleInputChange}
                className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Event Start Date
              </label>
              <input
                type="datetime-local"
                name="start_date"
                value={formData.start_date}
                onChange={handleInputChange}
                className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Event End Date
              </label>
              <input
                type="datetime-local"
                name="end_date"
                value={formData.end_date}
                onChange={handleInputChange}
                className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCreateModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <LoadingSpinner size="sm" />
                  Creating...
                </>
              ) : (
                "Create Event"
              )}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="Edit Event"
      >
        <form onSubmit={handleUpdate} className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Title *
            </label>
            <input
              type="text"
              name="title"
              value={formData.title}
              onChange={handleInputChange}
              required
              className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Slug *
            </label>
            <input
              type="text"
              name="slug"
              value={formData.slug}
              onChange={handleInputChange}
              required
              className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Team ID Prefix
              </label>
              <input
                type="text"
                name="idPrefix"
                value={formData.idPrefix}
                onChange={handleInputChange}
                className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Max Members/Team
              </label>
              <input
                type="number"
                name="maxMembersPerTeam"
                value={formData.maxMembersPerTeam}
                onChange={handleInputChange}
                min="1"
                max="10"
                className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Description
            </label>
            <textarea
              name="description"
              value={formData.description}
              onChange={handleInputChange}
              rows={3}
              className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)] resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Registration Start
              </label>
              <input
                type="datetime-local"
                name="registration_start"
                value={formData.registration_start}
                onChange={handleInputChange}
                className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Registration End
              </label>
              <input
                type="datetime-local"
                name="registration_end"
                value={formData.registration_end}
                onChange={handleInputChange}
                className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Event Start Date
              </label>
              <input
                type="datetime-local"
                name="start_date"
                value={formData.start_date}
                onChange={handleInputChange}
                className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Event End Date
              </label>
              <input
                type="datetime-local"
                name="end_date"
                value={formData.end_date}
                onChange={handleInputChange}
                className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEditModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <LoadingSpinner size="sm" />
                  Saving...
                </>
              ) : (
                "Save Changes"
              )}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Copy Event Modal */}
      <Modal
        isOpen={isCopyModalOpen}
        onClose={() => setCopyModalOpen(false)}
        title="Copy Event"
      >
        <div className="space-y-4 py-2">
          <div className="p-3 bg-cyan-500/10 border border-cyan-500/20 rounded-lg">
            <p className="text-sm text-cyan-400">
              Copying: <strong>{selectedEventForAction?.title}</strong>
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              New Event Slug *
            </label>
            <input
              type="text"
              value={copySlug}
              onChange={(e) => setCopySlug(e.target.value)}
              placeholder="new-event-slug"
              className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
            />
            <p className="text-xs text-muted-foreground">
              Unique identifier for the new event
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Team ID Prefix
            </label>
            <input
              type="text"
              value={copyPrefix}
              onChange={(e) => setCopyPrefix(e.target.value.toUpperCase())}
              placeholder="RWOC"
              className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
            />
            <p className="text-xs text-muted-foreground">
              Prefix for the new event (e.g., CSWOC)
            </p>
          </div>

          <div className="flex items-center gap-3 p-3 bg-secondary/50 rounded-lg">
            <input
              type="checkbox"
              id="copyWithTeams"
              checked={copyWithTeams}
              onChange={(e) => setCopyWithTeams(e.target.checked)}
              className="w-4 h-4 rounded border-border"
            />
            <label htmlFor="copyWithTeams" className="text-sm">
              <span className="font-medium">Copy with teams</span>
              <p className="text-xs text-muted-foreground">
                Teams will be copied with new credentials and receive email notifications
              </p>
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCopyModalOpen(false)}
            >
              Cancel
            </Button>
            <Button onClick={handleCopyEvent} disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <LoadingSpinner size="sm" />
                  Copying...
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 mr-2" />
                  Copy Event
                </>
              )}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={isDeleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={handleDelete}
        title="Delete Event"
        message={`Are you sure you want to delete "${selectedEventForAction?.title}"? This action cannot be undone and will permanently remove ALL associated data including teams, quizzes, quiz results, issues, submissions, team status, and points leaderboard.`}
        variant="danger"
        confirmText="Delete Event"
      />
    </div >
  );
};

export default Events;
