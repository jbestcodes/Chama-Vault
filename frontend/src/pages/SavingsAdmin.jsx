import React, { useEffect, useState } from "react";
import axios from "axios";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from "recharts";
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
      setError("Failed to load group savings data.");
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
      {/* Non-member Matching Section */}
      {nonMembers.length > 0 && (
        <div style={{ marginBottom: 32, background: "#fffbe6", padding: 16, borderRadius: 8 }}>
          <h3>Unmatched Non-Member Savings</h3>
          <table style={{ borderCollapse: "collapse", minWidth: 400 }}>
            <thead>
              <tr>
                <th style={{ border: "1px solid #ccc", padding: 8 }}>Name</th>
                <th style={{ border: "1px solid #ccc", padding: 8 }}>Phone</th>
                <th style={{ border: "1px solid #ccc", padding: 8 }}>Total Savings</th>
                <th style={{ border: "1px solid #ccc", padding: 8 }}>Match to Registered</th>
              </tr>
            </thead>
            <tbody>
              {nonMembers.map((nm) => (
                <tr key={nm.id}>
                  <td style={{ border: "1px solid #ccc", padding: 8 }}>{nm.full_name}</td>
                  <td style={{ border: "1px solid #ccc", padding: 8 }}>{nm.phone}</td>
                  <td style={{ border: "1px solid #ccc", padding: 8 }}>{nm.total_savings}</td>
                  <td style={{ border: "1px solid #ccc", padding: 8 }}>
                    <select
                      onChange={e => handleMatch(nm.id, e.target.value)}
                      defaultValue=""
                      disabled={matching[nm.id]}
                    >
                      <option value="">Select Registered Member</option>
                      {members.map(m => (
                        <option key={m.id} value={m.id}>{m.full_name}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {matchMsg && <div style={{ color: matchMsg.includes('success') ? 'green' : 'red', marginTop: 8 }}>{matchMsg}</div>}
        </div>
      )}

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
      setError("Please enter the member's full name");
      return;
    }
    if (!isNonMember && !memberId) {
      setError("Please select a member");
      return;
    }
    if (!amount || !weekNumber) {
      setError("Please enter amount and week number");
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
        setMessage(`Savings added successfully for ${nonMemberName}`);
      } else {
        // Add savings for registered member
        await axios.post(
          `${apiUrl}/api/savings/admin/add`,
          { member_id: memberId, week_number: weekNumber, amount },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        setMessage("Savings added successfully.");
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
      setError(err.response?.data?.error || "Error adding savings");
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
      setMessage("Savings updated successfully.");
      setEditing({});
      setEditValue("");
      await fetchMatrix();
    } catch (err) {
      setError(err.response?.data?.error || "Error updating savings");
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
      setApprovalMsg("Error approving member.");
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
      setApprovalMsg("Error denying member.");
    }
  };

  const handleDelete = async (member) => {
    const idToDelete = member.id || member._id;
    if (!idToDelete) {
      alert ("Cannot delete member: missing ID.");
      return;
    }
    if (!window.confirm(member.is_non_member
      ? `Remove ${member.name || member.full_name} and all the savings recorded for them?`
      : `Are you sure you want to delete ${member.full_name}?`)) {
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
      setApprovalMsg("Member deleted successfully.");
      fetchPendingMembers();
      fetchMatrix();
    } catch {
      setApprovalMsg("Error could not delete member.");
    }
  };

  return (
    <div style={{ overflowX: "auto", padding: 20 }}>
      <h2>Admin Savings Matrix (Your Group)</h2>
      
      {/* ADD GROUP SETTINGS HERE */}
      <GroupSettings />
      
    
      <div style={{ margin: "16px 0" }}>
        <a
          href="/loans"
          style={{
            display: "inline-block",
            background: "#0F6B4F",
            color: "#fff",
            padding: "10px 22px",
            borderRadius: "8px",
            fontWeight: 600,
            textDecoration: "none",
            marginRight: 10
          }}
        >
          Loans & Repayments
        </a>
      </div>
      {/* Add New Member Form */}
      <div style={{ marginBottom: 24, background: "#EDF6F2", padding: 16, borderRadius: 8 }}>
        <h3>Invite New Member</h3>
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
              setInviteError(err.response?.data?.error || "Error sending invitation");
            }
          }}
          style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}
        >
          <input name="full_name" placeholder="Full Name" required style={{ minWidth: 140 }} />
          <input name="email" type="email" placeholder="Email (optional)" style={{ minWidth: 180 }} />
          <button type="submit" style={{ background: "#0F6B4F", color: "#fff", border: "none", borderRadius: 4, padding: "8px 18px", fontWeight: "bold" }}>
            Create invite link
          </button>
          {inviteMessage && <span style={{ color: "#0F6B4F", marginLeft: 10 }}>{inviteMessage}</span>}
          {inviteError && <span style={{ color: "#C0392B", marginLeft: 10 }}>{inviteError}</span>}
        </form>
        {inviteResult && (
          <div id="invite-box" style={{ marginTop: 12, padding: 12, background: "#fff", border: "1px solid #A9D9C5", borderRadius: 8 }}>
            <div style={{ fontSize: 13, color: "#4A5A53", marginBottom: 6 }}>Invite link for {inviteResult.name} (works once, expires in 7 days)</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <code style={{ background: "#EDF6F2", padding: "6px 10px", borderRadius: 4, wordBreak: "break-all" }}>{inviteResult.link}</code>
              <button type="button" onClick={copyInvite} style={{ background: "#0F6B4F", color: "#fff", border: "none", borderRadius: 4, padding: "6px 14px", fontWeight: 600 }}>
                {copied ? "Copied" : "Copy link"}
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(inviteText(inviteResult))}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ background: "#1A7D5D", color: "#fff", borderRadius: 4, padding: "6px 14px", fontWeight: 600, textDecoration: "none" }}
              >
                Share on WhatsApp
              </a>
            </div>
          </div>
        )}
        <p style={{ fontSize: 12, color: "#4A5A53", marginTop: 8 }}>
          Add an email to also send the link by email. People you invite are approved automatically when they sign up.
        </p>
      </div>
      <WithdrawalQueue />
      {/* Member List with Delete Option */}
      <div style={{ marginBottom: 32, background: "#f5f5f5", padding: 16, borderRadius: 8 }}>
        <h3>Group Members</h3>
        {adminMsg && <p style={{ color: "#0B5A42" }}>{adminMsg}</p>}
        <table style={{ borderCollapse: "collapse", minWidth: 400 }}>
          <thead>
            <tr>
              <th style={{ border: "1px solid #ccc", padding: 8 }}>Name</th>
              <th style={{ border: "1px solid #ccc", padding: 8 }}>Phone</th>
              <th style={{ border: "1px solid #ccc", padding: 8 }}>Status</th>
              <th style={{ border: "1px solid #ccc", padding: 8 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {members.filter(m => m.id != null).map((member) => (
              <tr key={member.id}>
                <td style={{ border: "1px solid #ccc", padding: 8 }}>{member.is_non_member ? (member.name || member.full_name) : member.full_name}</td>
                <td style={{ border: "1px solid #ccc", padding: 8 }}>{member.phone}</td>
                <td style={{ border: "1px solid #ccc", padding: 8 }}>
                  <StatusBadge state={member.is_non_member ? "offline" : member.is_admin ? "admin" : "joined"} />
                </td>
                <td style={{ border: "1px solid #ccc", padding: 8 }}>
                  {member.is_non_member && (
                    <button
                      onClick={() => inviteUnregistered(member)}
                      style={{ background: "#0F6B4F", color: "#fff", border: "none", borderRadius: 4, padding: "4px 10px", marginRight: 6 }}
                    >
                      Invite to app
                    </button>
                  )}
                  {!member.is_non_member && !member.is_admin && String(member.id) !== myId && (
                    <button
                      onClick={() => handleMakeAdmin(member)}
                      style={{ background: "#fff", color: "#0F6B4F", border: "1px solid #0F6B4F", borderRadius: 4, padding: "4px 10px", marginRight: 6 }}
                    >
                      Make co-admin
                    </button>
                  )}
                  {String(member.id) !== myId && (
                    <button
                      onClick={() => handleDelete(member)}
                      style={{ background: "#C0392B", color: "#fff", border: "none", borderRadius: 4, padding: "4px 10px" }}
                    >
                      {member.is_non_member ? "Remove" : "Delete"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p style={{ fontSize: 12, color: "#4A5A53", marginTop: 8 }}>
          "Not on the app yet" means you record their savings for them. Invite them and, when they sign up with that link, the savings you recorded move to their account.
        </p>

        <h3 style={{ marginTop: 24 }}>Invites</h3>
        {invites.length === 0 ? (
          <p style={{ color: "#4A5A53" }}>No invites sent yet.</p>
        ) : (
          <table style={{ borderCollapse: "collapse", minWidth: 400 }}>
            <thead>
              <tr>
                <th style={{ border: "1px solid #ccc", padding: 8 }}>Name</th>
                <th style={{ border: "1px solid #ccc", padding: 8 }}>Sent</th>
                <th style={{ border: "1px solid #ccc", padding: 8 }}>Status</th>
                <th style={{ border: "1px solid #ccc", padding: 8 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {invites.map((inv) => (
                <tr key={inv.id}>
                  <td style={{ border: "1px solid #ccc", padding: 8 }}>
                    {inv.name}
                    {inv.email && <div style={{ fontSize: 12, color: "#4A5A53" }}>{inv.email}</div>}
                  </td>
                  <td style={{ border: "1px solid #ccc", padding: 8 }}>{new Date(inv.sent_at).toLocaleDateString()}</td>
                  <td style={{ border: "1px solid #ccc", padding: 8 }}>
                    <StatusBadge state={inv.state} />
                    {inv.state === "joined" && inv.joined_as && inv.joined_as !== inv.name && (
                      <div style={{ fontSize: 12, color: "#4A5A53" }}>Signed up as {inv.joined_as}</div>
                    )}
                    {inv.state === "waiting" && (
                      <div style={{ fontSize: 12, color: "#4A5A53" }}>Link works until {new Date(inv.expires_at).toLocaleDateString()}</div>
                    )}
                  </td>
                  <td style={{ border: "1px solid #ccc", padding: 8 }}>
                    {inv.state === "waiting" && (
                      <>
                        <button type="button" onClick={() => copyText(inv.invite_link)} style={{ background: "#0F6B4F", color: "#fff", border: "none", borderRadius: 4, padding: "4px 10px", marginRight: 6 }}>Copy link</button>
                        <button type="button" onClick={() => cancelInvite(inv)} style={{ background: "#fff", color: "#C0392B", border: "1px solid #C0392B", borderRadius: 4, padding: "4px 10px" }}>Cancel</button>
                      </>
                    )}
                    {inv.state === "expired" && <span style={{ fontSize: 12, color: "#4A5A53" }}>Create a new invite above</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {/* Savings Matrix Table */}
      <form onSubmit={handleAdd} style={{ marginBottom: 24, background: "#f5f5f5", padding: 16, borderRadius: 8 }}>
        <div style={{ display: "flex", alignItems: "center", marginBottom: 12 }}>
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
            style={{ marginRight: 8 }}
          />
          <label htmlFor="isNonMember" style={{ fontSize: 14, fontWeight: 500 }}>
            Record for someone new who is not on the app yet
          </label>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          {isNonMember ? (
            <>
              <input
                type="text"
                placeholder="Their full name"
                aria-label="Their full name"
                value={nonMemberName}
                onChange={(e) => setNonMemberName(e.target.value)}
                required={isNonMember}
                style={{ minWidth: 160 }}
              />
              <input
                type="tel"
                placeholder="Phone Number (optional)"
                value={nonMemberPhone}
                onChange={(e) => setNonMemberPhone(e.target.value)}
                style={{ minWidth: 140 }}
              />
            </>
          ) : (
            <select
              id="memberId"
              name="memberId"
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              required={!isNonMember}
              style={{ minWidth: 140 }}
            >
              <option value="">Select Member</option>
              {members.filter(m => m.id != null).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name}
                </option>
              ))}
            </select>
          )}

          <input
            id="amount"
            name="amount"
            type="number"
            placeholder="Amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
            style={{ minWidth: 100 }}
          />
          <input
            id="weekNumber"
            name="weekNumber"
            type="number"
            placeholder="Week Number"
            value={weekNumber}
            onChange={(e) => setWeekNumber(e.target.value)}
            required
            style={{ minWidth: 120 }}
          />
          <button type="submit" style={{ background: "#0F6B4F", color: "#fff", border: "none", borderRadius: 4, padding: "8px 18px", fontWeight: "bold" }}>
            Add Savings
          </button>
        </div>

        {message && <div style={{ color: "green", marginTop: 10, fontSize: 14 }}>{message}</div>}
        {error && <div style={{ color: "red", marginTop: 10, fontSize: 14 }}>{error}</div>}
      </form>
      <table style={{ borderCollapse: "collapse", minWidth: 600 }}>
        <thead>
          <tr>
            <th style={{ border: "1px solid #ccc", padding: 8 }}>Week</th>
            {members.filter(m => m.id != null).map((member) => (
              <th key={member.id} style={{ border: "1px solid #ccc", padding: 8 }}>
                {member.full_name}
              </th>
            ))}
            <th style={{ border: "1px solid #ccc", padding: 8 }}>Week Total</th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week}>
              <td style={{ border: "1px solid #ccc", padding: 8 }}>{week}</td>
              {members.filter(m => m.id != null).map((member) => {
                const cellKey = `${week}_${member.id}`;
                const value = savingsMatrix[week]?.[member.id] || 0;
                return (
                  <td key={member.id} style={{ border: "1px solid #ccc", padding: 8 }}>
                    {editing[cellKey] ? (
                      <>
                        <input
                          type="number"
                          value={editValue}
                          onChange={e => setEditValue(e.target.value)}
                          style={{ width: 60 }}
                        />
                        <button onClick={() => handleEditSave(week, member.id)} style={{ marginLeft: 4 }}>Save</button>
                        <button onClick={() => setEditing({})} style={{ marginLeft: 4 }}>Cancel</button>
                      </>
                    ) : (
                      <>
                        {value}
                        <button
                          style={{ marginLeft: 6, fontSize: 12 }}
                          onClick={() => handleEdit(week, member.id, value)}
                        >
                          Edit
                        </button>
                      </>
                    )}
                  </td>
                );
              })}
              <td
                style={{
                  border: "1px solid #ccc",
                  padding: 8,
                  fontWeight: "bold",
                }}
              >
                {getWeekTotal(week)}
              </td>
            </tr>
          ))}
          <tr style={{ background: "#f5f5f5", fontWeight: "bold" }}>
            <td>Member Total</td>
            {members.filter(m => m.id != null).map((member) => (
              <td key={member.id}>{getMemberTotal(member.id)}</td>
            ))}
            <td>{groupTotal}</td>
          </tr>
        </tbody>
      </table>
      {/* Line Graph */}
      <h3 style={{ marginTop: 40 }}>Member Progress (Line Graph)</h3>
      <div style={{ width: "100%", height: 350, overflowX: "auto" }}>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart
            data={weeks.map(week => {
              const row = { week: `Week ${week}` };
              members.forEach(member => {
                row[member.full_name] = Number(savingsMatrix[week]?.[member.id] || 0);
              });
              return row;
            })}
          >
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="week" />
            <YAxis />
            <Tooltip />
            <Legend />
            {members.map(member => (
              <Line
                key={member.id}
                type="monotone"
                dataKey={member.full_name}
                stroke={`#${((member.id * 999999) % 0xffffff).toString(16).padStart(6, "0")}`}
                dot={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      {/* Pending Member Approvals */}
      {pendingMembers.length > 0 && (
        <div style={{ marginTop: 40, background: "#fffbe6", padding: 16, borderRadius: 8 }}>
          <h3>Pending Member Approvals</h3>
          <table style={{ borderCollapse: "collapse", minWidth: 400 }}>
            <thead>
              <tr>
                <th style={{ border: "1px solid #ccc", padding: 8 }}>Name</th>
                <th style={{ border: "1px solid #ccc", padding: 8 }}>Phone</th>
                <th style={{ border: "1px solid #ccc", padding: 8 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pendingMembers.map((member) => (
                <tr key={member.id}>
                  <td style={{ border: "1px solid #ccc", padding: 8 }}>{member.full_name}</td>
                  <td style={{ border: "1px solid #ccc", padding: 8 }}>{member.phone}</td>
                  <td style={{ border: "1px solid #ccc", padding: 8 }}>
                    <button onClick={() => handleApprove(member.id)} style={{ marginRight: 8, background: "#1A7D5D", color: "#fff", border: "none", borderRadius: 4, padding: "4px 10px" }}>Approve</button>
                    <button onClick={() => handleDeny(member.id)} style={{ background: "#f44336", color: "#fff", border: "none", borderRadius: 4, padding: "4px 10px" }}>Deny</button>
                    <button onClick={() => handleDelete(member)} style={{ background: "#0F6B4F", color: "#fff", border: "none", borderRadius: 4, padding: "4px 10px" }}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {approvalMsg && <div style={{ color: "green", marginTop: 8 }}>{approvalMsg}</div>}
        </div>
      )}
    </div>
  );
}


export default SavingsAdmin;
// Small coloured label for member and invite status (text always shown, not colour alone)
function StatusBadge({ state }) {
  const styles = {
    admin: { bg: "#EDF6F2", fg: "#0B5A42", text: "Admin" },
    joined: { bg: "#EDF6F2", fg: "#0B5A42", text: "Joined" },
    offline: { bg: "#FFF4DB", fg: "#7A5300", text: "Not on the app yet" },
    waiting: { bg: "#FFF4DB", fg: "#7A5300", text: "Invited, not joined yet" },
    expired: { bg: "#F3F4F3", fg: "#4A5A53", text: "Invite expired" },
    cancelled: { bg: "#F3F4F3", fg: "#4A5A53", text: "Invite cancelled" },
  };
  const st = styles[state] || styles.joined;
  return (
    <span style={{ background: st.bg, color: st.fg, borderRadius: 12, padding: "2px 10px", fontSize: 12, fontWeight: 600, whiteSpace: "nowrap" }}>
      {st.text}
    </span>
  );
}
