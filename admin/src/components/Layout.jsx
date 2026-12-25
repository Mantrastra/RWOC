import {
  LogOut,
  Menu,
  Moon,
  Sun,
  X,
  Shield,
  Home,
  Calendar,
  Users,
  FileText,
  Zap,
  GitBranch,
  FileCheck,
  BarChart2,
  ScrollText,
  Settings,
  UserCog,
  ChevronDown,
  Check,
  Layers,
} from "lucide-react";
import React, { useState, useRef, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useEvent } from "../context/EventContext";
import { Button } from "./ui/button";

const Layout = ({ children }) => {
  const { isAuthenticated, isSuperAdmin, admin, logout } = useAuth();
  const { events, selectedEvent, selectEvent } = useEvent();
  const location = useLocation();
  const navigate = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isEventDropdownOpen, setEventDropdownOpen] = useState(false);
  const [isAdminDropdownOpen, setAdminDropdownOpen] = useState(false);
  const eventDropdownRef = useRef(null);
  const adminDropdownRef = useRef(null);
  const [isDark, setIsDark] = useState(() => {
    const saved = localStorage.getItem("theme");
    return saved ? saved === "dark" : true;
  });

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        eventDropdownRef.current &&
        !eventDropdownRef.current.contains(e.target)
      ) {
        setEventDropdownOpen(false);
      }
      if (
        adminDropdownRef.current &&
        !adminDropdownRef.current.contains(e.target)
      ) {
        setAdminDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  React.useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add("dark");
      document.documentElement.classList.remove("light");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      document.documentElement.classList.add("light");
      localStorage.setItem("theme", "light");
    }
  }, [isDark]);

  const toggleTheme = () => setIsDark(!isDark);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  // Hide layout on login page
  if (location.pathname === "/login") {
    return <>{children}</>;
  }

  // Navigation items
  const navItems = [
    { name: "Dashboard", path: "/", icon: Home },
    { name: "Events", path: "/events", icon: Calendar },
    { name: "Teams", path: "/teams", icon: Users, requiresEvent: true },
    { type: "divider", label: "Quizzes" },
    {
      name: "Static Quizzes",
      path: "/quizzes",
      icon: FileText,
      requiresEvent: true,
    },
    { name: "Live Quiz", path: "/live-quiz", icon: Zap, requiresEvent: true },
    { type: "divider", label: "Competition" },
    {
      name: "Issues (Round 3)",
      path: "/issues",
      icon: GitBranch,
      requiresEvent: true,
    },
    ...(isSuperAdmin
      ? [
          {
            name: "Submissions",
            path: "/submissions",
            icon: GitBranch,
            requiresEvent: true,
          },
        ]
      : []),
    {
      name: "Rounds",
      path: "/rounds",
      icon: Layers,
      requiresEvent: true,
    },
    { type: "divider", label: "Insights" },
    { name: "Analytics", path: "/analytics", icon: BarChart2 },
    { name: "Audit Logs", path: "/audit-logs", icon: ScrollText },
    { type: "divider", label: "System" },
    { name: "Settings", path: "/settings", icon: Settings },
    ...(isSuperAdmin
      ? [{ name: "Admins", path: "/admins", icon: UserCog }]
      : []),
  ];

  return (
    <div className="min-h-screen flex transition-colors duration-300 relative bg-background">
      {/* Sidebar */}
      <aside
        className={`fixed top-0 left-0 h-full bg-card border-r border-border z-40 transition-all duration-300 ${isSidebarCollapsed ? "w-16" : "w-64"} hidden md:block`}
      >
        {/* Logo */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-border">
          <Link to="/" className="flex items-center space-x-3 group">
            <div className="w-9 h-9 rounded-xl bg-secondary/50 border border-border flex items-center justify-center transition-all duration-300 group-hover:scale-105">
              <Shield className="h-5 w-5 text-foreground" />
            </div>
            {!isSidebarCollapsed && (
              <div className="flex flex-col">
                <span className="logo-text text-base tracking-tight">
                  Reso<span className="text-muted-foreground">Events</span>
                </span>
                <span className="text-[9px] text-muted-foreground uppercase tracking-widest font-medium -mt-0.5">
                  Admin
                </span>
              </div>
            )}
          </Link>
          <button
            onClick={() => setSidebarCollapsed(!isSidebarCollapsed)}
            className="p-1.5 hover:bg-secondary rounded-lg text-muted-foreground hover:text-foreground transition-colors"
          >
            <Menu className="h-4 w-4" />
          </button>
        </div>

        {/* Event Selector */}
        {!isSidebarCollapsed && isAuthenticated && (
          <div className="p-3 border-b border-border" ref={eventDropdownRef}>
            <button
              onClick={() => setEventDropdownOpen(!isEventDropdownOpen)}
              className="w-full px-3 py-2.5 bg-secondary/50 hover:bg-secondary rounded-xl flex items-center justify-between text-sm transition-colors"
            >
              <div className="flex flex-col items-start">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Event
                </span>
                <span className="font-medium text-foreground truncate max-w-[160px]">
                  {selectedEvent?.title || "Select Event"}
                </span>
              </div>
              <ChevronDown
                className={`h-4 w-4 text-muted-foreground transition-transform ${isEventDropdownOpen ? "rotate-180" : ""}`}
              />
            </button>

            {/* Event Dropdown */}
            {isEventDropdownOpen && (
              <div className="absolute left-3 right-3 mt-1 bg-card border border-border rounded-xl shadow-xl z-50 max-h-64 overflow-y-auto">
                {events.length === 0 ? (
                  <div className="p-3 text-sm text-muted-foreground text-center">
                    No events available
                  </div>
                ) : (
                  events.map((event) => (
                    <button
                      key={event._id}
                      onClick={() => {
                        selectEvent(event);
                        setEventDropdownOpen(false);
                      }}
                      className={`w-full px-3 py-2.5 text-left hover:bg-secondary flex items-center justify-between text-sm transition-colors first:rounded-t-xl last:rounded-b-xl ${selectedEvent?._id === event._id ? "bg-secondary" : ""}`}
                    >
                      <div className="flex flex-col">
                        <span className="font-medium text-foreground">
                          {event.title}
                        </span>
                        <span className="text-xs text-muted-foreground capitalize">
                          {event.status}
                        </span>
                      </div>
                      {selectedEvent?._id === event._id && (
                        <Check className="h-4 w-4 text-[rgb(var(--accent-rgb))]" />
                      )}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {/* Navigation */}
        <nav className="p-3 space-y-1 overflow-y-auto h-[calc(100%-9rem)]">
          {navItems.map((item, index) => {
            if (item.type === "divider") {
              if (isSidebarCollapsed) return null;
              return (
                <div key={index} className="pt-4 pb-2">
                  <span className="px-3 text-[10px] uppercase tracking-wider text-muted-foreground/60 font-medium">
                    {item.label}
                  </span>
                </div>
              );
            }

            const isActive = location.pathname === item.path;
            const isDisabled = item.requiresEvent && !selectedEvent;
            const Icon = item.icon;

            return (
              <Link
                key={item.path}
                to={isDisabled ? "#" : item.path}
                onClick={(e) => isDisabled && e.preventDefault()}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${isActive
                  ? "bg-[rgba(var(--accent-rgb),0.15)] text-[rgb(var(--accent-rgb))]"
                  : isDisabled
                    ? "text-muted-foreground/40 cursor-not-allowed"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary/70"
                  }`}
                title={isSidebarCollapsed ? item.name : undefined}
              >
                <Icon className="h-4 w-4 flex-shrink-0" />
                {!isSidebarCollapsed && <span>{item.name}</span>}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col transition-all duration-300 ${isSidebarCollapsed ? "md:ml-16" : "md:ml-64"}`}
      >
        {/* Top Header */}
        <header className="header-glass sticky top-0 z-30 w-full h-14 sm:h-16 flex items-center justify-between px-4 sm:px-6">
          {/* Mobile Menu Button */}
          <button
            className="md:hidden p-2 rounded-xl hover:bg-secondary/70 transition-colors text-foreground"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
          >
            {isMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>

          {/* Page Title (could be dynamic) */}
          <div className="hidden md:block" />

          {/* Right Side Actions */}
          <div className="flex items-center gap-2">
            {/* Theme Toggle */}
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              className="rounded-xl hover:bg-secondary/70 relative overflow-hidden"
            >
              <Sun
                className={`h-4 w-4 transition-all duration-500 ${isDark ? "rotate-90 scale-0 opacity-0" : "rotate-0 scale-100 opacity-100"} absolute`}
              />
              <Moon
                className={`h-4 w-4 transition-all duration-500 ${isDark ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-0 opacity-0"}`}
              />
            </Button>

            {/* Admin Menu */}
            {isAuthenticated && (
              <div className="relative" ref={adminDropdownRef}>
                <button
                  onClick={() => setAdminDropdownOpen(!isAdminDropdownOpen)}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-secondary/70 transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-[rgba(var(--accent-rgb),0.2)] flex items-center justify-center">
                    <span className="text-sm font-semibold text-[rgb(var(--accent-rgb))]">
                      {admin?.name?.charAt(0).toUpperCase() || "A"}
                    </span>
                  </div>
                  <div className="hidden xs:flex flex-col items-start">
                    <span className="text-sm font-medium text-foreground">
                      {admin?.name || "Admin"}
                    </span>
                    <span className="text-xs sm:text-sm text-muted-foreground capitalize">
                      {admin?.role?.replace("_", " ") || "Admin"}
                    </span>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-muted-foreground transition-transform ${isAdminDropdownOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {/* Admin Dropdown */}
                {isAdminDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-44 sm:w-48 bg-card border border-border rounded-xl shadow-xl z-50 overflow-hidden">
                    <div className="p-3 border-b border-border">
                      <p className="font-medium text-foreground">
                        {admin?.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {admin?.email}
                      </p>
                    </div>
                    <Link
                      to="/settings"
                      onClick={() => setAdminDropdownOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                    >
                      <Settings className="h-4 w-4" />
                      Settings
                    </Link>
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors"
                    >
                      <LogOut className="h-4 w-4" />
                      Logout
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Mobile Navigation Overlay */}
        {isMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            <div
              className="absolute inset-0 bg-black/60"
              onClick={() => setIsMenuOpen(false)}
            />
            <aside className="absolute left-0 top-0 h-full w-64 sm:w-72 bg-card border-r border-border">
              {/* Mobile Logo */}
              <div className="h-16 flex items-center justify-between px-4 border-b border-border">
                <Link
                  to="/"
                  className="flex items-center space-x-3"
                  onClick={() => setIsMenuOpen(false)}
                >
                  <div className="w-9 h-9 rounded-xl bg-secondary/50 border border-border flex items-center justify-center">
                    <Shield className="h-5 w-5 text-foreground" />
                  </div>
                  <span className="logo-text text-base">ResoQuiz</span>
                </Link>
                <button
                  onClick={() => setIsMenuOpen(false)}
                  className="p-2 hover:bg-secondary rounded-lg"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Mobile Event Selector */}
              {isAuthenticated && selectedEvent && (
                <div className="p-3 border-b border-border">
                  <div className="px-3 py-2 bg-secondary/50 rounded-xl">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Current Event
                    </span>
                    <p className="font-medium text-foreground">
                      {selectedEvent.title}
                    </p>
                  </div>
                </div>
              )}

              {/* Mobile Navigation */}
              <nav className="p-3 space-y-1 overflow-y-auto max-h-[calc(100%-10rem)]">
                {navItems.map((item, index) => {
                  if (item.type === "divider") {
                    return (
                      <div key={index} className="pt-4 pb-2">
                        <span className="px-3 text-[10px] uppercase tracking-wider text-muted-foreground/60 font-medium">
                          {item.label}
                        </span>
                      </div>
                    );
                  }

                  const isActive = location.pathname === item.path;
                  const isDisabled = item.requiresEvent && !selectedEvent;
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.path}
                      to={isDisabled ? "#" : item.path}
                      onClick={(e) => {
                        if (isDisabled) {
                          e.preventDefault();
                        } else {
                          setIsMenuOpen(false);
                        }
                      }}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${isActive
                        ? "bg-[rgba(var(--accent-rgb),0.15)] text-[rgb(var(--accent-rgb))]"
                        : isDisabled
                          ? "text-muted-foreground/40 cursor-not-allowed"
                          : "text-muted-foreground hover:text-foreground hover:bg-secondary/70"
                        }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.name}</span>
                    </Link>
                  );
                })}
              </nav>

              {/* Mobile Logout */}
              {isAuthenticated && (
                <div className="absolute bottom-0 left-0 right-0 p-3 border-t border-border">
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-xl transition-colors"
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
                  </button>
                </div>
              )}
            </aside>
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1 w-full px-4 sm:px-6 py-6 sm:py-8 relative z-10">
          {children}
        </main>

        {/* Minimal Footer */}
        <footer className="border-t border-border py-3 sm:py-4 mt-auto relative z-10">
          <div className="w-full px-4 sm:px-6 flex flex-col items-center justify-between gap-2 md:flex-row">
            <p className="text-xs sm:text-sm text-muted-foreground text-center">
              <span className="font-semibold text-foreground">ResoEvents</span>
              <span className="mx-2 opacity-30">•</span>
              <span className="hidden sm:inline">Built for Reso WOC</span>
              <span className="sm:hidden">WOC Admin</span>
            </p>
            <div className="flex items-center gap-3 sm:gap-4 text-xs text-muted-foreground">
              <span>v2.0</span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                <span className="hidden sm:inline">Operational</span>
                <span className="sm:hidden">Live</span>
              </span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default Layout;
