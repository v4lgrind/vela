// Remet à zéro les données utilisateur (vu, reprise) de tous les médias de test,
// pour que chaque scénario parte du même état côté serveur.
// Env : JF_URL, JF_TOKEN, JF_USER_ID.
const headers = { Authorization: 'MediaBrowser Token="' + JF_TOKEN + '"' };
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
});
console.log('resetUserData: ' + items.length + ' items');
