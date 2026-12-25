import { FileText, Radio, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import CreateQuiz from "../components/CreateQuiz";
import Quiz2Admin from "../components/Quiz2Admin";
import QuizList from "../components/QuizList";
import QuizReport from "../components/QuizReport";
import TeamList from "../components/TeamList";
import { quizzesApi } from "../api/quizzes";
import { teamsApi } from "../api/teams";
import { useEvent } from "../context/EventContext";
import { useToast } from "../context/ToastContext";

export default function AdminDashboard() {
  const { eventSlug } = useEvent();
  const { error: showError, success } = useToast();
  const [quizzes, setQuizzes] = useState([]);
  const [teams, setTeams] = useState([]);
  const [activeTab, setActiveTab] = useState("quiz1"); // quiz1, quiz2, teams
  const [view, setView] = useState("list"); // list, create, report
  const [reportQuizId, setReportQuizId] = useState(null);

  const fetchQuizzes = useCallback(async () => {
    if (!eventSlug) return;
    try {
      const res = await quizzesApi.getAll(eventSlug);
      setQuizzes(res.data?.data || res.data || []);
    } catch (error) {
      console.error("Error fetching quizzes:", error);
      showError("Failed to fetch quizzes");
    }
  }, [eventSlug, showError]);

  useEffect(() => {
    if (activeTab !== "quiz1" || !eventSlug) return;
    let cancelled = false;
    quizzesApi
      .getAll(eventSlug)
      .then((res) => {
        if (!cancelled) {
          setQuizzes(res.data?.data || res.data || []);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.error("Error fetching quizzes:", error);
          showError("Failed to fetch quizzes");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, eventSlug, showError]);

  const fetchTeams = async () => {
    if (!eventSlug) return;
    try {
      const res = await teamsApi.getAll(eventSlug);
      setTeams(res.data?.data || res.data || []);
    } catch (error) {
      console.error("Error fetching teams:", error);
      showError("Failed to fetch teams");
    }
  };

  const deleteQuiz = async (id) => {
    try {
      await quizzesApi.delete(eventSlug, id);
      success("Quiz deleted successfully");
      fetchQuizzes();
    } catch (error) {
      console.error("Error deleting quiz:", error);
      showError("Failed to delete quiz. Check console for details.");
    }
  };

  const viewResults = (id) => {
    setReportQuizId(id);
    setView("report");
  };

  // Tab configuration - consistent primary colors only (no green)
  const tabs = [
    {
      id: "quiz1",
      label: "Standard Quiz",
      icon: FileText,
      description: "Self-paced quizzes with deadlines",
    },
    {
      id: "quiz2",
      label: "Live Quiz",
      icon: Radio,
      description: "Real-time synchronized quizzes",
    },
    {
      id: "teams",
      label: "Teams",
      icon: Users,
      description: "Registered participants",
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-6 max-w-7xl">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-foreground">
            Admin Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage quizzes, live sessions, and teams
          </p>
        </div>

        {/* Tab Navigation - Simple underline style */}
        <div className="border-b border-border mb-6">
          <nav className="flex space-x-8">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setView("list");
                    if (tab.id === "teams") fetchTeams();
                  }}
                  className={`flex items-center gap-2 py-3 px-1 border-b-2 transition-colors ${
                    isActive
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground hover:border-muted"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="font-medium">{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Content Area */}
        <div className="bg-card rounded-lg border border-border shadow-sm">
          {/* Quiz 1 Content */}
          {activeTab === "quiz1" && view === "list" && (
            <div className="p-6">
              <QuizList
                quizzes={quizzes}
                onCreateQuiz={() => setView("create")}
                onDeleteQuiz={deleteQuiz}
                onViewResults={viewResults}
                onSelectQuiz={null}
              />
            </div>
          )}

          {activeTab === "quiz1" && view === "create" && (
            <div className="p-6">
              <CreateQuiz
                onBack={() => {
                  setView("list");
                  fetchQuizzes();
                }}
              />
            </div>
          )}

          {activeTab === "quiz1" && view === "report" && reportQuizId && (
            <div className="p-6">
              <QuizReport
                quizId={reportQuizId}
                onBack={() => setView("list")}
              />
            </div>
          )}

          {/* Quiz 2 Content - Full Component */}
          {activeTab === "quiz2" && (
            <div className="p-6">
              <Quiz2Admin key="quiz2-admin" />
            </div>
          )}

          {/* Teams Content */}
          {activeTab === "teams" && (
            <div className="p-6">
              <TeamList teams={teams} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
