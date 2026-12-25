import { FileText, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  IconBox,
  PrimaryButton,
  SpotlightCard,
} from "../components/ui/aceternity";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { uploadImage } from "../lib/api";
import { quizzesApi } from "../api/quizzes";
import { useEvent } from "../context/EventContext";
import { useToast } from "../context/ToastContext";

const CreateQuiz = () => {
  const navigate = useNavigate();
  const { eventSlug } = useEvent();
  const { error: showError, success } = useToast();
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const uploadingRef = useRef(false);
  const [quizData, setQuizData] = useState({
    title: "",
    description: "",
    questions: [],
    mode: "static", // set default mode to static
  });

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
    if (!file || uploadingRef.current) return;
    uploadingRef.current = true;
    setUploading(true);
    try {
      const url = await uploadImage(file);
      handleQuestionChange(index, "questionImage", url);
    } catch (err) {
      showError(
        err.code === "ECONNABORTED"
          ? "Image upload timed out. Please try again."
          : err.response?.data?.message || "Image upload failed"
      );
    } finally {
      uploadingRef.current = false;
      setUploading(false);
    }
  };

  const removeQuestion = (index) => {
    const newQuestions = [...quizData.questions];
    newQuestions.splice(index, 1);
    setQuizData({ ...quizData, questions: newQuestions });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!eventSlug) {
      showError("Please select an event first");
      return;
    }
    setLoading(true);
    try {
      await quizzesApi.create(eventSlug, quizData);
      success("Quiz created successfully");
      navigate("/quizzes");
    } catch (error) {
      console.error(error);
      showError("Failed to create quiz");
    } finally {
      setLoading(false);
    }
  };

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
          onClick={() => navigate("/quizzes")}
          className="hover:bg-secondary rounded-xl"
        >
          Cancel
        </Button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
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
                        e.target.value,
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
                    disabled={uploading}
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
                                oIndex,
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
                            e.target.value,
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
          disabled={loading || uploading}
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
};

export default CreateQuiz;
