// Approuve le code Quick Connect affiché par l'app, comme le ferait
// l'utilisateur depuis un autre client Jellyfin.
// Env : JF_URL, JF_TOKEN, JF_USER_ID, QC_CODE.
const code = String(QC_CODE).replace(/\D/g, '');
if (code.length < 6) throw new Error('approveQuickConnect: invalid code "' + QC_CODE + '"');
const res = http.post(JF_URL + '/QuickConnect/Authorize?code=' + code + '&userId=' + JF_USER_ID, {
  headers: { Authorization: 'MediaBrowser Token="' + JF_TOKEN + '"' },
  body: '',
});
if (!res.ok) throw new Error('approveQuickConnect: HTTP ' + res.status + ' ' + res.body);
console.log('approveQuickConnect: ' + code + ' approved');
