import { useState, useEffect } from "react";
import {
  Settings as SettingsIcon,
  User,
  Lock,
  Bell,
  Palette,
  Save,
  Eye,
  EyeOff,
  Mail,
  Shield,
  CheckCircle,
  AlertCircle,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Button } from "../components/ui/button";
import { LoadingSpinner } from "../components/common/LoadingState";
import { adminApi } from "../api/admin";

const Settings = () => {
  const { admin, updateProfile } = useAuth();
  const { success, error: showError } = useToast();

  const [activeTab, setActiveTab] = useState("profile");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Profile form state
  const [profileData, setProfileData] = useState({
    name: admin?.name || "",
    email: admin?.email || "",
  });

  // Password form state
  const [passwordData, setPasswordData] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });

  // Password validation
  const [passwordErrors, setPasswordErrors] = useState({});

  // Update profile data when admin changes
  useEffect(() => {
    if (admin) {
      setProfileData({
        name: admin.name || "",
        email: admin.email || "",
      });
    }
  }, [admin]);

  // Handle profile change
  const handleProfileChange = (e) => {
    const { name, value } = e.target;
    setProfileData((prev) => ({ ...prev, [name]: value }));
  };

  // Handle password change
  const handlePasswordChange = (e) => {
    const { name, value } = e.target;
    setPasswordData((prev) => ({ ...prev, [name]: value }));

    // Clear errors for this field
    setPasswordErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  // Validate password
  const validatePassword = () => {
    const errors = {};

    if (!passwordData.current_password) {
      errors.current_password = "Current password is required";
    }

    if (!passwordData.new_password) {
      errors.new_password = "New password is required";
    } else if (passwordData.new_password.length < 8) {
      errors.new_password = "Password must be at least 8 characters";
    }

    if (passwordData.new_password !== passwordData.confirm_password) {
      errors.confirm_password = "Passwords do not match";
    }

    setPasswordErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Save profile
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      await adminApi.updateMe(profileData);
      updateProfile(profileData);
      success("Profile updated successfully");
    } catch (err) {
      showError(err.response?.data?.error || "Failed to update profile");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Change password
  const handleChangePassword = async (e) => {
    e.preventDefault();

    if (!validatePassword()) {
      return;
    }

    setIsSubmitting(true);

    try {
      await adminApi.updateMe({
        current_password: passwordData.current_password,
        new_password: passwordData.new_password,
      });
      success("Password changed successfully");
      setPasswordData({
        current_password: "",
        new_password: "",
        confirm_password: "",
      });
    } catch (err) {
      showError(err.response?.data?.error || "Failed to change password");
    } finally {
      setIsSubmitting(false);
    }
  };

  const tabs = [
    { id: "profile", label: "Profile", icon: User },
    { id: "security", label: "Security", icon: Lock },
    { id: "notifications", label: "Notifications", icon: Bell },
    { id: "appearance", label: "Appearance", icon: Palette },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Manage your account and preferences
        </p>
      </div>

      {/* Content */}
      <div className="grid gap-6 md:grid-cols-[240px_1fr]">
        {/* Sidebar Tabs */}
        <div className="bg-card border border-border rounded-xl p-3 h-fit">
          <nav className="space-y-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                    activeTab === tab.id
                      ? "bg-[rgba(var(--accent-rgb),0.15)] text-[rgb(var(--accent-rgb))]"
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary/50"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Tab Content */}
        <div className="bg-card border border-border rounded-xl p-6">
          {/* Profile Tab */}
          {activeTab === "profile" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-foreground">
                  Profile Information
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Update your personal information
                </p>
              </div>

              {/* Avatar */}
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-2xl bg-[rgba(var(--accent-rgb),0.2)] flex items-center justify-center">
                  <span className="text-3xl font-bold text-[rgb(var(--accent-rgb))]">
                    {admin?.name?.charAt(0).toUpperCase() || "A"}
                  </span>
                </div>
                <div>
                  <p className="font-medium text-foreground">{admin?.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {admin?.email}
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <Shield className="h-3.5 w-3.5 text-[rgb(var(--accent-rgb))]" />
                    <span className="text-xs text-[rgb(var(--accent-rgb))] capitalize">
                      {admin?.role?.replace("_", " ")}
                    </span>
                  </div>
                </div>
              </div>

              <form
                onSubmit={handleSaveProfile}
                className="space-y-4 pt-4 border-t border-border"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-foreground">
                      Name
                    </label>
                    <input
                      type="text"
                      name="name"
                      value={profileData.name}
                      onChange={handleProfileChange}
                      className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-foreground">
                      Email
                    </label>
                    <input
                      type="email"
                      name="email"
                      value={profileData.email}
                      onChange={handleProfileChange}
                      className="w-full px-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-4">
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? (
                      <LoadingSpinner size="sm" />
                    ) : (
                      <Save className="h-4 w-4 mr-2" />
                    )}
                    {isSubmitting ? "Saving..." : "Save Changes"}
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* Security Tab */}
          {activeTab === "security" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-foreground">
                  Security Settings
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Manage your password and security preferences
                </p>
              </div>

              <form
                onSubmit={handleChangePassword}
                className="space-y-4 pt-4 border-t border-border"
              >
                <h3 className="font-medium text-foreground">Change Password</h3>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">
                    Current Password
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrentPassword ? "text" : "password"}
                      name="current_password"
                      value={passwordData.current_password}
                      onChange={handlePasswordChange}
                      className={`w-full px-4 py-2.5 pr-12 bg-secondary/50 border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)] ${
                        passwordErrors.current_password
                          ? "border-red-500"
                          : "border-border"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowCurrentPassword(!showCurrentPassword)
                      }
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showCurrentPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {passwordErrors.current_password && (
                    <p className="text-xs text-red-400 flex items-center gap-1">
                      <AlertCircle className="h-3 w-3" />
                      {passwordErrors.current_password}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? "text" : "password"}
                      name="new_password"
                      value={passwordData.new_password}
                      onChange={handlePasswordChange}
                      className={`w-full px-4 py-2.5 pr-12 bg-secondary/50 border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)] ${
                        passwordErrors.new_password
                          ? "border-red-500"
                          : "border-border"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showNewPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {passwordErrors.new_password && (
                    <p className="text-xs text-red-400 flex items-center gap-1">
                      <AlertCircle className="h-3 w-3" />
                      {passwordErrors.new_password}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      name="confirm_password"
                      value={passwordData.confirm_password}
                      onChange={handlePasswordChange}
                      className={`w-full px-4 py-2.5 pr-12 bg-secondary/50 border rounded-xl text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)] ${
                        passwordErrors.confirm_password
                          ? "border-red-500"
                          : "border-border"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {passwordErrors.confirm_password && (
                    <p className="text-xs text-red-400 flex items-center gap-1">
                      <AlertCircle className="h-3 w-3" />
                      {passwordErrors.confirm_password}
                    </p>
                  )}
                </div>

                <div className="flex justify-end pt-4">
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting ? (
                      <LoadingSpinner size="sm" />
                    ) : (
                      <Lock className="h-4 w-4 mr-2" />
                    )}
                    {isSubmitting ? "Changing..." : "Change Password"}
                  </Button>
                </div>
              </form>

              {/* Session Info */}
              <div className="pt-6 border-t border-border">
                <h3 className="font-medium text-foreground mb-4">
                  Active Sessions
                </h3>
                <div className="bg-secondary/30 rounded-xl p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-green-500/20 flex items-center justify-center">
                        <CheckCircle className="h-5 w-5 text-green-400" />
                      </div>
                      <div>
                        <p className="font-medium text-foreground">
                          Current Session
                        </p>
                        <p className="text-xs text-muted-foreground">
                          This device • Active now
                        </p>
                      </div>
                    </div>
                    <span className="px-2 py-1 bg-green-500/20 text-green-400 text-xs rounded-lg">
                      Current
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Notifications Tab */}
          {activeTab === "notifications" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-foreground">
                  Notification Preferences
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Choose what notifications you receive
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-border">
                <div className="flex items-center justify-between p-4 bg-secondary/30 rounded-xl">
                  <div>
                    <p className="font-medium text-foreground">
                      Email Notifications
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Receive important updates via email
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      defaultChecked
                    />
                    <div className="w-11 h-6 bg-secondary rounded-full peer peer-checked:bg-[rgb(var(--accent-rgb))] peer-focus:ring-2 peer-focus:ring-[rgba(var(--accent-rgb),0.5)] transition-colors after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full"></div>
                  </label>
                </div>

                <div className="flex items-center justify-between p-4 bg-secondary/30 rounded-xl">
                  <div>
                    <p className="font-medium text-foreground">
                      New Submission Alerts
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Get notified when teams submit
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      defaultChecked
                    />
                    <div className="w-11 h-6 bg-secondary rounded-full peer peer-checked:bg-[rgb(var(--accent-rgb))] peer-focus:ring-2 peer-focus:ring-[rgba(var(--accent-rgb),0.5)] transition-colors after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full"></div>
                  </label>
                </div>

                <div className="flex items-center justify-between p-4 bg-secondary/30 rounded-xl">
                  <div>
                    <p className="font-medium text-foreground">
                      PR Review Requests
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Alert when PRs need review
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      defaultChecked
                    />
                    <div className="w-11 h-6 bg-secondary rounded-full peer peer-checked:bg-[rgb(var(--accent-rgb))] peer-focus:ring-2 peer-focus:ring-[rgba(var(--accent-rgb),0.5)] transition-colors after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full"></div>
                  </label>
                </div>

                <div className="flex items-center justify-between p-4 bg-secondary/30 rounded-xl">
                  <div>
                    <p className="font-medium text-foreground">
                      System Announcements
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Important system updates
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" className="sr-only peer" />
                    <div className="w-11 h-6 bg-secondary rounded-full peer peer-checked:bg-[rgb(var(--accent-rgb))] peer-focus:ring-2 peer-focus:ring-[rgba(var(--accent-rgb),0.5)] transition-colors after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full"></div>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Appearance Tab */}
          {activeTab === "appearance" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-foreground">
                  Appearance
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Customize the look and feel
                </p>
              </div>

              <div className="space-y-4 pt-4 border-t border-border">
                <div>
                  <p className="font-medium text-foreground mb-3">Theme</p>
                  <div className="grid grid-cols-2 gap-3">
                    <button className="p-4 bg-zinc-900 border-2 border-[rgb(var(--accent-rgb))] rounded-xl flex flex-col items-center gap-2 transition-all">
                      <div className="w-full h-12 bg-zinc-800 rounded-lg flex items-center justify-center">
                        <span className="text-white text-xs">Dark</span>
                      </div>
                      <span className="text-sm text-white">Dark Mode</span>
                    </button>
                    <button className="p-4 bg-gray-100 border-2 border-border rounded-xl flex flex-col items-center gap-2 transition-all hover:border-border/80">
                      <div className="w-full h-12 bg-white border border-gray-200 rounded-lg flex items-center justify-center">
                        <span className="text-gray-900 text-xs">Light</span>
                      </div>
                      <span className="text-sm text-gray-900">Light Mode</span>
                    </button>
                  </div>
                </div>

                <div className="pt-4">
                  <p className="font-medium text-foreground mb-3">
                    Accent Color
                  </p>
                  <div className="flex gap-3">
                    <button className="w-10 h-10 rounded-xl bg-blue-500 ring-2 ring-offset-2 ring-offset-background ring-blue-500" />
                    <button className="w-10 h-10 rounded-xl bg-purple-500 hover:ring-2 hover:ring-offset-2 hover:ring-offset-background hover:ring-purple-500 transition-all" />
                    <button className="w-10 h-10 rounded-xl bg-green-500 hover:ring-2 hover:ring-offset-2 hover:ring-offset-background hover:ring-green-500 transition-all" />
                    <button className="w-10 h-10 rounded-xl bg-orange-500 hover:ring-2 hover:ring-offset-2 hover:ring-offset-background hover:ring-orange-500 transition-all" />
                    <button className="w-10 h-10 rounded-xl bg-pink-500 hover:ring-2 hover:ring-offset-2 hover:ring-offset-background hover:ring-pink-500 transition-all" />
                  </div>
                </div>

                <div className="flex items-center justify-between p-4 bg-secondary/30 rounded-xl mt-6">
                  <div>
                    <p className="font-medium text-foreground">Compact Mode</p>
                    <p className="text-sm text-muted-foreground">
                      Reduce spacing and padding
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" className="sr-only peer" />
                    <div className="w-11 h-6 bg-secondary rounded-full peer peer-checked:bg-[rgb(var(--accent-rgb))] peer-focus:ring-2 peer-focus:ring-[rgba(var(--accent-rgb),0.5)] transition-colors after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-full"></div>
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Settings;
