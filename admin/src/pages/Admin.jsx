import {
  BarChart,
  Loader2,
  Plus,
  Radio,
  Trash2,
  Users,
  ChevronRight,
  Trophy,
  FileText,
  Clock,
  Sparkles,
  Zap,
  Activity,
  TrendingUp,
  Upload,
  Download,
  GitPullRequest,
} from "lucide-react";
import { useEffect, useState, useRef } from "react";
import { motion } from "motion/react";
import { Button } from "../components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../components/ui/card";
import { Input } from "../components/ui/input";
import { BackgroundGradient } from "../components/ui/background-gradient";
import { LampContainer } from "../components/ui/lamp";
import {
  SpotlightCard,
  PrimaryButton,
  OutlineButton,
  FloatingElement,
  TextAccent,
  IconBox,
} from "../components/ui/aceternity";
import { uploadImage } from "../lib/api";
import api from "../lib/axios";
import Quiz2Admin from "../components/Quiz2Admin";
import IssueManagement from "../components/IssueManagement";

const Admin = () => {
  const [view, setView] = useState("dashboard");
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedQuizId, setSelectedQuizId] = useState(null);
  const [results, setResults] = useState([]);
  const [teams, setTeams] = useState([]);
  const jsonFileInputRef = useRef(null);

  const [quizData, setQuizData] = useState({
    title: "",
    description: "",
    questions: [],
  });

  useEffect(() => {
    if (view === "quiz1-list") {
      fetchQuizzes();
    }
  }, [view]);

  const fetchQuizzes = async () => {
    setLoading(true);
    try {
      const res = await api.get("/api/quizzes");
      setQuizzes(res.data);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteQuiz = async (id) => {
    if (!confirm("Are you sure?")) return;
    try {
      await api.delete(`/api/quizzes/${id}`);
      fetchQuizzes();
    } catch (error) {
      console.error(error);
      alert("Failed to delete quiz");
    }
  };

  const handleViewResults = async (id) => {
    setLoading(true);
    try {
      const res = await api.get(`/api/quizzes/${id}/results`);
      setResults(res.data);
      setSelectedQuizId(id);
      setView("quiz1-results");
    } catch (error) {
      console.error(error);
      alert("Failed to fetch results");
    } finally {
      setLoading(false);
    }
  };

  const addQuestion = () => {
    setQuizData({
      ...quizData,
      questions: [
        ...quizData.questions,
        {
          questionText: "",
          questionImage: "",
          options: [
            { text: "", image: "" },
            { text: "", image: "" },
            { text: "", image: "" },
            { text: "", image: "" },
          ],
          correctOptionIndex: 0,
        },
      ],
    });
  };

  const handleQuestionChange = (index, field, value) => {
    const newQuestions = [...quizData.questions];
    newQuestions[index][field] = value;
    setQuizData({ ...quizData, questions: newQuestions });
  };

  const handleOptionChange = (qIndex, oIndex, field, value) => {
    const newQuestions = [...quizData.questions];
    newQuestions[qIndex].options[oIndex][field] = value;
    setQuizData({ ...quizData, questions: newQuestions });
  };

  const handleQuestionImageUpload = async (index, file) => {
    if (!file) return;
    try {
      const url = await uploadImage(file);
      handleQuestionChange(index, "questionImage", url);
    } catch (error) {
      alert("Image upload failed");
    }
  };

  const handleOptionImageUpload = async (qIndex, oIndex, file) => {
    if (!file) return;
    try {
      const url = await uploadImage(file);
      handleOptionChange(qIndex, oIndex, "image", url);
    } catch (error) {
      alert("Image upload failed");
    }
  };

  const removeQuestion = (index) => {
    const newQuestions = [...quizData.questions];
    newQuestions.splice(index, 1);
    setQuizData({ ...quizData, questions: newQuestions });
  };

  const handleCreateQuizSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/api/quizzes", quizData);
      alert("Quiz created successfully");
      setQuizData({ title: "", description: "", questions: [] });
      setView("quiz1-list");
      fetchQuizzes();
    } catch (error) {
      console.error(error);
      alert("Failed to create quiz");
    } finally {
      setLoading(false);
    }
  };

  const handleJsonFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset file input
    if (jsonFileInputRef.current) {
      jsonFileInputRef.current.value = "";
    }

    try {
      const text = await file.text();
      const jsonData = JSON.parse(text);

      // Validate JSON structure
      if (!jsonData.title || typeof jsonData.title !== "string") {
        throw new Error("Missing or invalid 'title' field");
      }
      if (!jsonData.questions || !Array.isArray(jsonData.questions)) {
        throw new Error("Missing or invalid 'questions' array");
      }
      if (jsonData.questions.length === 0) {
        throw new Error("Quiz must have at least one question");
      }

      // Validate each question
      for (let i = 0; i < jsonData.questions.length; i++) {
        const q = jsonData.questions[i];
        if (!q.questionText || typeof q.questionText !== "string") {
          throw new Error(
            `Question ${i + 1}: Missing or invalid 'questionText'`
          );
        }
        if (!q.options || !Array.isArray(q.options) || q.options.length < 2) {
          throw new Error(`Question ${i + 1}: Must have at least 2 options`);
        }
        if (
          typeof q.correctOptionIndex !== "number" ||
          q.correctOptionIndex < 0 ||
          q.correctOptionIndex >= q.options.length
        ) {
          throw new Error(`Question ${i + 1}: Invalid 'correctOptionIndex'`);
        }
      }

      // Create quiz via API
      setLoading(true);
      await api.post("/api/quizzes", {
        title: jsonData.title,
        description: jsonData.description || "",
        questions: jsonData.questions,
      });
      alert("Quiz created successfully from JSON!");
      fetchQuizzes();
    } catch (error) {
      console.error(error);
      if (error instanceof SyntaxError) {
        alert("Invalid JSON file. Please check the format.");
      } else if (error.response?.status === 401) {
        alert(
          "Unauthorized: Your admin password is incorrect. Please log out and log in again with the correct password."
        );
      } else {
        alert(`Failed to create quiz: ${error.message}`);
      }
    } finally {
      setLoading(false);
    }
  };

  // ==================== RENDER: QUIZ2 ADMIN ====================
  if (view === "quiz2") {
    return (
      <div className="space-y-8 page-enter relative">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-4">
            <IconBox>
              <Zap className="h-6 w-6" />
            </IconBox>
            <div>
              <h1 className="text-2xl font-bold text-foreground">
                Live Quiz Management
              </h1>
              <p className="text-muted-foreground mt-0.5">
                Create and control real-time quiz sessions
              </p>
            </div>
          </div>
          <OutlineButton onClick={() => setView("dashboard")}>
            <ChevronRight className="h-4 w-4 rotate-180" />
            Back to Dashboard
          </OutlineButton>
        </div>
        <Quiz2Admin />
      </div>
    );
  }

  // ==================== RENDER: ISSUE MANAGEMENT ====================
  if (view === "issues") {
    return (
      <div className="space-y-8 page-enter relative">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-4">
            <IconBox>
              <GitPullRequest className="h-6 w-6" />
            </IconBox>
            <div>
              <h1 className="text-2xl font-bold text-foreground">
                Issue Management (Round 2)
              </h1>
              <p className="text-muted-foreground mt-0.5">
                Manage assignments, review PRs, and control round 2 progress
              </p>
            </div>
          </div>
          <OutlineButton onClick={() => setView("dashboard")}>
            <ChevronRight className="h-4 w-4 rotate-180" />
            Back to Dashboard
          </OutlineButton>
        </div>
        <IssueManagement />
      </div>
    );
  }

  // ==================== RENDER: CREATE QUIZ 1 ====================
  if (view === "quiz1-create") {
    return (
      <div className="max-w-4xl mx-auto space-y-8 page-enter">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-4">
            <IconBox>
              <FileText className="h-6 w-6" />
            </IconBox>
            <div>
              <h1 className="text-2xl font-bold text-foreground">
                Create New Quiz
              </h1>
              <p className="text-muted-foreground mt-0.5">
                Build your static quiz with questions and options
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            onClick={() => setView("quiz1-list")}
            className="hover:bg-secondary rounded-xl"
          >
            Cancel
          </Button>
        </div>

        <form onSubmit={handleCreateQuizSubmit} className="space-y-6">
          <SpotlightCard className="p-8">
            <h3 className="text-lg font-semibold mb-6 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[rgb(var(--accent-rgb))]" />
              Quiz Details
            </h3>
            <div className="space-y-5">
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">
                  Quiz Title
                </label>
                <Input
                  required
                  value={quizData.title}
                  onChange={(e) =>
                    setQuizData({ ...quizData, title: e.target.value })
                  }
                  className="h-12"
                  placeholder="Enter an engaging quiz title..."
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">
                  Description
                </label>
                <Input
                  required
                  value={quizData.description}
                  onChange={(e) =>
                    setQuizData({ ...quizData, description: e.target.value })
                  }
                  className="h-12"
                  placeholder="Brief description of your quiz..."
                />
              </div>
            </div>
          </SpotlightCard>

          <div className="space-y-4">
            {quizData.questions.map((q, qIndex) => (
              <SpotlightCard key={qIndex} className="p-6">
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-[rgba(var(--accent-rgb),0.1)] flex items-center justify-center text-sm font-bold text-[rgb(var(--accent-rgb))]">
                      {qIndex + 1}
                    </span>
                    <span className="font-semibold">Question {qIndex + 1}</span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeQuestion(qIndex)}
                    className="hover:bg-destructive/10 text-destructive rounded-xl"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <div className="space-y-5">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-muted-foreground">
                      Question Text
                    </label>
                    <Input
                      required
                      value={q.questionText}
                      onChange={(e) =>
                        handleQuestionChange(
                          qIndex,
                          "questionText",
                          e.target.value
                        )
                      }
                      placeholder="Enter your question..."
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-muted-foreground">
                      Question Image (Optional)
                    </label>
                    <Input
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        handleQuestionImageUpload(qIndex, e.target.files[0])
                      }
                      className="file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-medium file:bg-secondary file:text-foreground"
                    />
                    {q.questionImage && (
                      <p className="text-xs text-green-500 flex items-center gap-1">
                        <Sparkles className="h-3 w-3" /> Image uploaded
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {q.options.map((opt, oIndex) => (
                      <div
                        key={oIndex}
                        className="space-y-3 p-4 rounded-xl bg-secondary/30 border border-border hover:border-[rgba(var(--accent-rgb),0.3)] transition-colors"
                      >
                        <div className="flex justify-between items-center">
                          <label className="text-xs font-medium text-muted-foreground">
                            Option {oIndex + 1}
                          </label>
                          <label className="flex items-center gap-2 text-xs cursor-pointer">
                            <span
                              className={
                                q.correctOptionIndex === oIndex
                                  ? "text-green-500"
                                  : "text-muted-foreground"
                              }
                            >
                              Correct
                            </span>
                            <input
                              type="radio"
                              name={`correct-${qIndex}`}
                              checked={q.correctOptionIndex === oIndex}
                              onChange={() =>
                                handleQuestionChange(
                                  qIndex,
                                  "correctOptionIndex",
                                  oIndex
                                )
                              }
                              className="w-4 h-4 accent-green-500"
                            />
                          </label>
                        </div>
                        <Input
                          placeholder="Option text..."
                          value={opt.text}
                          onChange={(e) =>
                            handleOptionChange(
                              qIndex,
                              oIndex,
                              "text",
                              e.target.value
                            )
                          }
                          className="h-10"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </SpotlightCard>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={addQuestion}
            className="w-full h-14 border-dashed border-2 border-border hover:border-[rgba(var(--accent-rgb),0.4)] hover:bg-secondary/30 text-muted-foreground text-base rounded-xl"
          >
            <Plus className="h-5 w-5 mr-2" /> Add New Question
          </Button>

          <PrimaryButton
            type="submit"
            disabled={loading}
            className="w-full h-14 text-base"
          >
            {loading ? (
              <>
                <Loader2 className="animate-spin h-5 w-5" /> Creating Quiz...
              </>
            ) : (
              <>
                <Sparkles className="h-5 w-5" /> Create Quiz
              </>
            )}
          </PrimaryButton>
        </form>
      </div>
    );
  }

  // ==================== RENDER: QUIZ 1 RESULTS ====================
  if (view === "quiz1-results") {
    return (
      <div className="space-y-8 page-enter">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-4">
            <IconBox>
              <Trophy className="h-6 w-6" />
            </IconBox>
            <div>
              <h1 className="text-2xl font-bold text-foreground">
                Quiz Results
              </h1>
              <p className="text-muted-foreground mt-0.5">
                View participant scores and rankings
              </p>
            </div>
          </div>
          <OutlineButton onClick={() => setView("quiz1-list")}>
            <ChevronRight className="h-4 w-4 rotate-180" />
            Back to Quizzes
          </OutlineButton>
        </div>

        <div className="table-premium overflow-hidden">
          <table className="w-full">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Team Name</th>
                <th>College</th>
                <th>Score</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {results.map((result, index) => {
                const hasAttempted = result.hasAttempted !== false;
                const rank = hasAttempted ? (result.rank ?? index + 1) : null;
                return (
                  <tr key={result._id || result.teamId?._id || index}>
                    <td className="font-medium">
                      {hasAttempted ? (
                        <span
                          className={`rank-badge ${rank === 1
                            ? "rank-1"
                            : rank === 2
                              ? "rank-2"
                              : rank === 3
                                ? "rank-3"
                                : "rank-other"
                            }`}
                        >
                          {rank}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                    <td className="font-medium text-foreground">
                      {result.teamId?.teamName || "Unknown Team"}
                    </td>
                    <td className="text-muted-foreground">
                      {result.teamId?.collegeName || "-"}
                    </td>
                    <td>
                      {hasAttempted ? (
                        <span className="px-3 py-1 rounded-full bg-green-500/10 text-green-500 font-semibold text-sm">
                          {result.totalScore ?? result.score ?? 0}
                        </span>
                      ) : (
                        <span className="px-3 py-1 rounded-full bg-amber-500/10 text-amber-500 font-medium text-xs">
                          Not Attempted
                        </span>
                      )}
                    </td>
                    <td className="text-muted-foreground">
                      {result.total ?? "-"}
                    </td>
                  </tr>
                );
              })}
              {results.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center py-16">
                    <div className="empty-state">
                      <div className="empty-state-icon">
                        <Trophy className="h-8 w-8" />
                      </div>
                      <p className="text-muted-foreground">
                        No teams found yet
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  const fetchTeams = async () => {
    setLoading(true);
    try {
      const res = await api.get("/api/teams");
      setTeams(res.data.data || res.data);
      setView("teams");
    } catch (error) {
      console.error(error);
      alert("Failed to fetch teams");
    } finally {
      setLoading(false);
    }
  };

  // ==================== RENDER: TEAMS LIST ====================
  if (view === "teams") {
    return (
      <div className="space-y-8 page-enter">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-4">
            <IconBox>
              <Users className="h-6 w-6" />
            </IconBox>
            <div>
              <h1 className="text-2xl font-bold text-foreground">
                Registered Teams
              </h1>
              <p className="text-muted-foreground mt-0.5">
                All participants and their details
              </p>
            </div>
          </div>
          <OutlineButton onClick={() => setView("dashboard")}>
            <ChevronRight className="h-4 w-4 rotate-180" />
            Back to Dashboard
          </OutlineButton>
        </div>

        <div className="table-premium overflow-hidden">
          <table className="w-full">
            <thead>
              <tr>
                <th>Team ID</th>
                <th>Team Name</th>
                <th>College</th>
                <th>Leader</th>
                <th>Phone</th>
                <th>Members</th>
              </tr>
            </thead>
            <tbody>
              {teams.map((team) => (
                <tr key={team._id}>
                  <td className="font-mono text-foreground/80">
                    {team.teamId}
                  </td>
                  <td className="font-medium text-foreground">
                    {team.teamName}
                  </td>
                  <td className="text-muted-foreground">{team.collegeName}</td>
                  <td className="text-muted-foreground">
                    {team.teamLeader?.name}
                  </td>
                  <td className="text-muted-foreground">
                    {team.teamLeader?.phoneNumber || team.teamLeader?.phone}
                  </td>
                  <td>
                    <span className="px-3 py-1 rounded-full bg-[rgba(var(--accent-rgb),0.1)] text-[rgb(var(--accent-rgb))] font-medium text-sm">
                      {team.members?.length || 0}
                    </span>
                  </td>
                </tr>
              ))}
              {teams.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center py-16">
                    <div className="empty-state">
                      <div className="empty-state-icon">
                        <Users className="h-8 w-8" />
                      </div>
                      <p className="text-muted-foreground">
                        No teams registered yet
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // ==================== RENDER: QUIZ 1 LIST ====================
  if (view === "quiz1-list") {
    return (
      <div className="space-y-8 page-enter">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-4">
            <IconBox>
              <FileText className="h-6 w-6" />
            </IconBox>
            <div>
              <h1 className="text-2xl font-bold text-foreground">
                Static Quizzes
              </h1>
              <p className="text-muted-foreground mt-0.5">
                Manage self-paced quiz content
              </p>
            </div>
          </div>
          <div className="flex gap-3 items-center">
            <a
              href="/quiz.example.json"
              download="quiz.example.json"
              className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors"
            >
              <Download className="h-4 w-4" />
              Example JSON
            </a>
            <OutlineButton onClick={() => setView("dashboard")}>
              <ChevronRight className="h-4 w-4 rotate-180" />
              Back
            </OutlineButton>
            <OutlineButton
              onClick={() => jsonFileInputRef.current?.click()}
              disabled={loading}
            >
              <Upload className="h-4 w-4" />
              Upload JSON
            </OutlineButton>
            <input
              type="file"
              ref={jsonFileInputRef}
              accept=".json,application/json"
              onChange={handleJsonFileUpload}
              className="hidden"
            />
            <PrimaryButton onClick={() => setView("quiz1-create")}>
              <Plus className="h-4 w-4" /> Create Quiz
            </PrimaryButton>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="relative w-14 h-14">
              <div className="absolute inset-0 rounded-full border-2 border-muted" />
              <div className="absolute inset-0 rounded-full border-2 border-[rgb(var(--accent-rgb))] border-t-transparent animate-spin" />
            </div>
            <p className="text-muted-foreground mt-4">Loading quizzes...</p>
          </div>
        ) : (
          <div className="grid gap-4">
            {quizzes.map((quiz) => (
              <SpotlightCard key={quiz._id} className="p-6 group">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <IconBox>
                      <FileText className="h-6 w-6" />
                    </IconBox>
                    <div>
                      <h3 className="text-lg font-semibold text-foreground">
                        {quiz.title}
                      </h3>
                      <p className="text-sm text-muted-foreground mt-0.5">
                        {quiz.description}
                      </p>
                      <div className="flex items-center gap-3 mt-2">
                        <span className="text-xs text-muted-foreground flex items-center gap-1">
                          <FileText className="h-3 w-3" />
                          {quiz.questions?.length || 0} Questions
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleViewResults(quiz._id)}
                      className="hover:bg-secondary rounded-xl"
                    >
                      <BarChart className="h-4 w-4 mr-2" /> Results
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteQuiz(quiz._id)}
                      className="hover:bg-destructive/10 text-destructive rounded-xl"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </SpotlightCard>
            ))}
            {quizzes.length === 0 && (
              <div className="empty-state py-20">
                <FloatingElement>
                  <div className="empty-state-icon">
                    <FileText className="h-10 w-10" />
                  </div>
                </FloatingElement>
                <p className="text-lg font-medium text-muted-foreground mb-2 mt-4">
                  No quizzes found
                </p>
                <p className="text-sm text-muted-foreground/70 mb-6">
                  Create your first quiz to get started
                </p>
                <PrimaryButton onClick={() => setView("quiz1-create")}>
                  <Plus className="h-4 w-4" /> Create Your First Quiz
                </PrimaryButton>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ==================== RENDER: DASHBOARD (DEFAULT) ====================
  return (
    <div className="space-y-8 page-enter relative">
      {/* Lamp Effect Header */}
      <LampContainer className="bg-transparent min-h-[350px] -mt-8 -mx-6 lg:-mx-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.5 }}
          className="text-center"
        >
          <h1 className="text-4xl md:text-5xl font-bold text-foreground">
            Welcome back, <TextAccent bold>Admin</TextAccent>
          </h1>
          <p className="text-muted-foreground mt-3 text-lg">
            Manage your quizzes and participants
          </p>
          <div className="flex items-center justify-center gap-3 mt-6 px-5 py-3 mt-8 bg-secondary/30 rounded-2xl border border-border inline-flex">
            <Clock className="h-5 w-5 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">
              {new Date().toLocaleDateString("en-US", {
                weekday: "long",
                month: "short",
                day: "numeric",
              })}
            </span>
          </div>
        </motion.div>
      </LampContainer>

      {/* Cards Grid with BackgroundGradient */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 relative z-10 -mt-24">
        {/* Live Quiz Card */}
        <BackgroundGradient containerClassName="h-full">
          <div
            className="bg-card rounded-3xl p-8 h-full cursor-pointer group border border-border hover:border-transparent transition-colors"
            onClick={() => setView("quiz2")}
          >
            <div className="flex flex-col h-full">
              <div className="flex items-start justify-between mb-6">
                <IconBox className="transition-transform duration-300 group-hover:scale-110">
                  <Radio className="h-7 w-7" />
                </IconBox>
                <span className="badge badge-live">
                  <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                  LIVE
                </span>
              </div>

              <div className="flex-1">
                <h3 className="text-2xl font-bold text-foreground mb-2">
                  Live Quiz
                </h3>
                <p className="text-muted-foreground leading-relaxed">
                  Create and manage live quizzes with real-time participant
                  tracking and instant leaderboards.
                </p>
              </div>

              <div className="mt-8">
                <PrimaryButton className="w-full group-hover:-translate-y-0.5 transition-transform">
                  <span>Manage Live Quizzes</span>
                  <ChevronRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                </PrimaryButton>
              </div>
            </div>
          </div>
        </BackgroundGradient>

        {/* Issue Management Card (Round 2) */}
        <BackgroundGradient containerClassName="h-full">
          <div
            className="bg-card rounded-3xl p-8 h-full cursor-pointer group border border-border hover:border-transparent transition-colors"
            onClick={() => setView("issues")}
          >
            <div className="flex flex-col h-full">
              <div className="flex items-start justify-between mb-6">
                <IconBox className="transition-transform duration-300 group-hover:scale-110">
                  <GitPullRequest className="h-7 w-7" />
                </IconBox>
                <div className="flex items-center gap-2 text-muted-foreground text-sm">
                  <Activity className="h-4 w-4" />
                  <span>Round 2</span>
                </div>
              </div>

              <div className="flex-1">
                <h3 className="text-2xl font-bold text-foreground mb-2">
                  Issue Management
                </h3>
                <p className="text-muted-foreground leading-relaxed">
                  Assign issues, review Pull Requests, and manage team progress (Round 2).
                </p>
              </div>

              <div className="mt-8">
                <PrimaryButton className="w-full group-hover:-translate-y-0.5 transition-transform">
                  <span>Manage Issues</span>
                  <ChevronRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                </PrimaryButton>
              </div>
            </div>
          </div>
        </BackgroundGradient>

        {/* Static Quiz Card */}
        <BackgroundGradient containerClassName="h-full">
          <div
            className="bg-card rounded-3xl p-8 h-full cursor-pointer group border border-border hover:border-transparent transition-colors"
            onClick={() => setView("quiz1-list")}
          >
            <div className="flex flex-col h-full">
              <div className="flex items-start justify-between mb-6">
                <IconBox className="transition-transform duration-300 group-hover:scale-110">
                  <BarChart className="h-7 w-7" />
                </IconBox>
                <div className="flex items-center gap-2 text-muted-foreground text-sm">
                  <Activity className="h-4 w-4" />
                  <span>{quizzes.length || 0}</span>
                </div>
              </div>

              <div className="flex-1">
                <h3 className="text-2xl font-bold text-foreground mb-2">
                  Static Quizzes
                </h3>
                <p className="text-muted-foreground leading-relaxed">
                  Traditional quizzes that teams can take at their own pace with
                  automatic scoring.
                </p>
              </div>

              <div className="mt-8">
                <OutlineButton className="w-full group-hover:-translate-y-0.5 transition-transform">
                  <span>Manage Quizzes</span>
                  <ChevronRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                </OutlineButton>
              </div>
            </div>
          </div>
        </BackgroundGradient>

        {/* Teams Card */}
        <BackgroundGradient containerClassName="h-full">
          <div
            className="bg-card rounded-3xl p-8 h-full cursor-pointer group border border-border hover:border-transparent transition-colors"
            onClick={fetchTeams}
          >
            <div className="flex flex-col h-full">
              <div className="flex items-start justify-between mb-6">
                <IconBox className="transition-transform duration-300 group-hover:scale-110">
                  <Users className="h-7 w-7" />
                </IconBox>
                <div className="flex items-center gap-2 text-muted-foreground text-sm">
                  <TrendingUp className="h-4 w-4" />
                  <span>View All</span>
                </div>
              </div>

              <div className="flex-1">
                <h3 className="text-2xl font-bold text-foreground mb-2">
                  Teams
                </h3>
                <p className="text-muted-foreground leading-relaxed">
                  View and manage all registered teams, members, and contact
                  information.
                </p>
              </div>

              <div className="mt-8">
                <OutlineButton className="w-full group-hover:-translate-y-0.5 transition-transform">
                  <span>View Teams</span>
                  <ChevronRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                </OutlineButton>
              </div>
            </div>
          </div>
        </BackgroundGradient>
      </div>
    </div>
  );
};

export default Admin;
