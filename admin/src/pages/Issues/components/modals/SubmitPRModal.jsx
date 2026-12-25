import React from "react";
import { Upload, ChevronDown, User, GitPullRequest } from "lucide-react";
import Modal from "../../../../components/common/Modal";
import { Button } from "../../../../components/ui/button";
import { LoadingSpinner } from "../../../../components/common/LoadingState";
import { useIssuesStore } from "../../../../store/useIssuesStore";
import { useEvent } from "../../../../context/EventContext";

const SubmitPRModal = () => {
    const { eventSlug } = useEvent();
    const {
        modals,
        closeModal,
        selectedIssue,
        teams,
        submitPRData,
        updateSubmitPRData,
        handleSubmitPR,
        isSubmitting
    } = useIssuesStore();

    const onSubmit = async (e) => {
        e.preventDefault();
        await handleSubmitPR(eventSlug);
    };

    return (
        <Modal
            isOpen={modals.submitPR}
            onClose={() => closeModal("submitPR")}
            title="Manual PR Submission"
            size="md"
        >
            <form onSubmit={onSubmit} className="space-y-4">
                <div className="p-3 bg-secondary/50 rounded-xl border border-border">
                    <p className="text-xs text-muted-foreground mb-1 uppercase tracking-wider font-bold">Target Issue</p>
                    <p className="font-semibold text-foreground">{selectedIssue?.title}</p>
                </div>

                <div className="space-y-4">
                    <div className="space-y-2">
                        <label className="text-sm font-medium text-foreground block">Select Team</label>
                        <div className="relative group">
                            <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-[rgb(var(--accent-rgb))] transition-colors" />
                            <select
                                required
                                value={submitPRData.teamId}
                                onChange={(e) => updateSubmitPRData({ teamId: e.target.value })}
                                className="w-full pl-10 pr-10 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)] appearance-none cursor-pointer"
                            >
                                <option value="" disabled>Select a team...</option>
                                {(Array.isArray(teams) ? teams : []).map(team => (
                                    <option key={team._id} value={team._id}>
                                        {team.teamName} ({team.teamId})
                                    </option>
                                ))}
                            </select>
                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-sm font-medium text-foreground block">Pull Request URL</label>
                        <div className="relative group">
                            <GitPullRequest className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-[rgb(var(--accent-rgb))] transition-colors" />
                            <input
                                type="url"
                                required
                                value={submitPRData.prUrl}
                                onChange={(e) => updateSubmitPRData({ prUrl: e.target.value })}
                                placeholder="https://github.com/vknow360/Rwoc_Backend/pull/1"
                                className="w-full pl-10 pr-4 py-2.5 bg-secondary/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
                            />
                        </div>
                        <p className="text-[10px] text-muted-foreground italic">Only use this if a team cannot submit the PR themselves.</p>
                    </div>
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-border">
                    <Button type="button" variant="ghost" onClick={() => closeModal("submitPR")}>
                        Cancel
                    </Button>
                    <Button type="submit" disabled={isSubmitting || !submitPRData.teamId || !submitPRData.prUrl}>
                        {isSubmitting ? <LoadingSpinner size="sm" /> : <Upload className="h-4 w-4 mr-2" />}
                        {isSubmitting ? "Submitting..." : "Submit PR"}
                    </Button>
                </div>
            </form>
        </Modal>
    );
};

export default SubmitPRModal;
