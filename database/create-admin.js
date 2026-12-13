
const readline = require('readline');
const bcrypt = require('bcryptjs');
const db = require('./database');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function ask(question) {
    return new Promise(resolve => {
        rl.question(question, resolve);
    });
}

function askPassword(question) {
    return new Promise(resolve => {
        const stdin = process.stdin;

        process.stdout.write(question);

        stdin.setRawMode(true);
        stdin.resume();
        stdin.setEncoding('utf8');

        let password = '';

        function onData(character) {
            if (character === '\u0003') {
                process.stdout.write('\n');
                stdin.setRawMode(false);
                rl.close();
                db.close();
                process.exit(1);
            }

            if (character === '\r' || character === '\n') {
                stdin.setRawMode(false);
                stdin.pause();
                stdin.removeListener('data', onData);
                process.stdout.write('\n');
                resolve(password);
                return;
            }

            if (character === '\u007f' || character === '\b') {
                password = password.slice(0, -1);
                return;
            }

            if (character >= ' ') {
                password += character;
            }
        }

        stdin.on('data', onData);
    });
}

async function createAdmin() {
    try {
        const existingAdmin = db.prepare(
            "SELECT COUNT(*) AS total FROM users WHERE role = 'Administrator'"
        ).get();

        if (existingAdmin.total > 0) {
            console.log('An administrator account already exists.');
            console.log('No new account was created.');
            return;
        }

        const username = (await ask('Administrator username: ')).trim();

        if (!/^[a-zA-Z0-9_-]{3,30}$/.test(username)) {
            console.log('Username must be 3-30 characters and contain only letters, numbers, underscores or hyphens.');
            return;
        }

        const password = await askPassword('Administrator password: ');

        if (password.length < 12 || password.length > 72) {
            console.log('Password must be between 12 and 72 characters.');
            return;
        }

        const confirmPassword = await askPassword('Confirm password: ');

        if (password !== confirmPassword) {
            console.log('Passwords do not match.');
            return;
        }

        const passwordHash = await bcrypt.hash(password, 12);

        db.prepare(`
            INSERT INTO users (username, password_hash, role)
            VALUES (?, ?, 'Administrator')
        `).run(username, passwordHash);

        console.log('\nAdministrator account created successfully.');
        console.log('Username:', username);
        console.log('Password stored as a bcrypt hash.');

    } catch (error) {
        console.error('Administrator setup failed:', error.message);
    } finally {
        rl.close();
        db.close();
    }
}

createAdmin();
