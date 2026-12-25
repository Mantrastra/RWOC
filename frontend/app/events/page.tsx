// @ts-nocheck
'use client';

import { motion } from 'framer-motion';
import {
  ArrowRight,
  Calendar,
  CheckCircle,
  Clock,
  Filter,
  Loader2,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../../components/ui/card';
import { eventsApi } from '../../lib/events';

const statusConfig = {
  draft: { label: 'Coming Soon', color: 'bg-slate-600', icon: Clock },
  published: { label: 'Coming Soon', color: 'bg-blue-600', icon: Sparkles },
  registration: {
    label: 'Registration Started',
    color: 'bg-green-600',
    icon: Users,
  },
  ongoing: { label: 'Ongoing', color: 'bg-cyan-600', icon: Trophy },
  completed: { label: 'Completed', color: 'bg-purple-600', icon: CheckCircle },
};

const formatDate = dateString => {
  if (!dateString) return '';
  return new Date(dateString).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const EventBanner = ({ banner, title }) => {
  const [failedUrl, setFailedUrl] = useState(null);
  const src = typeof banner === 'string' ? banner.trim() : '';
  const showFallback = !src || failedUrl === src;

  if (showFallback) {
    return (
      <div
        role="img"
        aria-label={title ? `${title} banner unavailable` : 'Event banner unavailable'}
        className="w-full h-36 flex flex-col items-center justify-center gap-2 px-4 text-center rounded-t-xl bg-gradient-to-br from-cyan-500/15 via-slate-100 to-indigo-500/15 dark:from-cyan-500/20 dark:via-neutral-900 dark:to-indigo-500/20 border-b border-neutral-200 dark:border-neutral-800"
      >
        <Calendar className="w-8 h-8 text-cyan-600 dark:text-cyan-400" />
        <span className="text-sm font-medium text-neutral-700 dark:text-neutral-200 line-clamp-1">
          {title || 'Event Banner'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={title}
      className="w-full h-36 object-cover rounded-t-xl"
      onError={() => setFailedUrl(src)}
    />
  );
};

export default function EventsPage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');
  const requestIdRef = useRef(0);
  const router = useRouter();

  const fetchEvents = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const response = await eventsApi.getAll();
      if (reqId !== requestIdRef.current) return;
      const eventList =
        response.data?.data ?? response.data?.events ?? response.data ?? [];
      setEvents(Array.isArray(eventList) ? eventList : []);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      console.error('Failed to fetch events:', err);
      setError('Failed to load events. Please try again.');
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('teamToken');
    const eventSlug = localStorage.getItem('currentEventSlug');

    if (token && eventSlug) {
      router.replace(`/events/${eventSlug}/dashboard`);
      return;
    }

    fetchEvents();
  }, [router, fetchEvents]);

  const statusFilters = [
    { value: 'all', label: 'All Events' },
    { value: 'registration', label: 'Open for Registration' },
    { value: 'ongoing', label: 'Ongoing' },
    { value: 'completed', label: 'Completed' },
  ];

  const filteredEvents =
    filter === 'all' ? events : events.filter(e => e.status === filter);

  return (
    <div className="min-h-screen bg-white dark:bg-neutral-950">
      {/* Header */}
      <section className="border-b border-neutral-200 dark:border-neutral-800">
        <div className="container max-w-6xl mx-auto px-4 py-16">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center space-y-4"
          >
            <h1 className="text-4xl md:text-5xl font-bold text-neutral-900 dark:text-white">
              All Events
            </h1>
            <p className="text-lg text-neutral-600 dark:text-neutral-400 max-w-2xl mx-auto">
              Browse all available competitions, hackathons, and technical
              challenges by MMMUT Reso.
            </p>
          </motion.div>
        </div>
      </section>

      {/* Filters */}
      <section className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50">
        <div className="container max-w-6xl mx-auto px-4 py-6">
          <div className="flex items-center gap-3 flex-wrap">
            <Filter className="w-4 h-4 text-neutral-600 dark:text-neutral-400" />
            <span className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
              Filter:
            </span>
            {error && (
              <Button variant="outline" onClick={fetchEvents}>Retry</Button>
            )}
            {statusFilters.map(f => (
              <button
                key={f.value}
                onClick={() => setFilter(f.value)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${filter === f.value
                  ? 'bg-cyan-600 text-white'
                  : 'bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-800 hover:border-cyan-600 dark:hover:border-cyan-400'
                  }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Events Grid */}
      <section className="py-12">
        <div className="container max-w-6xl mx-auto px-4">
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-cyan-600" />
            </div>
          ) : error ? (
            <div className="text-center py-20 space-y-4">
              <p className="text-neutral-600 dark:text-neutral-400">{error}</p>
              <Button onClick={fetchEvents} variant="outline">
                Retry
              </Button>
            </div>
          ) : filteredEvents.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredEvents.map((event, index) => {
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

                return (
                  <motion.div
                    key={event._id || index}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                  >
                    <Link href={`/events/${event.slug}`}>
                      <Card className="group h-full hover:border-cyan-600 dark:hover:border-cyan-400 hover:shadow-lg transition-all cursor-pointer">
                        <EventBanner banner={event.banner} title={event.title} />
                        <CardHeader>
                          <div className="flex items-start justify-between mb-2">
                            <span
                              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium text-white ${currentStatus.color}`}
                            >
                              <StatusIcon className="w-3 h-3" />
                              {currentStatus.label}
                            </span>
                          </div>
                          <CardTitle className="text-lg group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition-colors line-clamp-1">
                            {event.title}
                          </CardTitle>
                          <CardDescription className="line-clamp-2">
                            {event.description ||
                              'Join this exciting event and compete with other teams!'}
                          </CardDescription>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-2 text-sm text-neutral-600 dark:text-neutral-400">
                            {event.eventStart && (
                              <div className="flex items-center gap-2">
                                <Calendar className="w-4 h-4" />
                                <span>{formatDate(event.eventStart)}</span>
                              </div>
                            )}
                            {event.maxTeams && (
                              <div className="flex items-center gap-2">
                                <Users className="w-4 h-4" />
                                <span>
                                  {event.registeredCount || 0} /{' '}
                                  {event.maxTeams} teams
                                </span>
                              </div>
                            )}
                          </div>
                        </CardContent>
                        <CardFooter>
                          <Button variant="ghost" className="w-full group/btn">
                            View Details
                            <ArrowRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
                          </Button>
                        </CardFooter>
                      </Card>
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-20">
              <Trophy className="w-16 h-16 text-neutral-300 dark:text-neutral-700 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-neutral-900 dark:text-white mb-2">
                No events found
              </h3>
              <p className="text-neutral-600 dark:text-neutral-400 mb-6">
                {filter === 'all'
                  ? 'Check back soon for upcoming events!'
                  : 'Try adjusting your filters to see more events'}
              </p>
              {filter !== 'all' && (
                <Button onClick={() => setFilter('all')} variant="outline">
                  Clear Filters
                </Button>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
