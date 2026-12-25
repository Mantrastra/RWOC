import React, { useEffect } from "react";
import { useIssuesStore } from "../../store/useIssuesStore";
import { useEvent } from "../../context/EventContext";

// Modular Components
import IssueHeader from "./components/IssueHeader";
import IssueFilters from "./components/IssueFilters";
import IssueTable from "./components/IssueTable";
import IssueModals from "./components/IssueModals";

/**
 * Issues Page - Modular Version
 * Splitting the monolithic 1500+ line file into focused components
 * for better performance, maintainability, and debuggability.
 */
const Issues = () => {
    const { eventSlug } = useEvent();
    const {
        fetchIssues,
        fetchTeams,
        issues
    } = useIssuesStore();

    // Track initialization to avoid redundant fetches if needed
    // though the store handles most of this.
    useEffect(() => {
        if (eventSlug) {
            console.log("Issues Page: Initializing data for", eventSlug);
            fetchIssues(eventSlug);
            fetchTeams(eventSlug);
        }
    }, [eventSlug, fetchIssues, fetchTeams]);

    // Diagnostic logging for the main container
    useEffect(() => {
        console.log("Issues Page Render: issues state is",
            Array.isArray(issues) ? `Array(${issues.length})` : typeof issues, issues);
    }, [issues]);

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Header Section: Title, Stats, Refresh, Leaderboard, Bulk, Add */}
            <IssueHeader />

            {/* Filter Section: Search, Status, Pagination */}
            <IssueFilters />

            {/* Main Content: Data Table */}
            <div className="bg-card/50 rounded-2xl border border-border overflow-hidden shadow-xl backdrop-blur-sm">
                <IssueTable />
            </div>

            {/* All Modal Components */}
            <IssueModals />
        </div>
    );
};

export default Issues;
