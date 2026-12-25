// @ts-nocheck
'use client';

import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, use, useEffect, useState } from 'react';
import { Button } from '../../../../components/ui/button';
import { Card, CardContent, CardFooter } from '../../../../components/ui/card';
import { Input } from '../../../../components/ui/input';
import { eventsApi } from '../../../../lib/events';
import { useAuth } from '../../../../context/AuthContext';

const LoginContent = ({ slug }) => {
  const searchParams = useSearchParams();
  const justRegistered = searchParams.get('registered') === 'true';
  const prefilledTeamId = searchParams.get('teamId') || '';

  const [event, setEvent] = useState(null);
  const [eventLoading, setEventLoading] = useState(true);
  const [teamId, setTeamId] = useState(prefilledTeamId);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isOutage, setIsOutage] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { login } = useAuth();

  // Redirect already logged-in teams
  useEffect(() => {
    const token = localStorage.getItem('teamToken');
    const eventSlug = localStorage.getItem('currentEventSlug');

    if (token && eventSlug === slug) {
      router.replace(`/events/${slug}/dashboard`);
    }
  }, [router, slug]);

  useEffect(() => {
    const fetchEvent = async () => {
      try {
        const response = await eventsApi.getBySlug(slug);
        setEvent(response.data?.data || response.data);
      } catch (err) {
        setError('Event not found');
      } finally {
        setEventLoading(false);
      }
    };
    fetchEvent();
  }, [slug]);

  const attemptLogin = async () => {
    setError('');
    setIsOutage(false);
    setLoading(true);

    try {
      const result = await login(slug, { teamId, password });
      if (result?.success) {
        router.replace(`/events/${slug}/dashboard`);
        return;
      }
      if (result?.status === 503) {
        setIsOutage(true);
        setError('Login service is temporarily unavailable. Please try again.');
      } else if (result?.status === 401) {
        setIsOutage(false);
        setError(
          result?.error ||
            'Invalid credentials. Please check your Team ID and password.'
        );
      } else {
        setIsOutage(false);
        setError(
          result?.error || 'Unable to sign in right now. Please try again.'
        );
      }
    } catch (err) {
      console.error('Login error:', err);
      console.error('Error response:', err.response);
      const status = err.response?.status;
      if (status === 503) {
        setIsOutage(true);
        setError('Login service is temporarily unavailable. Please try again.');
      } else if (status === 401) {
        setIsOutage(false);
        setError(
          err.response?.data?.error ||
            err.response?.data?.message ||
            'Invalid credentials. Please check your Team ID and password.'
        );
      } else {
        setIsOutage(false);
        setError(
          err.response?.data?.error ||
            err.response?.data?.message ||
            'Unable to sign in right now. Please try again.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async e => {
    e.preventDefault();
    await attemptLogin();
  };

  if (eventLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4">
        <h1 className="text-2xl font-bold text-white mb-2">Event Not Found</h1>
        <p className="text-neutral-400 mb-6">
          The event "{slug}" does not exist.
        </p>
        <Link href="/events">
          <Button>Browse Events</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center py-12 px-4">
      <div className="absolute inset-0">
        <div className="absolute inset-0 bg-gradient-to-b from-black via-neutral-950 to-black" />
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-cyan-500/5 rounded-full blur-3xl" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 w-full max-w-md"
      >
        {/* Event Link */}
        <div className="text-center mb-6">
          <Link
            href={`/events/${slug}`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.03] border border-white/[0.08] hover:bg-white/[0.05] transition"
          >
            <span className="text-sm text-white/80">{event.title}</span>
          </Link>
        </div>

        {/* Success Message */}
        {justRegistered && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 p-4 rounded-xl bg-green-500/10 border border-green-500/20 flex items-center gap-3"
          >
            <CheckCircle className="w-5 h-5 text-green-400 flex-shrink-0" />
            <div>
              <p className="text-green-400 font-medium">
                Registration Successful!
              </p>
              <p className="text-green-400/70 text-sm">
                Login with your Team ID and password.
              </p>
            </div>
          </motion.div>
        )}

        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 mb-4 shadow-lg shadow-cyan-500/20">
            <Users className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">Team Login</h1>
          <p className="text-neutral-400">
            Sign in to access your team dashboard
          </p>
        </div>

        {/* Login Card */}
        <Card className="border-white/[0.06]">
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">
                  Team ID
                </label>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500">
                    <Users className="h-4 w-4" />
                  </div>
                  <Input
                    placeholder="e.g. Mantrastra1234"
                    value={teamId}
                    onChange={e => setTeamId(e.target.value)}
                    required
                    className="pl-10"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-white/80">
                  Password
                </label>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500">
                    <Lock className="h-4 w-4" />
                  </div>
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter your password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                    className="pl-10 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm text-center space-y-2">
                  <p>{error}</p>
                  {isOutage && (
                    <button
                      type="button"
                      onClick={attemptLogin}
                      disabled={loading}
                      className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-200 text-xs font-medium transition-colors disabled:opacity-50"
                    >
                      Retry
                    </button>
                  )}
                </div>
              )}

              <Button
                type="submit"
                className="w-full h-12 text-base font-semibold"
                variant="premium"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Signing in...
                  </>
                ) : (
                  <>
                    Sign In <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </form>
          </CardContent>
          <CardFooter className="flex flex-col pt-2">
            <div className="relative w-full mb-4">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-white/10" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-[hsl(var(--card))] px-3 text-neutral-500">
                  or
                </span>
              </div>
            </div>
            <p className="text-sm text-center text-neutral-400">
              Don't have a team?{' '}
              <Link
                href={`/events/${slug}/register`}
                className="text-cyan-400 hover:text-cyan-300 font-medium"
              >
                Register here
              </Link>
            </p>
          </CardFooter>
        </Card>
      </motion.div>
    </div>
  );
};

export default function LoginPage({ params }) {
  const unwrappedParams = use(params);
  const { slug } = unwrappedParams;

  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
        </div>
      }
    >
      <LoginContent slug={slug} />
    </Suspense>
  );
}
