"use client";
import { useState } from "react";
type Goal = {
  id: string;
  name: string;
  link_id: string | null;
  currency: string;
  enabled: boolean;
  conversions: number;
  created_at: string;
};
export function ConversionManager({ initial }: { initial: Goal[] }) {
  const [goals, setGoals] = useState(initial),
    [name, setName] = useState(""),
    [currency, setCurrency] = useState("USD"),
    [secret, setSecret] = useState("");
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const response = await fetch("/api/admin/conversion-goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, currency }),
    });
    if (!response.ok) return;
    const result = await response.json();
    setSecret(result.postbackSecret);
    setGoals([{ ...result, conversions: 0 }, ...goals]);
    setName("");
  }
  return (
    <section className="panel stack">
      <h2>Conversion goals</h2>
      <form className="form-grid" onSubmit={create}>
        <label>
          Goal name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            required
          />
        </label>
        <label>
          Currency
          <input
            value={currency}
            onChange={(e) => setCurrency(e.target.value.toUpperCase())}
            maxLength={3}
            required
          />
        </label>
        <button className="button" type="submit">
          Create goal
        </button>
      </form>
      {secret ? (
        <div className="notice" role="status">
          <strong>Copy this secret now. It will not be shown again.</strong>
          <code>{secret}</code>
        </div>
      ) : null}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Goal</th>
              <th>Currency</th>
              <th>Conversions</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {goals.map((g) => (
              <tr key={g.id}>
                <td>{g.name}</td>
                <td>{g.currency}</td>
                <td>{g.conversions}</td>
                <td>{new Date(g.created_at).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
