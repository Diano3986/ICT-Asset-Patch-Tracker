
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const db = require('./database/database');

const authRouter = express.Router();

// ==================================================
// SESSION CONFIGURATION
// ==================================================

const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret || sessionSecret.length < 32) {
    throw new Error(
        'SESSION_SECRET is missing or too short. Check your .env file.'
    );
}

const sessionMiddleware = session({
    name: 'ict_tracker.sid',
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 30 * 60 * 1000
    }
});

// ==================================================
// LOGIN RATE LIMITING
// ==================================================

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
        error: 'Too many login attempts. Please try again in 15 minutes.'
    }
});

// ==================================================
// CSRF PROTECTION
// ==================================================

function generateCsrfToken() {
    return crypto.randomBytes(32).toString('hex');
}

function verifyCsrf(req, res, next) {
    // Read-only requests do not need CSRF validation.
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        return next();
    }

    const submittedToken = req.get('X-CSRF-Token');
    const sessionToken = req.session?.csrfToken;

    if (
        typeof submittedToken !== 'string' ||
        typeof sessionToken !== 'string'
    ) {
        return res.status(403).json({
            error: 'Invalid or missing security token. Refresh and try again.'
        });
    }

    const submittedBuffer = Buffer.from(submittedToken);
    const sessionBuffer = Buffer.from(sessionToken);

    if (
        submittedBuffer.length !== sessionBuffer.length ||
        !crypto.timingSafeEqual(submittedBuffer, sessionBuffer)
    ) {
        return res.status(403).json({
            error: 'Invalid security token. Refresh and try again.'
        });
    }

    next();
}

// ==================================================
// AUTHENTICATION MIDDLEWARE
// ==================================================

function requireAuth(req, res, next) {
    if (!req.session?.user) {
        return res.status(401).json({
            error: 'Authentication required. Please log in.'
        });
    }

    next();
}

// ==================================================
// CSRF TOKEN ENDPOINT
// ==================================================

authRouter.get('/csrf', (req, res) => {
    if (!req.session.csrfToken) {
        req.session.csrfToken = generateCsrfToken();
    }

    res.json({
        csrfToken: req.session.csrfToken
    });
});

// ==================================================
// LOGIN
// ==================================================

authRouter.post(
    '/login',
    loginLimiter,
    verifyCsrf,
    async (req, res) => {
        try {
            const username =
                typeof req.body.username === 'string'
                    ? req.body.username.trim()
                    : '';

            const password =
                typeof req.body.password === 'string'
                    ? req.body.password
                    : '';

            if (!username || !password) {
                return res.status(400).json({
                    error: 'Username and password are required.'
                });
            }

            const user = db.prepare(`
                SELECT id, username, password_hash, role
                FROM users
                WHERE username = ?
            `).get(username);

            if (!user) {
                return res.status(401).json({
                    error: 'Invalid username or password.'
                });
            }

            const passwordMatches = await bcrypt.compare(
                password,
                user.password_hash
            );

            if (!passwordMatches) {
                return res.status(401).json({
                    error: 'Invalid username or password.'
                });
            }

            req.session.regenerate(error => {
                if (error) {
                    console.error('Session regeneration failed:', error);

                    return res.status(500).json({
                        error: 'Unable to create a secure session.'
                    });
                }

                req.session.user = {
                    id: user.id,
                    username: user.username,
                    role: user.role
                };

                // Generate a new token after login.
                req.session.csrfToken = generateCsrfToken();

                req.session.save(saveError => {
                    if (saveError) {
                        console.error('Session save failed:', saveError);

                        return res.status(500).json({
                            error: 'Unable to save your login session.'
                        });
                    }

                    res.json({
                        message: 'Login successful.',
                        user: req.session.user,
                        csrfToken: req.session.csrfToken
                    });
                });
            });

        } catch (error) {
            console.error('Login error:', error);

            res.status(500).json({
                error: 'An error occurred while logging in.'
            });
        }
    }
);

// ==================================================
// CURRENT USER
// ==================================================

authRouter.get('/me', requireAuth, (req, res) => {
    res.json({
        authenticated: true,
        user: req.session.user
    });
});

// ==================================================
// LOGOUT
// ==================================================

authRouter.post(
    '/logout',
    requireAuth,
    verifyCsrf,
    (req, res) => {
        req.session.destroy(error => {
            if (error) {
                console.error('Logout error:', error);

                return res.status(500).json({
                    error: 'Unable to log out.'
                });
            }

            res.clearCookie('ict_tracker.sid', {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'strict'
            });

            res.json({
                message: 'Logout successful.'
            });
        });
    }
);

// ==================================================
// EXPORTS
// ==================================================

module.exports = {
    sessionMiddleware,
    authRouter,
    requireAuth,
    verifyCsrf
};
