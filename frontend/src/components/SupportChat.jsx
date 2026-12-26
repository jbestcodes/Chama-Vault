import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { MessageCircle, X, Check, Mail, FileText, Send } from 'lucide-react';

const apiUrl = import.meta.env.VITE_API_URL;

function SupportChat({ isOpen, onClose }) {
    const [messages, setMessages] = useState([
        {
            role: 'assistant',
            content: 'Hello. Ask me anything about using Jaza Nyumba: savings, loans, guarantors or the merry-go-round.',
            timestamp: new Date()
        }
    ]);
    const [inputMessage, setInputMessage] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [showSatisfactionCheck, setShowSatisfactionCheck] = useState(false);
    const [messageCount, setMessageCount] = useState(0);
    const messagesEndRef = useRef(null);
    const inputRef = useRef(null);

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    useEffect(() => {
        if (isOpen && inputRef.current) {
            inputRef.current.focus();
        }
    }, [isOpen]);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    const handleSendMessage = async (e) => {
        e.preventDefault();
        if (!inputMessage.trim() || isLoading) return;

        const userMessage = {
            role: 'user',
            content: inputMessage,
            timestamp: new Date()
        };

        setMessages(prev => [...prev, userMessage]);
        setInputMessage('');
        setIsLoading(true);

        try {
            const token = localStorage.getItem('token');
            
            // Send chat history for context
            const chatHistory = messages.map(msg => ({
                role: msg.role,
                content: msg.content
            }));

            const response = await axios.post(
                `${apiUrl}/api/support/chat`,
                {
                    message: inputMessage,
                    chatHistory: chatHistory
                },
                {
                    headers: { Authorization: `Bearer ${token}` }
                }
            );

            const assistantMessage = {
                role: 'assistant',
                content: response.data.reply,
                timestamp: new Date(),
                source: response.data.source
            };

            setMessages(prev => [...prev, assistantMessage]);
            
            // Show satisfaction check after 3 exchanges (6 messages)
            const newMessageCount = messageCount + 2;
            setMessageCount(newMessageCount);
            if (newMessageCount >= 6 && !showSatisfactionCheck) {
                setTimeout(() => setShowSatisfactionCheck(true), 1000);
            }
        } catch (error) {
            console.error('Support chat error:', error);
            const errorMessage = {
                role: 'assistant',
                content: 'Sorry, I could not connect just now. Try again in a moment. For anything urgent, contact your group admin.',
                timestamp: new Date(),
                isError: true
            };
            setMessages(prev => [...prev, errorMessage]);
        } finally {
            setIsLoading(false);
        }
    };
    
    const handleSendTranscript = async () => {
        try {
            const token = localStorage.getItem('token');
            const member = JSON.parse(localStorage.getItem('member') || '{}');
            
            // Format chat transcript
            const transcript = messages
                .map(msg => `[${msg.role.toUpperCase()}]: ${msg.content}`)
                .join('\n\n');
            
            await axios.post(
                `${apiUrl}/api/contact/submit`,
                {
                    name: member.full_name || 'User',
                    email: member.email || member.phone + '@chama.app',
                    message: `CHAT TRANSCRIPT - User needs additional support:\n\n${transcript}`
                },
                {
                    headers: { Authorization: `Bearer ${token}` }
                }
            );
            
            const confirmMessage = {
                role: 'assistant',
                content: 'This chat has been sent to our team. They will reply by email.',
                timestamp: new Date()
            };
            setMessages(prev => [...prev, confirmMessage]);
            setShowSatisfactionCheck(false);
        } catch (error) {
            console.error('Error sending transcript:', error);
            alert('Could not send this chat. Please use the contact form instead.');
        }
    };

    const formatTime = (date) => {
        return new Date(date).toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const quickQuestions = [
        'How do I check my savings?',
        'How do I request a loan?',
        'How do guarantors work?',
        'How does the leaderboard work?'
    ];

    const handleQuickQuestion = (question) => {
        setInputMessage(question);
        inputRef.current?.focus();
    };

    if (!isOpen) return null;

    const optionBtn = {
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        width: '100%',
        textAlign: 'left',
        whiteSpace: 'normal',
        justifyContent: 'flex-start',
        lineHeight: 1.3,
        padding: '8px 12px'
    };

    return (
        <section
            role="dialog"
            aria-labelledby="support-chat-title"
            style={{
                position: 'fixed',
                bottom: '80px',
                right: '20px',
                width: '380px',
                maxWidth: 'calc(100% - 40px)',
                height: '600px',
                maxHeight: 'calc(100vh - 100px)',
                backgroundColor: 'var(--panel)',
                border: '1px solid var(--line)',
                borderRadius: 'var(--radius)',
                boxShadow: '0 8px 28px rgba(23, 35, 30, 0.16)',
                display: 'flex',
                flexDirection: 'column',
                zIndex: 1000,
                overflow: 'hidden'
            }}
        >
            {/* Header */}
            <div style={{
                padding: '14px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                borderBottom: '1px solid var(--line)',
                background: 'var(--panel)'
            }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{
                        width: 34, height: 34, borderRadius: '50%', background: 'var(--brand-tint)', color: 'var(--brand)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                    }}>
                        <MessageCircle size={18} aria-hidden="true" />
                    </div>
                    <div>
                        <h3 id="support-chat-title" style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--ink)' }}>
                            Help
                        </h3>
                        <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--ink-3)' }}>
                            An assistant answers first. You can pass the chat to our team.
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close help chat"
                    className="ui-btn ui-btn-ghost ui-btn-sm"
                    style={{ padding: 0, width: 32, color: 'var(--ink-2)' }}
                >
                    <X size={18} aria-hidden="true" />
                </button>
            </div>

            {/* Messages */}
            <div
                aria-live="polite"
                style={{
                    flex: 1,
                    overflowY: 'auto',
                    padding: '16px',
                    backgroundColor: 'var(--surface)'
                }}
            >
                {messages.map((msg, index) => (
                    <div key={index} style={{
                        marginBottom: '12px',
                        display: 'flex',
                        justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start'
                    }}>
                        <div style={{
                            maxWidth: '80%',
                            padding: '10px 12px',
                            borderRadius: 'var(--radius)',
                            backgroundColor: msg.role === 'user' ? 'var(--brand)' : msg.isError ? 'var(--danger-bg)' : 'var(--panel)',
                            color: msg.role === 'user' ? '#fff' : msg.isError ? 'var(--danger)' : 'var(--ink)',
                            border: msg.role === 'user' ? '1px solid var(--brand)' : '1px solid var(--line)',
                            overflowWrap: 'anywhere',
                            whiteSpace: 'pre-wrap'
                        }}>
                            <div style={{ fontSize: '0.9rem', lineHeight: 1.5 }}>
                                {msg.content}
                            </div>
                            <div style={{
                                fontSize: '0.7rem',
                                marginTop: '4px',
                                color: msg.role === 'user' ? 'rgba(255,255,255,0.85)' : 'var(--ink-3)',
                                textAlign: 'right'
                            }}>
                                {formatTime(msg.timestamp)}
                            </div>
                        </div>
                    </div>
                ))}

                {isLoading && (
                    <div style={{ display: 'flex', justifyContent: 'flex-start', marginBottom: '12px' }}>
                        <div
                            role="status"
                            style={{
                                backgroundColor: 'var(--panel)',
                                border: '1px solid var(--line)',
                                padding: '10px 12px',
                                borderRadius: 'var(--radius)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                fontSize: '0.85rem',
                                color: 'var(--ink-3)'
                            }}
                        >
                            <span className="ui-spinner" style={{ width: 14, height: 14, borderWidth: 2 }} aria-hidden="true" />
                            Writing a reply…
                        </div>
                    </div>
                )}

                {messages.length === 1 && (
                    <div style={{ marginTop: '8px' }}>
                        <p className="ui-label" style={{ fontSize: '0.8rem', color: 'var(--ink-2)', margin: '0 0 8px' }}>
                            Common questions
                        </p>
                        <div style={{ display: 'grid', gap: 6 }}>
                            {quickQuestions.map((q, idx) => (
                                <button
                                    key={idx}
                                    type="button"
                                    onClick={() => handleQuickQuestion(q)}
                                    className="ui-btn ui-btn-secondary ui-btn-sm"
                                    style={optionBtn}
                                >
                                    {q}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* Satisfaction Check */}
                {showSatisfactionCheck && (
                    <div style={{
                        backgroundColor: 'var(--panel)',
                        padding: '14px',
                        borderRadius: 'var(--radius)',
                        marginTop: '12px',
                        border: '1px solid var(--line)'
                    }}>
                        <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--ink)', margin: '0 0 10px' }}>
                            Did that answer your question?
                        </p>
                        <div style={{ display: 'grid', gap: 8 }}>
                            <button
                                type="button"
                                className="ui-btn ui-btn-primary ui-btn-sm"
                                style={optionBtn}
                                onClick={() => {
                                    const thankYouMsg = {
                                        role: 'assistant',
                                        content: 'Glad that helped. Ask again any time.',
                                        timestamp: new Date()
                                    };
                                    setMessages(prev => [...prev, thankYouMsg]);
                                    setShowSatisfactionCheck(false);
                                }}
                            >
                                <Check size={15} aria-hidden="true" />
                                Yes, that answered it
                            </button>
                            <button
                                type="button"
                                className="ui-btn ui-btn-secondary ui-btn-sm"
                                style={optionBtn}
                                onClick={handleSendTranscript}
                            >
                                <Mail size={15} aria-hidden="true" />
                                No, send this chat to the team
                            </button>
                            <a
                                href="/contact"
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => setShowSatisfactionCheck(false)}
                                className="ui-btn ui-btn-ghost ui-btn-sm"
                                style={optionBtn}
                            >
                                <FileText size={15} aria-hidden="true" />
                                Use the contact form
                            </a>
                        </div>
                    </div>
                )}

                <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <form onSubmit={handleSendMessage} style={{
                padding: '12px',
                borderTop: '1px solid var(--line)',
                backgroundColor: 'var(--panel)'
            }}>
                <label htmlFor="support-chat-input" className="visually-hidden">Your question</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                        id="support-chat-input"
                        ref={inputRef}
                        type="text"
                        className="ui-input"
                        value={inputMessage}
                        onChange={(e) => setInputMessage(e.target.value)}
                        placeholder="Ask a question"
                        disabled={isLoading}
                        style={{ flex: 1, minWidth: 0 }}
                    />
                    <button
                        type="submit"
                        className="ui-btn ui-btn-primary"
                        disabled={!inputMessage.trim() || isLoading}
                        aria-label="Send"
                        style={{ padding: '0 14px' }}
                    >
                        <Send size={17} aria-hidden="true" />
                    </button>
                </div>
            </form>
        </section>
    );
}

export default SupportChat;
