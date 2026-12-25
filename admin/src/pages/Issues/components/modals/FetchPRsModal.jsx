import React from "react";
import { Download, ExternalLink, GitPullRequest, Info } from "lucide-react";
import Modal from "../../../../components/common/Modal";
import { Button } from "../../../../components/ui/button";
import { LoadingSpinner } from "../../../../components/common/LoadingState";
import { useIssuesStore } from "../../../../store/useIssuesStore";
import { useEvent } from "../../../../context/EventContext";

const FetchPRsModal = () => {
    const { eventSlug } = useEvent();
    const {
        modals,
        closeModal,
        selectedIssue,
        fetchedPRs,
        isFetchingPRs,
        handleOpenFetchPRs
    } = useIssuesStore();

    return (
        <Modal
            isOpen={modals.fetchPRs}
            onClose={() => closeModal("fetchPRs")}
            title="Fetch PRs"
            size="lg"
        >
            <div className="space-y-4">
                <div className="flex bg-secondary/30 p-4 rounded-xl border border-border">
                    <div className="flex-1">
                        <p className="text-xs text-muted-foreground mb-1 uppercase tracking-wider font-bold">Issue</p>
                        <p className="font-semibold text-foreground truncate">{selectedIssue?.title}</p>
                    </div>
                </div>

                <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <h4 className="text-sm font-semibold text-foreground">Discovered Pull Requests</h4>
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={isFetchingPRs}
                            onClick={() => handleOpenFetchPRs(selectedIssue)}
                            className="h-8 text-[10px]"
                        >
                            {isFetchingPRs ? <LoadingSpinner size="sm" /> : <Download className="h-3.5 w-3.5 mr-1" />}
                            Refresh PRs
                        </Button>
                    </div>

                    {isFetchingPRs ? (
                        <div className="flex flex-col items-center justify-center p-12 text-center bg-secondary/30 rounded-xl border border-dashed border-border">
                            <LoadingSpinner size="lg" className="mb-4" />
                            <p className="text-sm text-muted-foreground">Scanning GitHub for related pull requests...</p>
                        </div>
                    ) : (fetchedPRs || []).length === 0 ? (
                        <div className="p-8 text-center bg-secondary/30 rounded-xl border border-dashed border-border opacity-60">
                            <Info className="h-10 w-10 mx-auto text-muted-foreground mb-2" />
                            <p className="text-muted-foreground text-sm">No pull requests found linked to this issue</p>
                        </div>
                    ) : (
                        <div className="space-y-2 max-h-[40vh] overflow-y-auto pr-2 custom-scrollbar">
                            {(fetchedPRs || []).map((pr, idx) => (
                                <div key={idx} className="flex items-center justify-between p-4 bg-card border border-border rounded-xl hover:border-[rgb(var(--accent-rgb))] transition-colors group">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-full bg-secondary/50 flex items-center justify-center">
                                            <GitPullRequest className="h-5 w-5 text-muted-foreground" />
                                        </div>
                                        <div>
                                            <p className="font-medium text-foreground text-sm line-clamp-1">{pr.title}</p>
                                            <p className="text-[10px] text-muted-foreground">
                                                By <span className="text-foreground font-medium">{pr.user?.login || "Unknown"}</span> • PR #{pr.number}
                                            </p>
                                        </div>
                                    </div>
                                    <a
                                        href={pr.html_url || pr.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="h-9 w-9 flex items-center justify-center bg-secondary/50 rounded-lg group-hover:bg-[rgba(var(--accent-rgb),0.1)] group-hover:text-[rgb(var(--accent-rgb))] transition-colors border border-border"
                                    >
                                        <ExternalLink className="h-4 w-4" />
                                    </a>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-border">
                    <Button type="button" variant="ghost" onClick={() => closeModal("fetchPRs")}>
                        Done
                    </Button>
                </div>
            </div>
        </Modal>
    );
};

export default FetchPRsModal;
