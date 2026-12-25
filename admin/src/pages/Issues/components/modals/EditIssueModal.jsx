import React from "react";
import { Edit } from "lucide-react";
import Modal from "@/components/common/Modal";
import { Button } from "@/components/ui/button";
import { LoadingSpinner } from "@/components/common/LoadingState";
import { useIssuesStore } from "@/store/useIssuesStore";
import { useEvent } from "@/context/EventContext";

const EditIssueModal = () => {
    const { eventSlug } = useEvent();
    const {
        modals,
        closeModal,
        formData,
        updateFormData,
        updateIssue,
        isSubmitting
    } = useIssuesStore();

    const onSubmit = async (e) => {
        e.preventDefault();
        await updateIssue(eventSlug);
    };

    return (
        <Modal
            isOpen={modals.edit}
            onClose={() => closeModal("edit")}
            title="Edit Issue"
            size="md"
        >
            <form onSubmit={onSubmit} className="space-y-4">
                <div className="space-y-2">
                    <label className="text-sm font-medium text-foreground">Issue Title</label>
                    <input
                        type="text"
                        required
                        value={formData.title}
                        onChange={(e) => updateFormData({ title: e.target.value })}
                        className="w-full px-4 py-2 bg-secondary/50 border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[rgba(var(--accent-rgb),0.5)]"
                    />
                </div>
                <div className="space-y-2">
                    <label className="text-sm font-medium text-foreground">GitHub Issue URL</label>
                    <input
                        type="url"
                        value={formData.issueUrl}
                        readOnly
                        className="w-full px-4 py-2 bg-secondary/10 border border-border rounded-xl text-muted-foreground cursor-not-allowed"
                    />
                    <p className="text-[10px] text-muted-foreground italic">GitHub URL cannot be changed after creation.</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <label className="text-sm font-medium text-foreground">Difficulty</label>
                        <select
                            value={formData.difficulty}
                            onChange={(e) => updateFormData({ difficulty: e.target.value })}
                            className="w-full px-4 py-2 bg-secondary/50 border border-border rounded-xl text-foreground focus:outline-none"
                        >
                            <option value="easy">Easy</option>
                            <option value="medium">Medium</option>
                            <option value="hard">Hard</option>
                        </select>
                    </div>
                    <div className="space-y-2">
                        <label className="text-sm font-medium text-foreground">Success Points</label>
                        <input
                            type="number"
                            value={formData.successPoints}
                            onChange={(e) => updateFormData({ successPoints: parseInt(e.target.value) })}
                            className="w-full px-4 py-2 bg-secondary/50 border border-border rounded-xl text-foreground"
                        />
                    </div>
                </div>
                <div className="space-y-2">
                    <label className="text-sm font-medium text-foreground">Max Assignees</label>
                    <input
                        type="number"
                        value={formData.maxAssignees}
                        onChange={(e) => updateFormData({ maxAssignees: parseInt(e.target.value) })}
                        className="w-full px-4 py-2 bg-secondary/50 border border-border rounded-xl text-foreground"
                    />
                </div>
                <div className="flex justify-end gap-3 pt-4 border-t border-border">
                    <Button type="button" variant="ghost" onClick={() => closeModal("edit")}>
                        Cancel
                    </Button>
                    <Button type="submit" disabled={isSubmitting}>
                        {isSubmitting ? <LoadingSpinner size="sm" /> : <Edit className="h-4 w-4 mr-2" />}
                        {isSubmitting ? "Updating..." : "Update Issue"}
                    </Button>
                </div>
            </form>
        </Modal>
    );
};

export default EditIssueModal;
