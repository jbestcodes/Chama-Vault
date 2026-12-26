import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Send, Lightbulb, Activity, LogIn } from 'lucide-react';
import TrialStatus from '../components/TrialStatus';
import { Page, PageHeader, Card } from '../components/ui';

const AIDashboard = () => {
    const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
    const [messages, setMessages] = useState([]);
    const [userInput, setUserInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [nudge, setNudge] = useState(''); // New state for proactive nudge
    const [healthData, setHealthData] = useState(null); // New state for health score
    const messagesEndRef = useRef(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    useEffect(() => {
        const token = localStorage.getItem('token');
        const loggedIn = !!token;
        setIsLoggedIn(loggedIn);

        if (loggedIn) {
            fetchInitialAIData(token);
        } else {
            setMessages([{
                text: "This is the Jaza Nyumba assistant. Log in and it can answer questions about your own savings and loans.",
                isUser: false,
                timestamp: new Date()
            }]);
        }
    }, []);

    // Fetch Nudge and Savings Health on Load
    const fetchInitialAIData = async (token) => {
        try {
            // 1. Fetch Financial Nudge
            const nudgeRes = await fetch(`${BASE_URL}/api/ai/financial-nudge`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const nudgeData = await nudgeRes.json();
            setNudge(nudgeData.nudge);

            // 2. Fetch Savings Health
            const healthRes = await fetch(`${BASE_URL}/api/ai/savings-health`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const healthJson = await healthRes.json();
            setHealthData(healthJson.health);

            setMessages([{
                text: "Hello. I have read your latest records. Your tip and savings health are shown with this chat. Ask me about your savings, loans or goals.",
                isUser: false,
                timestamp: new Date()
            }]);
        } catch (err) {
            console.error("Failed to load AI insights", err);
        }
    };

    const handleSendMessage = async () => {
        if (!userInput.trim()) return;
        const token = localStorage.getItem('token');
        const userMessage = { text: userInput, isUser: true, timestamp: new Date() };
        
        setMessages(prev => [...prev, userMessage]);
        setUserInput('');
        setIsLoading(true);

        try {
            const response = await fetch(`${BASE_URL}/api/ai/chat`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ question: userInput })
            });

            const data = await response.json();
            setMessages(prev => [...prev, {
                text: data.response,
                isUser: false,
                timestamp: new Date()
            }]);
        } catch (error) {
            setMessages(prev => [...prev, {
                text: "Connection issues. Please try again later.",
                isUser: false,
                timestamp: new Date()
            }]);
        } finally {
            setIsLoading(false);
        }
    };

    const bubble = (isUser) => ({
        maxWidth: '85%',
        padding: '10px 14px',
        borderRadius: 12,
        fontSize: '0.95rem',
        lineHeight: 1.5,
        whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere',
        background: isUser ? 'var(--brand)' : 'var(--panel)',
        color: isUser ? '#fff' : 'var(--ink)',
        border: isUser ? '1px solid var(--brand)' : '1px solid var(--line)',
    });

    return (
        <Page>
            <PageHeader
                title="Assistant"
                intro="Ask questions about your savings, loans and goals. Answers come from your own records and can be wrong, so check anything important with your group admin."
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
                {/* Left column: tip and savings health */}
                <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                    <Card title={<span className="ui-row"><Lightbulb size={18} aria-hidden="true" style={{ color: 'var(--brand)' }} />Tip for you</span>}>
                        <p style={{ margin: 0, color: 'var(--ink-2)', lineHeight: 1.6 }}>
                            {nudge || (isLoggedIn ? 'Reading your savings records…' : 'Log in to see a tip based on your savings.')}
                        </p>
                    </Card>

                    {healthData && (
                        <Card title={<span className="ui-row"><Activity size={18} aria-hidden="true" style={{ color: 'var(--brand)' }} />Savings health</span>}>
                            <div className="ui-row" style={{ gap: 12, marginBottom: 8 }}>
                                <div style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--ink)' }}>{healthData.score}%</div>
                                <span className="ui-badge ui-badge-ok">{healthData.status}</span>
                            </div>
                            <p style={{ margin: 0, color: 'var(--ink-2)', fontSize: '0.9rem' }}>{healthData.summary}</p>
                        </Card>
                    )}

                    {isLoggedIn && <div style={{ marginTop: 16 }}><TrialStatus /></div>}
                </div>

                {/* Right column: chat */}
                <section
                    className="ui-card"
                    aria-label="Chat with the assistant"
                    style={{ flex: '2 1 420px', minWidth: 0, padding: 0, display: 'flex', flexDirection: 'column', height: 600, maxHeight: '80vh', overflow: 'hidden' }}
                >
                    <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--line)' }}>
                        <h2 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>Chat</h2>
                    </div>

                    <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12, background: 'var(--panel-2)' }} aria-live="polite">
                        {!isLoggedIn ? (
                            <div className="ui-empty">
                                <p style={{ marginBottom: 12 }}>Log in to use the assistant.</p>
                                <Link to="/login" className="ui-btn ui-btn-primary">
                                    <LogIn size={17} aria-hidden="true" />
                                    Log in
                                </Link>
                            </div>
                        ) : (
                            messages.map((m, i) => (
                                <div key={i} style={{ display: 'flex', justifyContent: m.isUser ? 'flex-end' : 'flex-start' }}>
                                    <div style={bubble(m.isUser)}>{m.text}</div>
                                </div>
                            ))
                        )}
                        {isLoading && <div className="ui-muted" style={{ fontSize: '0.875rem' }}>Writing an answer…</div>}
                        <div ref={messagesEndRef} />
                    </div>

                    <div style={{ padding: 12, borderTop: '1px solid var(--line)', background: 'var(--panel)' }}>
                        <label htmlFor="assistant-question" className="ui-label" style={{ display: 'block', marginBottom: 6 }}>
                            Your question
                        </label>
                        <div style={{ display: 'flex', gap: 8 }}>
                            <input
                                id="assistant-question"
                                className="ui-input"
                                style={{ flex: 1, minWidth: 0 }}
                                value={userInput}
                                onChange={(e) => setUserInput(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                                placeholder="For example: how much have I saved this year?"
                            />
                            <button
                                type="button"
                                onClick={handleSendMessage}
                                className="ui-btn ui-btn-primary"
                            >
                                <Send size={17} aria-hidden="true" />
                                Send
                            </button>
                        </div>
                    </div>
                </section>
            </div>
        </Page>
    );
};

export default AIDashboard;
