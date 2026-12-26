const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/auth');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const mongoose = require('mongoose');
const savingsRoutes = require('./routes/savings');
const groupsRoutes = require('./routes/groups');
const loansRoutes = require('./routes/Loans');
const repaymentsRoutes = require('./routes/repayments');
const aiRoutes = require('./routes/ai');
const withdrawalRoutes = require('./routes/withdrawals');
const notificationRoutes = require('./routes/notifications');
const { router: subscriptionRoutes, webhookHandler } = require('./routes/subscriptions');
const inviteRoutes = require('./routes/invites');
const tableBankingRoutes = require('./routes/tableBanking');
const groupRulesRoutes = require('./routes/groupRules');
const leaderboardRoutes = require('./routes/leaderboard');
const supportRoutes = require('./routes/support');
const statementRoutes = require('./routes/statements');
const connectDB = require('./db'); // Import the new MongoDB connection

// Initialize services
const reminderService = require('./services/reminderService'); // This will start cron jobs

connectDB();

const app = express();
const PORT = process.env.PORT || 5000;

// Render sits in front of the app as a proxy; trust it so rate limits see the real client IP
app.set('trust proxy', 1);

// Standard security headers (CSP left off: this server is an API, the site is served by Vercel)
app.use(helmet({ contentSecurityPolicy: false }));

// Rate limits: stop password/OTP guessing, SMS and email spam, and runaway AI costs
const limit = (windowMinutes, max, message) => rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: message }
});
const authLimiter = limit(15, 50, 'Too many attempts. Please wait 15 minutes and try again.');
const aiChatLimiter = limit(15, 20, 'Too many messages. Please wait a few minutes and try again.');
const contactLimiter = limit(60, 5, 'Too many messages sent. Please try again later.');


app.use(cors({
    origin: function (origin, callback) {
        if (!origin) return callback(null, true);
        const allowedOrigins = [
            'https://jazanyumba.vercel.app',
            'https://chama-vault-aiid.vercel.app',
            ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL.replace(/\/$/, '')] : []),
            'http://localhost:5173',
            'http://localhost:3000',
            'http://localhost:5000'
        ];
        if (allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            callback(new Error('Not allowed by CORS'));
        }
    },
    credentials: true
}));

// PAYSTACK WEBHOOK — MUST COME FIRST
app.post(
    '/api/subscriptions/webhook',
    express.raw({ type: 'application/json' }),
    webhookHandler
);

// NOW it's safe to parse JSON
app.use(express.json());


// Serve frontend static files
const path = require('path');
app.use(express.static(path.join(__dirname, '../frontend/dist')));

// API routes
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/savings', savingsRoutes);
app.use('/api/groups', groupsRoutes);
app.use('/api/contact', contactLimiter, require('./routes/contact'));
app.use('/api/loans', loansRoutes);
app.use('/api/repayments', repaymentsRoutes);
app.use('/api/ai/support/chat', aiChatLimiter);
app.use('/api/ai', aiRoutes);
app.use('/api/withdrawals', withdrawalRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/invites', inviteRoutes);
app.use('/api/table-banking', tableBankingRoutes);
app.use('/api/group-rules', groupRulesRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/statements', statementRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
    const dbConnected = mongoose.connection.readyState === 1;
    res.status(dbConnected ? 200 : 503).json({
        status: dbConnected ? 'healthy' : 'unhealthy',
        timestamp: new Date().toISOString(),
        services: {
            database: dbConnected ? 'connected' : 'disconnected'
        }
    });
});

// Public homepage statistics endpoint
app.get('/api/public/stats', async (req, res) => {
    try {
        const Member = require('./models/Member');
        const Group = require('./models/Group');
        const Savings = require('./models/Savings');
        const Subscription = require('./models/Subscription');

        // Get total statistics
        const [totalMembers, totalGroups, totalSavings, activeSubscriptions] = await Promise.all([
            Member.countDocuments(),
            Group.countDocuments(),
            Savings.aggregate([
                { $match: { amount: { $gt: 0 } } },
                { $group: { _id: null, total: { $sum: '$amount' } } }
            ]),
            Subscription.countDocuments({ status: 'active' })
        ]);

        const totalSavingsAmount = totalSavings.length > 0 ? totalSavings[0].total : 0;

        // Real figures only. Zero is sent as null so the homepage hides that stat.
        const formatStat = (value) => (value > 0 ? value.toLocaleString() : null);
        const formatSavings = (amount) => (amount > 0 ? `KSh ${Math.round(amount).toLocaleString()}` : null);

        res.json({
            success: true,
            data: {
                totalMembers: formatStat(totalMembers),
                totalGroups: formatStat(totalGroups),
                totalSavingsAmount: formatSavings(totalSavingsAmount),
                activeSubscriptions: formatStat(activeSubscriptions),
                // Add real testimonials here once members have given permission to quote them
                testimonials: [],
                features: [
                    {
                        icon: "🤖",
                        title: "AI-Powered Insights",
                        description: "Get personalized financial advice and group performance analytics"
                    },
                    {
                        icon: "📱",
                        title: "Smart Notifications",
                        description: "Automated email reminders for contributions and loans"
                    },
                    {
                        icon: "🔒",
                        title: "Secure Payments",
                        description: "Subscriptions are paid through Paystack, including M-Pesa"
                    },
                    {
                        icon: "📊",
                        title: "Real-Time Dashboard",
                        description: "Track your savings progress with beautiful, interactive charts"
                    },
                    {
                        icon: "👥",
                        title: "Group Management",
                        description: "Powerful admin tools for managing members, loans, and contributions"
                    },
                    {
                        icon: "🎯",
                        title: "Goal Tracking",
                        description: "Set and achieve savings milestones with progress tracking"
                    }
                ]
            }
        });
    } catch (error) {
        console.error('Error fetching public stats:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Unable to fetch statistics' 
        });
    }
});

// SPA Fallback: serve index.html for all other routes
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/dist/index.html'));
});

console.log('🚀 Jaza Nyumba server starting...');
console.log('📱 SMS service initialized');
console.log('⏰ Reminder schedulers active');

// Start server
app.listen(PORT, () => {
    console.log(`✅ Server is running on port ${PORT}`);
});

module.exports = app;