// @ts-nocheck
'use client';

import { motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  Calendar,
  CheckCircle,
  ChevronRight,
  Clock,
  Code,
  Code2,
  GitBranch,
  Loader2,
  Sparkles,
  Star,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Spotlight } from '../../components/ui/aceternity';
import { CardSpotlight } from '../../components/ui/card-spotlight';
import ElectricBorder from '../../components/ui/electric-border';
import HeroExpandableCTA from '../../components/ui/hero-expandable-cta';
import { GodRays } from '@paper-design/shaders-react';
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
  published: { label: 'Announced', color: 'bg-blue-600', icon: Sparkles },
  registration: {
    label: 'Registration Open',
    color: 'bg-green-600',
    icon: Users,
  },
  ongoing: { label: 'Live Now', color: 'bg-cyan-600', icon: Trophy },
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

const FloatingParticle = ({ delay, duration, size, left, top }) => (
  <motion.div
    className="absolute rounded-full bg-cyan-500/20"
    style={{ width: size, height: size, left: `${left}%`, top: `${top}%` }}
    animate={{
      y: [0, -30, 0],
      opacity: [0.2, 0.5, 0.2],
      scale: [1, 1.2, 1],
    }}
    transition={{
      duration,
      repeat: Infinity,
      delay,
      ease: 'easeInOut',
    }}
  />
);

export default function HomeClient() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const token = localStorage.getItem('teamToken');
    const eventSlug = localStorage.getItem('currentEventSlug');
    if (token && eventSlug) {
      router.replace(`/events/${eventSlug}/dashboard`);
      return;
    }

    const fetchEvents = async () => {
      try {
        const response = await eventsApi.getAll();
        const eventList =
          response.data?.data ?? response.data?.events ?? response.data ?? [];
        setEvents(Array.isArray(eventList) ? eventList : []);
      } catch (err) {
        console.error('Failed to fetch events:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchEvents();
  }, [router]);

  const features = [
    {
      icon: Code2,
      title: 'Open Source Contributions',
      description: 'Contribute to real-world projects and build your portfolio with meaningful code.',
      gradient: 'from-cyan-500 to-blue-600',
    },
    {
      icon: Users,
      title: 'Team Collaboration',
      description: 'Form teams, collaborate with peers, and compete together in exciting challenges.',
      gradient: 'from-purple-500 to-pink-600',
    },
    {
      icon: Award,
      title: 'Win Exciting Prizes',
      description: 'Top performers earn certificates, swag, and exclusive opportunities.',
      gradient: 'from-orange-500 to-red-600',
    },
    {
      icon: GitBranch,
      title: 'Learn Git & GitHub',
      description: 'Master version control, pull requests, and professional development workflows.',
      gradient: 'from-green-500 to-emerald-600',
    },
  ];

  const stats = [
    { value: '500+', label: 'Participants', icon: Users },
    { value: '50+', label: 'Projects', icon: Code },
    { value: '100+', label: 'PRs Merged', icon: GitBranch },
    { value: '₹50K+', label: 'Prize Pool', icon: Trophy },
  ];

  return (
    <div className="min-h-screen bg-black overflow-hidden relative selection:bg-cyan-500/30">
      {/* Cinematic Noise Overlay */}
      <div className="noise-overlay fixed inset-0 z-[100] pointer-events-none opacity-[0.03] mix-blend-overlay"></div>

      {/* Hero Section */}
      <section className="relative min-h-screen flex items-center justify-center">
        {/* Background Effects */}
        <div className="absolute inset-0">
          {/* GodRays Shader Background */}
          <div className="absolute inset-0 pointer-events-none">
            <GodRays
              colorBack="#00000000"
              colors={["#06b6d425", "#22d3ee25", "#0ea5e925", "#38bdf825"]}
              colorBloom="#22d3ee"
              offsetX={0.85}
              offsetY={-1}
              intensity={0.4}
              spotty={0.45}
              midSize={10}
              midIntensity={0}
              density={0.38}
              bloom={0.25}
              speed={0.4}
              scale={1.6}
              style={{
                height: "100%",
                width: "100%",
                position: "absolute",
                top: 0,
                left: 0,
              }}
            />
          </div>

          {/* Gradient Orbs */}
          <div className="absolute top-1/4 -left-1/4 w-[600px] h-[600px] bg-cyan-500/20 rounded-full blur-[120px] animate-pulse" />
          <div className="absolute bottom-1/4 -right-1/4 w-[500px] h-[500px] bg-cyan-400/15 rounded-full blur-[100px] animate-pulse" style={{ animationDelay: '1s' }} />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-sky-900/20 rounded-full blur-[150px]" />

          {/* Grid Pattern */}
          <div
            className="absolute inset-0 opacity-10"
            style={{
              backgroundImage: `linear-gradient(rgba(34, 211, 238, 0.12) 1px, transparent 1px),
                               linear-gradient(90deg, rgba(34, 211, 238, 0.12) 1px, transparent 1px)`,
              backgroundSize: '50px 50px',
            }}
          />

          {/* Floating Particles */}
          {[...Array(8)].map((_, i) => (
            <FloatingParticle
              key={i}
              delay={i * 0.5}
              duration={3 + i * 0.5}
              size={4 + i * 2}
              left={10 + i * 12}
              top={20 + (i % 3) * 25}
            />
          ))}
        </div>

        <Spotlight className="-top-40 left-0 md:left-60 md:-top-20" fill="rgba(34, 211, 238, 0.08)" />

        <div className="relative z-10 container max-w-6xl mx-auto px-4 py-20">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            className="text-center space-y-8"
          >
            {/* Badge */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.2 }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 backdrop-blur-sm"
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-400" />
              </span>
              <span className="text-cyan-300 font-semibold text-sm">RWOC 2026 is Live!</span>
              <ChevronRight className="w-4 h-4 text-cyan-300" />
            </motion.div>

            {/* Main Heading */}
            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="text-5xl md:text-7xl lg:text-8xl font-black tracking-tight"
            >
              <span className="bg-gradient-to-r from-white via-gray-100 to-gray-300 bg-clip-text text-transparent">
                Reso Winter
              </span>
              <br />
              <span className="bg-gradient-to-r from-cyan-400 to-blue-600 bg-clip-text text-transparent">
                of Code
              </span>
            </motion.h1>

            {/* Subtitle */}
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="text-lg md:text-xl text-gray-400 max-w-2xl mx-auto leading-relaxed"
            >
              Join MMMUT's premier open-source program. Contribute to real projects,
              learn from mentors, and compete for exciting prizes.
            </motion.p>

            {/* CTA Buttons - Expandable */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
              className="flex flex-col sm:flex-row gap-4 justify-center items-center pt-4"
            >
              <HeroExpandableCTA buttonText="Register Now" eventSlug="rwoc-2026" />
              <Link href="#events">
                <Button size="lg" variant="outline" className="group px-8 py-6 text-lg border-cyan-400/30 hover:border-cyan-300/50 bg-cyan-500/5 hover:bg-cyan-500/10 text-white font-semibold transition-all duration-300">
                  <Trophy className="w-5 h-5 text-cyan-400" />
                  Explore Events
                </Button>
              </Link>
            </motion.div>

            {/* Stats */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6 }}
              className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-12 max-w-4xl mx-auto"
            >
              {stats.map((stat, i) => (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.7 + i * 0.1 }}
                  className="group relative p-6 rounded-2xl border border-cyan-400/20 bg-cyan-500/5 backdrop-blur-sm hover:border-cyan-300/40 hover:bg-cyan-500/10 transition-all duration-300"
                >
                  <stat.icon className="w-6 h-6 text-cyan-400 mb-2 mx-auto" />
                  <div className="text-3xl md:text-4xl font-black text-white">{stat.value}</div>
                  <div className="text-sm text-gray-400">{stat.label}</div>
                </motion.div>
              ))}
            </motion.div>
          </motion.div>
        </div>

        {/* Scroll Indicator */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, y: [0, 10, 0] }}
          transition={{ delay: 1, duration: 2, repeat: Infinity }}
          className="absolute bottom-8 left-1/2 -translate-x-1/2"
        >
          <div className="w-6 h-10 rounded-full border-2 border-cyan-400/30 flex justify-center pt-2">
            <div className="w-1.5 h-3 bg-cyan-400 rounded-full" />
          </div>
        </motion.div>
      </section>

      {/* Section Divider - Hero to Features */}
      <div className="relative h-24 w-full -mt-24 z-20 bg-gradient-to-b from-transparent to-black pointer-events-none" />

      {/* Features Section */}
      <section className="relative py-32 overflow-hidden">
        {/* Cinematic Backdrop */}
        <div className="absolute inset-0 bg-black">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1000px] h-[500px] bg-cyan-900/10 rounded-full blur-[120px] opacity-40 mix-blend-screen" />
          <div className="absolute bottom-0 right-0 w-[800px] h-[600px] bg-purple-900/10 rounded-full blur-[120px] opacity-30 mix-blend-screen" />
        </div>

        <div className="relative z-10 container max-w-6xl mx-auto px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-cyan-500/20 bg-cyan-500/5 text-cyan-400 text-sm font-medium mb-6">
              <Star className="w-4 h-4" />
              Why Join RWOC?
            </span>
            <h2 className="text-4xl md:text-5xl font-black text-white mb-4">
              Level Up Your{' '}
              <span className="bg-gradient-to-r from-cyan-400 to-blue-600 bg-clip-text text-transparent">
                Coding Journey
              </span>
            </h2>
            <p className="text-gray-400 max-w-2xl mx-auto text-lg">
              Whether you're a beginner or an experienced developer, RWOC offers something for everyone.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {features.map((feature, i) => {
              const themes = [
                {
                  border: "border-cyan-500/20",
                  bg: "from-cyan-500/5",
                  hoverBorder: "hover:border-cyan-400/50",
                  hoverBg: "hover:bg-cyan-500/10",
                  text: "group-hover:text-cyan-400",
                  spotlight: "rgba(6, 182, 212, 0.4)",
                  color: "#06b6d4"
                },
                {
                  border: "border-purple-500/20",
                  bg: "from-purple-500/5",
                  hoverBorder: "hover:border-purple-400/50",
                  hoverBg: "hover:bg-purple-500/10",
                  text: "group-hover:text-purple-400",
                  spotlight: "rgba(168, 85, 247, 0.4)",
                  color: "#a855f7"
                },
                {
                  border: "border-orange-500/20",
                  bg: "from-orange-500/5",
                  hoverBorder: "hover:border-orange-400/50",
                  hoverBg: "hover:bg-orange-500/10",
                  text: "group-hover:text-orange-400",
                  spotlight: "rgba(249, 115, 22, 0.4)",
                  color: "#f97316"
                },
                {
                  border: "border-emerald-500/20",
                  bg: "from-emerald-500/5",
                  hoverBorder: "hover:border-emerald-400/50",
                  hoverBg: "hover:bg-emerald-500/10",
                  text: "group-hover:text-emerald-400",
                  spotlight: "rgba(34, 197, 94, 0.4)",
                  color: "#10b981"
                }
              ];

              const theme = themes[i % themes.length];

              return (
                <motion.div
                  key={feature.title}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                >
                  <ElectricBorder color={theme.color} speed={0.4} chaos={0.09} thickness={2} className="h-full" style={{ borderRadius: 12 }}>
                    <CardSpotlight className="h-full bg-transparent border-0 p-0" spotlightColor={theme.spotlight}>
                      <Card className={`group h-full ${theme.border} bg-gradient-to-br ${theme.bg} to-transparent ${theme.hoverBorder} ${theme.hoverBg} transition-all duration-500 overflow-hidden relative z-10`}>
                        <CardHeader>
                          <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${feature.gradient} p-0.5 mb-4 group-hover:scale-110 transition-transform duration-500`}>
                            <div className="w-full h-full rounded-2xl bg-black flex items-center justify-center">
                              <feature.icon className="w-7 h-7 text-white" />
                            </div>
                          </div>
                          <CardTitle className={`text-xl text-white ${theme.text} transition-colors`}>
                            {feature.title}
                          </CardTitle>
                        </CardHeader>
                        <CardContent>
                          <CardDescription className="text-gray-400 text-base">
                            {feature.description}
                          </CardDescription>
                        </CardContent>
                      </Card>
                    </CardSpotlight>
                  </ElectricBorder>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section Divider - Features to Events */}
      <div className="relative h-40 w-full -mt-20 z-20 pointer-events-none bg-gradient-to-b from-transparent via-black to-black" />

      {/* Events Section */}
      <section id="events" className="relative py-32 bg-black">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-[-10%] right-[-5%] w-[600px] h-[600px] bg-indigo-900/20 rounded-full blur-[100px] mix-blend-screen" />
          <div className="absolute bottom-[-10%] left-[-10%] w-[600px] h-[600px] bg-cyan-900/10 rounded-full blur-[100px] mix-blend-screen" />
        </div>

        <div className="relative z-10 container max-w-6xl mx-auto px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-cyan-500/20 bg-cyan-500/5 text-cyan-400 text-sm font-medium mb-6">
              <Trophy className="w-4 h-4" />
              Active Events
            </span>
            <h2 className="text-4xl md:text-5xl font-black text-white mb-4">
              Choose Your{' '}
              <span className="bg-gradient-to-r from-cyan-400 to-blue-600 bg-clip-text text-transparent">
                Challenge
              </span>
            </h2>
            <p className="text-gray-400 max-w-2xl mx-auto text-lg">
              Register your team and start competing in our exciting events!
            </p>
          </motion.div>

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-10 h-10 animate-spin text-cyan-400" />
            </div>
          ) : events.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {events.slice(0, 6).map((event, index) => {
                const registrationIsClosed =
                  event.status === 'registration' && !event.isRegistrationOpen;
                const status = registrationIsClosed
                  ? {
                      label: 'Registration Closed',
                      color: 'bg-amber-600',
                      icon: Clock,
                    }
                  : statusConfig[event.status] || statusConfig.draft;
                const StatusIcon = status.icon;

                return (
                  <motion.div
                    key={event._id || index}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: index * 0.1 }}
                  >
                    <Link href={`/events/${event.slug}`}>
                      <ElectricBorder color="#22d3ee" speed={0.4} chaos={0.09} thickness={2} className="h-full" style={{ borderRadius: 12 }}>
                        <CardSpotlight className="h-full bg-transparent border-0 p-0" spotlightColor="rgba(34, 211, 238, 0.25)">
                          <Card className="group h-full border-cyan-500/20 bg-gradient-to-br from-cyan-500/5 to-purple-500/5 hover:border-cyan-400/50 hover:shadow-2xl hover:shadow-cyan-500/20 transition-all duration-500 cursor-pointer overflow-hidden relative z-10">
                            {/* Glow effect */}
                            <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/0 via-cyan-500/5 to-purple-500/0 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

                            <CardHeader className="relative">
                              <div className="flex items-start justify-between mb-3">
                                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold text-white ${status.color}`}>
                                  <StatusIcon className="w-3.5 h-3.5" />
                                  {status.label}
                                </span>
                                {event.status === 'ongoing' && (
                                  <span className="flex h-3 w-3">
                                    <span className="animate-ping absolute inline-flex h-3 w-3 rounded-full bg-cyan-400 opacity-75" />
                                    <span className="relative inline-flex rounded-full h-3 w-3 bg-cyan-500" />
                                  </span>
                                )}
                              </div>
                              <CardTitle className="text-xl text-white group-hover:text-cyan-400 transition-colors line-clamp-1">
                                {event.title}
                              </CardTitle>
                              <CardDescription className="line-clamp-2 text-gray-400">
                                {event.description || 'Join this exciting event and compete with other teams!'}
                              </CardDescription>
                            </CardHeader>
                            <CardContent>
                              <div className="flex items-center gap-4 text-sm text-gray-500">
                                {event.eventStart && (
                                  <span className="flex items-center gap-1.5">
                                    <Calendar className="w-4 h-4 text-cyan-400" />
                                    {formatDate(event.eventStart)}
                                  </span>
                                )}
                                {event.maxTeams && (
                                  <span className="flex items-center gap-1.5">
                                    <Users className="w-4 h-4 text-cyan-400" />
                                    {event.registeredCount || 0}/{event.maxTeams}
                                  </span>
                                )}
                              </div>
                            </CardContent>
                            <CardFooter>
                              <Button variant="ghost" className="w-full group/btn text-cyan-400 hover:text-white hover:bg-cyan-500/20 border border-transparent hover:border-cyan-500/30">
                                View Details
                                <ArrowRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
                              </Button>
                            </CardFooter>
                          </Card>
                        </CardSpotlight>
                      </ElectricBorder>
                    </Link>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-center py-20"
            >
              <div className="w-20 h-20 rounded-full bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center mx-auto mb-6">
                <Trophy className="w-10 h-10 text-cyan-400" />
              </div>
              <h3 className="text-2xl font-bold text-white mb-3">No Events Yet</h3>
              <p className="text-gray-400 max-w-md mx-auto">
                Check back soon for upcoming events and competitions!
              </p>
            </motion.div>
          )}

          {events.length > 6 && (
            <motion.div
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              className="text-center mt-12"
            >
              <Link href="/events">
                <Button size="lg" variant="outline" className="group border-cyan-500/30 hover:border-cyan-400/50 bg-cyan-500/5 hover:bg-cyan-500/10 text-white font-semibold">
                  View All Events
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Button>
              </Link>
            </motion.div>
          )}
        </div>
      </section >

      {/* Section Divider - Events to How It Works */}
      <div className="relative h-40 w-full -mt-20 z-20 pointer-events-none bg-gradient-to-b from-transparent via-black to-black" />

      {/* How It Works */}
      <section className="relative py-32 bg-black">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[1200px] h-[800px] bg-blue-900/10 rounded-full blur-[150px] mix-blend-screen" />
        </div>

        <div className="relative z-10 container max-w-5xl mx-auto px-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-cyan-500/20 bg-cyan-500/5 text-cyan-400 text-sm font-medium mb-6">
              <Sparkles className="w-4 h-4" />
              Getting Started
            </span>
            <h2 className="text-4xl md:text-5xl font-black text-white mb-4">
              How It{' '}
              <span className="bg-gradient-to-r from-cyan-400 to-blue-600 bg-clip-text text-transparent">
                Works
              </span>
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                step: 1,
                title: 'Register Your Team',
                description: 'Create an account and form a team with your friends',
                icon: Users,
                color: 'from-cyan-500 to-blue-600',
              },
              {
                step: 2,
                title: 'Complete Challenges',
                description: 'Participate in quizzes and solve coding problems',
                icon: Code,
                color: 'from-purple-500 to-pink-600',
              },
              {
                step: 3,
                title: 'Win Prizes',
                description: 'Top the leaderboard and claim exciting rewards',
                icon: Trophy,
                color: 'from-orange-500 to-red-600',
              },
            ].map((item, i) => {
              const badgeColors = [
                { border: "border-cyan-500", text: "text-cyan-400" },
                { border: "border-pink-500", text: "text-pink-400" },
                { border: "border-red-500", text: "text-red-400" },
              ];
              const badge = badgeColors[i];

              return (
                <motion.div
                  key={item.step}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.15 }}
                  className="relative group"
                >
                  {/* Connector Line */}
                  {i < 2 && (
                    <div className="hidden md:block absolute top-16 left-[60%] w-[80%] h-0.5 bg-gradient-to-r from-cyan-500/50 to-transparent" />
                  )}

                  <div className="text-center">
                    {/* Step Number */}
                    <div className={`relative w-32 h-32 mx-auto mb-6 rounded-3xl bg-gradient-to-br ${item.color} p-0.5 group-hover:scale-110 transition-transform duration-500`}>
                      <div className="w-full h-full rounded-3xl bg-black flex items-center justify-center">
                        <item.icon className="w-12 h-12 text-white" />
                      </div>
                      {/* Step badge */}
                      <div className={`absolute -top-2 -right-2 w-8 h-8 rounded-full bg-black border-2 ${badge.border} flex items-center justify-center`}>
                        <span className={`${badge.text} font-bold text-sm`}>{item.step}</span>
                      </div>
                    </div>

                    <h3 className={`text-xl font-bold text-white mb-3 group-hover:${badge.text} transition-colors`}>
                      {item.title}
                    </h3>
                    <p className="text-gray-400">
                      {item.description}
                    </p>
                  </div>
                </motion.div>
              )
            })}
          </div>

          {/* CTA */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mt-16"
          >
            <Link href="/events/rwoc-2026">
              <Button size="lg" className="group relative overflow-hidden bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold px-10 py-6 text-lg shadow-2xl shadow-cyan-500/30 hover:shadow-cyan-400/50 transition-all duration-500 border-0">
                <span className="relative z-10 flex items-center gap-2">
                  Start Your Journey
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </span>
                <span className="absolute inset-0 bg-gradient-to-r from-blue-600 to-cyan-500 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
              </Button>
            </Link>
          </motion.div>
        </div>
      </section >

      {/* Footer CTA */}
      < section className="relative py-24 border-t border-cyan-500/10 overflow-hidden" >
        <div className="absolute inset-0">
          <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/10 via-blue-500/10 to-purple-500/10" />
          <div className="absolute bottom-0 left-1/4 w-[400px] h-[400px] bg-cyan-500/20 rounded-full blur-[100px]" />
          <div className="absolute top-0 right-1/4 w-[300px] h-[300px] bg-purple-500/20 rounded-full blur-[80px]" />
        </div>

        <div className="relative z-10 container max-w-4xl mx-auto px-4 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="space-y-6"
          >
            <h2 className="text-4xl md:text-5xl font-black text-white">
              Ready to{' '}
              <span className="bg-gradient-to-r from-cyan-400 to-blue-600 bg-clip-text text-transparent">
                Begin?
              </span>
            </h2>
            <p className="text-lg text-gray-400 max-w-2xl mx-auto">
              Join thousands of developers in MMMUT's biggest open-source event.
              Your journey to becoming a better developer starts here.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
              <Link href="/events/rwoc-2026">
                <Button size="lg" className="group relative overflow-hidden bg-white text-black hover:bg-gray-100 font-bold px-8 py-6 text-lg shadow-2xl transition-all duration-300">
                  <span className="flex items-center gap-2">
                    <Zap className="w-5 h-5" />
                    Get Started Free
                    <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                  </span>
                </Button>
              </Link>
            </div>
          </motion.div>
        </div>
      </section >
    </div >
  );
}
