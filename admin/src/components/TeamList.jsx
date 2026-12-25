import React, { useState } from 'react';
import { filterTeamsBySearch } from '../lib/teamSearch';

const TeamList = ({ teams }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const filteredTeams = filterTeamsBySearch(teams, searchTerm);

  return (
    <div className="fade-in">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
        <h2 style={{ margin: 0 }}>Registered Teams</h2>
        <input
          type="text"
          placeholder="Search by team name, Team ID, or leader email..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{
            padding: '0.6rem 1rem',
            borderRadius: '0.5rem',
            border: '1px solid var(--border)',
            background: 'transparent',
            color: 'inherit',
            minWidth: '280px',
          }}
        />
      </div>
      <div className="card" style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)' }}>
              <th style={{ padding: '1rem', color: 'var(--text-muted)' }}>Team ID</th>
              <th style={{ padding: '1rem', color: 'var(--text-muted)' }}>Team Name</th>
              <th style={{ padding: '1rem', color: 'var(--text-muted)' }}>College</th>
              <th style={{ padding: '1rem', color: 'var(--text-muted)' }}>Leader</th>
              <th style={{ padding: '1rem', color: 'var(--text-muted)' }}>Email</th>
              <th style={{ padding: '1rem', color: 'var(--text-muted)' }}>Phone</th>
              <th style={{ padding: '1rem', color: 'var(--text-muted)' }}>Members</th>
            </tr>
          </thead>
          <tbody>
            {filteredTeams.length === 0 ? (
              <tr>
                <td colSpan="7" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                  {teams.length === 0
                    ? 'No teams registered yet.'
                    : `No teams match "${searchTerm.trim()}".`}
                </td>
              </tr>
            ) : (
              filteredTeams.map((team, index) => (
                <tr key={team._id} style={{ borderBottom: '1px solid var(--border)', background: index % 2 === 0 ? 'rgba(255, 255, 255, 0.02)' : 'transparent' }}>
                  <td style={{ padding: '1rem', fontFamily: 'monospace' }}>{team.teamId}</td>
                  <td style={{ padding: '1rem', fontWeight: 'bold', color: 'var(--primary)' }}>{team.teamName}</td>
                  <td style={{ padding: '1rem' }}>{team.collegeName}</td>
                  <td style={{ padding: '1rem' }}>{team.teamLeader?.name}</td>
                  <td style={{ padding: '1rem' }}>{team.teamLeader?.email}</td>
                  <td style={{ padding: '1rem' }}>{team.teamLeader?.phone}</td>
                  <td style={{ padding: '1rem' }}>{team.members?.length || 0}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default TeamList;
