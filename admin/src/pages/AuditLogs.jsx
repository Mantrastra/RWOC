import { useState, useEffect } from "react";
import {
  ScrollText,
  Search,
  Filter,
  RefreshCw,
  User,
  Calendar,
  Clock,
  ChevronDown,
  ChevronUp,
  Eye,
  Activity,
  Shield,
  Edit,
  Trash2,
  Plus,
  LogIn,
  LogOut,
  Settings,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Button } from "../components/ui/button";
import Modal from "../components/common/Modal";
import {
  LoadingSpinner,
  LoadingSkeleton,
} from "../components/common/LoadingState";
import EmptyState from "../components/common/EmptyState";
import { adminApi } from "../api/admin";

const AuditLogs = () => {
  const { isSuperAdmin } = useAuth();
  const { error: showError } = useToast();

  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [actionFilter, setActionFilter] = useState("all");
  const [expandedLog, setExpandedLog] = useState(null);
  const [isDetailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedLog, setSelectedLog] = useState(null);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
    hasPrev: false,
    hasNext: false,
  });

  // Fetch logs
  useEffect(() => {
    fetchLogs(pagination.page, pagination.limit);
  }, [pagination.page, pagination.limit]);

  const fetchLogs = async (
    page = pagination.page,
    limit = pagination.limit,
  ) => {
    setLoading(true);
    try {
      const response = await adminApi.getAuditLogs(page, limit);
      // Backend returns { success, data: [...logs], total, totalPages, page, limit, hasPrev, hasNext }
      const logsData = response.data?.data || [];
      const total = Number(response.data?.total ?? 0);
      const effectiveLimit = Number(response.data?.limit ?? limit) || limit;
      const effectivePage = Number(response.data?.page ?? page) || 1;
      const totalPages =
        response.data?.totalPages ??
        (total > 0 ? Math.ceil(total / effectiveLimit) : 0);
      setLogs(Array.isArray(logsData) ? logsData : []);
      setPagination((prev) => ({
        ...prev,
        page: effectivePage,
        limit: effectiveLimit,
        total,
        totalPages,
        hasPrev: response.data?.hasPrev ?? effectivePage > 1,
        hasNext:
          response.data?.hasNext ??
          (totalPages > 0 && effectivePage < totalPages),
      }));
    } catch (err) {
      console.error("Audit logs error:", err);
      showError("Failed to fetch audit logs");
    } finally {
      setLoading(false);
    }
  };

  // Filter logs by action and search
  const filteredLogs = logs.filter((log) => {
    const matchesAction =
      actionFilter === "all" ||
      String(log.action ?? "").toLowerCase() === actionFilter.toLowerCase();
    const query = searchTerm.trim().toLowerCase();
    if (!query) return matchesAction;
    const matchesSearch =
      String(log.adminEmail ?? "").toLowerCase().includes(query) ||
      String(log.action ?? "").toLowerCase().includes(query) ||
      String(log.resource ?? "").toLowerCase().includes(query) ||
      String(log.details?.description ?? "").toLowerCase().includes(query);
    return matchesAction && matchesSearch;
  });

  // Format date
  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    return new Date(dateString).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // Format relative time
  const formatRelativeTime = (dateString) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return formatDate(dateString);
  };

  // Get action icon
  const getActionIcon = (action) => {
    switch (action?.toLowerCase()) {
      case "create":
      case "created":
        return <Plus className="h-4 w-4" />;
      case "update":
      case "updated":
        return <Edit className="h-4 w-4" />;
      case "delete":
      case "deleted":
        return <Trash2 className="h-4 w-4" />;
      case "login":
        return <LogIn className="h-4 w-4" />;
      case "logout":
        return <LogOut className="h-4 w-4" />;
      case "settings":
        return <Settings className="h-4 w-4" />;
      default:
        return <Activity className="h-4 w-4" />;
    }
  };

  // Get action color
  const getActionColor = (action) => {
    switch (action?.toLowerCase()) {
      case "create":
      case "created":
        return "bg-green-500/20 text-green-400 border-green-500/30";
      case "update":
      case "updated":
        return "bg-blue-500/20 text-blue-400 border-blue-500/30";
      case "delete":
      case "deleted":
        return "bg-red-500/20 text-red-400 border-red-500/30";
      case "login":
        return "bg-purple-500/20 text-purple-400 border-purple-500/30";
      case "logout":
        return "bg-orange-500/20 text-orange-400 border-orange-500/30";
      default:
        return "bg-gray-500/20 text-gray-400 border-gray-500/30";
    }
  };

  // Open detail modal
  const handleViewDetail = (log) => {
    setSelectedLog(log);
    setDetailModalOpen(true);
  };

  // Toggle expanded
  const toggleExpanded = (logId) => {
    setExpandedLog(expandedLog === logId ? null : logId);
  };

  // Handle page change
  const handlePageChange = (newPage) => {
    const maxPage = Math.max(1, pagination.totalPages);
    if (!loading && newPage >= 1 && newPage <= maxPage) {
      setPagination((prev) => ({ ...prev, page: newPage }));
    }
  };

  if (loading && logs.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <LoadingSkeleton className="h-8 w-32" />
          <LoadingSkeleton className="h-10 w-32" />
        </div>
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <LoadingSkeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Audit Logs</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Track all administrative actions
          </p>
        </div>
        <Button variant="outline" onClick={() => fetchLogs()} disabled={loading}>
          <RefreshCw
            className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search logs..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPagination((prev) =>
                prev.page === 1 ? prev : { ...prev, page: 1 },
              );
            }}
            className="w-full pl-10 pr-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
          />
        </div>
        <select
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPagination((prev) => ({ ...prev, page: 1 }));
          }}
          className="px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
        >
          <option value="all">All Actions</option>
          <option value="create">Create</option>
          <option value="update">Update</option>
          <option value="delete">Delete</option>
          <option value="login">Login</option>
          <option value="logout">Logout</option>
        </select>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center">
              <ScrollText className="h-5 w-5 text-blue-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">
                {pagination.total}
              </p>
              <p className="text-xs text-muted-foreground">Total Logs</p>
            </div>
          </div>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-green-500/20 flex items-center justify-center">
              <Plus className="h-5 w-5 text-green-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">
                {
                  logs.filter((l) => l.action?.toLowerCase().includes("create"))
                    .length
                }
              </p>
              <p className="text-xs text-muted-foreground">Creates</p>
            </div>
          </div>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-yellow-500/20 flex items-center justify-center">
              <Edit className="h-5 w-5 text-yellow-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">
                {
                  logs.filter((l) => l.action?.toLowerCase().includes("update"))
                    .length
                }
              </p>
              <p className="text-xs text-muted-foreground">Updates</p>
            </div>
          </div>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/20 flex items-center justify-center">
              <Trash2 className="h-5 w-5 text-red-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">
                {
                  logs.filter((l) => l.action?.toLowerCase().includes("delete"))
                    .length
                }
              </p>
              <p className="text-xs text-muted-foreground">Deletes</p>
            </div>
          </div>
        </div>
      </div>

      {/* Logs List */}
      {filteredLogs.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title="No Audit Logs"
          description="No logs match your current filters."
        />
      ) : (
        <div className="space-y-3">
          {filteredLogs.map((log) => (
            <div
              key={log._id}
              className="bg-card border border-border rounded-xl overflow-hidden transition-all hover:border-border/80"
            >
              {/* Main Row */}
              <div className="p-4 flex items-center gap-4">
                {/* Action Badge */}
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border ${getActionColor(log.action)}`}
                >
                  {getActionIcon(log.action)}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-md text-xs font-medium border ${getActionColor(log.action)}`}
                    >
                      {log.action?.toUpperCase()}
                    </span>
                    <span className="text-sm font-medium text-foreground">
                      {log.resource}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground mt-1 line-clamp-1">
                    {log.details?.description ||
                      `${log.action} on ${log.resource}`}
                  </p>
                </div>

                {/* Admin & Time */}
                <div className="hidden md:flex flex-col items-end gap-1 flex-shrink-0">
                  <div className="flex items-center gap-2 text-sm">
                    <User className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="text-foreground">
                      {log.adminEmail || "System"}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {formatRelativeTime(log.createdAt)}
                  </span>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleViewDetail(log)}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleExpanded(log._id)}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    {expandedLog === log._id ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>

              {/* Expanded Details */}
              {expandedLog === log._id && (
                <div className="px-4 pb-4 pt-2 border-t border-border bg-secondary/20">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-muted-foreground" />
                        <span className="text-muted-foreground">Admin:</span>
                        <span className="text-foreground">
                          {log.adminEmail || "System"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Shield className="h-4 w-4 text-muted-foreground" />
                        <span className="text-muted-foreground">Admin ID:</span>
                        <span className="text-foreground font-mono text-xs">
                          {log.adminId || "N/A"}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-muted-foreground" />
                        <span className="text-muted-foreground">Date:</span>
                        <span className="text-foreground">
                          {formatDate(log.createdAt)}
                        </span>
                      </div>
                      {log.ipAddress && (
                        <div className="flex items-center gap-2">
                          <Activity className="h-4 w-4 text-muted-foreground" />
                          <span className="text-muted-foreground">IP:</span>
                          <span className="text-foreground font-mono text-xs">
                            {log.ipAddress}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                  {log.details && Object.keys(log.details).length > 0 && (
                    <div className="mt-4 pt-4 border-t border-border">
                      <p className="text-xs text-muted-foreground mb-2">
                        Details:
                      </p>
                      <pre className="text-xs bg-background p-3 rounded-lg overflow-x-auto text-foreground">
                        {JSON.stringify(log.details, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between pt-4">
          <p className="text-sm text-muted-foreground">
            Page {pagination.page} of {pagination.totalPages} (
            {pagination.total} total)
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handlePageChange(pagination.page - 1)}
              disabled={loading || pagination.page <= 1 || !pagination.hasPrev}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handlePageChange(pagination.page + 1)}
              disabled={
                loading ||
                pagination.page >= pagination.totalPages ||
                !pagination.hasNext
              }
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title="Log Details"
        size="lg"
      >
        {selectedLog && (
          <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center gap-4">
              <div
                className={`w-12 h-12 rounded-xl flex items-center justify-center border ${getActionColor(selectedLog.action)}`}
              >
                {getActionIcon(selectedLog.action)}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-medium border ${getActionColor(selectedLog.action)}`}
                  >
                    {selectedLog.action?.toUpperCase()}
                  </span>
                  <span className="font-semibold text-foreground">
                    {selectedLog.resource}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  {selectedLog.details?.description ||
                    `${selectedLog.action} on ${selectedLog.resource}`}
                </p>
              </div>
            </div>

            {/* Details */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Admin</p>
                <p className="text-foreground">
                  {selectedLog.adminEmail || "System"}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Admin ID</p>
                <p className="text-foreground font-mono text-sm">
                  {selectedLog.adminId || "N/A"}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Timestamp</p>
                <p className="text-foreground">
                  {formatDate(selectedLog.createdAt)}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">IP Address</p>
                <p className="text-foreground font-mono text-sm">
                  {selectedLog.ipAddress || "N/A"}
                </p>
              </div>
            </div>

            {/* Resource ID */}
            {selectedLog.resourceId && (
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Resource ID</p>
                <p className="text-foreground font-mono text-sm bg-secondary/50 px-3 py-2 rounded-lg">
                  {selectedLog.resourceId}
                </p>
              </div>
            )}

            {/* Details */}
            {selectedLog.details &&
              Object.keys(selectedLog.details).length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground">Details</p>
                  <pre className="text-xs bg-secondary/50 p-4 rounded-xl overflow-x-auto text-foreground">
                    {JSON.stringify(selectedLog.details, null, 2)}
                  </pre>
                </div>
              )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default AuditLogs;
