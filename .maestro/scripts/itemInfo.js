// Infos serveur sur ITEM (nom exact) : vu ou non, et index des flux.
// Env : JF_URL, JF_TOKEN, JF_USER_ID, ITEM.
// Écrit output.item = { id, played, audio: { <langue>: index }, subtitle: { <langue>: index } }.
const headers = { Authorization: 'MediaBrowser Token="' + JF_TOKEN + '"' };
const found = json(http.get(
  JF_URL + '/Items?Recursive=true&searchTerm=' + encodeURIComponent(ITEM) + '&userId=' + JF_USER_ID,
  { headers: headers },
).body).Items.filter(function (i) { return i.Name === ITEM; });
if (found.length !== 1) throw new Error('itemInfo: ' + found.length + ' items named ' + ITEM);
const item = json(http.get(JF_URL + '/Users/' + JF_USER_ID + '/Items/' + found[0].Id, { headers: headers }).body);
const audio = {};
const subtitle = {};
(item.MediaStreams || []).forEach(function (s) {
  if (s.Type === 'Audio') audio[s.Language || 'und'] = s.Index;
  if (s.Type === 'Subtitle') subtitle[s.Language || 'und'] = s.Index;
});
output.item = { id: item.Id, played: !!(item.UserData && item.UserData.Played), audio: audio, subtitle: subtitle };
console.log('itemInfo ' + ITEM + ': ' + JSON.stringify(output.item));
