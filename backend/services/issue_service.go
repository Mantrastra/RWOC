package services

import (
	"context"
	"errors"

	"github.com/vknow360/Rwoc_Backend/models"
	"github.com/vknow360/Rwoc_Backend/repositories"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
)

type IssueService interface {
	RequestAssignment(ctx context.Context, issueID, teamID primitive.ObjectID) error
	WithdrawAssignment(ctx context.Context, issueID, teamID primitive.ObjectID) error
	ForceAssignment(ctx context.Context, issueID, teamID primitive.ObjectID) error
	// More methods can be added as needed
}

type issueService struct {
	repo repositories.IssueRepository
}

func NewIssueService(repo repositories.IssueRepository) IssueService {
	return &issueService{repo: repo}
}

func (s *issueService) RequestAssignment(ctx context.Context, issueID, teamID primitive.ObjectID) error {
	issue, err := s.repo.FindByID(ctx, issueID)
	if err != nil {
		return err
	}

	// Fetch team details to get name for denormalization
	team, err := models.GetTeam(ctx, teamID)
	if err != nil {
		return errors.New("failed to fetch team details")
	}

	// Check if team is already assigned to ANY issue in this event
	hasActive, err := s.repo.HasActiveAssignment(ctx, issue.EventID, teamID)
	if err != nil {
		return err
	}
	if hasActive {
		return errors.New("team is already assigned to an issue. Please withdraw first.")
	}

	// Logic check: Team already assigned to THIS issue or was rejected from it
	for _, assignment := range issue.AssignedTeams {
		if assignment.TeamID == teamID {
			if assignment.Status == models.AssignmentRejected {
				return errors.New("your team was previously rejected from this issue")
			}
			if assignment.Status == models.AssignmentApproved {
				return errors.New("your team already completed this issue")
			}
			return errors.New("already assigned to this issue")
		}
	}

	// Attempt assignment (repository handles concurrency safety via atomic update)
	return s.repo.RequestAssignment(ctx, issueID, teamID, team.TeamName)
}

func (s *issueService) ForceAssignment(ctx context.Context, issueID, teamID primitive.ObjectID) error {
	team, err := models.GetTeam(ctx, teamID)
	if err != nil {
		return errors.New("failed to fetch team details")
	}
	return s.repo.ForceAssignment(ctx, issueID, teamID, team.TeamName)
}

func (s *issueService) WithdrawAssignment(ctx context.Context, issueID, teamID primitive.ObjectID) error {
	return models.WithdrawFromIssue(ctx, issueID, teamID)
}
