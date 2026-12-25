import { useState, useEffect } from "react";
import {
  BarChart2,
  Users,
  FileText,
  GitBranch,
  FileCheck,
  Trophy,
  TrendingUp,
  TrendingDown,
  Calendar,
  RefreshCw,
  Download,
  Activity,
  PieChart,
} from "lucide-react";
import { useEvent } from "../context/EventContext";
import { useToast } from "../context/ToastContext";
import { Button } from "../components/ui/button";
import {
  LoadingSpinner,
  LoadingSkeleton,
} from "../components/common/LoadingState";
import { analyticsApi } from "../api/analytics";

const Analytics = () => {
  const { selectedEvent, eventSlug, events } = useEvent();
  const { error: showError } = useToast();

  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [quizStats, setQuizStats] = useState(null);
  const [timeRange, setTimeRange] = useState("all");

  // Fetch analytics
  useEffect(() => {
    fetchAnalytics();
  }, [eventSlug, timeRange]);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const overviewRes = await analyticsApi.getOverview();
      // Backend returns data under 'stats' key
      setStats(overviewRes.data?.stats || overviewRes.data || {});
      // Quiz stats require a specific quiz ID, skip for now
      setQuizStats(null);
    } catch (err) {
      console.error("Analytics error:", err);
      showError("Failed to fetch analytics");
    } finally {
      setLoading(false);
    }
  };

  // Calculate percentage change (mock)
  const getChange = (current, previous) => {
    if (!previous || previous === 0) return { value: 0, isPositive: true };
    const change = ((current - previous) / previous) * 100;
    return { value: Math.abs(change).toFixed(1), isPositive: change >= 0 };
  };

  // Stat Card Component
  const StatCard = ({
    icon: _Icon,
    label,
    value,
    subValue,
    change,
    color = "accent",
    large = false,
  }) => (
    <div
      className={`bg-card border border-border rounded-xl p-${large ? 6 : 5} transition-all hover:shadow-lg hover:border-border/80`}
    >
      <div className="flex items-start justify-between">
        <div
          className={`w-${large ? 14 : 12} h-${large ? 14 : 12} rounded-xl bg-${color}-500/20 flex items-center justify-center`}
        >
          <_Icon
            className={`h-${large ? 7 : 6} w-${large ? 7 : 6} text-${color}-400`}
          />
        </div>
        {change && (
          <div
            className={`flex items-center gap-1 text-xs ${change.isPositive ? "text-green-400" : "text-red-400"}`}
          >
            {change.isPositive ? (
              <TrendingUp className="h-3 w-3" />
            ) : (
              <TrendingDown className="h-3 w-3" />
            )}
            {change.value}%
          </div>
        )}
      </div>
      <div className="mt-4">
        <p
          className={`text-${large ? "4xl" : "3xl"} font-bold text-foreground`}
        >
          {value}
        </p>
        <p className="text-sm text-muted-foreground mt-1">{label}</p>
        {subValue && (
          <p className="text-xs text-muted-foreground/70 mt-1">{subValue}</p>
        )}
      </div>
    </div>
  );

  // Progress Bar Component
  const ProgressBar = ({ label, value, max, color = "accent" }) => {
    const percentage = max > 0 ? (value / max) * 100 : 0;
    return (
      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">{label}</span>
          <span className="text-foreground font-medium">
            {value} / {max}
          </span>
        </div>
        <div className="h-2 bg-secondary rounded-full overflow-hidden">
          <div
            className={`h-full bg-${color}-500 rounded-full transition-all duration-500`}
            style={{ width: `${percentage}%` }}
          />
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <LoadingSkeleton className="h-8 w-32" />
          <LoadingSkeleton className="h-10 w-32" />
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <LoadingSkeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <LoadingSkeleton className="h-64 rounded-xl" />
          <LoadingSkeleton className="h-64 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Analytics</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {selectedEvent
              ? `Statistics for ${selectedEvent.title}`
              : "Overview of all events"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value)}
            className="px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
          >
            <option value="all">All Time</option>
            <option value="week">This Week</option>
            <option value="month">This Month</option>
            <option value="year">This Year</option>
          </select>
          <Button variant="outline" onClick={fetchAnalytics}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Overview Stats */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Calendar}
          label="Total Events"
          value={events?.length || 0}
          subValue={`${events?.filter((e) => e.status === "active").length || 0} active`}
          color="blue"
        />
        <StatCard
          icon={Users}
          label="Total Teams"
          value={stats?.totalTeams || 0}
          subValue={`${stats?.activeTeams || 0} active`}
          change={getChange(stats?.totalTeams, stats?.previous_teams)}
          color="green"
        />
        <StatCard
          icon={FileText}
          label="Total Quizzes"
          value={stats?.totalQuizzes || 0}
          subValue={`${stats?.liveQuizzes || 0} live, ${stats?.staticQuizzes || 0} static`}
          color="purple"
        />
        <StatCard
          icon={Activity}
          label="Total Submissions"
          value={stats?.totalSubmissions || 0}
          subValue={`Avg score: ${(stats?.globalAvgScore || 0).toFixed(1)}%`}
          color="orange"
        />
      </div>

      {/* Competition Progress */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Round Progress */}
        <div className="bg-card border border-border rounded-xl p-6">
          <h3 className="font-semibold text-foreground mb-6 flex items-center gap-2">
            <Trophy className="h-5 w-5 text-[rgb(var(--accent-rgb))]" />
            Competition Progress
          </h3>
          <div className="space-y-6">
            <div className="p-4 bg-secondary/30 rounded-xl">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center">
                    <FileText className="h-4 w-4 text-blue-400" />
                  </div>
                  <span className="font-medium text-foreground">
                    Round 1: Quizzes
                  </span>
                </div>
                <span className="text-sm text-muted-foreground">
                  {stats?.quiz_completion_rate || 0}%
                </span>
              </div>
              <div className="h-2 bg-secondary rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-500 rounded-full transition-all duration-500"
                  style={{ width: `${stats?.quiz_completion_rate || 0}%` }}
                />
              </div>
            </div>

            <div className="p-4 bg-secondary/30 rounded-xl">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-green-500/20 flex items-center justify-center">
                    <GitBranch className="h-4 w-4 text-green-400" />
                  </div>
                  <span className="font-medium text-foreground">
                    Round 2: Issues
                  </span>
                </div>
                <span className="text-sm text-muted-foreground">
                  {stats?.issue_completion_rate || 0}%
                </span>
              </div>
              <div className="h-2 bg-secondary rounded-full overflow-hidden">
                <div
                  className="h-full bg-green-500 rounded-full transition-all duration-500"
                  style={{ width: `${stats?.issue_completion_rate || 0}%` }}
                />
              </div>
            </div>

            <div className="p-4 bg-secondary/30 rounded-xl">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-purple-500/20 flex items-center justify-center">
                    <FileCheck className="h-4 w-4 text-purple-400" />
                  </div>
                  <span className="font-medium text-foreground">
                    Round 3: Projects
                  </span>
                </div>
                <span className="text-sm text-muted-foreground">
                  {stats?.project_completion_rate || 0}%
                </span>
              </div>
              <div className="h-2 bg-secondary rounded-full overflow-hidden">
                <div
                  className="h-full bg-purple-500 rounded-full transition-all duration-500"
                  style={{ width: `${stats?.project_completion_rate || 0}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Quiz Analytics */}
        <div className="bg-card border border-border rounded-xl p-6">
          <h3 className="font-semibold text-foreground mb-6 flex items-center gap-2">
            <BarChart2 className="h-5 w-5 text-[rgb(var(--accent-rgb))]" />
            Quiz Performance
          </h3>
          {quizStats ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-secondary/30 rounded-xl text-center">
                  <p className="text-3xl font-bold text-foreground">
                    {quizStats.average_score?.toFixed(1) || 0}%
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Average Score
                  </p>
                </div>
                <div className="p-4 bg-secondary/30 rounded-xl text-center">
                  <p className="text-3xl font-bold text-foreground">
                    {quizStats.participation_rate?.toFixed(1) || 0}%
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Participation Rate
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-secondary/30 rounded-xl text-center">
                  <p className="text-3xl font-bold text-green-400">
                    {quizStats.highest_score || 0}%
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Highest Score
                  </p>
                </div>
                <div className="p-4 bg-secondary/30 rounded-xl text-center">
                  <p className="text-3xl font-bold text-red-400">
                    {quizStats.lowest_score || 0}%
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Lowest Score
                  </p>
                </div>
              </div>
              <div className="pt-4 border-t border-border">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Total Attempts</span>
                  <span className="font-semibold text-foreground">
                    {quizStats.total_attempts || 0}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-48 text-muted-foreground">
              <PieChart className="h-12 w-12 mb-3 opacity-50" />
              <p className="text-sm">Select an event to view quiz analytics</p>
            </div>
          )}
        </div>
      </div>

      {/* Detailed Stats */}
      <div className="grid gap-6 md:grid-cols-3">
        {/* Issues Stats */}
        <div className="bg-card border border-border rounded-xl p-6">
          <h3 className="font-semibold text-foreground mb-4 flex items-center gap-2">
            <GitBranch className="h-5 w-5 text-green-400" />
            Issues Overview
          </h3>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Total Issues</span>
              <span className="font-bold text-foreground">
                {stats?.total_issues || 0}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Open</span>
              <span className="text-green-400">{stats?.open_issues || 0}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">In Progress</span>
              <span className="text-yellow-400">
                {stats?.in_progress_issues || 0}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Completed</span>
              <span className="text-blue-400">
                {stats?.completed_issues || 0}
              </span>
            </div>
            <div className="pt-4 border-t border-border">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">PRs Reviewed</span>
                <span className="font-bold text-[rgb(var(--accent-rgb))]">
                  {stats?.prs_reviewed || 0}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Submissions Stats */}
        <div className="bg-card border border-border rounded-xl p-6">
          <h3 className="font-semibold text-foreground mb-4 flex items-center gap-2">
            <FileCheck className="h-5 w-5 text-purple-400" />
            Submissions Overview
          </h3>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Total Submissions</span>
              <span className="font-bold text-foreground">
                {stats?.total_project_submissions || 0}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Pending Review</span>
              <span className="text-yellow-400">
                {stats?.pending_submissions || 0}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Approved</span>
              <span className="text-green-400">
                {stats?.approved_submissions || 0}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Rejected</span>
              <span className="text-red-400">
                {stats?.rejected_submissions || 0}
              </span>
            </div>
            <div className="pt-4 border-t border-border">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Average Score</span>
                <span className="font-bold text-[rgb(var(--accent-rgb))]">
                  {stats?.average_submission_score?.toFixed(1) || 0}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Team Activity */}
        <div className="bg-card border border-border rounded-xl p-6">
          <h3 className="font-semibold text-foreground mb-4 flex items-center gap-2">
            <Users className="h-5 w-5 text-blue-400" />
            Team Activity
          </h3>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Active Teams</span>
              <span className="font-bold text-foreground">
                {stats?.active_teams || 0}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">
                Teams with Submissions
              </span>
              <span className="text-green-400">
                {stats?.teams_with_submissions || 0}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Teams with PRs</span>
              <span className="text-purple-400">
                {stats?.teams_with_prs || 0}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Inactive Teams</span>
              <span className="text-muted-foreground/70">
                {stats?.inactive_teams || 0}
              </span>
            </div>
            <div className="pt-4 border-t border-border">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Avg Points/Team</span>
                <span className="font-bold text-[rgb(var(--accent-rgb))]">
                  {stats?.average_team_points?.toFixed(0) || 0}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-card border border-border rounded-xl p-6">
        <h3 className="font-semibold text-foreground mb-4">Quick Actions</h3>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" size="sm">
            <Download className="h-4 w-4 mr-2" />
            Export Report
          </Button>
          <Button variant="outline" size="sm">
            <Users className="h-4 w-4 mr-2" />
            Team Leaderboard
          </Button>
          <Button variant="outline" size="sm">
            <FileText className="h-4 w-4 mr-2" />
            Quiz Results
          </Button>
          <Button variant="outline" size="sm">
            <Trophy className="h-4 w-4 mr-2" />
            Final Rankings
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Analytics;
