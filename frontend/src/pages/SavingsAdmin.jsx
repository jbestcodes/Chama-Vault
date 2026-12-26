import React, { useEffect, useState } from "react";
import axios from "axios";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from "recharts";
import { Link } from "react-router-dom";
import { HandCoins, Check, Trash2, Plus, Pencil, Send, ShieldCheck, Link2, Copy, MessageCircle } from "lucide-react";
import { Page, PageHeader, Card, Badge, Alert, Empty, shortDate } from "../components/ui";
import GroupSettings from '../components/GroupSettings';
import WithdrawalQueue from '../components/WithdrawalQueue';

const apiUrl = import.meta.env.VITE_API_URL;

function SavingsAdmin() {
  const [members, setMembers] = useState([]);
  const [weeks, setWeeks] = useState([]);
  const [savingsMatrix, setSavingsMatrix] = useState({});
  const [groupTotal, setGroupTotal] = useState(0);
  const [amount, setAmount] = useState("");
  const [weekNumber, setWeekNumber] = useState("");
  const [memberId, setMemberId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [inviteMessage, setInviteMessage] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [inviteResult, setInviteResult] = useState(null); // { link, name, groupName }
  const [adminMsg, setAdminMsg] = useState("");
  const [invites, setInvites] = useState([]);
  const myId = localStorage.getItem("memberId");

  const fetchInvites = async () => {
    try {
      const token = localStorage.getItem("token");
      const res = await axios.get(`${apiUrl}/api/invites/group`, { headers: { Authorization: `Bearer ${token}` } });
      setInvites(res.data.invites || []);
    } catch {
      setInvites([]);
    }
  };

  // Invite someone whose savings were recorded before they joined; their savings move to them on sign-up
  const inviteUnregistered = async (m) => {
    setInviteError("");
    setInviteMessage("");
    try {
      const token = localStorage.getItem("token");
      const name = m.name || m.full_name.replace(/ \(not on app yet\)$/, "");
      const res = await axios.post(`${apiUrl}/api/invites/send-invite`, { recipientName: name, nonMemberId: m.id }, { headers: { Authorization: `Bearer ${token}` } });
      setInviteMessage(res.data.message || "Invite link ready.");
      setInviteResult({ link: res.data.inviteLink, name, groupName: res.data.groupName || "our chama" });
      fetchInvites();
      document.getElementById("invite-box")?.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (err) {
      setAdminMsg(err.response?.data?.error || "Could not create the invite.");
    }
  };

  const cancelInvite = async (inv) => {
    if (!window.confirm(`Cancel the invite for ${inv.name}? The link will stop working.`)) return;
    try {
      const token = localStorage.getItem("token");
      await axios.delete(`${apiUrl}/api/invites/cancel-invite/${inv.id}`, { headers: { Authorization: `Bearer ${token}` } });
      fetchInvites();
    } catch (err) {
      setAdminMsg(err.response?.data?.error || "Could not cancel the invite.");
    }
  };

  const copyText = async (text) => {
    try { await navigator.clipboard.writeText(text); } catch { window.prompt("Copy this link:", text); }
  };

  // Make a member a co-admin (then each admin's own loans and withdrawals are approved by the other)
  const handleMakeAdmin = async (member) => {
    if (!window.confirm(`Make ${member.full_name} a co-admin? They will be able to approve members, savings, loans and withdrawals.`)) return;
    setAdminMsg("");
    try {
      const token = localStorage.getItem("token");
      const res = await axios.post(`${apiUrl}/api/groups/make-admin/${member.id}`, {}, { headers: { Authorization: `Bearer ${token}` } });
      setAdminMsg(res.data.message);
    } catch (err) {
      setAdminMsg(err.response?.data?.error || "Could not make this member a co-admin.");
    }
  };
  const [copied, setCopied] = useState(false);

  const inviteText = (r) =>
    `Hi ${r.name}, you're invited to join ${r.groupName} on Jaza Nyumba. Sign up here: ${r.link}`;

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteResult.link);
    } catch {
      window.prompt("Copy this link:", inviteResult.link);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const [pendingMembers, setPendingMembers] = useState([]);
  const [approvalMsg, setApprovalMsg] = useState("");
  const [isNonMember, setIsNonMember] = useState(false);
  const [nonMemberName, setNonMemberName] = useState("");
  const [nonMemberPhone, setNonMemberPhone] = useState("");
  const [editing, setEditing] = useState({});
  const [editValue, setEditValue] = useState("");
  const [matching, setMatching] = useState("");
  const [matchMsg, setMatchMsg] = useState("");
  const [nonMembers, setNonMembers] = useState([]);


  // Fetch only the group-specific matrix (members, weeks, matrix, groupTotal)
  const fetchMatrix = async () => {
    const token = localStorage.getItem("token");
    try {
      const res = await axios.get(`${apiUrl}/api/savings/matrix`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      // Fix: normalize member IDs
      setMembers(res.data.members.map(m => ({ ...m, id: m.id || m._id })));
      setWeeks(res.data.weeks);
      setSavingsMatrix(res.data.matrix);
      setGroupTotal(res.data.groupTotal);
    } catch (err) {
      setError("We could not load your group's savings. Refresh the page to try again.");
    }
  };

  const fetchPendingMembers = async () => {
    const token = localStorage.getItem("token");
    try {
      const res = await axios.get(`${apiUrl}/api/groups/members`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      // Filter for pending status
      setPendingMembers(res.data.members.filter(m => m.status === "pending"));
    } catch {
      setPendingMembers([]);
    }
  };
const fetchNonMember = async () => {
   const token = localStorage.getItem("token");
   try {
    const res = await axios.get(`${apiUrl}/api/savings/non-members`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    setNonMembers(Array.isArray(res.data) ? res.data : (res.data?.non_members || []));
   } catch (err) {
    console.error("Error fetching non-members:", err);
    setNonMembers([]);
   }
};
  useEffect(() => {
    fetchMatrix();
    fetchPendingMembers();
    fetchNonMember();
    fetchInvites();
    // eslint-disable-next-line
  }, []);
  // Match non-member to registered member
  const handleMatch = async (nonMemberId, registeredMemberId) => {
    setMatching({ ...matching, [nonMemberId]: true });
    setMatchMsg("");
    const token = localStorage.getItem("token");
    try {
      const res = await axios.post(`${apiUrl}/api/savings/non-members/match`, {
        non_member_id: nonMemberId,
        registered_member_id: registeredMemberId
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setMatchMsg(res.data.message || "Matched successfully");
      fetchMatrix();
      fetchNonMember();
    } catch (err) {
      setMatchMsg(err.response?.data?.error || "Error matching non-member");
    } finally {
      setMatching({ ...matching, [nonMemberId]: false });
    }
  };
  // Correct way to sum member totals
  const getMemberTotal = (memberId) => {
    return weeks.reduce((sum, week) => {
      return sum + Number(savingsMatrix[week]?.[memberId] || 0);
    }, 0);
  };

  // Helper to get week total
  const getWeekTotal = (week) => {
    return members.reduce((sum, member) => {
      return sum + Number(savingsMatrix[week]?.[member._id || member.id] || 0);
    }, 0);
  };

  // Add savings handler
  const handleAdd = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    // Validation
    if (isNonMember && !nonMemberName.trim()) {
      setError("Enter the person's full name.");
      return;
    }
    if (!isNonMember && !memberId) {
      setError("Choose a member.");
      return;
    }
    if (!amount || !weekNumber) {
      setError("Enter both the amount and the week number.");
      return;
    }

    try {
      const token = localStorage.getItem("token");

      if (isNonMember) {
        // Add savings for non-registered member
        await axios.post(
          `${apiUrl}/api/savings/non-members/add`,
          {
            full_name: nonMemberName.trim(),
            phone: nonMemberPhone.trim() || null,
            week_number: weekNumber,
            amount
          },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        setMessage(`Savings recorded for ${nonMemberName}.`);
      } else {
        // Add savings for registered member
        await axios.post(
          `${apiUrl}/api/savings/admin/add`,
          { member_id: memberId, week_number: weekNumber, amount },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        setMessage("Savings recorded.");
      }

      // Reset form
      setAmount("");
      setWeekNumber("");
      setMemberId("");
      setNonMemberName("");
      setNonMemberPhone("");
      setIsNonMember(false);
      await fetchMatrix();
    } catch (err) {
      setError(err.response?.data?.error || "We could not record the savings. Check the amount and week, then try again.");
    }
  };

  // Edit handler
  const handleEdit = (week, memberId, currentValue) => {
    const cellKey = `${week}_${memberId}`;
    setEditing({...editing, [cellKey]: true });
    setEditValue(currentValue);
  };

  const handleEditSave = async (week, memberId) => {
    setError("");
    setMessage("");
    try {
      const token = localStorage.getItem("token");
      await axios.post(
        `${apiUrl}/api/savings/admin/update`, // <-- Use backticks and apiUrl
        { member_id: memberId, week_number: week, amount: editValue },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMessage("Savings updated.");
      setEditing({});
      setEditValue("");
      await fetchMatrix();
    } catch (err) {
      setError(err.response?.data?.error || "We could not update that amount. Try again.");
    }
  };

  const handleApprove = async (member_id) => {
    setApprovalMsg("");
    const token = localStorage.getItem("token");
    try {
      await axios.post(
        `${apiUrl}/api/auth/approve-member`,
        { member_id },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setApprovalMsg("Member approved.");
      fetchPendingMembers();
      fetchMatrix();
    } catch {
      setApprovalMsg("Could not approve this member. Try again.");
    }
  };

  const handleDeny = async (member_id) => {
    setApprovalMsg("");
    const token = localStorage.getItem("token");
    try {
      await axios.post(
        `${apiUrl}/api/auth/deny-member`,
        { member_id },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setApprovalMsg("Member denied.");
      fetchPendingMembers();
      fetchMatrix();
    } catch {
      setApprovalMsg("Could not deny this member. Try again.");
    }
  };

  const handleDelete = async (member) => {
    const idToDelete = member.id || member._id;
    if (!idToDelete) {
      alert("Could not delete this member because their record is incomplete. Refresh the page and try again.");
      return;
    }
    if (!window.confirm(member.is_non_member
      ? `Remove ${member.name || member.full_name} and all the savings recorded for them?`
      : `Delete ${member.full_name} from the group?`)) {
      return;
    }
    setApprovalMsg("");
    const token = localStorage.getItem("token");
    try {
      if (member.is_non_member) {
        await axios.post(`${apiUrl}/api/savings/non-members/remove`, { member_id: idToDelete }, {
          headers: { Authorization: `Bearer ${token}` }
        });
        fetchNonMember();
      } else {
        await axios.delete(`${apiUrl}/api/groups/member/${idToDelete}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
      }
      setApprovalMsg("Member removed.");
      fetchPendingMembers();
      fetchMatrix();
    } catch {
      setApprovalMsg("Could not delete this member. Try again.");
    }
  };

  const listedMembers = members.filter(m => m.id != null);
  const num = (v) => Number(v || 0).toLocaleString('en-KE', { maximumFractionDigits: 2 });
  const isFailure = (msg) => /error|could not|failed|cannot/i.test(msg || "");
  const smallNote = { fontSize: "0.8rem", color: "var(--ink-2)", marginTop: 2 };

  return (
    <Page>
      <PageHeader
        title="Admin panel"
        intro="Record savings, invite and manage members, and keep your group's settings up to date."
        actions={
          <Link to="/loans" className="ui-btn ui-btn-secondary">
            <HandCoins size={17} aria-hidden="true" />
            Loans and repayments
          </Link>
        }
      />

      {/* Result of approve / deny / delete, shown wherever the action was taken */}
      <Alert tone={isFailure(approvalMsg) ? "danger" : "ok"} onClose={approvalMsg ? () => setApprovalMsg("") : undefined}>{approvalMsg}</Alert>

      {/* Pending Member Approvals */}
      {pendingMembers.length > 0 && (
        <Card title="Waiting for your approval" intro="These people signed up to your group without an invite link.">
          <div className="ui-table-wrap">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th><span className="visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {pendingMembers.map((member) => (
                  <tr key={member.id}>
                    <td>{member.full_name}</td>
                    <td>{member.phone}</td>
                    <td>
                      <div className="ui-row" style={{ flexWrap: "nowrap" }}>
                        <button type="button" className="ui-btn ui-btn-primary ui-btn-sm" onClick={() => handleApprove(member.id)}>
                          <Check size={15} aria-hidden="true" /> Approve
                        </button>
                        <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => handleDeny(member.id)}>
                          Deny
                        </button>
                        <button type="button" className="ui-btn ui-btn-danger ui-btn-sm" onClick={() => handleDelete(member)}>
                          <Trash2 size={15} aria-hidden="true" /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Record savings + savings matrix */}
      <Card
        title="Record savings"
        intro="Pick a member, or record for someone who is not on the app yet."
        style={pendingMembers.length > 0 ? undefined : { marginTop: 0 }}
      >
        <form onSubmit={handleAdd}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14, fontSize: "0.95rem", cursor: "pointer" }}>
            <input
              type="checkbox"
              id="isNonMember"
              checked={isNonMember}
              onChange={(e) => {
                setIsNonMember(e.target.checked);
                if (!e.target.checked) {
                  setNonMemberName("");
                  setNonMemberPhone("");
                  setMemberId("");
                }
              }}
              style={{ width: 16, height: 16 }}
            />
            Record for someone who is not on the app yet
          </label>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: "0 12px", alignItems: "end" }}>
            {isNonMember ? (
              <>
                <div className="ui-field">
                  <label htmlFor="nonMemberName">Their full name</label>
                  <input
                    id="nonMemberName"
                    type="text"
                    className="ui-input"
                    value={nonMemberName}
                    onChange={(e) => setNonMemberName(e.target.value)}
                    required={isNonMember}
                  />
                </div>
                <div className="ui-field">
                  <label htmlFor="nonMemberPhone">Phone (optional)</label>
                  <input
                    id="nonMemberPhone"
                    type="tel"
                    className="ui-input"
                    placeholder="e.g. 0712345678"
                    value={nonMemberPhone}
                    onChange={(e) => setNonMemberPhone(e.target.value)}
                  />
                </div>
              </>
            ) : (
              <div className="ui-field">
                <label htmlFor="memberId">Member</label>
                <select
                  id="memberId"
                  name="memberId"
                  className="ui-input"
                  value={memberId}
                  onChange={(e) => setMemberId(e.target.value)}
                  required={!isNonMember}
                >
                  <option value="">Choose a member</option>
                  {listedMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="ui-field">
              <label htmlFor="amount">Amount (KSh)</label>
              <input
                id="amount"
                name="amount"
                type="number"
                inputMode="decimal"
                className="ui-input"
                placeholder="e.g. 500"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>
            <div className="ui-field">
              <label htmlFor="weekNumber">Week number</label>
              <input
                id="weekNumber"
                name="weekNumber"
                type="number"
                inputMode="numeric"
                className="ui-input"
                placeholder="e.g. 12"
                value={weekNumber}
                onChange={(e) => setWeekNumber(e.target.value)}
                required
              />
            </div>
            <div className="ui-field">
              <button type="submit" className="ui-btn ui-btn-primary">
                <Plus size={17} aria-hidden="true" /> Record savings
              </button>
            </div>
          </div>

          <Alert tone="ok">{message}</Alert>
          <Alert tone="danger">{error}</Alert>
        </form>

        <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "20px 0 4px" }}>Savings by week</h3>
        <p style={{ margin: "0 0 10px", color: "var(--ink-2)", fontSize: "0.9rem" }}>
          Amounts in KSh. Use Edit on any cell to correct it.
        </p>
        {weeks.length === 0 ? (
          <Empty title="No savings recorded yet">Record the first week above and it will show here.</Empty>
        ) : (
          <div className="ui-table-wrap">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>Week</th>
                  {listedMembers.map((member) => (
                    <th key={member.id} className="num">
                      {member.full_name}
                    </th>
                  ))}
                  <th className="num">Week total</th>
                </tr>
              </thead>
              <tbody>
                {weeks.map((week) => (
                  <tr key={week}>
                    <td>{week}</td>
                    {listedMembers.map((member) => {
                      const cellKey = `${week}_${member.id}`;
                      const value = savingsMatrix[week]?.[member.id] || 0;
                      return (
                        <td key={member.id} className="num">
                          {editing[cellKey] ? (
                            <div className="ui-row" style={{ flexWrap: "nowrap", justifyContent: "flex-end", gap: 4 }}>
                              <input
                                type="number"
                                className="ui-input"
                                aria-label={`Week ${week} amount for ${member.full_name}`}
                                value={editValue}
                                onChange={e => setEditValue(e.target.value)}
                                style={{ width: 90, minHeight: 32, padding: "4px 8px", textAlign: "right" }}
                              />
                              <button type="button" className="ui-btn ui-btn-primary ui-btn-sm" onClick={() => handleEditSave(week, member.id)}>Save</button>
                              <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm" onClick={() => setEditing({})}>Cancel</button>
                            </div>
                          ) : (
                            <span className="ui-row" style={{ flexWrap: "nowrap", justifyContent: "flex-end", gap: 2 }}>
                              {num(value)}
                              <button
                                type="button"
                                className="ui-btn ui-btn-ghost ui-btn-sm"
                                style={{ padding: "0 6px", minHeight: 28 }}
                                onClick={() => handleEdit(week, member.id, value)}
                                aria-label={`Edit week ${week} for ${member.full_name}`}
                              >
                                <Pencil size={14} aria-hidden="true" />
                              </button>
                            </span>
                          )}
                        </td>
                      );
                    })}
                    <td className="num" style={{ fontWeight: 600 }}>
                      {num(getWeekTotal(week))}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td style={{ fontWeight: 700, background: "var(--panel-2)" }}>Member total</td>
                  {listedMembers.map((member) => (
                    <td key={member.id} className="num" style={{ fontWeight: 700, background: "var(--panel-2)" }}>{num(getMemberTotal(member.id))}</td>
                  ))}
                  <td className="num" style={{ fontWeight: 700, background: "var(--panel-2)" }}>{num(groupTotal)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

      {/* Group savings per week: one series, so one colour */}
      <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "24px 0 10px" }}>Group savings per week</h3>
      {weeks.length === 0 ? (
        <p style={{ color: "var(--ink-3)" }}>The chart appears once you record the first week of savings.</p>
      ) : (
        <div style={{ width: "100%", height: 300 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={weeks.map(week => ({ week: `Wk ${week}`, total: Number(getWeekTotal(week) || 0) }))}
              margin={{ top: 8, right: 8, left: 8, bottom: 0 }}
            >
              <CartesianGrid vertical={false} stroke="#E4E9E6" />
              <XAxis dataKey="week" tickLine={false} axisLine={{ stroke: "#C4CEC8" }} tick={{ fill: "#5B6B64", fontSize: 12 }} />
              <YAxis tickLine={false} axisLine={false} tick={{ fill: "#5B6B64", fontSize: 12 }} tickFormatter={v => Number(v).toLocaleString()} width={64} />
              <Tooltip cursor={{ fill: "rgba(15,107,79,0.06)" }} formatter={v => [`KSh ${Number(v).toLocaleString()}`, "Saved"]} />
              <Bar dataKey="total" fill="#0F6B4F" radius={[4, 4, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      </Card>

      {/* Members and invites */}
      <Card title="Members" intro="Everyone in your group, including people whose savings you record for them.">
        <Alert tone={isFailure(adminMsg) ? "danger" : "ok"} onClose={adminMsg ? () => setAdminMsg("") : undefined}>{adminMsg}</Alert>
        <div className="ui-table-wrap">
          <table className="ui-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>Status</th>
                <th><span className="visually-hidden">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {listedMembers.map((member) => (
                <tr key={member.id}>
                  <td>{member.is_non_member ? (member.name || member.full_name) : member.full_name}</td>
                  <td>{member.phone}</td>
                  <td>
                    <StatusBadge state={member.is_non_member ? "offline" : member.is_admin ? "admin" : "joined"} />
                  </td>
                  <td>
                    <div className="ui-row" style={{ flexWrap: "nowrap" }}>
                      {member.is_non_member && (
                        <button type="button" className="ui-btn ui-btn-primary ui-btn-sm" onClick={() => inviteUnregistered(member)}>
                          <Send size={15} aria-hidden="true" /> Invite to app
                        </button>
                      )}
                      {!member.is_non_member && !member.is_admin && String(member.id) !== myId && (
                        <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => handleMakeAdmin(member)}>
                          <ShieldCheck size={15} aria-hidden="true" /> Make co-admin
                        </button>
                      )}
                      {String(member.id) !== myId && (
                        <button type="button" className="ui-btn ui-btn-danger ui-btn-sm" onClick={() => handleDelete(member)}>
                          <Trash2 size={15} aria-hidden="true" /> {member.is_non_member ? "Remove" : "Delete"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="ui-hint" style={{ fontSize: "0.85rem", color: "var(--ink-2)", margin: "10px 0 0" }}>
          "Not on the app yet" means you record their savings for them. Invite them and, when they sign up with that link, the savings you recorded move to their account.
        </p>
      </Card>

      {/* Invite form */}
      <Card title="Invite a member" intro="Create a sign-up link, then copy it or share it on WhatsApp. People you invite are approved automatically when they sign up.">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setInviteError("");
            setInviteMessage("");
            setInviteResult(null);
            const token = localStorage.getItem("token");
            const recipientName = e.target.full_name.value;
            try {
              const response = await axios.post(
                `${apiUrl}/api/invites/send-invite`,
                {
                  recipientName,
                  email: e.target.email.value
                },
                { headers: { Authorization: `Bearer ${token}` } }
              );
              setInviteMessage(response.data.message || "Invite link ready.");
              setInviteResult({ link: response.data.inviteLink, name: recipientName, groupName: response.data.groupName || "our chama" });
              e.target.reset();
              fetchInvites();
            } catch (err) {
              setInviteError(err.response?.data?.error || "We could not create the invite. Check the details and try again.");
            }
          }}
        >
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: "0 12px", alignItems: "end" }}>
            <div className="ui-field">
              <label htmlFor="invite-name">Their full name</label>
              <input id="invite-name" name="full_name" className="ui-input" required />
            </div>
            <div className="ui-field">
              <label htmlFor="invite-email">Email (optional)</label>
              <input id="invite-email" name="email" type="email" className="ui-input" placeholder="name@example.com" />
            </div>
            <div className="ui-field">
              <button type="submit" className="ui-btn ui-btn-primary">
                <Link2 size={17} aria-hidden="true" /> Create invite link
              </button>
            </div>
          </div>
          <p className="ui-hint" style={{ fontSize: "0.85rem", color: "var(--ink-2)", margin: "0 0 12px" }}>
            Add an email to also send the link by email.
          </p>
          <Alert tone="ok">{inviteMessage}</Alert>
          <Alert tone="danger">{inviteError}</Alert>
        </form>
        {inviteResult && (
          <div id="invite-box" style={{ padding: 14, background: "var(--brand-tint)", border: "1px solid var(--brand-tint-2)", borderRadius: "var(--radius-sm)" }}>
            <div style={{ fontSize: "0.875rem", color: "var(--ink-2)", marginBottom: 8 }}>
              Invite link for <strong style={{ color: "var(--ink)" }}>{inviteResult.name}</strong>. It works once and expires in 7 days.
            </div>
            <code style={{ display: "block", background: "var(--panel)", border: "1px solid var(--line)", padding: "8px 10px", borderRadius: "var(--radius-sm)", wordBreak: "break-all", color: "var(--ink)", marginBottom: 10 }}>
              {inviteResult.link}
            </code>
            <div className="ui-row">
              <button type="button" className="ui-btn ui-btn-primary ui-btn-sm" onClick={copyInvite}>
                {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                {copied ? "Copied" : "Copy link"}
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(inviteText(inviteResult))}`}
                target="_blank"
                rel="noopener noreferrer"
                className="ui-btn ui-btn-secondary ui-btn-sm"
              >
                <MessageCircle size={15} aria-hidden="true" /> Share on WhatsApp
              </a>
            </div>
          </div>
        )}

        <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "20px 0 10px" }}>Invites sent</h3>
        {invites.length === 0 ? (
          <p style={{ margin: 0, color: "var(--ink-2)" }}>No invites sent yet.</p>
        ) : (
          <div className="ui-table-wrap">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Sent</th>
                  <th>Status</th>
                  <th><span className="visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {invites.map((inv) => (
                  <tr key={inv.id}>
                    <td>
                      {inv.name}
                      {inv.email && <div style={smallNote}>{inv.email}</div>}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>{shortDate(inv.sent_at)}</td>
                    <td>
                      <StatusBadge state={inv.state} />
                      {inv.state === "joined" && inv.joined_as && inv.joined_as !== inv.name && (
                        <div style={smallNote}>Signed up as {inv.joined_as}</div>
                      )}
                      {inv.state === "waiting" && (
                        <div style={smallNote}>Link works until {shortDate(inv.expires_at)}</div>
                      )}
                    </td>
                    <td>
                      {inv.state === "waiting" && (
                        <div className="ui-row" style={{ flexWrap: "nowrap" }}>
                          <button type="button" className="ui-btn ui-btn-secondary ui-btn-sm" onClick={() => copyText(inv.invite_link)}>
                            <Copy size={15} aria-hidden="true" /> Copy link
                          </button>
                          <button type="button" className="ui-btn ui-btn-danger ui-btn-sm" onClick={() => cancelInvite(inv)}>
                            Cancel invite
                          </button>
                        </div>
                      )}
                      {inv.state === "expired" && <span style={smallNote}>Create a new invite above</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div style={{ marginTop: 16 }}>
        <WithdrawalQueue />
      </div>

      <div style={{ marginTop: 16 }}>
        <GroupSettings />
      </div>
    </Page>
  );
}


export default SavingsAdmin;

// Member and invite status. The text is always shown, so colour is never the only signal.
const STATUS = {
  admin: { tone: "ok", text: "Admin" },
  joined: { tone: "ok", text: "Joined" },
  offline: { tone: "warn", text: "Not on the app yet" },
  waiting: { tone: "info", text: "Invited, not joined yet" },
  expired: { tone: "neutral", text: "Invite expired" },
  cancelled: { tone: "neutral", text: "Invite cancelled" },
};

function StatusBadge({ state }) {
  const st = STATUS[state] || STATUS.joined;
  return <Badge tone={st.tone}>{st.text}</Badge>;
}
