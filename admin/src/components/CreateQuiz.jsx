import React, { useRef, useState } from "react";

const CreateQuiz = ({ onBack }) => {
  const [password, setPassword] = useState(localStorage.getItem("adminPassword") || "");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [questions, setQuestions] = useState([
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
  ]);
  const [uploading, setUploading] = useState(false);

  // ... (keep helper functions handleQuestionChange, handleOptionChange, handleImageUpload etc.)
  
  const handleQuestionChange = (index, field, value) => {
    const newQuestions = [...questions];
    newQuestions[index][field] = value;
    setQuestions(newQuestions);
  };

  const handleOptionChange = (qIndex, oIndex, field, value) => {
    const newQuestions = [...questions];
    newQuestions[qIndex].options[oIndex][field] = value;
    setQuestions(newQuestions);
  };

  const uploadingRef = useRef(false);

  const handleImageUpload = async (file) => {
    if (!file || uploadingRef.current) return null;
    const formData = new FormData();
    formData.append("image", file);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 65000);

    uploadingRef.current = true;
    setUploading(true);
    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data?.message || "Error uploading image");
        return null;
      }
      return data.url;
    } catch (error) {
      console.error("Error uploading image:", error);
      alert(
        error.name === "AbortError"
          ? "Image upload timed out. Please try again."
          : "Error uploading image"
      );
      return null;
    } finally {
      clearTimeout(timeoutId);
      uploadingRef.current = false;
      setUploading(false);
    }
  };

  const handleQuestionImageUpload = async (index, file) => {
    if (!file) return;
    const url = await handleImageUpload(file);
    if (url) {
      handleQuestionChange(index, "questionImage", url);
    }
  };

  const handleOptionImageUpload = async (qIndex, oIndex, file) => {
    if (!file) return;
    const url = await handleImageUpload(file);
    if (url) {
      handleOptionChange(qIndex, oIndex, "image", url);
    }
  };

  const addQuestion = () => {
    setQuestions([
      ...questions,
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
    ]);
  };

  const removeQuestion = (index) => {
    const newQuestions = questions.filter((_, i) => i !== index);
    setQuestions(newQuestions);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (uploading) return;

    const quizData = {
      title,
      description,
      questions,
    };

    try {
      const res = await fetch("/api/quizzes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": password,
        },
        body: JSON.stringify(quizData),
      });

      if (res.ok) {
        alert("Quiz created successfully!");
        onBack();
      } else {
        const data = await res.json();
        alert(`Error: ${data.message}`);
      }
    } catch (error) {
      console.error("Error creating quiz:", error);
      alert("Error creating quiz");
    }
  };

  return (
    <div className="fade-in">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
          <h2>Create New Quiz</h2>
          <button onClick={onBack} className="btn btn-secondary">
            Cancel
          </button>
      </div>

      <div className="card">
        <form onSubmit={handleSubmit}>
            <div className="input-group">
                <label>Quiz Title</label>
                <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="E.g., Web Development Basics"
                    required
                />
            </div>

            <div className="input-group">
                <label>Description</label>
                <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief description of the quiz..."
                />
            </div>

            {/* Hidden admin password field, strictly speaking we used it from state but good to show just in case */}
            <div className="input-group" style={{ display: 'none' }}>
                <input type="password" value={password} readOnly />
            </div>

            <h3 style={{ marginTop: '2rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>Questions</h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem', marginTop: '1.5rem' }}>
                {questions.map((q, qIndex) => (
                <div key={qIndex} className="question-editor fade-in">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: 'center', marginBottom: '1rem' }}>
                        <h4 style={{ margin: 0, color: 'var(--primary)' }}>Question {qIndex + 1}</h4>
                        {questions.length > 1 && (
                            <button
                            type="button"
                            onClick={() => removeQuestion(qIndex)}
                            className="btn"
                            style={{ color: 'var(--danger)', background: 'rgba(239, 68, 68, 0.1)', padding: '0.5rem 1rem' }}
                            >
                            Remove
                            </button>
                        )}
                    </div>

                    <div className="input-group">
                        <label>Question Text</label>
                        <input
                            type="text"
                            placeholder="Enter the question here"
                            value={q.questionText}
                            onChange={(e) => handleQuestionChange(qIndex, "questionText", e.target.value)}
                            required
                        />
                    </div>

                    <div className="input-group">
                        <label>Image (Optional)</label>
                        <input
                            type="file"
                            accept="image/*"
                            disabled={uploading}
                            onChange={(e) => handleQuestionImageUpload(qIndex, e.target.files[0])}
                            style={{ color: 'var(--text-muted)' }}
                        />
                        {q.questionImage && (
                            <img
                            src={q.questionImage}
                            alt="Preview"
                            style={{ maxWidth: "100%", maxHeight: "200px", marginTop: "10px", borderRadius: '0.5rem', border: '1px solid var(--border)' }}
                            />
                        )}
                    </div>

                    <div className="options-editor">
                        <label style={{ display: 'block', marginBottom: '1rem', fontWeight: 'bold' }}>Answer Options (Select the correct one)</label>
                        {q.options.map((opt, oIndex) => (
                            <div key={oIndex} className="option-row" style={{ borderColor: q.correctOptionIndex === oIndex ? 'var(--success)' : 'var(--border)' }}>
                                <div style={{ paddingTop: '0.5rem' }}>
                                    <input
                                        type="radio"
                                        name={`correct-${qIndex}`}
                                        checked={q.correctOptionIndex === oIndex}
                                        onChange={() => handleQuestionChange(qIndex, "correctOptionIndex", oIndex)}
                                        style={{ width: '1.2rem', height: '1.2rem', accentColor: 'var(--success)', cursor: 'pointer' }}
                                        title="Select as correct answer"
                                    />
                                </div>
                                <div className="option-inputs">
                                    <input
                                        type="text"
                                        placeholder={`Option ${oIndex + 1}`}
                                        value={opt.text}
                                        onChange={(e) => handleOptionChange(qIndex, oIndex, "text", e.target.value)}
                                        style={{ marginBottom: '0.5rem' }}
                                        required={!opt.image} // Require text if no image
                                    />
                                    <div className="file-input-wrapper">
                                        <input
                                            type="file"
                                            accept="image/*"
                                            disabled={uploading}
                                            onChange={(e) => handleOptionImageUpload(qIndex, oIndex, e.target.files[0])}
                                            style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}
                                        />
                                    </div>
                                    {opt.image && (
                                        <img
                                            src={opt.image}
                                            alt="Option"
                                            className="option-image"
                                        />
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
                ))}
            </div>

            <div style={{ marginTop: '2rem', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                <button
                    type="button"
                    onClick={addQuestion}
                    className="btn btn-secondary"
                    style={{ borderStyle: 'dashed' }}
                >
                    + Add Another Question
                </button>
                <div style={{ flex: 1 }}></div>
                <button 
                    type="submit" 
                    className="btn btn-primary" 
                    disabled={uploading}
                    style={{ minWidth: '150px' }}
                >
                    {uploading ? "Uploading..." : "Save Quiz"}
                </button>
            </div>
        </form>
      </div>
    </div>
  );
};

export default CreateQuiz;
