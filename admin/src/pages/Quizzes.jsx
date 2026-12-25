import {
  BarChart,
  ChevronRight,
  Download,
  FileText,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  FloatingElement,
  IconBox,
  OutlineButton,
  PrimaryButton,
  SpotlightCard,
} from "../components/ui/aceternity";
import { Button } from "../components/ui/button";
import { quizzesApi } from "../api/quizzes";
import { useEvent } from "../context/EventContext";
import { useToast } from "../context/ToastContext";

const Quizzes = () => {
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(false);
  const jsonFileInputRef = useRef(null);
  const navigate = useNavigate();
  const { eventSlug } = useEvent();
  const { error: showError, success } = useToast();

  useEffect(() => {
    if (eventSlug) {
      fetchQuizzes();
    }
  }, [eventSlug]);

  const fetchQuizzes = async () => {
    setLoading(true);
    try {
      const res = await quizzesApi.getAll(eventSlug, { mode: "static" });
      setQuizzes(res.data?.data || res.data || []);
    } catch (error) {
      console.error(error);
      showError("Failed to fetch quizzes");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteQuiz = async (id) => {
    if (!confirm("Are you sure?")) return;
    try {
      await quizzesApi.delete(eventSlug, id);
      success("Quiz deleted successfully");
      fetchQuizzes();
    } catch (error) {
      console.error(error);
      showError("Failed to delete quiz");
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
            `Question ${i + 1}: Missing or invalid 'questionText'`,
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
      await quizzesApi.create(eventSlug, {
        title: jsonData.title,
        description: jsonData.description || "",
        questions: jsonData.questions,
      });
      success("Quiz created successfully from JSON!");
      fetchQuizzes();
    } catch (error) {
      console.error(error);
      if (error instanceof SyntaxError) {
        showError("Invalid JSON file. Please check the format.");
      } else if (error.response?.status === 401) {
        showError(
          "Unauthorized: Your admin password is incorrect. Please log out and log in again with the correct password.",
        );
      } else {
        showError(`Failed to create quiz: ${error.message}`);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8 page-enter">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 sm:gap-4">
          <IconBox>
            <FileText className="h-5 w-5 sm:h-6 sm:w-6" />
          </IconBox>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-foreground">Quizzes</h1>
            <p className="text-muted-foreground text-xs sm:text-sm mt-0.5">
              Manage self-paced quiz content
            </p>
          </div>
        </div>
        <div className="flex gap-2 sm:gap-3 items-center flex-wrap">
          <a
            href="/quiz.example.json"
            download="quiz.example.json"
            className="text-xs sm:text-sm text-muted-foreground hover:text-foreground flex items-center gap-1.5 transition-colors"
          >
            <Download className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="hidden sm:inline">Example JSON</span>
            <span className="sm:hidden">Example</span>
          </a>
          <OutlineButton onClick={() => navigate("/")} className="text-xs sm:text-sm">
            <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 rotate-180" />
            <span className="hidden sm:inline">Back</span>
            <span className="sm:hidden">←</span>
          </OutlineButton>
          <OutlineButton
            onClick={() => jsonFileInputRef.current?.click()}
            disabled={loading}
            className="text-xs sm:text-sm"
          >
            <Upload className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="hidden sm:inline">Upload JSON</span>
            <span className="sm:hidden">Upload</span>
          </OutlineButton>
          <input
            type="file"
            ref={jsonFileInputRef}
            accept=".json,application/json"
            onChange={handleJsonFileUpload}
            className="hidden"
          />
          <PrimaryButton onClick={() => navigate("/quizzes/create")} className="text-xs sm:text-sm">
            <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> 
            <span className="hidden sm:inline">Create Quiz</span>
            <span className="sm:hidden">Create</span>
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
        <div className="grid gap-3 sm:gap-4">
          {quizzes.map((quiz) => (
            <SpotlightCard key={quiz._id} className="p-4 sm:p-6 group">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3 sm:gap-4">
                  <IconBox>
                    <FileText className="h-5 w-5 sm:h-6 sm:w-6" />
                  </IconBox>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-base sm:text-lg font-semibold text-foreground">
                      {quiz.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 line-clamp-2">
                      {quiz.description}
                    </p>
                    <div className="flex items-center gap-3 mt-2">
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <FileText className="h-3 w-3" />
                        {quiz.questionCount || quiz.questions?.length || 0}{" "}
                        Questions
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex gap-2 sm:flex-row sm:gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate(`/quizzes/${quiz._id}/results`)}
                    className="hover:bg-secondary rounded-xl text-xs sm:text-sm"
                  >
                    <BarChart className="h-3.5 w-3.5 sm:h-4 sm:w-4 sm:mr-2" /> 
                    <span className="hidden sm:inline">Results</span>
                    <span className="sm:hidden">📊</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDeleteQuiz(quiz._id)}
                    className="hover:bg-destructive/10 text-destructive rounded-xl"
                  >
                    <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </Button>
                </div>
              </div>
            </SpotlightCard>
          ))}
          {quizzes.length === 0 && (
            <div className="empty-state py-12 sm:py-20">
              <FloatingElement>
                <div className="empty-state-icon">
                  <FileText className="h-8 w-8 sm:h-10 sm:w-10" />
                </div>
              </FloatingElement>
              <p className="text-base sm:text-lg font-medium text-muted-foreground mb-2 mt-4">
                No quizzes found
              </p>
              <p className="text-xs sm:text-sm text-muted-foreground/70 mb-4 sm:mb-6">
                Create your first quiz to get started
              </p>
              <PrimaryButton onClick={() => navigate("/quizzes/create")} className="text-xs sm:text-sm">
                <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> 
                <span className="hidden sm:inline">Create Your First Quiz</span>
                <span className="sm:hidden">Create Quiz</span>
              </PrimaryButton>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Quizzes;
