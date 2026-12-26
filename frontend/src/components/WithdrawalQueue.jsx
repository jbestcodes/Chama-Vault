import React, { useEffect, useState } from "react";
import axios from "axios";

const apiUrl = import.meta.env.VITE_API_URL;
const ksh = (n) => `KSh ${Number(n || 0).toLocaleString()}`;

// Admin list of withdrawal requests waiting for a decision
export default function WithdrawalQueue() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("token");
      const res = await axios.get(`${apiUrl}/api/withdrawals/admin/all?status=pending`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setRequests(res.data.requests || []);
    } catch {
      setMessage("Could not load withdrawal requests.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const decide = async (id, status) => {
    const notes = status === "rejected" ? window.prompt("Reason for rejecting (optional):") || "" : "";
    setBusy(id);
    setMessage("");
    try {
      const token = localStorage.getItem("token");
      const res = await axios.put(
        `${apiUrl}/api/withdrawals/admin/process/${id}`,
        { status, admin_notes: notes },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMessage(res.data.message || "Done.");
      load();
    } catch (err) {
      setMessage(err.response?.data?.message || "Could not process this request.");
    } finally {
      setBusy(null);
    }
  };

  const typeLabel = { emergency: "Emergency", loan_payment: "Pay loan from savings", quit_group: "Leaving the group" };

  return (
    <div style={{ marginBottom: 32, background: "#fff", border: "1px solid #D4ECE2", padding: 16, borderRadius: 8 }}>
      <h3>Withdrawal requests</h3>
      {message && <p style={{ color: "#0B5A42" }}>{message}</p>}
      {loading ? (
        <p>Loading…</p>
      ) : requests.length === 0 ? (
        <p style={{ color: "#4A5A53" }}>No withdrawal requests are waiting.</p>
      ) : (
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr>
              {["Member", "Amount", "Saved", "Type", "Reason", ""].map((h) => (
                <th key={h} style={{ border: "1px solid #ccc", padding: 8, textAlign: "left" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {requests.map((r) => (
              <tr key={r.id}>
                <td style={{ border: "1px solid #ccc", padding: 8 }}>{r.member_name}</td>
                <td style={{ border: "1px solid #ccc", padding: 8 }}>{ksh(r.amount)}</td>
                <td style={{ border: "1px solid #ccc", padding: 8 }}>{ksh(r.member_total_savings)}</td>
                <td style={{ border: "1px solid #ccc", padding: 8 }}>{typeLabel[r.request_type] || r.request_type}</td>
                <td style={{ border: "1px solid #ccc", padding: 8 }}>{r.reason}</td>
                <td style={{ border: "1px solid #ccc", padding: 8, whiteSpace: "nowrap" }}>
                  <button
                    disabled={busy === r.id}
                    onClick={() => decide(r.id, "approved")}
                    style={{ background: "#0F6B4F", color: "#fff", border: "none", borderRadius: 4, padding: "4px 10px", marginRight: 6 }}
                  >
                    Approve
                  </button>
                  <button
                    disabled={busy === r.id}
                    onClick={() => decide(r.id, "rejected")}
                    style={{ background: "#fff", color: "#C0392B", border: "1px solid #C0392B", borderRadius: 4, padding: "4px 10px" }}
                  >
                    Reject
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
