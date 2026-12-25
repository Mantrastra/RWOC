// lib/useQuizSocketV2.ts
// WebSocket hook for v2 backend using native WebSocket API
import { useCallback, useEffect, useRef, useState } from 'react';

export interface QuizState {
    status: string;
    currentQuestionIndex: number;
    totalQuestions: number;
    title?: string;
    currentQuestion?: CurrentQuestion;
}

export interface CurrentQuestion {
    index: number;
    questionText: string;
    questionImage?: string;
    options: Array<{ text: string; image?: string }>;
    timeLimit: number;
    remainingTime?: number;
    hasAnswered?: boolean;
}

export interface AnswerResult {
    success: boolean;
    isCorrect: boolean;
    pointsEarned: number;
    newTotalScore: number;
}

export interface LeaderboardEntry {
    teamId: { _id: string; teamName: string; collegeName?: string };
    totalScore: number;
}

interface WSMessage {
    event: string;
    success?: boolean;
    data?: any;
    error?: string;
    requestId?: string;
}

interface UseQuizSocketV2Options {
    quizId: string;
    teamId: string;
    onError?: (error: string) => void;
}

export function useQuizSocketV2({ quizId, teamId, onError }: UseQuizSocketV2Options) {
    const wsRef = useRef<WebSocket | null>(null);
    const requestIdRef = useRef(0);
    const pendingCallbacks = useRef<Map<string, { callback: (response: any) => void; timeoutId: ReturnType<typeof setTimeout> }>>(new Map());
    const onErrorRef = useRef(onError);
    onErrorRef.current = onError;
    const reconnectAttemptsRef = useRef(0);

    const [connected, setConnected] = useState(false);
    const [connecting, setConnecting] = useState(true);
    const [quizState, setQuizState] = useState<QuizState | null>(null);
    const [currentQuestion, setCurrentQuestion] = useState<CurrentQuestion | null>(null);
    const [teamScore, setTeamScore] = useState(0);
    const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
    const [showLeaderboard, setShowLeaderboard] = useState(false);

    // Send message with optional callback
    const sendMessage = useCallback((event: string, data?: any, callback?: (response: any) => void) => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
            if (callback) {
                callback({ success: false, error: 'Not connected' });
            }
            return;
        }

        const requestId = callback ? `req-${++requestIdRef.current}` : undefined;
        if (requestId && callback) {
            const timeoutId = setTimeout(() => {
                if (pendingCallbacks.current.has(requestId)) {
                    pendingCallbacks.current.delete(requestId);
                    callback({ success: false, error: 'Request timeout' });
                }
            }, 10000);
            pendingCallbacks.current.set(requestId, { callback, timeoutId });
        }

        const message: any = { event, data: JSON.stringify(data || {}) };
        if (requestId) {
            message.requestId = requestId;
        }
        wsRef.current.send(JSON.stringify(message));
    }, []);

    // Handle incoming messages
    const handleMessage = useCallback((event: MessageEvent) => {
        try {
            const msg: WSMessage = JSON.parse(event.data);

            // Handle response to pending request
            if (msg.requestId && pendingCallbacks.current.has(msg.requestId)) {
                const entry = pendingCallbacks.current.get(msg.requestId)!;
                clearTimeout(entry.timeoutId);
                pendingCallbacks.current.delete(msg.requestId);
                entry.callback(msg);
                return;
            }

            // Handle events from server
            switch (msg.event) {
                case 'quiz:started':
                    setQuizState(prev => prev ? { ...prev, status: 'live' } : { status: 'live', currentQuestionIndex: 0, totalQuestions: 0 });
                    break;

                case 'question:new': {
                    const q = msg.data;
                    setCurrentQuestion({
                        index: q.index,
                        questionText: q.questionText,
                        questionImage: q.questionImage,
                        options: q.options,
                        timeLimit: q.timeLimit,
                        remainingTime: q.timeLimit,
                        hasAnswered: false,
                    });
                    setQuizState(prev => ({
                        status: 'live',
                        currentQuestionIndex: q.index,
                        totalQuestions: q.totalQuestions ?? prev?.totalQuestions ?? 0,
                        title: prev?.title,
                    }));
                    setShowLeaderboard(false);
                    break;
                }

                case 'question:timeout':
                    setCurrentQuestion(prev => prev ? { ...prev, remainingTime: 0 } : null);
                    break;

                case 'quiz:paused':
                    setQuizState(prev => prev ? { ...prev, status: 'paused' } : null);
                    break;

                case 'quiz:resumed':
                    setQuizState(prev => prev ? { ...prev, status: 'live' } : null);
                    break;

                case 'leaderboard:show':
                    setLeaderboard(msg.data?.leaderboard || []);
                    setShowLeaderboard(true);
                    break;

                case 'quiz:ended':
                    setQuizState(prev => prev ? { ...prev, status: 'completed' } : { status: 'completed', currentQuestionIndex: 0, totalQuestions: 0 });
                    if (msg.data?.leaderboard) {
                        setLeaderboard(msg.data.leaderboard);
                        setShowLeaderboard(true);
                    }
                    break;

                case 'participants:count':
                    // Can be used to show participant count in UI
                    break;
            }
        } catch (err) {
            console.error('[WS] Failed to parse message:', err);
        }
    }, []);

    // Connect to WebSocket
    useEffect(() => {
        if (!quizId || !teamId) return;

        const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
        const baseUrl = backendUrl.replace(/\/api\/?$/, '');
        const wsUrl = baseUrl.replace(/^http/, 'ws') + '/ws';

        let reconnectTimeout: NodeJS.Timeout;
        let mounted = true;

        const connect = () => {
            if (!mounted) return;

            setConnecting(true);
            const ws = new WebSocket(wsUrl);
            wsRef.current = ws;

            ws.onopen = () => {
                if (!mounted) return;
                setConnected(true);
                setConnecting(false);
                reconnectAttemptsRef.current = 0;

                // Join the quiz
                const token = typeof window !== 'undefined' ? localStorage.getItem('teamToken') || '' : '';
                sendMessage('team:join', { quizId, teamId, token }, (response) => {
                    if (!response.success) {
                        onErrorRef.current?.(response.error || 'Failed to join quiz');
                        return;
                    }

                    const state = response.data?.quizState;
                    if (state) {
                        setQuizState(state);
                        if (state.currentQuestion) {
                            setCurrentQuestion(state.currentQuestion);
                        }
                    }
                    setTeamScore(response.data?.teamScore || 0);
                });
            };

            ws.onmessage = handleMessage;

            ws.onclose = () => {
                if (!mounted) return;
                setConnected(false);
                wsRef.current = null;

                // Attempt reconnection
                if (reconnectAttemptsRef.current < 10) {
                    const delay = Math.min(1000 * Math.pow(2, reconnectAttemptsRef.current), 30000);
                    reconnectTimeout = setTimeout(() => {
                        reconnectAttemptsRef.current += 1;
                        connect();
                    }, delay);
                }
            };

            ws.onerror = (error) => {
                console.error('[WS] Error:', error);
            };
        };

        connect();

        return () => {
            mounted = false;
            clearTimeout(reconnectTimeout);
            pendingCallbacks.current.forEach(({ timeoutId }) => clearTimeout(timeoutId));
            pendingCallbacks.current.clear();
            if (wsRef.current) {
                wsRef.current.close();
                wsRef.current = null;
            }
        };
    }, [quizId, teamId, handleMessage, sendMessage]);

    // Countdown timer for active live question
    const isLiveQuestionActive =
        quizState?.status === 'live' &&
        currentQuestion !== null &&
        (currentQuestion.remainingTime ?? 0) > 0;

    useEffect(() => {
        if (!isLiveQuestionActive) return;

        const timer = setInterval(() => {
            setCurrentQuestion(prev => {
                if (!prev || (prev.remainingTime ?? 0) <= 0) return prev;
                return { ...prev, remainingTime: Math.max(0, (prev.remainingTime ?? 0) - 1) };
            });
        }, 1000);

        return () => clearInterval(timer);
    }, [isLiveQuestionActive]);

    // Submit answer
    const submitAnswer = useCallback((questionIndex: number, selectedOption: number): Promise<AnswerResult> => {
        return new Promise((resolve, reject) => {
            sendMessage('team:submitAnswer', { questionIndex, selectedOption }, (response) => {
                if (response.success) {
                    const result = response.data;
                    setTeamScore(result.newTotalScore);
                    setCurrentQuestion(prev => prev ? { ...prev, hasAnswered: true } : null);
                    resolve(result);
                } else {
                    reject(new Error(response.error || 'Failed to submit answer'));
                }
            });
        });
    }, [sendMessage]);

    // Get leaderboard
    const getLeaderboard = useCallback((): Promise<LeaderboardEntry[]> => {
        return new Promise((resolve) => {
            sendMessage('leaderboard:get', {}, (response) => {
                if (response.success) {
                    setLeaderboard(response.data?.leaderboard || []);
                    resolve(response.data?.leaderboard || []);
                } else {
                    resolve([]);
                }
            });
        });
    }, [sendMessage]);

    return {
        connected,
        connecting,
        reconnectAttempts,
        quizState,
        currentQuestion,
        teamScore,
        leaderboard,
        showLeaderboard,
        setShowLeaderboard,
        submitAnswer,
        getLeaderboard,
    };
}
