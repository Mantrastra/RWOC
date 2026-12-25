// @ts-nocheck
'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  CheckCircle,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Plus,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { use, useEffect, useState } from 'react';
import { Button } from '../../../../components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../../../components/ui/card';
import { Input } from '../../../../components/ui/input';
import { uploadImage } from '../../../../lib/api';
import { eventsApi } from '../../../../lib/events';
import { teamsApi } from '../../../../lib/teams';

// Validate MMMUT email format: 202XXXXXXX@mmmut.ac.in
const isValidUniversityEmail = (email: string): boolean => {
  const pattern = /^202\d{7}@mmmut\.ac\.in$/;
  return pattern.test(email.toLowerCase());
};

export default function RegisterPage({ params }) {
  const unwrappedParams = use(params);
  const { slug } = unwrappedParams;
  const router = useRouter();

  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(false);
  const [eventLoading, setEventLoading] = useState(true);
  const [error, setError] = useState('');
  const [step, setStep] = useState(1);

  const [formData, setFormData] = useState({
    teamName: '',
    collegeName: '',
    teamLeader: {
      name: '',
      phoneNumber: '',
      email: '',
      branch: '',
      photo: '',
    },
    members: [],
  });

  const [leaderPhotoFile, setLeaderPhotoFile] = useState(null);
  const [leaderPhotoPreview, setLeaderPhotoPreview] = useState(null);
  const [memberPhotoFiles, setMemberPhotoFiles] = useState([]);
  const [memberPhotoPreviews, setMemberPhotoPreviews] = useState([]);
  const [emailErrors, setEmailErrors] = useState<{ leader?: string; members?: Record<number, string> }>({});
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [registeredTeam, setRegisteredTeam] = useState<{ teamId: string; teamName: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const passwordRules = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password),
  };
  const isPasswordStrong = Object.values(passwordRules).every(Boolean);
  const passwordsMatch = password !== '' && password === confirmPassword;

  // Redirect already logged-in teams
  useEffect(() => {
    const token = localStorage.getItem('teamToken');
    const eventSlug = localStorage.getItem('currentEventSlug');

    if (token && eventSlug === slug) {
      router.replace(`/events/${slug}/dashboard`);
    }
  }, [router, slug]);

  // Fetch event details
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

  const handleLeaderChange = e => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      teamLeader: { ...formData.teamLeader, [name]: value },
    });

    // Validate email on change
    if (name === 'email') {
      if (value && !isValidUniversityEmail(value)) {
        setEmailErrors(prev => ({ ...prev, leader: 'Please enter university email address' }));
      } else {
        setEmailErrors(prev => ({ ...prev, leader: undefined }));
      }
    }
  };

  const handleLeaderPhotoChange = e => {
    if (e.target.files[0]) {
      const file = e.target.files[0];
      setLeaderPhotoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setLeaderPhotoPreview(reader.result);
      reader.readAsDataURL(file);
    }
  };

  const addMember = () => {
    setFormData({
      ...formData,
      members: [
        ...formData.members,
        { name: '', phoneNumber: '', email: '', branch: '', photo: '' },
      ],
    });
    setMemberPhotoFiles([...memberPhotoFiles, null]);
  };

  const removeMember = index => {
    const newMembers = [...formData.members];
    newMembers.splice(index, 1);
    setFormData({ ...formData, members: newMembers });
    const newMemberFiles = [...memberPhotoFiles];
    newMemberFiles.splice(index, 1);
    setMemberPhotoFiles(newMemberFiles);
  };

  const handleMemberChange = (index, e) => {
    const { name, value } = e.target;
    const newMembers = [...formData.members];
    newMembers[index][name] = value;
    setFormData({ ...formData, members: newMembers });

    // Validate email on change
    if (name === 'email') {
      setEmailErrors(prev => ({
        ...prev,
        members: {
          ...prev.members,
          [index]: value && !isValidUniversityEmail(value)
            ? 'Please enter university email address'
            : undefined
        }
      }));
    }
  };

  const handleMemberPhotoChange = (index, e) => {
    if (e.target.files[0]) {
      const file = e.target.files[0];
      const newMemberFiles = [...memberPhotoFiles];
      newMemberFiles[index] = file;
      setMemberPhotoFiles(newMemberFiles);
      const reader = new FileReader();
      reader.onloadend = () => {
        const newPreviews = [...memberPhotoPreviews];
        newPreviews[index] = reader.result;
        setMemberPhotoPreviews(newPreviews);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async e => {
    e.preventDefault();

    setLoading(true);
    setError('');

    try {
      let leaderPhotoUrl = '';
      if (leaderPhotoFile) {
        leaderPhotoUrl = await uploadImage(leaderPhotoFile);
      }

      const memberPhotoUrls = await Promise.all(
        memberPhotoFiles.map(async file =>
          file ? await uploadImage(file) : ''
        )
      );

      const finalData = {
        teamName: formData.teamName,
        collegeName: formData.collegeName,
        password,
        teamLeader: { ...formData.teamLeader, photo: leaderPhotoUrl },
        members: formData.members.map((member, index) => ({
          ...member,
          photo: memberPhotoUrls[index] || '',
        })),
      };

      const response = await teamsApi.register(slug, finalData);
      const created = response.data?.data || response.data;
      setRegisteredTeam({
        teamId: created?.teamId || '',
        teamName: created?.teamName || formData.teamName,
      });
    } catch (err) {
      setError(
        err.response?.data?.error ||
        err.response?.data?.message ||
        'Registration failed. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const canProceedToStep2 = formData.teamName && formData.collegeName;
  const canProceedToStep3 =
    formData.teamLeader.name &&
    formData.teamLeader.email &&
    formData.teamLeader.phoneNumber &&
    !emailErrors.leader &&
    isPasswordStrong &&
    passwordsMatch;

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

  if (registeredTeam) {
    return (
      <div className="relative min-h-screen flex items-center justify-center py-12 px-4">
        <div className="fixed inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-gradient-to-b from-black via-neutral-950 to-black" />
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[500px] h-[400px] bg-cyan-500/10 rounded-full blur-3xl" />
        </div>
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="relative z-10 w-full max-w-md"
        >
          <Card className="border-white/[0.08]">
            <CardHeader className="text-center border-b border-white/5 pb-6">
              <div className="mx-auto mb-4 w-14 h-14 rounded-2xl bg-green-500/10 border border-green-500/20 flex items-center justify-center">
                <CheckCircle className="w-8 h-8 text-green-400" />
              </div>
              <CardTitle className="text-2xl text-white">Registration Successful!</CardTitle>
              <CardDescription>
                Team <span className="text-white font-medium">{registeredTeam.teamName}</span> is registered for {event.title}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              <div className="p-4 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-center space-y-2">
                <p className="text-xs uppercase tracking-wider text-cyan-300/80 font-medium">
                  Your Team ID
                </p>
                <div className="flex items-center justify-center gap-3">
                  <span className="text-2xl font-bold font-mono tracking-wider text-white">
                    {registeredTeam.teamId}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(registeredTeam.teamId);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-cyan-300 transition"
                    title="Copy Team ID"
                  >
                    {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-xs text-neutral-400">
                  Save this Team ID. Use it with the password you created to log in.
                </p>
              </div>

              <Button
                type="button"
                className="w-full"
                onClick={() =>
                  router.push(
                    `/events/${slug}/login?registered=true&teamId=${encodeURIComponent(registeredTeam.teamId)}`
                  )
                }
              >
                Proceed to Login <ArrowRight className="h-4 w-4" />
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    );
  }

  const steps = [
    { number: 1, title: 'Team Details', icon: Users },
    { number: 2, title: 'Team Leader', icon: User },
    { number: 3, title: 'Members', icon: Users },
  ];

  return (
    <div className="relative min-h-screen py-12 px-4">
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute inset-0 bg-gradient-to-b from-black via-neutral-950 to-black" />
        <div className="absolute top-1/4 right-1/4 w-[400px] h-[400px] bg-cyan-500/5 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 container max-w-3xl mx-auto space-y-8">
        {/* Event Info */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center"
        >
          <Link
            href={`/events/${slug}`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.03] border border-white/[0.08] mb-4 hover:bg-white/[0.05] transition"
          >
            <span className="text-sm text-white/80">{event.title}</span>
          </Link>
          <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">
            Register Your{' '}
            <span className="bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
              Team
            </span>
          </h1>
          <p className="text-neutral-400">
            Complete registration to participate in this event
          </p>
        </motion.div>

        {/* Progress Steps */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="flex items-center justify-center"
        >
          <div className="flex items-center gap-4">
            {steps.map((s, i) => (
              <div key={s.number} className="flex items-center">
                <button
                  onClick={() => s.number < step && setStep(s.number)}
                  disabled={s.number > step}
                  className="flex items-center gap-3"
                >
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center font-semibold text-sm transition-all ${step > s.number
                      ? 'bg-cyan-500 text-white'
                      : step === s.number
                        ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-white shadow-lg shadow-cyan-500/20'
                        : 'bg-white/5 text-neutral-500 border border-white/10'
                      }`}
                  >
                    {step > s.number ? <Check className="h-4 w-4" /> : s.number}
                  </div>
                  <span
                    className={`hidden sm:block text-sm font-medium ${step >= s.number ? 'text-white' : 'text-neutral-500'}`}
                  >
                    {s.title}
                  </span>
                </button>
                {i < steps.length - 1 && (
                  <div
                    className={`w-12 h-0.5 mx-4 rounded-full ${step > s.number ? 'bg-cyan-500' : 'bg-white/10'}`}
                  />
                )}
              </div>
            ))}
          </div>
        </motion.div>

        {/* Form */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <Card className="border-white/[0.06]">
            <form onSubmit={handleSubmit}>
              <AnimatePresence mode="wait">
                {step === 1 && (
                  <motion.div
                    key="step1"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                  >
                    <CardHeader className="border-b border-white/5">
                      <CardTitle>Team Details</CardTitle>
                      <CardDescription>
                        Basic information about your team
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-white/80">
                            Team Name
                          </label>
                          <Input
                            value={formData.teamName}
                            onChange={e =>
                              setFormData({
                                ...formData,
                                teamName: e.target.value,
                              })
                            }
                            placeholder="Enter team name"
                            required
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-white/80">
                            College Name
                          </label>
                          <Input
                            value={formData.collegeName}
                            onChange={e =>
                              setFormData({
                                ...formData,
                                collegeName: e.target.value,
                              })
                            }
                            placeholder="Enter college name"
                            required
                          />
                        </div>
                      </div>
                      <div className="p-4 rounded-lg bg-cyan-500/5 border border-cyan-500/20">
                        <p className="text-sm text-cyan-400">
                          <strong>Note:</strong> In the next step, the team
                          leader will create a strong password. Your unique
                          Team ID will be displayed right after registration.
                        </p>
                      </div>
                      <div className="flex justify-end pt-4">
                        <Button
                          type="button"
                          onClick={() => setStep(2)}
                          disabled={!canProceedToStep2}
                        >
                          Continue <ArrowRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </motion.div>
                )}

                {step === 2 && (
                  <motion.div
                    key="step2"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                  >
                    <CardHeader className="border-b border-white/5">
                      <CardTitle>Team Leader</CardTitle>
                      <CardDescription>
                        Information about the team captain
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-white/80">
                            Full Name
                          </label>
                          <Input
                            name="name"
                            value={formData.teamLeader.name}
                            onChange={handleLeaderChange}
                            placeholder="Enter name"
                            required
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-white/80">
                            Phone Number
                          </label>
                          <Input
                            name="phoneNumber"
                            value={formData.teamLeader.phoneNumber}
                            onChange={handleLeaderChange}
                            placeholder="+91 XXXXXXXXXX"
                            required
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-white/80">
                            Email
                          </label>
                          <Input
                            name="email"
                            type="email"
                            value={formData.teamLeader.email}
                            onChange={handleLeaderChange}
                            placeholder="2024071062@mmmut.ac.in"
                            required
                            className={emailErrors.leader ? 'border-red-500' : ''}
                          />
                          {emailErrors.leader && (
                            <p className="text-sm text-red-400 mt-1">{emailErrors.leader}</p>
                          )}
                        </div>
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-white/80">
                            Branch
                          </label>
                          <Input
                            name="branch"
                            value={formData.teamLeader.branch}
                            onChange={handleLeaderChange}
                            placeholder="e.g. Computer Science"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-white/80">
                            Team Password
                          </label>
                          <div className="relative">
                            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-500" />
                            <Input
                              type={showPassword ? 'text' : 'password'}
                              value={password}
                              onChange={e => setPassword(e.target.value)}
                              placeholder="Create a strong password"
                              required
                              className="pl-10 pr-10"
                            />
                            <button
                              type="button"
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              onClick={() => setShowPassword(!showPassword)}
                              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current rounded"
                            >
                              {showPassword ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
                            </button>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-sm font-medium text-white/80">
                            Confirm Password
                          </label>
                          <div className="relative">
                            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-neutral-500" />
                            <Input
                              type={showConfirmPassword ? 'text' : 'password'}
                              value={confirmPassword}
                              onChange={e => setConfirmPassword(e.target.value)}
                              placeholder="Re-enter password"
                              required
                              className="pl-10 pr-10"
                            />
                            <button
                              type="button"
                              aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current rounded"
                            >
                              {showConfirmPassword ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
                            </button>
                          </div>
                          {confirmPassword && !passwordsMatch && (
                            <p className="text-xs text-red-400">Passwords do not match</p>
                          )}
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-white/[0.02] border border-white/10 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                        {[
                          { ok: passwordRules.minLength, label: '8+ characters' },
                          { ok: passwordRules.hasUpper, label: 'Uppercase (A-Z)' },
                          { ok: passwordRules.hasLower, label: 'Lowercase (a-z)' },
                          { ok: passwordRules.hasNumber, label: 'Number (0-9)' },
                          { ok: passwordRules.hasSpecial, label: 'Special (!@#$...)' },
                          { ok: passwordsMatch, label: 'Passwords match' },
                        ].map(rule => (
                          <div
                            key={rule.label}
                            className={`flex items-center gap-1.5 ${rule.ok ? 'text-green-400' : 'text-neutral-500'}`}
                          >
                            <Check className="h-3.5 w-3.5 flex-shrink-0" />
                            <span>{rule.label}</span>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2">
                        <label className="text-sm font-medium text-white/80">
                          Photo (Optional)
                        </label>
                        <div className="flex items-center gap-4">
                          <Input
                            type="file"
                            accept="image/*"
                            onChange={handleLeaderPhotoChange}
                            className="file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-cyan-500/10 file:text-cyan-400 hover:file:bg-cyan-500/20"
                          />
                          {leaderPhotoPreview && (
                            <div className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-cyan-500/20">
                              <img
                                src={leaderPhotoPreview}
                                alt="Preview"
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex justify-between pt-4">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setStep(1)}
                        >
                          Back
                        </Button>
                        <Button
                          type="button"
                          onClick={() => setStep(3)}
                          disabled={!canProceedToStep3}
                        >
                          Continue <ArrowRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </motion.div>
                )}

                {step === 3 && (
                  <motion.div
                    key="step3"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                  >
                    <CardHeader className="border-b border-white/5">
                      <div className="flex items-center justify-between">
                        <div>
                          <CardTitle>Team Members</CardTitle>
                          <CardDescription>
                            Add additional team members (optional)
                          </CardDescription>
                        </div>
                        <Button
                          type="button"
                          onClick={addMember}
                          variant="outline"
                          size="sm"
                        >
                          <Plus className="h-4 w-4" /> Add
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="p-6 space-y-4">
                      {formData.members.map((member, index) => (
                        <div
                          key={index}
                          className="relative p-4 rounded-xl bg-white/[0.02] border border-white/5"
                        >
                          <button
                            type="button"
                            onClick={() => removeMember(index)}
                            className="absolute top-2 right-2 p-1 text-red-400 hover:bg-red-500/10 rounded"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                          <p className="text-sm font-medium text-cyan-400 mb-3">
                            Member {index + 1}
                          </p>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                            <Input
                              name="name"
                              value={member.name}
                              onChange={e => handleMemberChange(index, e)}
                              placeholder="Name"
                            />
                            <Input
                              name="phoneNumber"
                              value={member.phoneNumber}
                              onChange={e => handleMemberChange(index, e)}
                              placeholder="Phone"
                            />
                            <Input
                              name="email"
                              type="email"
                              value={member.email}
                              onChange={e => handleMemberChange(index, e)}
                              placeholder="2025011075@mmmut.ac.in"
                              className={emailErrors.members?.[index] ? 'border-red-500' : ''}
                            />
                            <Input
                              name="branch"
                              value={member.branch}
                              onChange={e => handleMemberChange(index, e)}
                              placeholder="Branch"
                            />
                          </div>
                          {emailErrors.members?.[index] && (
                            <p className="text-sm text-red-400">{emailErrors.members[index]}</p>
                          )}
                          <div className="space-y-2">
                            <label className="text-sm font-medium text-white/60">
                              Photo (Optional)
                            </label>
                            <div className="flex items-center gap-4">
                              <Input
                                type="file"
                                accept="image/*"
                                onChange={e =>
                                  handleMemberPhotoChange(index, e)
                                }
                                className="file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-cyan-500/10 file:text-cyan-400 hover:file:bg-cyan-500/20"
                              />
                              {memberPhotoPreviews[index] && (
                                <div className="relative w-12 h-12 rounded-full overflow-hidden border-2 border-cyan-500/20">
                                  <img
                                    src={memberPhotoPreviews[index]}
                                    alt="Preview"
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}

                      {formData.members.length === 0 && (
                        <div className="text-center py-8 text-neutral-500">
                          <Users className="h-10 w-10 mx-auto mb-2 opacity-30" />
                          <p>
                            No additional members. Click "Add" to add team
                            members.
                          </p>
                        </div>
                      )}

                      {error && (
                        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                          {error}
                        </div>
                      )}

                      <div className="flex justify-between pt-4">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setStep(2)}
                        >
                          Back
                        </Button>
                        <Button
                          type="submit"
                          variant="premium"
                          disabled={loading}
                        >
                          {loading ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />{' '}
                              Registering...
                            </>
                          ) : (
                            <>
                              Register Team <ArrowRight className="h-4 w-4" />
                            </>
                          )}
                        </Button>
                      </div>
                    </CardContent>
                  </motion.div>
                )}
              </AnimatePresence>
            </form>
          </Card>
        </motion.div>

        <p className="text-center text-neutral-500 text-sm">
          Already have a team?{' '}
          <Link
            href={`/events/${slug}/login`}
            className="text-cyan-400 hover:underline"
          >
            Login here
          </Link>
        </p>
      </div>
    </div>
  );
}
