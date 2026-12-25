import { useEffect, useState } from "react";
import { quizzesApi } from "../api/quizzes";
import { useEvent } from "../context/EventContext";

const QuizReport = ({ quizId, onBack }) => {
  const { eventSlug } = useEvent();
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (eventSlug) {
      fetchResults();
    }
  }, [quizId, eventSlug]);

  const fetchResults = async () => {
    try {
      const res = await quizzesApi.getResults(eventSlug, quizId);
      const data = res.data?.data ?? res.data;
      setResults(Array.isArray(data) ? data : data?.results || []);
    } catch (err) {
      console.error(err);
      setError("Failed to fetch results");
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="text-center p-4">Loading reports...</div>;
  if (error) return <div className="text-center p-4 text-red-500">{error}</div>;

  return (
    <div className="fade-in">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "2rem",
        }}
      >
        <h2>Quiz Results</h2>
        <button onClick={onBack} className="btn btn-secondary">
          Back to Dashboard
        </button>
      </div>

      <div className="card" style={{ overflowX: "auto" }}>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            textAlign: "left",
          }}
        >
          <thead>
            <tr style={{ borderBottom: "1px solid var(--border)" }}>
              <th style={{ padding: "1rem", color: "var(--text-muted)" }}>
                Rank
              </th>
              <th style={{ padding: "1rem", color: "var(--text-muted)" }}>
                Team Name
              </th>
              <th style={{ padding: "1rem", color: "var(--text-muted)" }}>
                College
              </th>
              <th style={{ padding: "1rem", color: "var(--text-muted)" }}>
                Leader
              </th>
              <th style={{ padding: "1rem", color: "var(--text-muted)" }}>
                Score
              </th>
              <th style={{ padding: "1rem", color: "var(--text-muted)" }}>
                Attempted At
              </th>
            </tr>
          </thead>
          <tbody>
            {results.length === 0 ? (
              <tr>
                <td
                  colSpan="6"
                  style={{
                    padding: "2rem",
                    textAlign: "center",
                    color: "var(--text-muted)",
                  }}
                >
                  No teams registered for this event yet.
                </td>
              </tr>
            ) : (
              results.map((result, index) => {
                const hasAttempted = result.hasAttempted !== false;
                const rank = hasAttempted ? (result.rank ?? index + 1) : null;
                const attemptedTimestamp = result.submittedAt || result.createdAt;
                return (
                  <tr
                    key={result._id || result.teamId?._id || index}
                    style={{
                      borderBottom: "1px solid var(--border)",
                      background:
                        hasAttempted && rank <= 3
                          ? "rgba(99, 102, 241, 0.05)"
                          : "transparent",
                    }}
                  >
                    <td style={{ padding: "1rem", fontWeight: "bold" }}>
                      {hasAttempted ? `#${rank}` : "-"}
                    </td>
                    <td style={{ padding: "1rem", color: "var(--primary)" }}>
                      {result.teamId?.teamName || "Unknown Team"}
                    </td>
                    <td style={{ padding: "1rem" }}>
                      {result.teamId?.collegeName || "-"}
                    </td>
                    <td style={{ padding: "1rem" }}>
                      {result.teamId?.teamLeader?.name || "-"}
                    </td>
                    <td style={{ padding: "1rem", fontWeight: "bold" }}>
                      {hasAttempted
                        ? `${result.totalScore ?? result.score ?? 0} / ${result.total ?? "-"}`
                        : "Not Attempted"}
                    </td>
                    <td
                      style={{
                        padding: "1rem",
                        fontSize: "0.9rem",
                        color: "var(--text-muted)",
                      }}
                    >
                      {hasAttempted && attemptedTimestamp
                        ? new Date(attemptedTimestamp).toLocaleString()
                        : "Not Attempted"}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default QuizReport;
