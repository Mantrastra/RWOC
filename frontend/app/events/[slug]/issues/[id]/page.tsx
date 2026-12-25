// @ts-nocheck
'use client';

import { motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle,
  ExternalLink,
  Github,
  Loader2,
  Send,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { Button } from '../../../../../components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../../../../components/ui/card';
import { Input } from '../../../../../components/ui/input';
import { issuesApi } from '../../../../../lib/issues';

const difficultyConfig = {
  low: { label: 'Low', color: 'bg-green-600', points: 10 },
  moderate: { label: 'Moderate', color: 'bg-yellow-600', points: 25 },
  high: { label: 'High', color: 'bg-red-600', points: 50 },
};

const statusConfig = {
  open: { label: 'Open', color: 'bg-green-600' },
  assigned: { label: 'Assigned', color: 'bg-blue-600' },
  in_progress: { label: 'In Progress', color: 'bg-yellow-600' },
  resolved: { label: 'Resolved', color: 'bg-purple-600' },
  closed: { label: 'Closed', color: 'bg-neutral-600' },
};

export default function IssueDetailPage({ params }) {
  const unwrappedParams = use(params);
  const { slug, id } = unwrappedParams;
  const [issue, setIssue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [prUrl, setPrUrl] = useState('');
  const [team, setTeam] = useState(null);
  const [isAssigned, setIsAssigned] = useState(false);
  const [isWaiting, setIsWaiting] = useState(false);

  const fetchIssue = async (withLoading = false) => {
    if (withLoading) {
      setLoading(true);
    }

    try {
      const response = await issuesApi.getById(slug, id);
      const data = response.data?.data || response.data;
      const issueData = data.issue || data;
      if (issueData) {
        setIssue(issueData);
      }
      setIsAssigned(!!data.isAssigned);
      setIsWaiting(!!data.isWaiting);
    } catch (err) {
      console.error('Failed to fetch issue:', err);
      setError('Failed to load issue');
    } finally {
      if (withLoading) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    const token = localStorage.getItem('teamToken');
    const storedTeam = localStorage.getItem('team');

    if (!token) {
      window.location.href = `/events/${slug}/login`;
      return;
    }

    if (storedTeam) {
      try {
        setTeam(JSON.parse(storedTeam));
      } catch (e) { }
    }

    fetchIssue(true);
  }, [slug, id]);

  const handleRequestIssue = async () => {
    setActionLoading(true);
    setError(null);
    setSuccess(null);

    try {
      await issuesApi.request(slug, id);
      setIsAssigned(true);
      setIsWaiting(false);
      await fetchIssue(false);
      setSuccess('Issue assigned to your team!');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to request issue');
    } finally {
      setActionLoading(false);
    }
  };

  const handleWithdraw = async () => {
    setActionLoading(true);
    setError(null);
    setSuccess(null);

    try {
      await issuesApi.withdraw(slug, id);
      setIsAssigned(false);
      setIsWaiting(false);
      await fetchIssue(false);
      setSuccess('Withdrawn from issue');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to withdraw');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitPR = async e => {
    e.preventDefault();
    if (!prUrl.trim()) {
      setError('Please enter a PR URL');
      return;
    }

    setActionLoading(true);
    setError(null);
    setSuccess(null);

    try {
      await issuesApi.submitPR(slug, id, {
        prUrl: prUrl.trim(),
      });
      await fetchIssue(false);
      setSuccess('PR submitted successfully! Awaiting review.');
      setPrUrl('');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to submit PR');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-green-400" />
      </div>
    );
  }

  if (error && !issue) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4">
        <AlertCircle className="w-16 h-16 text-red-400 mb-4" />
        <h1 className="text-2xl font-bold text-white mb-2">Issue Not Found</h1>
        <p className="text-neutral-400 mb-6">{error}</p>
        <Link href={`/events/${slug}/issues`}>
          <Button>Back to Issues</Button>
        </Link>
      </div>
    );
  }

  const diffConfig =
    difficultyConfig[issue?.difficulty] || difficultyConfig.low;
  const statConfig = statusConfig[issue?.status] || statusConfig.open;

  // Use backend flags if available, fallback to local logic
  // Exclude rejected and approved teams - they're no longer "assigned"
  const isAssignedToTeam = isAssigned || (
    team &&
    issue?.assignedTeams?.some(
      t => (t.teamId === team._id || t.teamId === team.id) &&
        !['withdrawn', 'eliminated', 'rejected', 'approved'].includes(t.status)
    )
  );

  // Check if team was rejected from this issue (for showing message)
  const wasRejected = team && issue?.assignedTeams?.some(
    t => (t.teamId === team._id || t.teamId === team.id) && t.status === 'rejected'
  );

  // Check if team already completed this issue
  const alreadyCompleted = team && issue?.assignedTeams?.some(
    t => (t.teamId === team._id || t.teamId === team.id) && t.status === 'approved'
  );

  // Detailed status counts (excluding withdrawn and eliminated)
  const approvedCount = issue?.assignedTeams?.filter(t => t.status === 'approved').length || 0;
  const rejectedCount = issue?.assignedTeams?.filter(t => t.status === 'rejected').length || 0;
  const workingCount = issue?.assignedTeams?.filter(
    t => ['pending', 'working', 'submitted'].includes(t.status)
  ).length || 0;

  // Active assignments are those currently "taking up a slot" (pending, working, submitted)
  const activeAssignments = workingCount;

  const canRequest =
    (issue?.status === 'open' || issue?.status === 'in_progress') &&
    !isAssignedToTeam &&
    !isWaiting &&
    !wasRejected &&
    !alreadyCompleted &&
    activeAssignments < (issue?.maxAssignees || issue?.maxTeams || 3);
  // Only allow withdraw/submitPR for active assignments (not rejected/approved)
  const canWithdraw = isAssignedToTeam && issue?.status !== 'resolved';
  const canSubmitPR = isAssignedToTeam && issue?.status !== 'resolved';

  return (
    <div className="relative min-h-screen py-8 px-4">
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute inset-0 bg-gradient-to-b from-black via-neutral-950 to-black" />
      </div>

      <div className="relative z-10 container max-w-4xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <Link
            href={`/events/${slug}/issues`}
            className="text-green-400 hover:text-green-300 text-sm mb-2 inline-block"
          >
            ← Back to Issues
          </Link>
          <div className="flex items-start gap-4 mb-4">
            <div className="flex-1">
              <h1 className="text-3xl font-bold text-white mb-2">
                {issue?.title}
              </h1>
              <div className="flex flex-wrap gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-sm font-medium text-white ${diffConfig.color}`}
                >
                  {diffConfig.label} - {diffConfig.points} pts
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-sm font-medium text-white ${statConfig.color}`}
                >
                  {statConfig.label}
                </span>
                {isWaiting && (
                  <span className="px-3 py-1 rounded-full text-sm font-medium bg-yellow-500/20 text-yellow-400 border border-yellow-500/30">
                    In Waiting List
                  </span>
                )}
                {isAssigned && (
                  <span className="px-3 py-1 rounded-full text-sm font-medium bg-green-500/20 text-green-400 border border-green-500/30">
                    Assigned to You
                  </span>
                )}
              </div>
            </div>
          </div>
        </motion.div>

        {/* Success/Error Messages */}
        {success && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 p-4 rounded-xl bg-green-500/10 border border-green-500/20 flex items-center gap-3"
          >
            <CheckCircle className="w-5 h-5 text-green-400" />
            <p className="text-green-400">{success}</p>
          </motion.div>
        )}

        {error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center gap-3"
          >
            <AlertCircle className="w-5 h-5 text-red-400" />
            <p className="text-red-400">{error}</p>
          </motion.div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Description */}
            <Card>
              <CardHeader>
                <CardTitle>Description</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-neutral-300 whitespace-pre-wrap">
                  {issue?.description || 'No description provided'}
                </p>
              </CardContent>
            </Card>

            {/* Repository Link */}
            {issue?.repositoryUrl && (
              <Card>
                <CardHeader>
                  <CardTitle>Repository</CardTitle>
                </CardHeader>
                <CardContent>
                  <a
                    href={issue.repositoryUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-cyan-400 hover:text-cyan-300"
                  >
                    <Github className="w-5 h-5" />
                    View on GitHub
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </CardContent>
              </Card>
            )}

            {/* Submit PR */}
            {canSubmitPR && (
              <Card className="border-green-500/20">
                <CardHeader>
                  <CardTitle>Submit Pull Request</CardTitle>
                  <CardDescription>
                    Submit your PR URL for review
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSubmitPR} className="space-y-4">
                    <Input
                      placeholder="https://github.com/repo/pull/123"
                      value={prUrl}
                      onChange={e => setPrUrl(e.target.value)}
                      required
                    />
                    <Button
                      type="submit"
                      disabled={actionLoading}
                      className="w-full"
                    >
                      {actionLoading ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Submitting...
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4 mr-2" />
                          Submit PR
                        </>
                      )}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Actions */}
            <Card>
              <CardHeader>
                <CardTitle>Actions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {canRequest && (
                  <Button
                    onClick={handleRequestIssue}
                    disabled={actionLoading}
                    className="w-full"
                  >
                    {actionLoading ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <UserCheck className="w-4 h-4 mr-2" />
                    )}
                    Request Issue
                  </Button>
                )}

                {canWithdraw && (
                  <Button
                    onClick={handleWithdraw}
                    disabled={actionLoading}
                    variant="outline"
                    className="w-full"
                  >
                    {actionLoading ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <UserMinus className="w-4 h-4 mr-2" />
                    )}
                    Withdraw
                  </Button>
                )}
              </CardContent>
            </Card>

            {/* Assigned Teams */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="w-5 h-5" />
                  Assigned Teams
                </CardTitle>
              </CardHeader>
              <CardContent>
                {issue?.assignedTeams?.length > 0 ? (
                  <div className="space-y-2">
                    {issue.assignedTeams.map((t, idx) => (
                      <div
                        key={idx}
                        className="p-2 rounded-lg bg-neutral-800 text-sm text-neutral-300"
                      >
                        {t.teamName || t.name || 'Unknown Team'}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-neutral-500 text-sm">
                    No teams assigned yet
                  </p>
                )}
                <div className="space-y-1 mt-3 pt-3 border-t border-neutral-800">
                  <div className="flex justify-between text-xs">
                    <span className="text-neutral-400">Assignment Slots</span>
                    <span className="text-white font-medium">
                      {activeAssignments} / {issue?.maxAssignees || issue?.maxTeams || 3} working
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-neutral-400">Approved Solutions</span>
                    <span className="text-green-400 font-medium">{approvedCount}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-neutral-400">Rejected Attempts</span>
                    <span className="text-red-400 font-medium">{rejectedCount}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
