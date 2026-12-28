// Remet à zéro les données utilisateur (vu, reprise) de tous les médias de test,
// pour que chaque scénario parte du même état côté serveur.
// Env : JF_URL, JF_TOKEN, JF_USER_ID.
const headers = { Authorization: 'MediaBrowser Token="' + JF_TOKEN + '"' };
// D'abord, fermer les sessions de l'app laissées par les scénarios précédents
// (une app désinstallée ou vidée en pleine lecture garde sa session côté
// serveur, qui réécrit une position de reprise en expirant). Supprimer
// l'appareil révoque son jeton et termine sa session ; celui du harnais reste.
const devices = json(http.get(JF_URL + '/Devices', { headers: headers }).body).Items;
devices.filter(function (d) { return d.AppName !== 'vela-e2e'; }).forEach(function (d) {
  const res = http.delete(JF_URL + '/Devices?id=' + encodeURIComponent(d.Id), { headers: headers });
  if (!res.ok) throw new Error('delete device ' + d.Id + ': HTTP ' + res.status);
});
const items = json(http.get(
  JF_URL + '/Items?Recursive=true&IncludeItemTypes=Movie,Series,Episode,Audio,MusicAlbum&userId=' + JF_USER_ID,
  { headers: headers },
).body).Items;
items.forEach(function (item) {
  const res = http.post(JF_URL + '/UserItems/' + item.Id + '/UserData?userId=' + JF_USER_ID, {
    headers: { Authorization: headers.Authorization, 'Content-Type': 'application/json' },
    body: JSON.stringify({ PlaybackPositionTicks: 0, Played: false, PlayCount: 0 }),
  });
  if (!res.ok) throw new Error('reset ' + item.Name + ': HTTP ' + res.status);
  // Efface aussi la date de lecture, sinon la série reste dans « À suivre ».
  http.delete(JF_URL + '/UserPlayedItems/' + item.Id + '?userId=' + JF_USER_ID, { headers: headers });
});
// Les réglages enregistrés dans le compte (thème, langues…) : l'app repart des siens.
const prefs = http.post(JF_URL + '/DisplayPreferences/vela?client=vela&userId=' + JF_USER_ID, {
  headers: { Authorization: headers.Authorization, 'Content-Type': 'application/json' },
  body: JSON.stringify({ CustomPrefs: {} }),
});
if (!prefs.ok) throw new Error('reset preferences: HTTP ' + prefs.status);
console.log('resetUserData: ' + items.length + ' items, ' + (devices.length - 1) + ' app devices removed');
