import React, { useEffect, useState } from 'react';
import { api } from '../api';

export default function Leaderboard() {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => { api.getLeaderboard().then(setRows).catch((e) => setError(e.message)); }, []);

  return (
    <div>
      <h1>Lender leaderboard</h1>
      <p className="muted">Ranked with SQL's <code>RANK() OVER (ORDER BY COUNT(loans) DESC)</code> — rewards people who lend more than they borrow.</p>
      {error && <p className="error">{error}</p>}
      <table className="table">
        <thead><tr><th>Rank</th><th>Name</th><th>Area</th><th>Loans given</th></tr></thead>
        <tbody>
          {rows.map((r) => <tr key={r.id}><td>#{r.lender_rank}</td><td>{r.name}</td><td>{r.area}</td><td>{r.loans_given}</td></tr>)}
          {rows.length === 0 && <tr><td colSpan="4">No loans issued yet.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}