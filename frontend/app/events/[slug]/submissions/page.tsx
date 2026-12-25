// @ts-nocheck
'use client';

import { motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle,
  FileText,
  Loader2,
  Save,
  Send,
} from 'lucide-react';
import Link from 'next/link';
import { use, useEffect, useState } from 'react';
import { Spotlight } from '../../../../components/ui/aceternity';
import { Button } from '../../../../components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../../../../components/ui/card';
import { Input } from '../../../../components/ui/input';
import { useAuth } from '../../../../context/AuthContext';
import { submissionsApi } from '../../../../lib/submissions';
import { eventsApi } from '../../../../lib/events';

const statusConfig = {
  draft: { label: 'Draft', color: 'bg-neutral-600', icon: FileText },
  pending: { label: 'Pending Review', color: 'bg-yellow-600', icon: Send },
  reviewing: { label: 'Under Review', color: 'bg-blue-600', icon: FileText },
  approved: { label: 'Approved', color: 'bg-green-600', icon: CheckCircle },
  rejected: { label: 'Rejected', color: 'bg-red-600', icon: AlertCircle },
};

export default function SubmissionsPage({ params }) {
  const unwrappedParams = use(params);
  const { slug } = unwrappedParams;
  const { team, isAuthenticated } = useAuth();
  const [submission, setSubmission] = useState(null);
  const [eventData, setEventData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [isQualifiedForR3, setIsQualifiedForR3] = useState<boolean | null>(null);

  const [formData, setFormData] = useState({
    title: '',
    content: '',
    fileUrl: '',
  });

  // Simplified qualification check - if authenticated, allow access
  // Backend will enforce actual Round 3 restrictions on submissions
  useEffect(() => {
    const fetchData = async () => {
      if (!isAuthenticated) {
        setLoading(false);
        setIsQualifiedForR3(false);
        return;
      }

      // Allow access if authenticated
      setIsQualifiedForR3(true);

      // Fetch existing submission and event data
      try {
        const [subRes, eventRes] = await Promise.all([
          submissionsApi.getTeamSubmission(slug),
          eventsApi.getBySlug(slug)
        ]);

        const data = subRes.data?.data || subRes.data;
        if (data) {
          setSubmission(data);
          setFormData({
            title: data.title || '',
            content: data.content || '',
            fileUrl: data.fileUrl || '',
          });
        }

        const event = eventRes.data?.data ?? eventRes.data;
        setEventData(event);
      } catch (err) {
        // No existing submission or failed event fetch
        console.log('Error fetching initial data:', err);
        // Still try to get event if submission fails
        try {
          const eventRes = await eventsApi.getBySlug(slug);
          setEventData(eventRes.data?.data ?? eventRes.data);
        } catch (e) {
          console.error("Failed to fetch event data:", e);
        }
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [slug, isAuthenticated]);

  const currentRound = eventData?.rounds?.find(
    (r) => r.roundNumber === eventData?.currentRound
  );
  const roundName = currentRound?.name || `Round ${eventData?.currentRound || 3}`;
  // Detect if this is a submission-type round (Round 4 style: just file URL + note)
  const isSimpleSubmission = currentRound?.type === 'submission' || eventData?.currentRound === 4;

  const handleSave = async () => {
    setSaving(true);
    setError(null);

    try {
      if (submission?._id) {
        await submissionsApi.update(slug, submission._id, formData);
      } else {
        const response = await submissionsApi.create(slug, formData);
        setSubmission(response.data?.data || response.data);
      }
      setSuccess('Draft saved successfully');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async () => {
    if (!submission?._id) {
      setError('Please save your draft first');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await submissionsApi.submitForReview(slug, submission._id);
      setSubmission(prev => ({ ...prev, status: 'pending' }));
      setSuccess('Submitted for review!');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to submit');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4">
        <FileText className="w-16 h-16 text-neutral-600 mb-4" />
        <h1 className="text-2xl font-bold text-white mb-2">Login Required</h1>
        <p className="text-neutral-400 mb-6">
          Please login to access submissions
        </p>
        <Link href={`/events/${slug}/login`}>
          <Button>Login to Continue</Button>
        </Link>
      </div>
    );
  }

  // Show loading while checking qualification
  if (isQualifiedForR3 === null) {
    return (
      <div className="relative min-h-screen flex items-center justify-center">
        <div className="absolute inset-0 bg-black" />
        <Loader2 className="w-8 h-8 animate-spin text-orange-400 relative z-10" />
      </div>
    );
  }

  if (!isQualifiedForR3) {
    return (
      <div className="relative min-h-screen flex items-center justify-center p-4">
        <div className="absolute inset-0 bg-black" />
        <Card className="relative z-10 max-w-md border-orange-500/20 bg-neutral-950 overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-orange-600 to-orange-400" />
          <CardHeader className="text-center">
            <div className="w-16 h-16 rounded-full bg-orange-500/10 flex items-center justify-center mx-auto mb-4 border border-orange-500/20">
              <AlertCircle className="w-8 h-8 text-orange-400" />
            </div>
            <CardTitle className="text-2xl font-bold text-white">
              Access Locked
            </CardTitle>
          </CardHeader>
          <CardContent className="text-center space-y-4">
            <p className="text-neutral-400">
              {roundName} is only available to teams who have
              qualified from previous rounds.
            </p>
            <div className="p-3 rounded-lg bg-neutral-900 border border-neutral-800 text-sm text-neutral-500">
              Current Status:{' '}
              <span className="text-orange-400 font-bold uppercase tracking-wider">
                Not Qualified
              </span>
            </div>
          </CardContent>
          <CardFooter>
            <Link href={`/events/${slug}/dashboard`} className="w-full">
              <Button variant="outline" className="w-full">
                Back to Dashboard
              </Button>
            </Link>
          </CardFooter>
        </Card>
      </div>
    );
  }

  const statusInfo = submission
    ? statusConfig[submission.status] || statusConfig.draft
    : null;
  const isSubmitted = submission?.status && submission.status !== 'draft';

  return (
    <div className="relative min-h-screen">
      <section className="relative py-16 overflow-hidden">
        <div className="absolute inset-0">
          <div className="absolute inset-0 bg-black" />
          <Spotlight
            className="-top-40 left-0 md:left-60 md:-top-20"
            fill="rgba(249, 115, 22, 0.05)"
          />
        </div>

        <div className="relative z-10 container max-w-3xl mx-auto px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8"
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-neutral-900/80 border border-neutral-800 mb-6">
              <FileText className="w-4 h-4 text-orange-400" />
              <span className="text-sm text-neutral-300">
                {roundName}
              </span>
            </div>
            <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight mb-4">
              Your Submission
            </h1>
            <p className="text-lg text-neutral-400">
              Submit your project documentation for final evaluation.
            </p>
          </motion.div>

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-orange-400" />
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
            >
              <Card className="border-neutral-800">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle>Documentation Submission</CardTitle>
                      <CardDescription>
                        Write or upload your project documentation
                      </CardDescription>
                    </div>
                    {statusInfo && (
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium text-white ${statusInfo.color}`}
                      >
                        {statusInfo.label}
                      </span>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-6">
                  {isSimpleSubmission ? (
                    <>
                      {/* Simplified form for Round 4 */}
                      {/* File URL */}
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-white/80">
                          File URL{' '}
                          <span className="text-red-400">*</span>
                        </label>
                        <Input
                          value={formData.fileUrl}
                          onChange={e =>
                            setFormData(prev => ({
                              ...prev,
                              fileUrl: e.target.value,
                            }))
                          }
                          placeholder="https://drive.google.com/..., https://github.com/..."
                          disabled={isSubmitted}
                        />
                        <p className="text-xs text-neutral-500">
                          Link to your project writeup, demo video, or documentation
                        </p>
                      </div>

                      {/* Short Note */}
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-white/80">
                          Short Note{' '}
                          <span className="text-neutral-500">(Optional)</span>
                        </label>
                        <textarea
                          value={formData.content}
                          onChange={e =>
                            setFormData(prev => ({
                              ...prev,
                              content: e.target.value,
                            }))
                          }
                          placeholder="Brief description of your submission..."
                          rows={4}
                          disabled={isSubmitted}
                          className="w-full px-4 py-3 rounded-xl bg-neutral-900/50 border border-neutral-800 text-white placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500/50 resize-none"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      {/* Full documentation form for Round 3 */}
                      {/* Title */}
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-white/80">
                          Title
                        </label>
                        <Input
                          value={formData.title}
                          onChange={e =>
                            setFormData(prev => ({
                              ...prev,
                              title: e.target.value,
                            }))
                          }
                          placeholder="Enter submission title"
                          disabled={isSubmitted}
                        />
                      </div>

                      {/* Content */}
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-white/80">
                          Content (Markdown supported)
                        </label>
                        <textarea
                          value={formData.content}
                          onChange={e =>
                            setFormData(prev => ({
                              ...prev,
                              content: e.target.value,
                            }))
                          }
                          placeholder="Write your documentation here..."
                          rows={12}
                          disabled={isSubmitted}
                          className="w-full px-4 py-3 rounded-xl bg-neutral-900/50 border border-neutral-800 text-white placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500/50 resize-none"
                        />
                      </div>

                      {/* File URL */}
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-white/80">
                          File URL{' '}
                          <span className="text-neutral-500">
                            (Optional - Google Docs, PDF link, etc.)
                          </span>
                        </label>
                        <Input
                          value={formData.fileUrl}
                          onChange={e =>
                            setFormData(prev => ({
                              ...prev,
                              fileUrl: e.target.value,
                            }))
                          }
                          placeholder="https://docs.google.com/..."
                          disabled={isSubmitted}
                        />
                      </div>
                    </>
                  )}

                  {/* Score & Feedback (if reviewed) */}
                  {submission?.score !== undefined && (
                    <div className="p-4 rounded-xl bg-neutral-800/50 border border-neutral-700 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-neutral-400">Score</span>
                        <span className="text-2xl font-bold text-white">
                          {submission.score}
                        </span>
                      </div>
                      {submission.feedback && (
                        <div>
                          <span className="text-neutral-400 text-sm">
                            Feedback:
                          </span>
                          <p className="text-white mt-1">
                            {submission.feedback}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Error/Success Messages */}
                  {error && (
                    <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                      {error}
                    </div>
                  )}
                  {success && (
                    <div className="p-3 rounded-lg bg-green-500/10 border border-green-500/20 text-green-400 text-sm">
                      {success}
                    </div>
                  )}

                  {/* Actions */}
                  {!isSubmitted && (
                    <div className="flex gap-3 pt-4">
                      <Button
                        variant="outline"
                        onClick={handleSave}
                        disabled={saving}
                        className="flex-1"
                      >
                        {saving ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Save className="w-4 h-4" />
                        )}
                        Save Draft
                      </Button>
                      <Button
                        variant="premium"
                        onClick={handleSubmit}
                        disabled={submitting || !submission}
                        className="flex-1"
                      >
                        {submitting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                        Submit for Review
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}
        </div>
      </section>
    </div>
  );
}
