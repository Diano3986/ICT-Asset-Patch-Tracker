
const readline = require('readline');
const bcrypt = require('bcryptjs');
const db = require('./database');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function ask(question) {
    return new Promise(resolve => rl.question(question, resolve));
}

function askPassword(question) {
    return new Promise(resolve => {
        const stdin = process.stdin;
        let password = '';

        process.stdout.write(question);

        function onData(char) {
            if (char === '\u0003') {
                process.stdout.write('\n');
                cleanup();
                db.close();
                process.exit(1);
            }

            if (char === '\r' || char === '\n') {
                process.stdout.write('\n');
                cleanup();
                resolve(password);
                return;
            }

            if (char === '\u007f' || char === '\b') {
                password = password.slice(0, -1);
                return;
            }

            if (char >= ' ') {
                password += char;
            }
        }

        function cleanup() {
            stdin.setRawMode(false);
            stdin.pause();
            stdin.removeListener('data', onData);
        }

        stdin.setRawMode(true);
        stdin.resume();
        stdin.setEncoding('utf8');
        stdin.on('data', onData);
    });
}

async function resetPassword() {
    try {
        const username = (await ask('Administrator username: ')).trim();

        const user = db.prepare(
            "SELECT id FROM users WHERE username = ? AND role = 'Administrator'"
        ).get(username);

        if (!user) {
            console.log('Administrator account not found.');
            return;
        }

        const password = await askPassword('New password: ');

        if (password.length < 12 || password.length > 72) {
            console.log('Password must be between 12 and 72 characters.');
            return;
        }

        const confirmation = await askPassword('Confirm new password: ');

        if (password !== confirmation) {
            console.log('Passwords do not match.');
            return;
        }

        const hash = await bcrypt.hash(password, 12);

        db.prepare(
            'UPDATE users SET password_hash = ? WHERE id = ?'
        ).run(hash, user.id);

        console.log('\nAdministrator password updated successfully.');

    } catch (error) {
        console.error('Password reset failed:', error.message);
    } finally {
        rl.close();
        db.close();
    }
}

resetPassword();
