import { useState, useEffect } from "react";
import {
    Loader2,
    Search,
    CheckCircle2,
    XCircle,
    UserPlus,
    Trash2,
    ExternalLink,
    Github,
    X
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Card } from "../components/ui/card";
import api from "../lib/axios";

// Simple Badge Component
const Badge = ({ children, className }) => {
    return (
        <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 ${className}`}>
            {children}
        </span>
    );
};

// Simple Modal Component
const Modal = ({ isOpen, onClose, title, children, footer }) => {
    if (!isOpen) return null;
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl w-full max-w-lg mx-4 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <div className="flex justify-between items-center p-4 border-b border-zinc-800">
                    <h3 className="text-lg font-semibold text-zinc-100">{title}</h3>
                    <button onClick={onClose} className="text-zinc-400 hover:text-zinc-100 transition-colors">
                        <X className="h-5 w-5" />
                    </button>
                </div>
                <div className="p-4 overflow-y-auto max-h-[70vh]">
                    {children}
                </div>
                <div className="p-4 border-t border-zinc-800 flex justify-end gap-2 bg-zinc-900/50">
                    {footer}
                </div>
            </div>
        </div>
    );
};

const IssueManagement = () => {
    const [issues, setIssues] = useState([]);
    const [teams, setTeams] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");

    // Action states
    const [selectedIssue, setSelectedIssue] = useState(null);
    const [selectedTeam, setSelectedTeam] = useState(null);

    // Modals
    const [showAssignModal, setShowAssignModal] = useState(false);
    const [showReviewModal, setShowReviewModal] = useState(false);

    // Form data
    const [assignTeamId, setAssignTeamId] = useState("");
    const [reviewNotes, setReviewNotes] = useState("");
    const [reviewAction, setReviewAction] = useState(null); // 'approve' or 'reject'
    const [isProcessing, setIsProcessing] = useState(false);

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        setLoading(true);
        try {
            const [issuesRes, teamsRes] = await Promise.all([
                api.get("/api/rwoc-2026/issues"),
                api.get("/api/rwoc-2026/teams")
            ]);
            setIssues(issuesRes.data.data || []);
            setTeams(teamsRes.data.data || []);
        } catch (error) {
            console.error("Failed to fetch data:", error);
            alert("Failed to load issues data");
        } finally {
            setLoading(false);
        }
    };

    const handleAssignTeam = async () => {
        if (!assignTeamId) return;
        setIsProcessing(true);
        try {
            await api.post(`/api/rwoc-2026/issues/${selectedIssue._id}/assign`, {
                teamId: assignTeamId
            });
            alert("Team assigned successfully");
            setShowAssignModal(false);
            fetchData();
        } catch (error) {
            console.error(error);
            alert(error.response?.data?.error || "Failed to assign team");
        } finally {
            setIsProcessing(false);
        }
    };

    const handleReviewPR = async () => {
        if (!reviewAction) return;
        setIsProcessing(true);
        try {
            await api.post(`/api/rwoc-2026/issues/${selectedIssue._id}/review`, {
                teamId: selectedTeam.teamId,
                approved: reviewAction === 'approve',
                notes: reviewNotes
            });
            alert(`PR ${reviewAction === 'approve' ? 'Approved' : 'Rejected'} successfully`);
            setShowReviewModal(false);
            fetchData();
        } catch (error) {
            console.error(error);
            alert(error.response?.data?.error || "Failed to review PR");
        } finally {
            setIsProcessing(false);
        }
    };

    const handleEliminateTeam = async (issueId, teamId) => {
        if (!confirm("Are you sure you want to remove this team from the issue?")) return;
        try {
            await api.post(`/api/rwoc-2026/issues/${issueId}/eliminate`, { teamId });
            alert("Team removed from issue");
            fetchData();
        } catch (error) {
            alert(error.response?.data?.error || "Failed to remove team");
        }
    };

    const filteredIssues = issues.filter(issue => {
        const matchesSearch = issue.title.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === 'all' || issue.status === statusFilter;
        return matchesSearch && matchesStatus;
    });

    const getStatusColor = (status) => {
        switch (status) {
            case 'open': return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
            case 'assigned': return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
            case 'in_progress': return 'bg-purple-500/10 text-purple-500 border-purple-500/20';
            case 'resolved': return 'bg-green-500/10 text-green-500 border-green-500/20';
            default: return 'bg-zinc-500/10 text-zinc-500 border-zinc-500/20';
        }
    };

    if (loading) return (
        <div className="flex justify-center items-center h-64">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
    );

    return (
        <div className="space-y-6">
            {/* Header Controls */}
            <div className="flex flex-col md:flex-row gap-4 justify-between items-center">
                <div className="relative w-full md:w-96">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Search issues..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10 h-10 border-zinc-800 bg-zinc-900/50"
                    />
                </div>
                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-10 w-full md:w-48 rounded-md border border-zinc-800 bg-zinc-900/50 px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                >
                    <option value="all">All Status</option>
                    <option value="open">Open</option>
                    <option value="assigned">Assigned</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                </select>
            </div>

            {/* Issues Grid */}
            <div className="grid grid-cols-1 gap-4">
                {filteredIssues.map((issue) => (
                    <Card key={issue._id} className="overflow-hidden border-zinc-800 bg-zinc-900/50">
                        <div className="p-6">
                            <div className="flex justify-between items-start mb-4">
                                <div>
                                    <div className="flex items-center gap-3 mb-2">
                                        <h3 className="text-lg font-semibold text-zinc-100">{issue.title}</h3>
                                        <Badge className={getStatusColor(issue.status)}>
                                            {issue.status.replace('_', ' ').toUpperCase()}
                                        </Badge>
                                    </div>
                                    <p className="text-sm text-zinc-400 line-clamp-2">{issue.description}</p>
                                </div>
                                <div className="flex gap-2">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                            setSelectedIssue(issue);
                                            setAssignTeamId("");
                                            setShowAssignModal(true);
                                        }}
                                        className="border-zinc-700 bg-zinc-800 hover:bg-zinc-700"
                                    >
                                        <UserPlus className="h-4 w-4 mr-2" />
                                        Assign Team
                                    </Button>
                                </div>
                            </div>

                            {/* Assigned Teams Section */}
                            <div className="mt-6 border-t border-zinc-800 pt-4">
                                <h4 className="text-sm font-medium text-zinc-400 mb-3 uppercase tracking-wider">Assigned Teams</h4>

                                {(!issue.assignedTeams || issue.assignedTeams.length === 0) ? (
                                    <p className="text-sm text-zinc-600 italic">No teams assigned</p>
                                ) : (
                                    <div className="space-y-3">
                                        {issue.assignedTeams.map((assignment) => {
                                            const team = teams.find(t => t._id === assignment.teamId) || { teamName: 'Unknown', teamId: '???' };
                                            return (
                                                <div key={assignment.teamId} className="flex items-center justify-between p-3 rounded-lg bg-zinc-900 border border-zinc-800">
                                                    <div className="flex items-center gap-4">
                                                        <div className="h-8 w-8 rounded-full bg-zinc-800 flex items-center justify-center text-xs font-bold font-mono text-zinc-400">
                                                            {team.teamId.slice(-4)}
                                                        </div>
                                                        <div>
                                                            <p className="text-sm font-medium text-zinc-200">{team.teamName}</p>
                                                            <div className="flex items-center gap-2 mt-0.5">
                                                                <Badge className="bg-zinc-800 text-zinc-400 text-[10px] px-1.5 py-0 h-4 border-zinc-700">
                                                                    {assignment.status.toUpperCase()}
                                                                </Badge>
                                                                {assignment.prUrl && (
                                                                    <a href={assignment.prUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-400 hover:underline flex items-center gap-1">
                                                                        <Github className="h-3 w-3" /> PR
                                                                    </a>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-2">
                                                        {assignment.status === 'submitted' && (
                                                            <Button
                                                                size="sm"
                                                                className="h-8 bg-blue-600 hover:bg-blue-700 text-white border-0"
                                                                onClick={() => {
                                                                    setSelectedIssue(issue);
                                                                    setSelectedTeam(assignment);
                                                                    setReviewNotes("");
                                                                    setReviewAction(null);
                                                                    setShowReviewModal(true);
                                                                }}
                                                            >
                                                                Review PR
                                                            </Button>
                                                        )}

                                                        <Button
                                                            size="sm"
                                                            variant="ghost"
                                                            className="h-8 w-8 p-0 text-red-500 hover:bg-red-500/10 hover:text-red-400"
                                                            onClick={() => handleEliminateTeam(issue._id, assignment.teamId)}
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    </Card>
                ))}

                {filteredIssues.length === 0 && (
                    <div className="text-center py-12 text-zinc-500">
                        No issues found matching your filters.
                    </div>
                )}
            </div>

            {/* Assign Team Modal */}
            <Modal
                isOpen={showAssignModal}
                onClose={() => setShowAssignModal(false)}
                title="Force Assign Team"
                footer={
                    <>
                        <Button variant="ghost" onClick={() => setShowAssignModal(false)}>Cancel</Button>
                        <Button onClick={handleAssignTeam} disabled={!assignTeamId || isProcessing}>
                            {isProcessing ? "Assigning..." : "Assign Team"}
                        </Button>
                    </>
                }
            >
                <div className="space-y-4">
                    <p className="text-sm text-zinc-400">
                        Select a team to assign to <strong>{selectedIssue?.title}</strong>.
                        This will bypass normal limits.
                    </p>
                    <select
                        value={assignTeamId}
                        onChange={(e) => setAssignTeamId(e.target.value)}
                        className="flex h-10 w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                    >
                        <option value="" disabled>Select a team...</option>
                        {teams.map(team => (
                            <option key={team._id} value={team._id}>
                                {team.teamName} ({team.teamId})
                            </option>
                        ))}
                    </select>
                </div>
            </Modal>

            {/* Review PR Modal */}
            <Modal
                isOpen={showReviewModal}
                onClose={() => setShowReviewModal(false)}
                title="Review Pull Request"
                footer={
                    <>
                        <Button variant="ghost" onClick={() => setShowReviewModal(false)}>Cancel</Button>
                        <Button onClick={handleReviewPR} disabled={!reviewAction || isProcessing}>
                            {isProcessing ? "Processing..." : "Submit Review"}
                        </Button>
                    </>
                }
            >
                <div className="space-y-4">
                    <div className="p-3 bg-zinc-900 rounded-lg border border-zinc-800 text-sm mb-4">
                        <div className="flex justify-between mb-1">
                            <span className="text-zinc-400">Team:</span>
                            <span className="font-medium text-zinc-200">{teams.find(t => t._id === selectedTeam?.teamId)?.teamName}</span>
                        </div>
                        <div className="flex justify-between items-center text-blue-400">
                            <span className="text-zinc-400">PR URL:</span>
                            <a href={selectedTeam?.prUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:underline truncate max-w-[200px]">
                                {selectedTeam?.prUrl} <ExternalLink className="h-3 w-3" />
                            </a>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-sm font-medium text-zinc-300">Review Notes</label>
                        <textarea
                            placeholder="Add feedback for the team..."
                            value={reviewNotes}
                            onChange={(e) => setReviewNotes(e.target.value)}
                            className="flex min-h-[80px] w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-2">
                        <Button
                            variant={reviewAction === 'reject' ? 'destructive' : 'outline'}
                            className={`border-red-500/50 hover:bg-red-950/30 hover:text-red-400 ${reviewAction === 'reject' ? 'bg-red-600 text-white' : ''}`}
                            onClick={() => setReviewAction('reject')}
                        >
                            <XCircle className="h-4 w-4 mr-2" />
                            Reject (Fail)
                        </Button>
                        <Button
                            variant={reviewAction === 'approve' ? 'default' : 'outline'}
                            className={`border-green-500/50 hover:bg-green-950/30 hover:text-green-400 ${reviewAction === 'approve' ? 'bg-green-600 text-white' : ''}`}
                            onClick={() => setReviewAction('approve')}
                        >
                            <CheckCircle2 className="h-4 w-4 mr-2" />
                            Approve (Pass)
                        </Button>
                    </div>
                    {reviewAction === 'reject' && (
                        <p className="text-xs text-red-400 mt-2">
                            Warning: Rejecting will FAIL the PR, award negative points, and remove the team from the issue.
                        </p>
                    )}
                </div>
            </Modal>
        </div>
    );
};

export default IssueManagement;
