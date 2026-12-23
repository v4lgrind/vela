// Crée un second compte sur le Jellyfin de test (déjà là si le shard est rejoué).
// Env : JF_URL, JF_TOKEN, NAME, PASSWORD.
const res = http.post(JF_URL + '/Users/New', {
  headers: { Authorization: 'MediaBrowser Token="' + JF_TOKEN + '"', 'Content-Type': 'application/json' },
  body: JSON.stringify({ Name: NAME, Password: PASSWORD }),
});
if (!res.ok && res.status !== 400) throw new Error('createUser: HTTP ' + res.status + ' ' + res.body);
console.log('createUser: ' + NAME + ' (HTTP ' + res.status + ')');
