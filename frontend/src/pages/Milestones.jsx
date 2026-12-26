import React, { useEffect, useState } from "react";
import axios from "axios";
import { Pencil, Trash2, Plus, Lightbulb } from "lucide-react";
import { Card, Button, Alert, Field, Empty, money } from "../components/ui";

const apiUrl = import.meta.env.VITE_API_URL;

function Recommendation() {
  const [recommendation, setRecommendation] = useState("");

  useEffect(() => {
    const fetchRecommendation = async () => {
      const token = localStorage.getItem("token");
      const res = await axios.get(
        `${apiUrl}/api/savings/milestone/recommendation`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      setRecommendation(res.data.recommendation);
    };
    fetchRecommendation();
  }, []);

  if (!recommendation) return null;
  return (
    <div className="ui-alert ui-alert-ok" role="status">
      <Lightbulb size={18} aria-hidden="true" />
      <div style={{ flex: 1 }}>{recommendation}</div>
    </div>
  );
}

function MilestoneProgress({ currentSavings, target, label }) {
  const raw = Number(target) > 0 ? (Number(currentSavings) / Number(target)) * 100 : 0;
  const percentage = Math.max(0, Math.min(raw, 100));
  return (
    <div style={{ marginBottom: 12 }}>
      <div className="ui-row" style={{ justifyContent: "space-between", fontSize: "0.875rem", color: "var(--ink-2)", marginBottom: 6 }}>
        <span>Progress</span>
        <span style={{ fontWeight: 600, color: "var(--ink)" }}>{percentage.toFixed(1)}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percentage)}
        style={{ width: "100%", height: 10, background: "var(--panel-2)", border: "1px solid var(--line)", borderRadius: 999, overflow: "hidden" }}
      >
        <div style={{ width: "100%", height: "100%", background: "var(--brand)", transform: `scaleX(${Math.min(100, Math.max(0, percentage)) / 100})`, transformOrigin: "left", transition: "transform 0.3s ease-out" }} />
      </div>
    </div>
  );
}

function Milestones() {
  const [milestones, setMilestones] = useState([]);
  const [totalSavings, setTotalSavings] = useState(0);
  const [milestoneName, setMilestoneName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [editId, setEditId] = useState(null);
  const [editMilestoneName, setEditMilestoneName] = useState("");
  const [editTargetAmount, setEditTargetAmount] = useState("");
  const [editTargetDate, setEditTargetDate] = useState("");

  const fetchMilestones = async () => {
    try {
      const token = localStorage.getItem("token");
      const response = await axios.get(
        `${apiUrl}/api/savings/milestone`, 
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      setMilestones(response.data.milestones);
      setTotalSavings(response.data.total_savings);
    } catch (err) {
      setError("Could not load your goals. Refresh the page to try again.");
    }
  };

  useEffect(() => {
    fetchMilestones();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    // Validation
    if (Number(targetAmount) <= 0) {
      setError("Enter a target amount above zero.");
      return;
    }

    try {
      const token = localStorage.getItem("token");
      const response = await axios.post(
        `${apiUrl}/api/savings/milestone`,
        {
          milestone_name: milestoneName,
          target_amount: targetAmount,
          target_date: targetDate || null,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      setMessage(response.data.message);
      setMilestoneName("");
      setTargetAmount("");
      fetchMilestones();
    } catch (err) {
      setError(
        err.response?.data?.error || "Could not add the goal. Try again."
      );
    }
  };

  const handleEdit = (milestone) => {
    setEditId(milestone.id);
    setEditMilestoneName(milestone.milestone_name);
    setEditTargetAmount(milestone.target_amount);
    setMessage("");
    setError("");
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    const milestone = milestones.find(m => m.id === editId);
    if (milestone && Number(editTargetAmount) < Number(milestone.amount_saved)) {
      setError("The target cannot be less than what you have already saved.");
      return;
    }
    try {
      const token = localStorage.getItem("token");
      await axios.put(
        `${apiUrl}/api/auth/milestone/${editId}`,
        {
          milestone_name: editMilestoneName,
          target_amount: editTargetAmount,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      setMessage("Goal updated.");
      setEditId(null);
      setEditMilestoneName("");
      setEditTargetAmount("");
      fetchMilestones();
    } catch (err) {
      setError(
        err.response?.data?.error || "Could not update the goal. Try again."
      );
    }
  };

  const handleCancelEdit = () => {
    setEditId(null);
    setEditMilestoneName("");
    setEditTargetAmount("");
    setMessage("");
    setError("");
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this goal? This cannot be undone.")) return;
    setError("");
    setMessage("");
    try {
      const token = localStorage.getItem("token");
      await axios.delete(
        `${apiUrl}/api/savings/milestone/${id}`, 
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMessage("Goal deleted.");
      fetchMilestones();
    } catch (err) {
      setError(err.response?.data?.error || "Could not delete the goal. Try again.");
    }
  };

  return (
    <section aria-labelledby="goals-heading" style={{ marginTop: 24 }}>
      <h2 id="goals-heading" style={{ fontSize: "1.25rem", fontWeight: 700, margin: "0 0 4px" }}>My savings goals</h2>
      <p style={{ margin: "0 0 14px", color: "var(--ink-2)" }}>Set a target and see how close your savings are to it.</p>
      <Recommendation />
      <Alert tone="ok">{message}</Alert>
      <Alert tone="danger">{error}</Alert>

      <Card title="Add a goal">
        <form onSubmit={handleSubmit}>
          <Field label="Goal name" htmlFor="ms-name">
            <input
              id="ms-name"
              className="ui-input"
              type="text"
              placeholder="For example: school fees"
              value={milestoneName}
              onChange={(e) => setMilestoneName(e.target.value)}
              required
            />
          </Field>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "0 12px" }}>
            <Field label="Target amount (KSh)" htmlFor="ms-amount">
              <input
                id="ms-amount"
                className="ui-input"
                type="number"
                inputMode="decimal"
                placeholder="50000"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                required
              />
            </Field>
            <Field label="Target date (optional)" htmlFor="ms-date">
              <input
                id="ms-date"
                className="ui-input"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </Field>
          </div>
          <Button type="submit" icon={Plus}>Add goal</Button>
        </form>
      </Card>

      <Card title="Your goals" intro={`Total savings: ${money(totalSavings)}`}>
        {milestones.length === 0 && <Empty title="No goals yet">Add one above to start tracking it.</Empty>}
        <ul style={{ padding: 0, margin: 0, listStyle: "none", display: "grid", gap: 16 }}>
          {milestones.map((m) =>
            editId === m.id ? (
              <li key={m.id} style={{ padding: 16, border: "1px solid var(--line)", borderRadius: "var(--radius-sm)" }}>
                <form onSubmit={handleUpdate}>
                  <Field label="Goal name" htmlFor={`ms-edit-name-${m.id}`}>
                    <input
                      id={`ms-edit-name-${m.id}`}
                      className="ui-input"
                      type="text"
                      value={editMilestoneName}
                      onChange={(e) => setEditMilestoneName(e.target.value)}
                      required
                    />
                  </Field>
                  <Field label="Target amount (KSh)" htmlFor={`ms-edit-amount-${m.id}`}>
                    <input
                      id={`ms-edit-amount-${m.id}`}
                      className="ui-input"
                      type="number"
                      inputMode="decimal"
                      value={editTargetAmount}
                      onChange={(e) => setEditTargetAmount(e.target.value)}
                      required
                    />
                  </Field>
                  <div className="ui-row">
                    <Button type="submit">Save changes</Button>
                    <Button variant="secondary" onClick={handleCancelEdit}>Cancel</Button>
                  </div>
                </form>
              </li>
            ) : (
              <li key={m.id} style={{ padding: 16, border: "1px solid var(--line)", borderRadius: "var(--radius-sm)" }}>
                <div className="ui-row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
                  <h3 style={{ fontSize: "1.05rem", fontWeight: 700, margin: 0 }}>{m.milestone_name}</h3>
                  {m.amount_remaining > 0
                    ? <span className="ui-badge ui-badge-neutral">{money(m.amount_remaining)} to go</span>
                    : <span className="ui-badge ui-badge-ok">Goal reached</span>}
                </div>
                <dl className="ui-stat-row" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 120px), 1fr))", marginBottom: 12 }}>
                  <div className="ui-stat"><dt>Target</dt><dd style={{ fontSize: "1.1rem" }}>{money(m.target_amount)}</dd></div>
                  <div className="ui-stat"><dt>Saved</dt><dd style={{ fontSize: "1.1rem" }}>{money(m.amount_saved)}</dd></div>
                  <div className="ui-stat"><dt>Remaining</dt><dd style={{ fontSize: "1.1rem" }}>{money(m.amount_remaining)}</dd></div>
                </dl>
                <MilestoneProgress currentSavings={m.amount_saved} target={m.target_amount} label={`Progress towards ${m.milestone_name}`} />
                <div className="ui-row">
                  <Button variant="secondary" size="sm" icon={Pencil} onClick={() => handleEdit(m)}>
                    Edit
                  </Button>
                  <Button variant="danger" size="sm" icon={Trash2} onClick={() => handleDelete(m.id)}>
                    Delete
                  </Button>
                </div>
              </li>
            )
          )}
        </ul>
      </Card>
    </section>
  );
}

export default Milestones;
