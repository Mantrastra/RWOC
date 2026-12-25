import { useState, useEffect } from "react";
import {
  FileCheck,
  Search,
  ExternalLink,
  Eye,
  AlertCircle,
} from "lucide-react";
import { useEvent } from "../context/EventContext";
import { useToast } from "../context/ToastContext";
import { Button } from "../components/ui/button";
import Modal from "../components/common/Modal";
import {
  LoadingSkeleton,
} from "../components/common/LoadingState";
import EmptyState from "../components/common/EmptyState";
import DataTable from "../components/common/DataTable";
import { submissionsApi } from "../api/submissions";

const Submissions = () => {
  const { selectedEvent, eventSlug } = useEvent();
  const { error: showError } = useToast();

  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  const [isDetailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedSubmission, setSelectedSubmission] = useState(null);

  // Fetch submissions
  useEffect(() => {
    if (eventSlug) {
      fetchSubmissions();
    }
  }, [eventSlug]);

  const fetchSubmissions = async () => {
    setLoading(true);
    try {
      const response = await submissionsApi.getAll(eventSlug);
      const data = response.data?.data || response.data;
      setSubmissions(Array.isArray(data) ? data : []);
    } catch {
      showError("Failed to fetch submissions");
      setSubmissions([]);
    } finally {
      setLoading(false);
    }
  };

  // Filter submissions
  const filteredSubmissions = Array.isArray(submissions) ? submissions.filter((submission) => {
    return submission.team_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      submission.project_name?.toLowerCase().includes(searchTerm.toLowerCase());
  }) : [];

  // Open detail modal
  const handleOpenDetail = (submission) => {
    setSelectedSubmission(submission);
    setDetailModalOpen(true);
  };

  // Format date
  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    return new Date(dateString).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // Table columns
  const columns = [
    {
      key: "team_name",
      label: "Team",
      sortable: true,
      render: (value, submission) => (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[rgba(var(--accent-rgb),0.1)] flex items-center justify-center flex-shrink-0">
            <FileCheck className="h-4 w-4 text-[rgb(var(--accent-rgb))]" />
          </div>
          <div className="min-w-0">
            <p className="font-medium text-foreground">{value}</p>
            <p className="text-xs text-muted-foreground truncate">
              {submission.project_name || "Untitled Project"}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "submission_url",
      label: "Links",
      render: (value, submission) => (
        <div className="flex items-center gap-2">
          {value && (
            <a
              href={value}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 rounded-lg bg-secondary/50 hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
              title="Submission"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
          {submission.demo_url && (
            <a
              href={submission.demo_url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 rounded-lg bg-green-500/20 hover:bg-green-500/30 text-green-400 transition-colors"
              title="Demo"
            >
              <Eye className="h-4 w-4" />
            </a>
          )}
        </div>
      ),
    },
    {
      key: "submitted_at",
      label: "Submitted",
      sortable: true,
      render: (value) => (
        <span className="text-sm text-muted-foreground">
          {formatDate(value)}
        </span>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (_, submission) => (
        <div className="flex items-center gap-1 justify-end">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleOpenDetail(submission)}
            title="Read Submission"
          >
            <Eye className="h-4 w-4 mr-2" />
            Read
          </Button>
        </div>
      ),
    },
  ];

  if (!selectedEvent) return <EmptyState icon={AlertCircle} title="No Event Selected" description="Please select an event to view submissions." />;
  if (loading) return <div className="space-y-6"><LoadingSkeleton className="h-8 w-48" /><LoadingSkeleton className="h-96 rounded-xl" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Submissions</h1>
          <p className="text-muted-foreground text-sm mt-1">Project submissions for {selectedEvent.title}</p>
        </div>
        <div className="bg-card border border-border px-4 py-2 rounded-xl flex items-center gap-3">
          <FileCheck className="h-4 w-4 text-blue-400" />
          <span className="text-sm border-r border-border pr-3">Submissions: <strong>{submissions.length}</strong></span>
          <span className="text-sm text-yellow-400">Review: Offline</span>
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          placeholder="Search by team or project..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
        />
      </div>

      {filteredSubmissions.length === 0 ? (
        <EmptyState variant="submissions" title="No Submissions Yet" description="Submissions will appear here once teams submit." />
      ) : (
        <DataTable data={filteredSubmissions} columns={columns} searchable={false} />
      )}

      <Modal isOpen={isDetailModalOpen} onClose={() => setDetailModalOpen(false)} title="Submission Details" size="lg">
        {selectedSubmission && (
          <div className="space-y-6">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-semibold text-foreground">{selectedSubmission.project_name}</h3>
                <p className="text-muted-foreground">{selectedSubmission.team_name}</p>
              </div>
            </div>

            <div className="flex gap-3">
              {selectedSubmission.submission_url && (
                <a href={selectedSubmission.submission_url} target="_blank" rel="noopener noreferrer" className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-secondary/50 hover:bg-secondary rounded-xl text-muted-foreground hover:text-foreground transition-colors">
                  <ExternalLink className="h-4 w-4" /> Repository
                </a>
              )}
              {selectedSubmission.demo_url && (
                <a href={selectedSubmission.demo_url} target="_blank" rel="noopener noreferrer" className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-green-500/20 hover:bg-green-500/30 rounded-xl text-green-400 transition-colors">
                  <Eye className="h-4 w-4" /> Demo
                </a>
              )}
            </div>

            {selectedSubmission.description && <div className="space-y-2"><h4 className="text-sm font-medium text-foreground">Description</h4><p className="text-sm text-muted-foreground bg-secondary/50 rounded-xl p-4">{selectedSubmission.description}</p></div>}
            {selectedSubmission.content && <div className="space-y-2"><h4 className="text-sm font-medium text-foreground">Note</h4><p className="text-sm text-muted-foreground bg-secondary/50 rounded-xl p-4 whitespace-pre-wrap">{selectedSubmission.content}</p></div>}

            <div className="text-xs text-muted-foreground pt-4 border-t border-border text-center">
              Submitted: {formatDate(selectedSubmission.submitted_at)}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default Submissions;
