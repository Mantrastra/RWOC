// @ts-nocheck
'use client';

import { motion } from 'framer-motion';
import {
  ArrowRight,
  Calendar,
  CheckCircle,
  Clock,
  Code,
  FileText,
  GitPullRequest,
  Loader2,
  MapPin,
  Trophy,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { use, useEffect, useState } from 'react';
import { Button } from '../../../components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../../components/ui/card';
import { eventsApi } from '../../../lib/events';

const statusConfig = {
  draft: { label: 'Coming Soon', color: 'bg-slate-600', icon: Clock },
  published: { label: 'Coming Soon', color: 'bg-blue-600', icon: Calendar },
  registration: {
    label: 'Registration Started',
    color: 'bg-green-600',
    icon: Users,
  },
  ongoing: { label: 'Ongoing', color: 'bg-cyan-600', icon: Trophy },
  completed: { label: 'Completed', color: 'bg-purple-600', icon: CheckCircle },
};

const formatDate = dateString => {
  if (!dateString) return 'TBA';
  return new Date(dateString).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function EventDetailPage({ params }) {
  const unwrappedParams = use(params);
  const { slug } = unwrappedParams;
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const router = useRouter();

  // Check if user is logged in for this event
  useEffect(() => {
    const token = localStorage.getItem('teamToken');
    const eventSlug = localStorage.getItem('currentEventSlug');
    setIsLoggedIn(!!(token && eventSlug === slug));
  }, [slug]);

  useEffect(() => {
    const fetchEvent = async () => {
      try {
        const response = await eventsApi.getBySlug(slug);
        setEvent(response.data?.data || response.data);
      } catch (error) {
        console.error('Failed to fetch event:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchEvent();
  }, [slug]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white dark:bg-neutral-950">
        <Loader2 className="w-8 h-8 animate-spin text-cyan-600" />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4 bg-white dark:bg-neutral-950">
        <Trophy className="w-16 h-16 text-neutral-300 dark:text-neutral-700 mb-4" />
        <h1 className="text-2xl font-bold text-neutral-900 dark:text-white mb-2">
          Event Not Found
        </h1>
        <p className="text-neutral-600 dark:text-neutral-400 mb-6">
          The event you're looking for doesn't exist.
        </p>
        <Link href="/events">
          <Button>Browse All Events</Button>
        </Link>
      </div>
    );
  }

  const now = new Date();
  const eventStart = event.eventStart ? new Date(event.eventStart) : null;
  const eventEnd = event.eventEnd ? new Date(event.eventEnd) : null;
  const regStart = event.registrationStart ? new Date(event.registrationStart) : null;
  const regEnd = event.registrationEnd ? new Date(event.registrationEnd) : null;

  let currentStatus = { ...statusConfig.draft };

  // Priority Logic (Standardized)
  if (event.status === 'completed' || (eventEnd && now > eventEnd)) {
    currentStatus = { label: 'Event Completed', color: 'bg-indigo-600', icon: CheckCircle };
  } else if (event.status === 'ongoing' || (eventStart && now >= eventStart && (!eventEnd || now <= eventEnd))) {
    currentStatus = { label: 'Ongoing', color: 'bg-cyan-600', icon: Trophy };
  } else if (regStart && now >= regStart && regEnd && now <= regEnd) {
    currentStatus = { label: 'Registration Started', color: 'bg-green-600', icon: Users };
  } else if (regEnd && now > regEnd && (!eventStart || now < eventStart)) {
    currentStatus = { label: 'Registration Closed', color: 'bg-amber-600', icon: Clock };
  } else {
    currentStatus = { label: 'Coming Soon', color: 'bg-slate-600', icon: Clock };
  }

  const StatusIcon = currentStatus.icon;
  const canRegister = regStart && now >= regStart && regEnd && now <= regEnd;
  const isRegistrationClosed = regEnd && now > regEnd && (!eventStart || now < eventStart);

  return (
    <div className="min-h-screen bg-white dark:bg-neutral-950">
      <section className="border-b border-neutral-200 dark:border-neutral-800">
        <div className="container max-w-5xl mx-auto px-4 py-16">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            <Link
              href="/events"
              className="inline-flex items-center text-sm text-cyan-600 dark:text-cyan-400 hover:underline"
            >
              ← Back to Events
            </Link>
            <div className="space-y-4">
              <span
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium text-white ${currentStatus.color}`}
              >
                <StatusIcon className="w-3 h-3" />
                {currentStatus.label}
              </span>
              <h1 className="text-4xl md:text-5xl font-bold text-neutral-900 dark:text-white">
                {event.title}
              </h1>
              <p className="text-lg text-neutral-600 dark:text-neutral-400 max-w-3xl">
                {event.description}
              </p>
            </div>
            {/* Show different buttons based on login status */}
            <div className="flex gap-4 flex-col lg:flex-row pt-4 w-full">
              {isLoggedIn ? (
                <>
                  <Link href={`/events/${slug}/dashboard`} className="w-full sm:w-auto">
                    <Button size="lg" className="gap-2 w-full sm:w-auto">
                      <ArrowRight className="w-5 h-5" />
                      Go to Dashboard
                    </Button>
                  </Link>
                  <Link href={`/events/${slug}/quizzes`} className="w-full sm:w-auto">
                    <Button size="lg" variant="outline" className="gap-2 w-full sm:w-auto">
                      <Trophy className="w-4 h-4" />
                      View Quizzes
                    </Button>
                  </Link>
                </>
              ) : canRegister ? (
                <>
                  <Link href={`/events/${slug}/register`} className="w-full sm:w-auto">
                    <Button size="lg" className="gap-2 w-full sm:w-auto">
                      <Users className="w-5 h-5" />
                      Register Now
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </Link>
                  <Link href={`/events/${slug}/login`} className="w-full sm:w-auto">
                    <Button size="lg" variant="outline" className="w-full sm:w-auto">
                      Already Registered? Login
                    </Button>
                  </Link>
                </>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-xl">
                    <p className="text-amber-800 dark:text-amber-300 font-medium flex items-center gap-2">
                      <Clock className="w-5 h-5" />
                      {regStart && now < regStart
                        ? `Registration begins on ${formatDate(event.registrationStart)}`
                        : isRegistrationClosed
                          ? "Registration has closed for this event."
                          : "Registration is not available."}
                    </p>
                  </div>
                  <Link href={`/events/${slug}/login`} className="w-full sm:w-auto">
                    <Button size="lg" variant="outline" className="w-full sm:w-auto">
                      Already Registered? Login
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      </section>
      <section className="py-12">
        <div className="container max-w-5xl mx-auto px-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="md:col-span-2 space-y-8">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="w-5 h-5" />
                    About This Event
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-neutral-600 dark:text-neutral-400">
                    {event.description || 'More details coming soon!'}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>What to Expect</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {[
                      {
                        icon: Code,
                        title: 'Coding Challenges',
                        desc: 'Solve technical quizzes and problems',
                      },
                      {
                        icon: GitPullRequest,
                        title: 'Open Source',
                        desc: 'Contribute to real projects',
                      },
                      {
                        icon: Users,
                        title: 'Team Competition',
                        desc: 'Compete with other teams',
                      },
                      {
                        icon: Trophy,
                        title: 'Win Prizes',
                        desc: 'Earn recognition and rewards',
                      },
                    ].map((item, i) => (
                      <div key={i} className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-lg bg-cyan-100 dark:bg-cyan-950 flex items-center justify-center flex-shrink-0">
                          <item.icon className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
                        </div>
                        <div>
                          <h4 className="font-semibold text-neutral-900 dark:text-white mb-1">
                            {item.title}
                          </h4>
                          <p className="text-sm text-neutral-600 dark:text-neutral-400">
                            {item.desc}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Event Details</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {event.eventStart && (
                    <div className="flex items-start gap-3">
                      <Calendar className="w-5 h-5 text-cyan-600 dark:text-cyan-400 mt-0.5" />
                      <div>
                        <div className="text-sm font-medium text-neutral-900 dark:text-white">
                          Start Date
                        </div>
                        <div className="text-sm text-neutral-600 dark:text-neutral-400">
                          {formatDate(event.eventStart)}
                        </div>
                      </div>
                    </div>
                  )}
                  {event.eventEnd && (
                    <div className="flex items-start gap-3">
                      <Clock className="w-5 h-5 text-cyan-600 dark:text-cyan-400 mt-0.5" />
                      <div>
                        <div className="text-sm font-medium text-neutral-900 dark:text-white">
                          End Date
                        </div>
                        <div className="text-sm text-neutral-600 dark:text-neutral-400">
                          {formatDate(event.eventEnd)}
                        </div>
                      </div>
                    </div>
                  )}
                  {event.maxTeams && (
                    <div className="flex items-start gap-3">
                      <Users className="w-5 h-5 text-cyan-600 dark:text-cyan-400 mt-0.5" />
                      <div>
                        <div className="text-sm font-medium text-neutral-900 dark:text-white">
                          Teams
                        </div>
                        <div className="text-sm text-neutral-600 dark:text-neutral-400">
                          {event.registeredCount || 0} / {event.maxTeams}{' '}
                          registered
                        </div>
                      </div>
                    </div>
                  )}
                  {event.location && (
                    <div className="flex items-start gap-3">
                      <MapPin className="w-5 h-5 text-cyan-600 dark:text-cyan-400 mt-0.5" />
                      <div>
                        <div className="text-sm font-medium text-neutral-900 dark:text-white">
                          Location
                        </div>
                        <div className="text-sm text-neutral-600 dark:text-neutral-400">
                          {event.location}
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
              {canRegister && (
                <Card className="border-cyan-600 dark:border-cyan-400 bg-cyan-50 dark:bg-cyan-950/20">
                  <CardHeader>
                    <CardTitle className="text-cyan-900 dark:text-cyan-100">
                      Ready to Join?
                    </CardTitle>
                    <CardDescription className="text-cyan-700 dark:text-cyan-300">
                      Register your team and start competing!
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-2">
                    <Link href={`/events/${slug}/register`}>
                      <Button className="w-full" size="lg">
                        Register Now
                      </Button>
                    </Link>
                    <Link href={`/events/${slug}/login`}>
                      <Button className="w-full" variant="outline" size="lg">
                        Login
                      </Button>
                    </Link>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </div>
      </section>
    </div >
  );
}
