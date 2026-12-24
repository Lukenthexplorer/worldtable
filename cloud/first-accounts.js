// Prints the FIRST setting: node first-accounts.js USER PASSWORD [PLAYER PASSWORD GROUP_ID]. The passwords themselves are not in it.
const C = require('crypto'), key = (u, p) => C.pbkdf2Sync(p, 'rpg-world/' + u, 600000, 32, 'sha256').toString('hex'), [, , u, p, u2, p2, group = ''] = process.argv;
process.stdout.write(JSON.stringify({master: {user: u, key: key(u, p)}, players: u2 ? [{name: u2, user: u2, key: key(u2, p2), group}] : []}));
