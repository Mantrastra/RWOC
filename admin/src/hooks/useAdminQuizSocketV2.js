// hooks/useAdminQuizSocketV2.js
// WebSocket hook for admin dashboard using native WebSocket API
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * useAdminQuizSocketV2 Hook
 * Handles administrative WebSocket communication for the live quiz system.
 * 
 * @param {Object} options
 * @param {string} options.quizId - The ID of the quiz to manage.
 * @param {Function} [options.onError] - Callback for error handling.
 */
export function useAdminQuizSocketV2({ quizId, onError }) {
    const wsRef = useRef(null);
    const requestIdRef = useRef(0);
    const pendingCallbacks = useRef(new Map());
    // Use ref for onError to prevent useEffect re-runs when callback changes
    const onErrorRef = useRef(onError);

    // Keep the ref updated
    useEffect(() => {
        onErrorRef.current = onError;
    }, [onError]);

    const [connected, setConnected] = useState(false);
    const [connecting, setConnecting] = useState(true);
    const [quiz, setQuiz] = useState(null);
    const [connectedTeams, setConnectedTeams] = useState([]);
    const [connectedCount, setConnectedCount] = useState(0);
    const [leaderboard, setLeaderboard] = useState([]);
    const [recentAnswers, setRecentAnswers] = useState([]);
    const [timeRemaining, setTimeRemaining] = useState(0);
    const timerRef = useRef(null);

    /**
     * Send a message through WebSocket with optional callback handling.
     */
    const sendMessage = useCallback((event, data, callback) => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
            if (callback) {
                callback({ success: false, error: "Not connected" });
            }
            return;
        }

        const requestId = callback ? `req-${++requestIdRef.current}` : undefined;
        if (requestId && callback) {
            pendingCallbacks.current.set(requestId, callback);
            // Timeout after 15s to prevent memory leaks
            setTimeout(() => {
                if (pendingCallbacks.current.has(requestId)) {
                    pendingCallbacks.current.delete(requestId);
                    callback({ success: false, error: "Request timeout" });
                }
            }, 15000);
        }

        const message = { event, data: data || {} };
        if (requestId) {
            message.requestId = requestId;
        }
        wsRef.current.send(JSON.stringify(message));
    }, []);

    /**
     * Handle incoming WebSocket messages.
     */
    const handleMessage = useCallback((event) => {
        try {
            const msg = JSON.parse(event.data);

            // Handle response callbacks for specific requests
            if (msg.requestId && pendingCallbacks.current.has(msg.requestId)) {
                const callback = pendingCallbacks.current.get(msg.requestId);
                pendingCallbacks.current.delete(msg.requestId);
                callback?.(msg);
                return;
            }

            // Handle broadcast events from server
            switch (msg.event) {
                case "team:joined": {
                    const joinedTeam = msg.data;
                    setConnectedTeams((prev) => {
                        const existing = prev.find((t) => t.teamId === joinedTeam.teamId);
                        if (existing) {
                            return prev.map((t) =>
                                t.teamId === joinedTeam.teamId
                                    ? { ...t, ...joinedTeam, isConnected: true }
                                    : t
                            );
                        }
                        return [...prev, { ...joinedTeam, isConnected: true }];
                    });
                    break;
                }

                case "team:disconnected": {
                    setConnectedTeams((prev) =>
                        prev.map((t) =>
                            t.teamId === msg.data?.teamId ? { ...t, isConnected: false } : t
                        )
                    );
                    break;
                }

                case "participants:count": {
                    setConnectedCount(msg.data?.count || 0);
                    break;
                }

                case "team:answered": {
                    const answerData = msg.data;
                    setRecentAnswers((prev) => [answerData, ...prev].slice(0, 20));
                    setConnectedTeams((prev) =>
                        prev.map((t) =>
                            t.teamId === answerData.teamId
                                ? { ...t, lastAnswer: answerData.isCorrect }
                                : t
                        )
                    );
                    break;
                }

                case "quiz:started": {
                    setQuiz((prev) => (prev ? { ...prev, status: "live" } : null));
                    break;
                }

                case "question:new": {
                    const questionData = msg.data;
                    setQuiz((prev) =>
                        prev
                            ? {
                                ...prev,
                                currentQuestionIndex: questionData?.index ?? prev.currentQuestionIndex,
                                currentQuestionTimeLimit: questionData?.timeLimit || 0,
                            }
                            : null
                    );
                    // Start client-side countdown timer
                    if (timerRef.current) clearInterval(timerRef.current);
                    const timeLimit = questionData?.timeLimit || 0;
                    setTimeRemaining(timeLimit);
                    timerRef.current = setInterval(() => {
                        setTimeRemaining((prev) => {
                            if (prev <= 1) {
                                clearInterval(timerRef.current);
                                return 0;
                            }
                            return prev - 1;
                        });
                    }, 1000);
                    // Reset visual feedback for answers on new question
                    setConnectedTeams((prev) =>
                        prev.map((t) => ({ ...t, lastAnswer: undefined }))
                    );
                    break;
                }

                case "quiz:paused": {
                    setQuiz((prev) => (prev ? { ...prev, status: "paused" } : null));
                    break;
                }

                case "quiz:resumed": {
                    setQuiz((prev) => (prev ? { ...prev, status: "live" } : null));
                    break;
                }

                case "quiz:ended": {
                    setQuiz((prev) => (prev ? { ...prev, status: "completed" } : null));
                    if (msg.data?.leaderboard) {
                        setLeaderboard(msg.data.leaderboard);
                    }
                    break;
                }

                case "quiz:restarted": {
                    setQuiz(msg.data?.quiz || null);
                    setRecentAnswers([]);
                    setLeaderboard([]);
                    break;
                }

                case "error": {
                    onErrorRef.current?.(msg.error || msg.data?.message || "WebSocket error received");
                    break;
                }
            }
        } catch (err) {
            console.error("[WS Admin] Failed to parse message:", err);
        }
    }, []);

    /**
     * Connection Logic
     */
    useEffect(() => {
        if (!quizId) return;

        const backendUrl = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000/api";
        const baseUrl = backendUrl.replace(/\/api\/?$/, "");
        const wsUrl = baseUrl.replace(/^http/, "ws") + "/ws";

        let reconnectTimeout;
        let mounted = true;
        let reconnectAttempts = 0;

        const connect = () => {
            if (!mounted) return;

            setConnecting(true);
            const ws = new WebSocket(wsUrl);
            wsRef.current = ws;

            ws.onopen = () => {
                if (!mounted) return;
                setConnected(true);
                setConnecting(false);
                reconnectAttempts = 0;

                // Register as admin for this quiz
                const token = localStorage.getItem("token") || "";
                sendMessage("admin:join", { quizId, token }, (response) => {
                    if (!response.success) {
                        onErrorRef.current?.(response.error || "Failed to join as admin");
                        return;
                    }
                    if (response.data?.quiz) {
                        setQuiz(response.data.quiz);
                    }
                    setConnectedCount(response.data?.connectedCount || 0);
                });
            };

            ws.onmessage = handleMessage;

            ws.onclose = () => {
                if (!mounted) return;
                setConnected(false);
                wsRef.current = null;

                // Exponential backoff for reconnection
                if (reconnectAttempts < 10) {
                    const delay = Math.min(1000 * Math.pow(2, reconnectAttempts), 30000);
                    reconnectTimeout = setTimeout(() => {
                        reconnectAttempts++;
                        connect();
                    }, delay);
                }
            };

            ws.onerror = (error) => {
                console.error("[WS Admin] Error:", error);
            };
        };

        connect();

        return () => {
            mounted = false;
            clearTimeout(reconnectTimeout);
            if (timerRef.current) {
                clearInterval(timerRef.current);
                timerRef.current = null;
            }
            if (wsRef.current) {
                wsRef.current.close();
                wsRef.current = null;
            }
        };
    }, [quizId, handleMessage, sendMessage]);

    // Command wrappers
    const startQuiz = useCallback(() => {
        return new Promise((resolve, reject) => {
            sendMessage("admin:startQuiz", {}, (response) => {
                if (response.success) {
                    setQuiz((prev) => (prev ? { ...prev, status: "live" } : null));
                    resolve();
                } else {
                    reject(new Error(response.error || "Failed to start quiz"));
                }
            });
        });
    }, [sendMessage]);

    const nextQuestion = useCallback(() => {
        return new Promise((resolve, reject) => {
            sendMessage("admin:nextQuestion", {}, (response) => {
                if (response.success) resolve(response.data);
                else reject(new Error(response.error || "Failed to push question"));
            });
        });
    }, [sendMessage]);

    const pauseQuiz = useCallback(() => {
        return new Promise((resolve, reject) => {
            sendMessage("admin:pauseQuiz", {}, (response) => {
                if (response.success) resolve();
                else reject(new Error(response.error || "Failed to pause quiz"));
            });
        });
    }, [sendMessage]);

    const resumeQuiz = useCallback(() => {
        return new Promise((resolve, reject) => {
            sendMessage("admin:resumeQuiz", {}, (response) => {
                if (response.success) resolve();
                else reject(new Error(response.error || "Failed to resume quiz"));
            });
        });
    }, [sendMessage]);

    const endQuiz = useCallback(() => {
        return new Promise((resolve, reject) => {
            sendMessage("admin:endQuiz", {}, (response) => {
                if (response.success) resolve();
                else reject(new Error(response.error || "Failed to end quiz"));
            });
        });
    }, [sendMessage]);

    const forceSubmit = useCallback(() => {
        return new Promise((resolve, reject) => {
            sendMessage("admin:forceSubmit", {}, (response) => {
                if (response.success) resolve();
                else reject(new Error(response.error || "Failed to force submit"));
            });
        });
    }, [sendMessage]);

    const showLeaderboard = useCallback(() => {
        return new Promise((resolve, reject) => {
            sendMessage("admin:showLeaderboard", {}, (response) => {
                if (response.success) resolve();
                else reject(new Error(response.error || "Failed to show leaderboard"));
            });
        });
    }, [sendMessage]);

    const getLeaderboard = useCallback(() => {
        return new Promise((resolve) => {
            sendMessage("admin:getLeaderboard", {}, (response) => {
                if (response.success) {
                    const lb = response.data?.leaderboard || [];
                    setLeaderboard(lb);
                    resolve(lb);
                } else {
                    resolve([]);
                }
            });
        });
    }, [sendMessage]);

    const restartQuiz = useCallback(() => {
        return new Promise((resolve, reject) => {
            sendMessage("admin:restartQuiz", {}, (response) => {
                if (response.success) {
                    setQuiz(response.data?.quiz);
                    setRecentAnswers([]);
                    resolve(response.data?.quiz);
                } else {
                    reject(new Error(response.error || "Failed to restart quiz"));
                }
            });
        });
    }, [sendMessage]);

    return {
        connected,
        connecting,
        quiz,
        connectedTeams,
        connectedCount,
        leaderboard,
        recentAnswers,
        timeRemaining,
        startQuiz,
        nextQuestion,
        pauseQuiz,
        resumeQuiz,
        endQuiz,
        forceSubmit,
        showLeaderboard,
        getLeaderboard,
        restartQuiz,
    };
}
