import {
  BarChart,
  CheckCircle,
  Clock,
  Eye,
  Loader2,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  SkipForward,
  Square,
  Trash2,
  Users,
  Wifi,
  WifiOff,
  X,
  XCircle,
  MoreVertical, // Added missing import
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
import { uploadImage } from "../lib/api";
import { quizzesApi } from "../api/quizzes";
import { useEvent } from "../context/EventContext";
import { useToast } from "../context/ToastContext";
import { useAdminQuizSocketV2 } from "../hooks/useAdminQuizSocketV2";

/**
 * EmptyState Component for when there are no quizzes
 */
const EmptyState = ({ icon: Icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center py-16 text-center">
    <div className="w-16 h-16 rounded-full bg-secondary/50 flex items-center justify-center mb-4">
      <Icon className="h-8 w-8 text-muted-foreground" />
    </div>
    <h3 className="text-lg font-medium text-foreground mb-2">{title}</h3>
    <p className="text-muted-foreground max-w-md mb-6">{description}</p>
    {action && (
      <Button onClick={action.onClick} className="btn-premium">
        {action.label}
      </Button>
    )}
  </div>
);

/**
 * Quiz2Admin Component
 * Admin panel for creating and managing live Quiz 2 sessions
 * Includes real-time controls via Socket.IO
 */
const Quiz2Admin = () => {
  const { eventSlug } = useEvent();
  const { error: showError, success } = useToast();

  // View state
  const [view, setView] = useState("list"); // list, create, control, results
  const [loading, setLoading] = useState(false);
  const [quizzes, setQuizzes] = useState([]);

  // Selected quiz for control
  const [activeQuizId, setActiveQuizId] = useState("");

  // WebSocket v2 hook for admin
  const {
    connected: isConnected,
    connecting,
    quiz: selectedQuiz,
    connectedTeams: participants,
    connectedCount,
    leaderboard,
    recentAnswers,
    timeRemaining: timer, // Use hook's timer
    // Control functions
    startQuiz,
    nextQuestion,
    pauseQuiz,
    resumeQuiz,
    endQuiz,
    forceSubmit,
    showLeaderboard,
    getLeaderboard,
    restartQuiz,
  } = useAdminQuizSocketV2({
    quizId: activeQuizId,
    onError: (err) => showError(err),
  });

  const currentQuestion = selectedQuiz?.currentQuestionIndex ?? -1;

  // Results view
  const [results, setResults] = useState(null);
  const [currentResultsQuizId, setCurrentResultsQuizId] = useState(null);

  // Team answers modal
  const [teamAnswersModal, setTeamAnswersModal] = useState(null);

  // Create quiz form
  const [quizData, setQuizData] = useState({
    title: "",
    description: "",
    autoAdvance: false,
    questions: [],
  });

  // Dummy quiz with 10 questions for testing
  const loadDummyQuiz = () => {
    setQuizData({
      title: "Demo Quiz - General Knowledge",
      description:
        "A sample quiz with 10 questions for testing the live quiz system",
      autoAdvance: true,
      questions: [
        {
          questionText: "What is the capital of France?",
          questionImage: "",
          options: [
            { text: "London", image: "" },
            { text: "Berlin", image: "" },
            { text: "Paris", image: "" },
            { text: "Madrid", image: "" },
          ],
          correctOptionIndex: 2,
          timeLimit: 20,
          points: 10,
          negativePoints: 2,
        },
        {
          questionText: "Which planet is known as the Red Planet?",
          questionImage: "",
          options: [
            { text: "Venus", image: "" },
            { text: "Mars", image: "" },
            { text: "Jupiter", image: "" },
            { text: "Saturn", image: "" },
          ],
          correctOptionIndex: 1,
          timeLimit: 15,
          points: 10,
          negativePoints: 2,
        },
        {
          questionText: "What is the largest ocean on Earth?",
          questionImage: "",
          options: [
            { text: "Atlantic Ocean", image: "" },
            { text: "Indian Ocean", image: "" },
            { text: "Arctic Ocean", image: "" },
            { text: "Pacific Ocean", image: "" },
          ],
          correctOptionIndex: 3,
          timeLimit: 15,
          points: 10,
          negativePoints: 2,
        },
        {
          questionText: 'Who wrote "Romeo and Juliet"?',
          questionImage: "",
          options: [
            { text: "Charles Dickens", image: "" },
            { text: "William Shakespeare", image: "" },
            { text: "Jane Austen", image: "" },
            { text: "Mark Twain", image: "" },
          ],
          correctOptionIndex: 1,
          timeLimit: 20,
          points: 10,
          negativePoints: 2,
        },
        {
          questionText: "What is the chemical symbol for Gold?",
          questionImage: "",
          options: [
            { text: "Go", image: "" },
            { text: "Gd", image: "" },
            { text: "Au", image: "" },
            { text: "Ag", image: "" },
          ],
          correctOptionIndex: 2,
          timeLimit: 15,
          points: 10,
          negativePoints: 2,
        },
        {
          questionText: "Which country has the largest population?",
          questionImage: "",
          options: [
            { text: "United States", image: "" },
            { text: "India", image: "" },
            { text: "China", image: "" },
            { text: "Indonesia", image: "" },
          ],
          correctOptionIndex: 2,
          timeLimit: 15,
          points: 10,
          negativePoints: 2,
        },
        {
          questionText: "What year did World War II end?",
          questionImage: "",
          options: [
            { text: "1943", image: "" },
            { text: "1944", image: "" },
            { text: "1945", image: "" },
            { text: "1946", image: "" },
          ],
          correctOptionIndex: 2,
          timeLimit: 20,
          points: 10,
          negativePoints: 2,
        },
        {
          questionText: "What is the square root of 144?",
          questionImage: "",
          options: [
            { text: "10", image: "" },
            { text: "11", image: "" },
            { text: "12", image: "" },
            { text: "14", image: "" },
          ],
          correctOptionIndex: 2,
          timeLimit: 15,
          points: 10,
          negativePoints: 2,
        },
        {
          questionText: "Which gas do plants absorb from the atmosphere?",
          questionImage: "",
          options: [
            { text: "Oxygen", image: "" },
            { text: "Nitrogen", image: "" },
            { text: "Carbon Dioxide", image: "" },
            { text: "Hydrogen", image: "" },
          ],
          correctOptionIndex: 2,
          timeLimit: 15,
          points: 10,
          negativePoints: 2,
        },
        {
          questionText: "What is the currency of Japan?",
          questionImage: "",
          options: [
            { text: "Yuan", image: "" },
            { text: "Won", image: "" },
            { text: "Yen", image: "" },
            { text: "Ringgit", image: "" },
          ],
          correctOptionIndex: 2,
          timeLimit: 15,
          points: 10,
          negativePoints: 2,
        },
      ],
    });
    setView("create");
  };

  // Fetch quizzes list (live mode only)
  const fetchQuizzes = useCallback(async () => {
    if (!eventSlug || loading) return;
    setLoading(true);
    try {
      const res = await quizzesApi.getAll(eventSlug, { mode: "live" });
      setQuizzes(res.data?.data || res.data || []);
    } catch (error) {
      console.error("Failed to fetch quizzes", error);
      // Don't show error toast on every loop to avoid re-render cycles
    } finally {
      setLoading(false);
    }
  }, [eventSlug]);

  useEffect(() => {
    if (eventSlug && view === "list") {
      fetchQuizzes();
    }

    const handleFocus = () => {
      if (view === "list" && eventSlug) {
        fetchQuizzes();
      }
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      window.removeEventListener("focus", handleFocus);
    };
  }, [view, eventSlug, fetchQuizzes]);

  useEffect(() => {
    if (view !== "control") {
      setActiveQuizId("");
    }
  }, [view]);

  // Quiz control actions
  const handleStartQuiz = async () => {
    try {
      await startQuiz();
    } catch (err) {
      showError(err.message);
    }
  };

  const handleNextQuestion = async () => {
    try {
      await nextQuestion();
    } catch (err) {
      showError(err.message);
    }
  };

  const handlePauseQuiz = async () => {
    try {
      await pauseQuiz();
    } catch (err) {
      showError(err.message);
    }
  };

  const handleResumeQuiz = async () => {
    try {
      await resumeQuiz();
    } catch (err) {
      showError(err.message);
    }
  };

  const handleEndQuiz = async () => {
    if (!confirm("Are you sure you want to end this quiz?")) return;
    try {
      await endQuiz();
    } catch (err) {
      showError(err.message);
    }
  };

  const handleRestartQuiz = async () => {
    if (!confirm("Are you sure you want to restart this quiz?")) return;
    try {
      await restartQuiz();
      showError("Quiz restarted successfully!");
    } catch (err) {
      showError(err.message);
    }
  };

  const handleShowLeaderboard = async () => {
    try {
      await showLeaderboard();
    } catch (err) {
      showError(err.message);
    }
  };

  const handleForceSubmit = async () => {
    try {
      await forceSubmit();
    } catch (err) {
      showError(err.message);
    }
  };

  const handleRefreshLeaderboard = async () => {
    try {
      await getLeaderboard();
    } catch (err) {
      showError(err.message);
    }
  };

  // Team answers can be fetched via REST instead of socket for now to keep things simple
  // or we could add a new method to the hook if needed.
  // For now, let's just keep the REST fallback if it exists.

  const handleControlQuiz = (quiz) => {
    setActiveQuizId(quiz._id);
    setView("control");
  };

  const handleViewResults = async (quizId) => {
    if (!eventSlug) return;
    setLoading(true);
    try {
      const res = await quizzesApi.getResults(eventSlug, quizId);
      setResults(res.data?.data || res.data || {});
      setCurrentResultsQuizId(quizId);
      setView("results");
    } catch {
      showError("Failed to load results");
    } finally {
      setLoading(false);
    }
  };

  const handleViewTeamAnswersREST = async (quizId, teamId) => {
    if (!eventSlug) return;
    try {
      const res = await quizzesApi.getTeamAnswers(eventSlug, quizId, teamId);
      if (res.data?.success !== false) {
        setTeamAnswersModal(res.data);
      } else {
        showError("Failed to get team answers");
      }
    } catch (error) {
      showError(
        "Failed to get team answers: " +
        (error.response?.data?.message || error.message),
      );
    }
  };

  const handleDeleteQuiz = async (id) => {
    if (!confirm("Are you sure you want to delete this quiz?")) return;
    if (!eventSlug) return;
    try {
      await quizzesApi.delete(eventSlug, id);
      success("Quiz deleted successfully");
      fetchQuizzes();
    } catch (error) {
      showError(
        "Failed to delete: " + (error.response?.data?.message || error.message),
      );
    }
  };

  // Create quiz form handlers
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
          timeLimit: 30,
          points: 10,
          negativePoints: 0,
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
    } catch {
      alert("Image upload failed");
    }
  };

  const handleOptionImageUpload = async (qIndex, oIndex, file) => {
    if (!file) return;
    try {
      const url = await uploadImage(file);
      handleOptionChange(qIndex, oIndex, "image", url);
    } catch {
      alert("Image upload failed");
    }
  };

  const removeQuestion = (index) => {
    const newQuestions = [...quizData.questions];
    newQuestions.splice(index, 1);
    setQuizData({ ...quizData, questions: newQuestions });
  };

  const handleCreateQuiz = async (e) => {
    e.preventDefault();
    if (!eventSlug) {
      showError("Please select an event first");
      return;
    }
    if (quizData.questions.length === 0) {
      showError("Add at least one question");
      return;
    }

    setLoading(true);
    try {
      // Add mode: live for live quizzes
      await quizzesApi.create(eventSlug, { ...quizData, mode: "live" });
      success("Live quiz created successfully!");
      setQuizData({
        title: "",
        description: "",
        autoAdvance: false,
        questions: [],
      });
      setView("list");
      fetchQuizzes();
    } catch (error) {
      showError(
        "Failed to create quiz: " +
        (error.response?.data?.message || error.message),
      );
    } finally {
      setLoading(false);
    }
  };

  // ==================== RENDER: CREATE VIEW ====================
  if (view === "create") {
    return (
      <div className="max-w-4xl mx-auto space-y-8 page-enter">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold text-foreground">
              Create Live Quiz
            </h2>
            <p className="text-muted-foreground mt-1">
              Build your real-time quiz with questions
            </p>
          </div>
          <Button
            variant="ghost"
            onClick={() => {
              setView("list");
              fetchQuizzes();
            }}
            className="hover:bg-secondary/50"
          >
            ← Back to List
          </Button>
        </div>

        <form onSubmit={handleCreateQuiz} className="space-y-6">
          <Card className="premium-card">
            <CardHeader className="border-b border-border pb-6">
              <CardTitle className="text-lg">Quiz Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5 pt-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">
                  Title *
                </label>
                <Input
                  required
                  value={quizData.title}
                  onChange={(e) =>
                    setQuizData({ ...quizData, title: e.target.value })
                  }
                  placeholder="Enter quiz title"
                  className="input-premium"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">
                  Description
                </label>
                <Input
                  value={quizData.description}
                  onChange={(e) =>
                    setQuizData({ ...quizData, description: e.target.value })
                  }
                  placeholder="Brief description of the quiz"
                  className="input-premium"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="autoAdvance"
                  checked={quizData.autoAdvance}
                  onChange={(e) =>
                    setQuizData({ ...quizData, autoAdvance: e.target.checked })
                  }
                  className="rounded border-border w-4 h-4"
                />
                <label
                  htmlFor="autoAdvance"
                  className="text-sm text-muted-foreground"
                >
                  Auto-advance to next question after timeout
                </label>
              </div>
            </CardContent>
          </Card>

          {/* Questions */}
          <div className="space-y-4">
            {quizData.questions.map((q, qIndex) => (
              <Card key={qIndex} className="premium-card">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4 border-b border-border">
                  <CardTitle className="text-base font-medium flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-secondary/50 flex items-center justify-center text-sm font-bold text-foreground">
                      {qIndex + 1}
                    </span>
                    Question {qIndex + 1}
                  </CardTitle>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeQuestion(qIndex)}
                    className="hover:bg-destructive/10 text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </CardHeader>
                <CardContent className="space-y-5 pt-6">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-muted-foreground">
                      Question Text *
                    </label>
                    <Input
                      required
                      value={q.questionText}
                      onChange={(e) =>
                        handleQuestionChange(
                          qIndex,
                          "questionText",
                          e.target.value,
                        )
                      }
                      className="input-premium"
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
                      className="input-premium file:bg-secondary/50 file:text-foreground file:border-0"
                    />
                    {q.questionImage && (
                      <p className="text-xs text-green-500/80">
                        Image uploaded
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-muted-foreground">
                        Time (sec)
                      </label>
                      <Input
                        type="number"
                        min="5"
                        max="300"
                        value={q.timeLimit}
                        onChange={(e) =>
                          handleQuestionChange(
                            qIndex,
                            "timeLimit",
                            parseInt(e.target.value),
                          )
                        }
                        className="input-premium"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-muted-foreground">
                        Points
                      </label>
                      <Input
                        type="number"
                        min="1"
                        value={q.points}
                        onChange={(e) =>
                          handleQuestionChange(
                            qIndex,
                            "points",
                            parseInt(e.target.value),
                          )
                        }
                        className="input-premium"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-muted-foreground">
                        Negative
                      </label>
                      <Input
                        type="number"
                        min="0"
                        value={q.negativePoints}
                        onChange={(e) =>
                          handleQuestionChange(
                            qIndex,
                            "negativePoints",
                            parseInt(e.target.value),
                          )
                        }
                        className="input-premium"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {q.options.map((opt, oIndex) => (
                      <div
                        key={oIndex}
                        className="space-y-3 p-4 rounded-xl bg-secondary/30 border border-border hover:border-muted-foreground/30 transition-colors"
                      >
                        <div className="flex justify-between items-center">
                          <label className="text-xs font-medium text-muted-foreground">
                            Option {oIndex + 1}
                          </label>
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-xs ${q.correctOptionIndex === oIndex
                                ? "text-green-500/80"
                                : "text-muted-foreground"
                                }`}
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
                                  oIndex,
                                )
                              }
                              className="w-4 h-4"
                            />
                          </div>
                        </div>
                        <Input
                          placeholder="Option text"
                          value={opt.text}
                          onChange={(e) =>
                            handleOptionChange(
                              qIndex,
                              oIndex,
                              "text",
                              e.target.value,
                            )
                          }
                          className="input-premium h-10"
                        />
                        <Input
                          type="file"
                          accept="image/*"
                          className="input-premium text-xs file:bg-secondary/50 file:text-foreground file:border-0"
                          onChange={(e) =>
                            handleOptionImageUpload(
                              qIndex,
                              oIndex,
                              e.target.files[0],
                            )
                          }
                        />
                        {opt.image && (
                          <p className="text-xs text-green-500/80">
                            Image uploaded
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={addQuestion}
            className="w-full h-14 border-dashed border-2 border-border hover:border-muted-foreground/50 hover:bg-secondary/30 text-muted-foreground"
          >
            <Plus className="h-4 w-4 mr-2" /> Add Question
          </Button>

          <Button
            type="submit"
            className="w-full h-14 btn-premium text-base font-semibold"
            disabled={loading}
          >
            {loading ? (
              <Loader2 className="animate-spin" />
            ) : (
              "Create Live Quiz"
            )}
          </Button>
        </form>
      </div>
    );
  }

  // ==================== RENDER: CONTROL VIEW ====================
  if (view === "control" && selectedQuiz) {
    const totalQuestions = selectedQuiz.questions?.length || 0;
    const currentQ = selectedQuiz.questions?.[currentQuestion];

    return (
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold">{selectedQuiz.title}</h1>
            <div className="flex items-center gap-2 mt-1">
              {isConnected ? (
                <span className="flex items-center text-green-500 text-sm">
                  <Wifi className="h-4 w-4 mr-1" /> Connected
                </span>
              ) : (
                <span className="flex items-center text-red-500 text-sm">
                  <WifiOff className="h-4 w-4 mr-1" /> Disconnected
                </span>
              )}
              <span className="text-sm text-muted-foreground">
                | Code:{" "}
                <strong className="text-foreground">
                  {selectedQuiz.sessionCode}
                </strong>
              </span>
            </div>
          </div>
          <Button
            variant="outline"
            onClick={() => {
              setActiveQuizId(""); // Clear quiz ID to disconnect WebSocket
              setView("list");
              fetchQuizzes();
            }}
          >
            Exit Control
          </Button>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card className="border-border">
            <CardContent className="p-3 sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs sm:text-sm text-muted-foreground">Status</p>
                  <p className="text-lg sm:text-xl font-bold capitalize">
                    {selectedQuiz.status}
                  </p>
                </div>
                <div
                  className={`p-1.5 sm:p-2 rounded-full ${selectedQuiz.status === "live"
                    ? "bg-green-500/10 text-green-500"
                    : "bg-muted text-muted-foreground"
                    }`}
                >
                  {selectedQuiz.status === "live" ? (
                    <Play className="h-4 w-4 sm:h-5 sm:w-5" />
                  ) : (
                    <Square className="h-4 w-4 sm:h-5 sm:w-5" />
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-3 sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs sm:text-sm text-muted-foreground">Connected</p>
                  <p className="text-lg sm:text-xl font-bold">{connectedCount}</p>
                </div>
                <Users className="h-4 w-4 sm:h-5 sm:w-5 text-blue-500" />
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-3 sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs sm:text-sm text-muted-foreground">Question</p>
                  <p className="text-lg sm:text-xl font-bold">
                    {currentQuestion + 1} / {totalQuestions}
                  </p>
                </div>
                <BarChart className="h-4 w-4 sm:h-5 sm:w-5 text-purple-500" />
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-3 sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs sm:text-sm text-muted-foreground">Timer</p>
                  <p className="text-lg sm:text-xl font-bold">{timer}s</p>
                </div>
                <Clock className="h-4 w-4 sm:h-5 sm:w-5 text-orange-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Control Buttons */}
        <Card>
          <CardHeader>
            <CardTitle>Quiz Controls</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-3">
              {selectedQuiz.status === "draft" && (
                <Button onClick={handleStartQuiz} className="w-full sm:w-auto">
                  <Play className="h-4 w-4 sm:mr-2" />
                  <span className="sm:hidden">Start</span>
                  <span className="hidden sm:inline">Start Quiz</span>
                </Button>
              )}
              {selectedQuiz.status === "live" && (
                <>
                  <Button onClick={handleNextQuestion} className="w-full sm:w-auto">
                    <SkipForward className="h-4 w-4 sm:mr-2" />
                    <span className="sm:hidden">Next</span>
                    <span className="hidden sm:inline">Next Question</span>
                  </Button>
                  <Button variant="outline" onClick={handlePauseQuiz} className="w-full sm:w-auto">
                    <Pause className="h-4 w-4 sm:mr-2" />
                    <span className="sm:hidden">Pause</span>
                    <span className="hidden sm:inline">Pause</span>
                  </Button>
                  <Button variant="outline" onClick={handleShowLeaderboard} className="w-full sm:w-auto">
                    <BarChart className="h-4 w-4 sm:mr-2" />
                    <span className="sm:hidden">📊</span>
                    <span className="hidden sm:inline">Show Leaderboard</span>
                  </Button>
                  <Button variant="outline" onClick={handleForceSubmit} className="w-full sm:w-auto">
                    <span className="sm:hidden">Force</span>
                    <span className="hidden sm:inline">Force Submit All</span>
                  </Button>
                </>
              )}
              {selectedQuiz.status === "paused" && (
                <Button
                  onClick={handleResumeQuiz}
                  className="bg-green-600 hover:bg-green-700 w-full sm:w-auto"
                >
                  <Play className="h-4 w-4 sm:mr-2" />
                  <span className="sm:hidden">Resume</span>
                  <span className="hidden sm:inline">Resume</span>
                </Button>
              )}
              {(selectedQuiz.status === "live" ||
                selectedQuiz.status === "paused") && (
                  <Button variant="destructive" onClick={handleEndQuiz} className="w-full sm:w-auto">
                    <Square className="h-4 w-4 sm:mr-2" />
                    <span className="sm:hidden">End</span>
                    <span className="hidden sm:inline">End Quiz</span>
                  </Button>
                )}
              {selectedQuiz.status === "completed" && (
                <>
                  <Button variant="outline" onClick={handleShowLeaderboard} className="w-full sm:w-auto">
                    <BarChart className="h-4 w-4 sm:mr-2" />
                    <span className="sm:hidden">📊</span>
                    <span className="hidden sm:inline">Broadcast Leaderboard</span>
                  </Button>
                  <Button variant="outline" onClick={handleRefreshLeaderboard} className="w-full sm:w-auto">
                    <RefreshCw className="h-4 w-4 sm:mr-2" />
                    <span className="sm:hidden">Refresh</span>
                    <span className="hidden sm:inline">Refresh Results</span>
                  </Button>
                </>
              )}
              <Button variant="outline" onClick={handleRestartQuiz} className="w-full sm:w-auto">
                <RefreshCw className="h-4 w-4 sm:mr-2" />
                <span className="sm:hidden">Restart</span>
                <span className="hidden sm:inline">Restart Quiz</span>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Current Question Preview */}
        {currentQ && (
          <Card className="border-border">
            <CardHeader className="pb-4">
              <CardTitle className="text-base sm:text-lg">Current Question</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <p className="font-medium mb-3 sm:mb-4 text-sm sm:text-base">{currentQ.questionText}</p>
              {currentQ.questionImage && (
                <img
                  src={currentQ.questionImage}
                  alt="Question"
                  className="max-h-32 sm:max-h-48 rounded-lg mb-3 sm:mb-4 w-full object-contain"
                />
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {currentQ.options.map((opt, i) => (
                  <div
                    key={i}
                    className={`p-2 sm:p-3 border rounded-lg text-xs sm:text-sm ${i === currentQ.correctOptionIndex
                      ? "bg-green-500/10 border-green-500"
                      : "bg-muted/30 border-border"
                      }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="truncate flex-1">{opt.text}</span>
                      {i === currentQ.correctOptionIndex && (
                        <CheckCircle className="h-3 w-3 sm:h-4 sm:w-4 ml-2 text-green-500 flex-shrink-0" />
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground mt-2">
                Time: {currentQ.timeLimit}s | Points: {currentQ.points} |
                Negative: {currentQ.negativePoints}
              </p>
            </CardContent>
          </Card>
        )}

        {/* Participants & Leaderboard */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
          {/* Participants */}
          <Card className="border-border">
            <CardHeader className="flex flex-row items-center justify-between pb-4">
              <CardTitle className="text-base sm:text-lg">Participants</CardTitle>
              <span className="text-xs sm:text-sm text-muted-foreground">
                {participants.length} total
              </span>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="max-h-48 sm:max-h-64 overflow-y-auto space-y-2">
                {participants.map((p, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-2 sm:p-3 border rounded-lg bg-card hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {p.isConnected ? (
                        <Wifi className="h-3 w-3 sm:h-4 sm:w-4 text-green-500 flex-shrink-0" />
                      ) : (
                        <WifiOff className="h-3 w-3 sm:h-4 sm:w-4 text-red-500 flex-shrink-0" />
                      )}
                      <span className="font-medium text-xs sm:text-sm truncate">
                        {p.teamName || p.teamId?.teamName}
                      </span>
                    </div>
                    {p.lastAnswer !== undefined && (
                      <span
                        className={`flex-shrink-0 ${p.lastAnswer ? "text-green-500" : "text-red-500"
                          }`}
                      >
                        {p.lastAnswer ? "✓" : "✗"}
                      </span>
                    )}
                  </div>
                ))}
                {participants.length === 0 && (
                  <p className="text-center text-muted-foreground py-4 text-xs sm:text-sm">
                    No participants yet
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Leaderboard */}
          <Card className="border-border">
            <CardHeader className="flex flex-row items-center justify-between pb-4">
              <CardTitle className="text-base sm:text-lg">Leaderboard</CardTitle>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleRefreshLeaderboard}
                className="h-8 w-8 sm:h-9 sm:w-9"
              >
                <RefreshCw className="h-3 w-3 sm:h-4 sm:w-4" />
              </Button>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="max-h-48 sm:max-h-64 overflow-y-auto space-y-2">
                {leaderboard.map((entry, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-2 sm:p-3 border rounded-lg bg-card hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span
                        className={`font-bold text-xs sm:text-sm flex-shrink-0 ${i === 0
                          ? "text-yellow-400"
                          : i === 1
                            ? "text-slate-400"
                            : i === 2
                              ? "text-amber-600"
                              : "text-muted-foreground"
                          }`}
                      >
                        #{i + 1}
                      </span>
                      <span className="text-xs sm:text-sm truncate">{entry.teamId?.teamName || "Unknown"}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs sm:text-sm">{entry.totalScore} pts</span>
                      {selectedQuiz.status === "completed" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            handleViewTeamAnswers(entry.teamId?._id)
                          }
                          title="View team's answers"
                          className="h-6 w-6 sm:h-8 sm:w-8"
                        >
                          <Eye className="h-3 w-3 sm:h-4 sm:w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
                {leaderboard.length === 0 && (
                  <p className="text-center text-muted-foreground py-4 text-xs sm:text-sm">
                    No scores yet
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Team Answers Modal */}
        {teamAnswersModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <Card className="w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
              <CardHeader className="flex flex-row items-center justify-between border-b">
                <div>
                  <CardTitle>
                    {teamAnswersModal.team?.teamName || 'Team'}'s Answers
                  </CardTitle>
                  <p className="text-sm text-muted-foreground mt-1">
                    {teamAnswersModal.team?.collegeName || ''}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="text-2xl font-bold">
                      {teamAnswersModal.totalScore || 0} pts
                    </p>
                    <p className="text-xs text-muted-foreground">
                      <span className="text-green-500">
                        {teamAnswersModal.correctAnswers || 0} correct
                      </span>{" "}
                      •{" "}
                      <span className="text-red-500">
                        {teamAnswersModal.wrongAnswers || 0} wrong
                      </span>{" "}
                      • <span>{teamAnswersModal.unanswered || 0} skipped</span>
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setTeamAnswersModal(null)}
                  >
                    <X className="h-5 w-5" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="overflow-y-auto p-6 space-y-4">
                {teamAnswersModal.answers?.map((answer, i) => (
                  <div
                    key={i}
                    className={`p-4 rounded-lg border ${answer.selectedOption === -1
                      ? "bg-muted/30 border-border"
                      : answer.isCorrect
                        ? "bg-green-900/20 border-green-700"
                        : "bg-red-900/20 border-red-700"
                      }`}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className="bg-blue-600 text-foreground w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold">
                          {i + 1}
                        </span>
                        <span className="font-medium">
                          {answer.questionText}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {answer.selectedOption === -1 ? (
                          <span className="flex items-center text-muted-foreground text-sm font-medium">
                            <span className="w-4 h-4 mr-1 rounded-full border-2 border-muted-foreground"></span>{" "}
                            Unattempted
                          </span>
                        ) : answer.isCorrect ? (
                          <span className="flex items-center text-green-400 text-sm font-medium">
                            <CheckCircle className="h-4 w-4 mr-1" /> +
                            {answer.pointsEarned} pts
                          </span>
                        ) : (
                          <span className="flex items-center text-red-400 text-sm font-medium">
                            <XCircle className="h-4 w-4 mr-1" />{" "}
                            {answer.pointsEarned} pts
                          </span>
                        )}
                        {answer.responseTime && (
                          <span className="text-xs text-muted-foreground">
                            ({(answer.responseTime / 1000).toFixed(1)}s)
                          </span>
                        )}
                      </div>
                    </div>
                    {answer.questionImage && (
                      <img
                        src={answer.questionImage}
                        alt="Question"
                        className="max-h-24 rounded mb-3"
                      />
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      {answer.options?.map((opt, oIndex) => {
                        const isCorrectOption =
                          oIndex === answer.correctOptionIndex;
                        const isSelected =
                          answer.selectedOption !== -1 &&
                          oIndex === answer.selectedOption;
                        const isUnattempted = answer.selectedOption === -1;
                        let optionClass = "p-2 border rounded text-sm ";

                        if (isUnattempted) {
                          if (isCorrectOption) {
                            optionClass += "bg-green-900/20 border-green-700";
                          } else {
                            optionClass += "bg-muted/50";
                          }
                        } else if (isCorrectOption) {
                          optionClass += "bg-green-900/30 border-green-600";
                        } else if (isSelected && !isCorrectOption) {
                          optionClass += "bg-red-900/30 border-red-600";
                        } else {
                          optionClass += "bg-muted/50";
                        }
                        return (
                          <div key={oIndex} className={optionClass}>
                            <span className="font-bold mr-2">
                              {String.fromCharCode(65 + oIndex)}.
                            </span>
                            {opt.text}
                            {isCorrectOption && (
                              <CheckCircle className="inline h-4 w-4 ml-2 text-green-500" />
                            )}
                            {isSelected && !isCorrectOption && (
                              <XCircle className="inline h-4 w-4 ml-2 text-red-500" />
                            )}
                            {isSelected && isCorrectOption && (
                              <span className="text-xs ml-2">
                                (Team's answer)
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    );
  }

  // ==================== RENDER: RESULTS VIEW ====================
  if (view === "results") {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <h2 className="text-2xl font-bold">Quiz Results</h2>
          <Button
            variant="outline"
            onClick={() => {
              setView("list");
              fetchQuizzes();
            }}
          >
            ← Back to List
          </Button>
        </div>

        {results?.quiz && (
          <p className="text-muted-foreground">
            {results.quiz.title} -{" "}
            {results.attemptedCount ?? results.totalParticipants ?? 0} attempted
            {" / "}
            {results.totalParticipants || 0} registered teams
          </p>
        )}

        <Card>
          <CardContent className="p-0">
            <div className="relative w-full overflow-auto">
              <table className="w-full caption-bottom text-sm">
                <thead className="border-b">
                  <tr className="border-b">
                    <th className="h-12 px-4 text-left font-medium">Rank</th>
                    <th className="h-12 px-4 text-left font-medium">Team</th>
                    <th className="h-12 px-4 text-left font-medium">College</th>
                    <th className="h-12 px-4 text-left font-medium">Status</th>
                    <th className="h-12 px-4 text-left font-medium">Score</th>
                    <th className="h-12 px-4 text-left font-medium">Correct</th>
                    <th className="h-12 px-4 text-left font-medium">Wrong</th>
                    <th className="h-12 px-4 text-left font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {results?.results?.map((r, i) => {
                    const hasAttempted = r.hasAttempted !== false;
                    return (
                      <tr
                        key={r._id || r.teamId?._id || i}
                        className="border-b hover:bg-muted/50"
                      >
                        <td className="p-4">
                          {hasAttempted ? (r.rank ?? i + 1) : "-"}
                        </td>
                        <td className="p-4 font-medium">
                          {r.teamId?.teamName || "Unknown"}
                        </td>
                        <td className="p-4">{r.teamId?.collegeName || "-"}</td>
                        <td className="p-4">
                          {hasAttempted ? (
                            <span className="px-2 py-0.5 rounded-full bg-green-500/10 text-green-500 text-xs font-medium">
                              Attempted
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500 text-xs font-medium">
                              Not Attempted
                            </span>
                          )}
                        </td>
                        <td className="p-4 font-bold">
                          {hasAttempted ? (r.totalScore ?? 0) : "-"}
                        </td>
                        <td className="p-4 text-green-500">
                          {hasAttempted ? (r.correctAnswers ?? 0) : "-"}
                        </td>
                        <td className="p-4 text-red-500">
                          {hasAttempted ? (r.wrongAnswers ?? 0) : "-"}
                        </td>
                        <td className="p-4">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              handleViewTeamAnswersREST(
                                currentResultsQuizId,
                                r.teamId?._id,
                              )
                            }
                            title="View team's answers"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Team Answers Modal */}
        {teamAnswersModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <Card className="w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
              <CardHeader className="flex flex-row items-center justify-between border-b">
                <div>
                  <CardTitle>
                    {teamAnswersModal.team?.teamName || 'Team'}'s Answers
                  </CardTitle>
                  <p className="text-sm text-muted-foreground mt-1">
                    {teamAnswersModal.team?.collegeName || ''}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="text-2xl font-bold">
                      {teamAnswersModal.totalScore || 0} pts
                    </p>
                    <p className="text-xs text-muted-foreground">
                      <span className="text-green-500">
                        {teamAnswersModal.correctAnswers || 0} correct
                      </span>{" "}
                      •{" "}
                      <span className="text-red-500">
                        {teamAnswersModal.wrongAnswers || 0} wrong
                      </span>{" "}
                      • <span>{teamAnswersModal.unanswered || 0} skipped</span>
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setTeamAnswersModal(null)}
                  >
                    <X className="h-5 w-5" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="overflow-y-auto p-6 space-y-4">
                {teamAnswersModal.answers?.map((answer, i) => (
                  <div
                    key={i}
                    className={`p-4 rounded-lg border ${answer.selectedOption === -1
                      ? "bg-muted/30 border-border"
                      : answer.isCorrect
                        ? "bg-green-900/20 border-green-700"
                        : "bg-red-900/20 border-red-700"
                      }`}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className="bg-blue-600 text-foreground w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold">
                          {i + 1}
                        </span>
                        <span className="font-medium">
                          {answer.questionText}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {answer.selectedOption === -1 ? (
                          <span className="flex items-center text-muted-foreground text-sm font-medium">
                            <span className="w-4 h-4 mr-1 rounded-full border-2 border-muted-foreground"></span>{" "}
                            Unattempted
                          </span>
                        ) : answer.isCorrect ? (
                          <span className="flex items-center text-green-400 text-sm font-medium">
                            <CheckCircle className="h-4 w-4 mr-1" /> +
                            {answer.pointsEarned} pts
                          </span>
                        ) : (
                          <span className="flex items-center text-red-400 text-sm font-medium">
                            <XCircle className="h-4 w-4 mr-1" />{" "}
                            {answer.pointsEarned} pts
                          </span>
                        )}
                        {answer.responseTime && (
                          <span className="text-xs text-muted-foreground">
                            ({(answer.responseTime / 1000).toFixed(1)}s)
                          </span>
                        )}
                      </div>
                    </div>
                    {answer.questionImage && (
                      <img
                        src={answer.questionImage}
                        alt="Question"
                        className="max-h-24 rounded mb-3"
                      />
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      {answer.options?.map((opt, oIndex) => {
                        const isCorrectOption =
                          oIndex === answer.correctOptionIndex;
                        const isSelected =
                          answer.selectedOption !== -1 &&
                          oIndex === answer.selectedOption;
                        const isUnattempted = answer.selectedOption === -1;
                        let optionClass = "p-2 border rounded text-sm ";

                        if (isUnattempted) {
                          if (isCorrectOption) {
                            optionClass += "bg-green-900/20 border-green-700";
                          } else {
                            optionClass += "bg-muted/50";
                          }
                        } else if (isCorrectOption) {
                          optionClass += "bg-green-900/30 border-green-600";
                        } else if (isSelected && !isCorrectOption) {
                          optionClass += "bg-red-900/30 border-red-600";
                        } else {
                          optionClass += "bg-muted/50";
                        }
                        return (
                          <div key={oIndex} className={optionClass}>
                            <span className="font-bold mr-2">
                              {String.fromCharCode(65 + oIndex)}.
                            </span>
                            {opt.text}
                            {isCorrectOption && (
                              <CheckCircle className="inline h-4 w-4 ml-2 text-green-500" />
                            )}
                            {isSelected && !isCorrectOption && (
                              <XCircle className="inline h-4 w-4 ml-2 text-red-500" />
                            )}
                            {isSelected && isCorrectOption && (
                              <span className="text-xs ml-2">
                                (Team's answer)
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    );
  }

  // ==================== RENDER: LIST VIEW (DEFAULT) ====================
  return (
    <div className="space-y-8 page-enter">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Live Quizzes</h2>
          <p className="text-muted-foreground mt-1">
            Real-time quiz management and control
          </p>
        </div>
        <div className="flex gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={fetchQuizzes}
            title="Refresh list"
            className="hover:bg-white/10"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <Button
            variant="outline"
            onClick={loadDummyQuiz}
            className="glass-card border-white/10 hover:bg-white/10"
          >
            Load Demo Quiz
          </Button>
          <Button onClick={() => setView("create")} className="btn-premium">
            <Plus className="h-4 w-4 mr-2" /> Create Live Quiz
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-16">
          <Loader2 className="h-10 w-10 animate-spin text-purple-500 mb-4" />
          <p className="text-muted-foreground">Loading quizzes...</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:gap-4 grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
          {quizzes.map((quiz) => (
            <div
              key={quiz._id}
              onClick={() => handleControlQuiz(quiz)}
              className={`bg-card border rounded-xl p-4 sm:p-5 transition-all hover:shadow-lg cursor-pointer group ${quiz.status === "live"
                ? "border-[rgb(var(--accent-rgb))] ring-2 ring-[rgba(var(--accent-rgb),0.2)]"
                : "border-border hover:border-border/80"
                }`}
            >
              {/* Header */}
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[rgba(var(--accent-rgb),0.1)] flex items-center justify-center">
                    <Radio className="h-5 w-5 text-[rgb(var(--accent-rgb))]" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground line-clamp-1">
                      {quiz.title}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {quiz.questionCount} questions
                    </p>
                  </div>
                </div>
                <div className="relative">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      // Menu functionality here if needed
                    }}
                    className="p-1.5 hover:bg-secondary rounded-lg text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Content */}
              <div className="space-y-3">
                {/* Status */}
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${quiz.status === "live" ? "bg-green-500 animate-pulse" :
                    quiz.status === "completed" ? "bg-blue-500" :
                      quiz.status === "paused" ? "bg-red-500" : "bg-gray-500"
                    }`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground">Status</p>
                    <p className="text-sm font-medium capitalize">{quiz.status}</p>
                  </div>
                </div>

                {/* Code */}
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-secondary/50 flex items-center justify-center flex-shrink-0">
                    <span className="text-xs font-bold text-muted-foreground">🔢</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground">Session Code</p>
                    <p className="text-sm font-medium font-mono">{quiz.sessionCode}</p>
                  </div>
                </div>

                {/* Description */}
                {quiz.description && (
                  <div className="flex items-start gap-2">
                    <div className="w-8 h-8 rounded-lg bg-secondary/50 flex items-center justify-center flex-shrink-0">
                      <span className="text-xs font-bold text-muted-foreground">📝</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-muted-foreground">Description</p>
                      <p className="text-sm font-medium line-clamp-2">{quiz.description}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex gap-2 mt-4 pt-3 border-t border-border">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleControlQuiz(quiz);
                  }}
                  className="flex-1 p-2 bg-[rgba(var(--accent-rgb),0.1)] hover:bg-[rgba(var(--accent-rgb),0.2)] rounded-lg text-[rgb(var(--accent-rgb))] transition-colors text-xs sm:text-sm font-medium"
                >
                  <Play className="h-3 w-3 sm:h-4 sm:w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Control</span>
                  <span className="sm:hidden">▶️</span>
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleViewResults(quiz._id);
                  }}
                  className="flex-1 p-2 bg-secondary/50 hover:bg-secondary rounded-lg text-muted-foreground hover:text-foreground transition-colors text-xs sm:text-sm font-medium"
                >
                  <BarChart className="h-3 w-3 sm:h-4 sm:w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Results</span>
                  <span className="sm:hidden">📊</span>
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteQuiz(quiz._id);
                  }}
                  className="p-2 hover:bg-red-500/10 rounded-lg text-muted-foreground hover:text-red-500 transition-colors text-xs sm:text-sm font-medium"
                >
                  <Trash2 className="h-3 w-3 sm:h-4 sm:w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {quizzes.length === 0 && (
        <EmptyState
          icon={Radio}
          title="No live quizzes created yet"
          description="Create your first live quiz to get started"
          action={{
            label: "Create Live Quiz",
            onClick: () => setView("create"),
          }}
        />
      )}
    </div>
  );
};

export default Quiz2Admin;