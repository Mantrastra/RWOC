'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Calendar, CheckCircle, Clock, Users, Zap } from 'lucide-react';
import Link from 'next/link';

const statusConfig = {
  draft: { label: 'Coming Soon', color: 'bg-neutral-700', icon: Clock },
  published: { label: 'Announced', color: 'bg-blue-600', icon: Zap },
  registration: { label: 'Register Now', color: 'bg-green-600', icon: Users },
  ongoing: { label: 'In Progress', color: 'bg-cyan-600', icon: Zap },
  completed: { label: 'Completed', color: 'bg-neutral-600', icon: CheckCircle },
};

const formatDate = (dateString) => {
  if (!dateString) return 'TBA';
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};

export default function EventCard({ event, index = 0 }) {
  const { _id, title, description, banner, status, registrationStart, registrationEnd, eventStart, maxTeams, registeredCount, slug } = event;

  const statusInfo = statusConfig[status] || statusConfig.draft;
  const StatusIcon = statusInfo.icon;
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [banner]);

  const hasBanner = Boolean(banner && banner.trim()) && !imgError;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: index * 0.1, duration: 0.5 }}
      className="group"
    >
      <Link href={`/events/${slug || _id}`}>
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-neutral-900/80 to-neutral-950/80 border border-neutral-800/50 hover:border-cyan-500/30 transition-all duration-500 hover:shadow-[0_0_40px_rgba(6,182,212,0.15)]">
          {/* Banner Image */}
          <div className="relative h-40 overflow-hidden">
            {hasBanner ? (
              <>
                <img
                  src={banner}
                  alt={title}
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-neutral-950 via-transparent to-transparent" />
              </>
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-neutral-800 via-neutral-900 to-neutral-950 flex flex-col items-center justify-center gap-2 px-4 text-center">
                <Calendar className="w-8 h-8 text-cyan-400/70" />
                <span className="text-xs font-medium text-neutral-400 line-clamp-1">
                  {title || 'Event Banner'}
                </span>
              </div>
            )}
          </div>

          {/* Content */}
          <div className="p-6 space-y-4">
            {/* Status Badge */}
            <div className="flex items-center justify-between">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium text-white ${statusInfo.color}`}>
                <StatusIcon className="w-3 h-3" />
                {statusInfo.label}
              </span>
              {maxTeams > 0 && (
                <span className="text-xs text-neutral-500">
                  {registeredCount || 0}/{maxTeams} teams
                </span>
              )}
            </div>

            {/* Title & Description */}
            <div className="space-y-2">
              <h3 className="text-xl font-bold text-white group-hover:text-cyan-400 transition-colors">
                {title}
              </h3>
              {description && (
                <p className="text-sm text-neutral-400 line-clamp-2">
                  {description}
                </p>
              )}
            </div>

            {/* Dates */}
            <div className="flex items-center gap-4 text-xs text-neutral-500">
              {eventStart && (
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  {formatDate(eventStart)}
                </span>
              )}
              {status === 'registration' && registrationEnd && (
                <span className="flex items-center gap-1.5 text-green-400">
                  <Clock className="w-3.5 h-3.5" />
                  Until {formatDate(registrationEnd)}
                </span>
              )}
            </div>

            {/* Action */}
            <div className="pt-2 flex items-center justify-between">
              <span className="text-sm text-cyan-400 group-hover:text-cyan-300 transition-colors flex items-center gap-1">
                View Event
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </span>
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
