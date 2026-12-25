import { create } from "zustand";
import { issuesApi } from "../api/issues";
import { teamsApi } from "../api/teams";

const initialFormState = {
    title: "",
    description: "",
    issueUrl: "",
    difficulty: "easy",
    successPoints: 1,
    maxAssignees: 1,
    deadline: "",
};

const initialPRReviewState = {
    status: "pending",
    points: 0,
    feedback: "",
    teamId: "",
};

const initialSubmitPRState = {
    teamId: "",
    prUrl: "",
    branchName: "",
};

const initialBulkState = {
    mode: "urls",
    urls: "",
    repoUrl: "",
    token: "",
    fetching: false,
    issues: [],
    defaults: {
        difficulty: "easy",
        points: 1,
        max_submissions: 1,
    },
};

/**
 * Enhanced difficulty detection from GitHub issue labels.
 */
const detectDifficultyFromLabels = (labels, defaultDifficulty = "medium", defaultPoints = 3) => {
    if (!labels || labels.length === 0) {
        return { difficulty: defaultDifficulty, points: defaultPoints };
    }

    const normalizedLabels = labels.map((l) => l.toLowerCase());

    const easyPatterns = [/easy/, /beginner/, /starter/, /trivial/, /good[- ]?first[- ]?issue/, /first[- ]?timers?/, /low[- ]?hanging/];
    const mediumPatterns = [/medium/, /moderate/, /intermediate/, /normal/];
    const hardPatterns = [/hard/, /difficult/, /advanced/, /expert/, /complex/, /challenging/];

    if (normalizedLabels.some(l => easyPatterns.some(p => p.test(l)))) {
        return { difficulty: "easy", points: 1 };
    }
    if (normalizedLabels.some(l => hardPatterns.some(p => p.test(l)))) {
        return { difficulty: "hard", points: 10 };
    }
    if (normalizedLabels.some(l => mediumPatterns.some(p => p.test(l)))) {
        return { difficulty: "medium", points: 5 };
    }

    return { difficulty: defaultDifficulty, points: defaultPoints };
};

const parseGitHubUrl = (url) => {
    try {
        if (!url) return null;
        const match = url.match(/github\.com\/([^/]+)\/([^/]+)\/(?:issues|pull)\/(\d+)/);
        if (!match) return null;
        return { owner: match[1], repo: match[2], issueNumber: match[3] };
    } catch (e) {
        return null;
    }
};

const parseGitHubRepoUrl = (url) => {
    try {
        if (!url) return null;
        const match = url.match(/github\.com\/([^/]+)\/([^/]+)/);
        if (!match) return null;
        return { owner: match[1], repo: match[2].replace(/.git$/, "") };
    } catch (e) {
        return null;
    }
};

export const useIssuesStore = create((set, get) => ({
    // Data State
    issues: [],
    teams: [],
    leaderboard: [],
    loading: false,
    refreshing: false,
    isSubmitting: false,

    // UI State
    filters: {
        search: "",
        status: "all",
        difficulty: "all",
    },
    pagination: {
        page: 1,
        limit: 25,
    },
    modals: {
        create: false,
        edit: false,
        delete: false,
        leaderboard: false,
        bulkImport: false,
        prReview: false,
        submitPR: false,
        fetchPRs: false,
    },

    // Form State
    selectedIssue: null,
    formData: initialFormState,
    prReviewData: initialPRReviewState,
    submitPRData: initialSubmitPRState,
    bulkData: initialBulkState,

    // GitHub / PR Assignment State
    fetchedPRs: [],
    prAssignments: {},
    isFetchingPRs: false,

    // Actions
    fetchIssues: async (eventSlug, isManual = false) => {
        if (isManual) set({ refreshing: true });
        else set({ loading: true });

        try {
            const response = await issuesApi.getAll(eventSlug);
            const data = response.data?.data;
            console.log("STORE: fetchIssues success", Array.isArray(data) ? data.length : "NOT AN ARRAY");
            set({ issues: Array.isArray(data) ? data : [] });
        } catch (error) {
            console.error("fetchIssues error:", error);
            set({ issues: [] });
        } finally {
            set({ loading: false, refreshing: false });
        }
    },

    fetchTeams: async (eventSlug) => {
        try {
            const response = await teamsApi.getAll(eventSlug);
            const data = response.data?.data;
            set({ teams: Array.isArray(data) ? data : [] });
        } catch (err) {
            console.error("Failed to fetch teams", err);
            set({ teams: [] });
        }
    },

    fetchLeaderboard: async (eventSlug) => {
        try {
            const response = await issuesApi.getLeaderboard(eventSlug);
            const data = response.data?.data;
            let leaderboardData = [];

            if (Array.isArray(data)) {
                leaderboardData = data;
            } else if (data?.leaderboard && Array.isArray(data.leaderboard)) {
                leaderboardData = data.leaderboard;
            }

            set({ leaderboard: leaderboardData });
        } catch (err) {
            console.error("Failed to fetch leaderboard", err);
            set({ leaderboard: [] });
        }
    },

    setFilter: (key, value) => set((state) => ({
        filters: { ...state.filters, [key]: value },
        pagination: { ...state.pagination, page: 1 }
    })),

    setPage: (page) => set((state) => ({
        pagination: { ...state.pagination, page }
    })),

    openModal: (modal, data = null) => {
        const updates = { modals: { ...get().modals, [modal]: true } };
        if (data) {
            if (modal === "edit") {
                updates.selectedIssue = data;
                updates.formData = {
                    title: data.title,
                    description: data.description || "",
                    issueUrl: data.issueUrl || "",
                    difficulty: data.difficulty,
                    successPoints: data.successPoints,
                    maxAssignees: data.maxAssignees,
                    deadline: data.deadline ? data.deadline.split("T")[0] : "",
                };
            } else if (modal === "delete" || modal === "submitPR" || modal === "fetchPRs") {
                updates.selectedIssue = data;
            }
        }
        set(updates);
    },

    closeModal: (modal) => set((state) => ({
        modals: { ...state.modals, [modal]: false }
    })),

    closeAllModals: () => set({
        modals: Object.keys(get().modals).reduce((acc, key) => ({ ...acc, [key]: false }), {})
    }),

    updateFormData: (updates) => set((state) => ({
        formData: { ...state.formData, ...updates }
    })),

    updatePRReviewData: (updates) => set((state) => ({
        prReviewData: { ...state.prReviewData, ...updates }
    })),

    updateSubmitPRData: (updates) => set((state) => ({
        submitPRData: { ...state.submitPRData, ...updates }
    })),

    updateBulkData: (updates) => set((state) => ({
        bulkData: { ...state.bulkData, ...updates }
    })),

    // Business Logic
    createIssue: async (eventSlug) => {
        set({ isSubmitting: true });
        try {
            await issuesApi.create(eventSlug, get().formData);
            get().closeModal("create");
            set({ formData: initialFormState });
            await get().fetchIssues(eventSlug, false);
            return { success: true };
        } catch (err) {
            return { success: false, error: err.response?.data?.error || "Failed to create issue" };
        } finally {
            set({ isSubmitting: false });
        }
    },

    updateIssue: async (eventSlug) => {
        set({ isSubmitting: true });
        try {
            await issuesApi.update(eventSlug, get().selectedIssue._id, get().formData);
            get().closeModal("edit");
            await get().fetchIssues(eventSlug, false);
            return { success: true };
        } catch (err) {
            return { success: false, error: err.response?.data?.error || "Failed to update issue" };
        } finally {
            set({ isSubmitting: false });
        }
    },

    deleteIssue: async (eventSlug) => {
        set({ isSubmitting: true });
        try {
            await issuesApi.delete(eventSlug, get().selectedIssue._id);
            get().closeModal("delete");
            await get().fetchIssues(eventSlug, false);
            return { success: true };
        } catch (err) {
            return { success: false, error: err.response?.data?.error || "Failed to delete issue" };
        } finally {
            set({ isSubmitting: false });
        }
    },

    // GitHub logic (restored and migrated)
    fetchGitHubIssue: async (url) => {
        const parsed = parseGitHubUrl(url);
        if (!parsed) return { url, error: "Invalid URL", fetched: false };

        try {
            const headers = { Accept: "application/vnd.github.v3+json" };
            if (get().bulkData.token?.trim()) {
                headers.Authorization = `Bearer ${get().bulkData.token.trim()}`;
            }

            const response = await fetch(
                `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/issues/${parsed.issueNumber}`,
                { headers }
            );

            if (!response.ok) throw new Error(`GitHub API error: ${response.status}`);
            const data = await response.json();

            return {
                url,
                title: data.title,
                description: data.body?.slice(0, 500) || "",
                labels: data.labels?.map((l) => l.name) || [],
                state: data.state,
                fetched: true,
            };
        } catch (err) {
            return { url, error: err.message, fetched: false };
        }
    },

    handleFetchGitHubIssues: async () => {
        const urls = get().bulkData.urls
            .split("\n")
            .map((u) => u.trim())
            .filter((u) => u.includes("github.com") && u.includes("/issues/"));

        if (urls.length === 0) return { error: "No valid GitHub issue URLs found" };

        set((state) => ({ bulkData: { ...state.bulkData, fetching: true } }));

        const results = await Promise.all(urls.map(get().fetchGitHubIssue));
        const processedIssues = results.map((issue) => {
            const { difficulty, points } = detectDifficultyFromLabels(
                issue.labels,
                get().bulkData.defaults.difficulty,
                get().bulkData.defaults.points
            );

            return {
                ...issue,
                difficulty,
                points,
                max_submissions: get().bulkData.defaults.max_submissions,
                selected: !issue.error,
            };
        });

        set((state) => ({
            bulkData: { ...state.bulkData, issues: processedIssues, fetching: false }
        }));
    },

    handleFetchRepoIssues: async () => {
        const parsed = parseGitHubRepoUrl(get().bulkData.repoUrl);
        if (!parsed) return { error: "Invalid GitHub repository URL" };

        set((state) => ({ bulkData: { ...state.bulkData, fetching: true } }));

        try {
            const headers = { Accept: "application/vnd.github.v3+json" };
            if (get().bulkData.token.trim()) {
                headers.Authorization = `Bearer ${get().bulkData.token.trim()}`;
            }

            let allIssues = [];
            let page = 1;
            let hasMore = true;

            while (hasMore && page <= 10) {
                const response = await fetch(
                    `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/issues?state=open&per_page=100&page=${page}`,
                    { headers }
                );

                if (!response.ok) throw new Error(`GitHub API error: ${response.status}`);
                const issues = await response.json();
                const realIssues = issues.filter((i) => !i.pull_request);
                allIssues = [...allIssues, ...realIssues];
                hasMore = issues.length === 100;
                page++;
            }

            const processedIssues = allIssues.map((issue) => {
                const labels = issue.labels?.map((l) => l.name) || [];
                const { difficulty, points } = detectDifficultyFromLabels(
                    labels,
                    get().bulkData.defaults.difficulty,
                    get().bulkData.defaults.points
                );

                return {
                    url: issue.html_url,
                    title: issue.title,
                    description: issue.body?.slice(0, 500) || "",
                    labels,
                    state: issue.state,
                    fetched: true,
                    difficulty,
                    points,
                    max_submissions: get().bulkData.defaults.max_submissions,
                    selected: true,
                };
            });

            set((state) => ({
                bulkData: { ...state.bulkData, issues: processedIssues, fetching: false }
            }));
        } catch (err) {
            set((state) => ({ bulkData: { ...state.bulkData, fetching: false } }));
            return { error: err.message };
        }
    },

    handleBulkImport: async (eventSlug) => {
        const selectedIssues = get().bulkData.issues
            .filter((i) => i.selected && i.fetched)
            .map((i) => ({
                title: i.title,
                description: i.description,
                issueUrl: i.url,
                difficulty: i.difficulty,
                successPoints: i.points,
                maxAssignees: i.max_submissions,
            }));

        if (selectedIssues.length === 0) return { error: "No issues selected" };

        set({ isSubmitting: true });
        try {
            await issuesApi.bulkCreate(eventSlug, selectedIssues);
            get().closeModal("bulkImport");
            set({ bulkData: initialBulkState });
            await get().fetchIssues(eventSlug, false);
            return { success: true, count: selectedIssues.length };
        } catch (err) {
            return { error: err.response?.data?.error || "Failed to import issues" };
        } finally {
            set({ isSubmitting: false });
        }
    },

    // Manual PR Submission
    handleSubmitPR: async (eventSlug) => {
        set({ isSubmitting: true });
        try {
            await issuesApi.adminSubmitPR(eventSlug, get().selectedIssue._id, get().submitPRData);
            get().closeModal("submitPR");
            set({ submitPRData: initialSubmitPRState });
            await get().fetchIssues(eventSlug, false);
            return { success: true };
        } catch (err) {
            return { error: err.response?.data?.error || "Failed to submit PR" };
        } finally {
            set({ isSubmitting: false });
        }
    },

    // PR Review
    handlePRReview: async (eventSlug) => {
        set({ isSubmitting: true });
        try {
            const { teamId, ...reviewData } = get().prReviewData;
            await issuesApi.reviewPR(eventSlug, get().selectedIssue._id, { teamId, ...reviewData });
            get().closeModal("prReview");
            set({ prReviewData: initialPRReviewState });
            await get().fetchIssues(eventSlug, false);
            return { success: true };
        } catch (err) {
            return { error: err.response?.data?.error || "Failed to review PR" };
        } finally {
            set({ isSubmitting: false });
        }
    },

    // GitHub PR Fetching
    handleOpenFetchPRs: async (issue) => {
        set({ selectedIssue: issue, isFetchingPRs: true });
        const parsed = parseGitHubUrl(issue.issueUrl || issue.github_url);
        if (!parsed) {
            set({ isFetchingPRs: false });
            return { error: "Invalid issue URL" };
        }

        try {
            const headers = { Accept: "application/vnd.github.v3+json" };
            if (get().bulkData.token?.trim()) {
                headers.Authorization = `Bearer ${get().bulkData.token.trim()}`;
            }

            // Search for PRs referencing this issue
            const query = encodeURIComponent(`"fixes #${parsed.issueNumber}" OR "closes #${parsed.issueNumber}" repo:${parsed.owner}/${parsed.repo} type:pr`);
            const response = await fetch(`https://api.github.com/search/issues?q=${query}`, { headers });
            const data = await response.json();

            set({
                fetchedPRs: Array.isArray(data.items) ? data.items : [],
                isFetchingPRs: false,
                modals: { ...get().modals, fetchPRs: true }
            });
        } catch (err) {
            set({ isFetchingPRs: false });
            return { error: "Failed to fetch PRs from GitHub" };
        }
    },

    handlePRAssignmentChange: (prNumber, teamId) => {
        set((state) => ({
            prAssignments: { ...state.prAssignments, [prNumber]: teamId }
        }));
    },

    handleSubmitAssignedPRs: async (eventSlug) => {
        const assignments = Object.entries(get().prAssignments).filter(([_, teamId]) => teamId);
        if (assignments.length === 0) return;

        set({ isSubmitting: true });
        try {
            const promises = assignments.map(([prNumber, teamId]) => {
                const pr = get().fetchedPRs.find((p) => p.number === parseInt(prNumber));
                return issuesApi.adminSubmitPR(eventSlug, get().selectedIssue._id, {
                    teamId,
                    prUrl: pr.html_url,
                    branchName: pr.head?.ref || "",
                });
            });

            await Promise.all(promises);
            get().closeModal("fetchPRs");
            set({ fetchedPRs: [], prAssignments: {} });
            await get().fetchIssues(eventSlug, false);
            return { success: true, count: assignments.length };
        } catch (err) {
            return { error: err.response?.data?.error || "Failed to submit assigned PRs" };
        } finally {
            set({ isSubmitting: false });
        }
    },

    // Final exposed utility for the component (since it was missing)
    parseGitHubUrl,
}));
