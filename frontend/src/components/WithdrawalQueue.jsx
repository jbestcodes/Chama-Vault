import React, { useEffect, useState } from "react";
import axios from "axios";
import { Check, X } from "lucide-react";
import { Card, Button, Alert, Empty, Loading } from "./ui";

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
      setMessage("Could not load withdrawal requests. Refresh the page to try again.");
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
    <Card title="Withdrawal requests" intro="Requests from members waiting for your decision." style={{ marginBottom: 32 }}>
      {message && (
        <div className="ui-alert ui-alert-ok" role="status">
          <div style={{ flex: 1 }}>{message}</div>
        </div>
      )}
      {loading ? (
        <Loading label="Loading withdrawal requests" />
      ) : requests.length === 0 ? (
        <Empty title="Nothing waiting">No withdrawal requests are waiting.</Empty>
      ) : (
        <div className="ui-table-wrap">
          <table className="ui-table">
            <thead>
              <tr>
                <th>Member</th>
                <th className="num">Amount</th>
                <th className="num">Saved</th>
                <th>Type</th>
                <th>Reason</th>
                <th><span className="visually-hidden">Decision</span></th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>{r.member_name}</td>
                  <td className="num">{ksh(r.amount)}</td>
                  <td className="num">{ksh(r.member_total_savings)}</td>
                  <td>{typeLabel[r.request_type] || r.request_type}</td>
                  <td>{r.reason}</td>
                  <td>
                    <div className="ui-row" style={{ flexWrap: "nowrap" }}>
                      <Button size="sm" icon={Check} disabled={busy === r.id} onClick={() => decide(r.id, "approved")}>
                        Approve
                      </Button>
                      <Button size="sm" variant="danger" icon={X} disabled={busy === r.id} onClick={() => decide(r.id, "rejected")}>
                        Reject
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
