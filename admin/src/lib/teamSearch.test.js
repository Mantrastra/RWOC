import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  filterTeamsBySearch,
  matchesTeamSearch,
  normalizeSearchValue,
} from "./teamSearch.js";

const sampleTeams = [
  {
    _id: "1",
    teamName: "Alpha Coders",
    teamId: "Mantrastra1042",
    teamLeader: { name: "Aarav Sharma", email: "2023021001@mmmut.ac.in" },
  },
  {
    _id: "2",
    teamName: "Byte Warriors",
    teamId: 4096,
    teamLeader: { name: "Priya Verma", email: "Leader.Priya@MMMUT.ac.in" },
  },
  {
    _id: "3",
    teamName: "Cloud Ninjas",
    teamId: "RWOC-77",
    teamLeader: { name: "Rohan Singh", email: "2023021099@mmmut.ac.in" },
  },
];

describe("normalizeSearchValue", () => {
  it("trims whitespace and lowercases strings", () => {
    assert.equal(normalizeSearchValue("  Alpha Coders  "), "alpha coders");
  });

  it("handles numeric and nullish values safely", () => {
    assert.equal(normalizeSearchValue(4096), "4096");
    assert.equal(normalizeSearchValue(null), "");
    assert.equal(normalizeSearchValue(undefined), "");
  });
});

describe("team search acceptance criteria", () => {
  it("matches exact team name", () => {
    const result = filterTeamsBySearch(sampleTeams, "Alpha Coders");
    assert.deepEqual(
      result.map((t) => t._id),
      ["1"],
    );
  });

  it("matches lowercase team name", () => {
    const result = filterTeamsBySearch(sampleTeams, "alpha coders");
    assert.deepEqual(
      result.map((t) => t._id),
      ["1"],
    );
  });

  it("matches uppercase team name", () => {
    const result = filterTeamsBySearch(sampleTeams, "ALPHA CODERS");
    assert.deepEqual(
      result.map((t) => t._id),
      ["1"],
    );
  });

  it("matches string Team ID case-insensitively", () => {
    assert.deepEqual(
      filterTeamsBySearch(sampleTeams, "mantrastra1042").map((t) => t._id),
      ["1"],
    );
    assert.deepEqual(
      filterTeamsBySearch(sampleTeams, "MANTRASTRA1042").map((t) => t._id),
      ["1"],
    );
    assert.deepEqual(
      filterTeamsBySearch(sampleTeams, "rwoc-77").map((t) => t._id),
      ["3"],
    );
  });

  it("matches numeric Team ID even when stored as a number", () => {
    assert.deepEqual(
      filterTeamsBySearch(sampleTeams, "4096").map((t) => t._id),
      ["2"],
    );
    assert.deepEqual(
      filterTeamsBySearch(sampleTeams, 4096).map((t) => t._id),
      ["2"],
    );
  });

  it("matches team leader email", () => {
    assert.deepEqual(
      filterTeamsBySearch(sampleTeams, "2023021001@mmmut.ac.in").map((t) => t._id),
      ["1"],
    );
  });

  it("matches leader email in uppercase and lowercase", () => {
    assert.deepEqual(
      filterTeamsBySearch(sampleTeams, "leader.priya@mmmut.ac.in").map((t) => t._id),
      ["2"],
    );
    assert.deepEqual(
      filterTeamsBySearch(sampleTeams, "LEADER.PRIYA@MMMUT.AC.IN").map((t) => t._id),
      ["2"],
    );
  });

  it("matches query with leading and trailing spaces", () => {
    assert.deepEqual(
      filterTeamsBySearch(sampleTeams, "   alpha coders   ").map((t) => t._id),
      ["1"],
    );
    assert.deepEqual(
      filterTeamsBySearch(sampleTeams, "   4096   ").map((t) => t._id),
      ["2"],
    );
    assert.deepEqual(
      filterTeamsBySearch(sampleTeams, "   2023021099@MMMUT.AC.IN   ").map((t) => t._id),
      ["3"],
    );
  });

  it("returns empty array for a non-existing team name", () => {
    assert.deepEqual(filterTeamsBySearch(sampleTeams, "Non Existent Team"), []);
  });

  it("returns all teams when query is empty or whitespace-only", () => {
    assert.equal(filterTeamsBySearch(sampleTeams, "").length, sampleTeams.length);
    assert.equal(filterTeamsBySearch(sampleTeams, "   ").length, sampleTeams.length);
  });

  it("works with wrapped round-team records via getTeam selector", () => {
    const roundTeams = sampleTeams.map((team) => ({
      _id: `round-${team._id}`,
      status: "eligible",
      team,
    }));

    assert.deepEqual(
      filterTeamsBySearch(roundTeams, "  LEADER.PRIYA@mmmut.ac.in ", (t) => t.team).map(
        (t) => t._id,
      ),
      ["round-2"],
    );
    assert.deepEqual(
      filterTeamsBySearch(roundTeams, "4096", (t) => t.team).map((t) => t._id),
      ["round-2"],
    );
  });

  it("handles missing or null fields gracefully", () => {
    assert.equal(matchesTeamSearch(null, "alpha"), false);
    assert.equal(matchesTeamSearch({ teamName: null, teamId: null }, "alpha"), false);
    assert.equal(matchesTeamSearch({ teamName: "Solo" }, "   "), true);
    assert.deepEqual(filterTeamsBySearch(null, "alpha"), []);
  });
});

