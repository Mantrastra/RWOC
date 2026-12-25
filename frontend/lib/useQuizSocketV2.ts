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

interface QuestionEventData {
    index: number;
    questionText: string;
    questionImage?: string;
    options: Array<{ text: string; image?: string }>;
    timeLimit: number;
    totalQuestions?: number;
}

interface WSData extends Partial<QuestionEventData> {
    quizState?: QuizState;
    teamScore?: number;
    leaderboard?: LeaderboardEntry[];
    newTotalScore?: number;
    isCorrect?: boolean;
    pointsEarned?: number;
    success?: boolean;
}

interface WSMessage {
    event?: string;
    success?: boolean;
    data?: WSData;
    error?: string;
    requestId?: string;
}

type WSCallback = (response: WSMessage) => void;

interface UseQuizSocketV2Options {
    quizId: string;
    teamId: string;
    onError?: (error: string) => void;
}

export function useQuizSocketV2({ quizId, teamId, onError }: UseQuizSocketV2Options) {
    const wsRef = useRef<WebSocket | null>(null);
    const requestIdRef = useRef(0);
    const pendingCallbacks = useRef<Map<string, WSCallback>>(new Map());

    const [connected, setConnected] = useState(false);
    const [connecting, setConnecting] = useState(true);
    const [reconnectAttempts, setReconnectAttempts] = useState(0);
    const [quizState, setQuizState] = useState<QuizState | null>(null);
    const [currentQuestion, setCurrentQuestion] = useState<CurrentQuestion | null>(null);
    const [teamScore, setTeamScore] = useState(0);
    const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
    const [showLeaderboard, setShowLeaderboard] = useState(false);

    // Send message with optional callback
    const sendMessage = useCallback((event: string, data?: Record<string, unknown>, callback?: WSCallback) => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
            if (callback) {
                callback({ success: false, error: 'Not connected' });
            }
            return;
        }

        const requestId = callback ? `req-${++requestIdRef.current}` : undefined;
        if (requestId && callback) {
            pendingCallbacks.current.set(requestId, callback);
            // Timeout after 10 seconds
            setTimeout(() => {
                if (pendingCallbacks.current.has(requestId)) {
                    pendingCallbacks.current.delete(requestId);
                    callback({ success: false, error: 'Request timeout' });
                }
            }, 10000);
        }

        const message: { event: string; data: string; requestId?: string } = {
            event,
            data: JSON.stringify(data || {}),
        };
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
                const callback = pendingCallbacks.current.get(msg.requestId);
                pendingCallbacks.current.delete(msg.requestId);
                callback?.(msg);
                return;
            }

            // Handle events from server
            switch (msg.event) {
                case 'quiz:started':
                    setQuizState(prev => ({ ...prev!, status: 'live' }));
                    break;

                case 'question:new': {
                    const q = msg.data as QuestionEventData;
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
                        ...prev!,
                        status: 'live',
                        currentQuestionIndex: q.index,
                        totalQuestions: q.totalQuestions ?? prev?.totalQuestions ?? 0,
                    }));
                    setShowLeaderboard(false);
                    break;
                }

                case 'question:timeout':
                    setCurrentQuestion(prev => prev ? { ...prev, remainingTime: 0 } : null);
                    break;

                case 'quiz:paused':
                    setQuizState(prev => ({ ...prev!, status: 'paused' }));
                    break;

                case 'quiz:resumed':
                    setQuizState(prev => ({ ...prev!, status: 'live' }));
                    break;

                case 'leaderboard:show':
                    setLeaderboard(msg.data?.leaderboard || []);
                    setShowLeaderboard(true);
                    break;

                case 'quiz:ended':
                    setQuizState(prev => ({ ...prev!, status: 'completed' }));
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
                setReconnectAttempts(0);

                // Join the quiz with verified team JWT token
                const token = typeof window !== 'undefined' ? localStorage.getItem('teamToken') || '' : '';
                sendMessage('team:join', { quizId, teamId, token }, (response) => {
                    if (!response.success) {
                        onError?.(response.error || 'Failed to join quiz');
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
                if (reconnectAttempts < 10) {
                    const delay = Math.min(1000 * Math.pow(2, reconnectAttempts), 30000);
                    reconnectTimeout = setTimeout(() => {
                        setReconnectAttempts(prev => prev + 1);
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
            if (wsRef.current) {
                wsRef.current.close();
                wsRef.current = null;
            }
        };
    }, [quizId, teamId, handleMessage, sendMessage, onError, reconnectAttempts]);

    // Submit answer
    const submitAnswer = useCallback((questionIndex: number, selectedOption: number): Promise<AnswerResult> => {
        return new Promise((resolve, reject) => {
            sendMessage('team:submitAnswer', { questionIndex, selectedOption }, (response) => {
                if (response.success && response.data) {
                    const result = response.data as AnswerResult;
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
