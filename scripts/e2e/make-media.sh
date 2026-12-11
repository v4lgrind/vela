#!/usr/bin/env bash
# Génère les médias de test de la suite E2E Android (< 5 Mo au total).
# Usage : scripts/e2e/make-media.sh <out_dir>
set -euo pipefail

OUT=${1:?usage: make-media.sh <out_dir>}
FF=(ffmpeg -hide_banner -loglevel error -y)
V=(-c:v libx264 -preset ultrafast -crf 50 -pix_fmt yuv420p)

# Vidéo H.264 640x360 + une piste AAC. $1 = sortie, $2 = durée (s), $3 = fréquence.
video() {
  "${FF[@]}" -f lavfi -i "testsrc2=size=640x360:rate=12:duration=$2" \
    -f lavfi -i "sine=frequency=$3:duration=$2" \
    "${V[@]}" -c:a aac -b:a 32k -shortest "$1"
}

rm -rf "$OUT"
movie="$OUT/movies/E2E Movie (2024)"
mkdir -p "$movie" "$OUT/movies/Alpha Test (2020)" "$OUT/movies/Zulu Test (2021)" \
  "$OUT/shows/E2E Show/Season 01" "$OUT/music/E2E Artist/E2E Album"

# Film principal : 90 s, deux pistes audio (fr, en), sous-titres fr à côté.
"${FF[@]}" -f lavfi -i "testsrc2=size=640x360:rate=12:duration=90" \
  -f lavfi -i "sine=frequency=440:duration=90" \
  -f lavfi -i "sine=frequency=660:duration=90" \
  -map 0:v -map 1:a -map 2:a "${V[@]}" -c:a aac -b:a 32k \
  -metadata:s:a:0 language=fre -metadata:s:a:0 title=Français \
  -metadata:s:a:1 language=eng -metadata:s:a:1 title=English \
  "$movie/E2E Movie (2024).mkv"

cat > "$movie/E2E Movie (2024).fr.srt" <<'EOF'
1
00:00:01,000 --> 00:00:04,000
Première réplique E2E

2
00:00:05,000 --> 00:00:08,000
Deuxième réplique E2E

3
00:00:09,000 --> 00:00:12,000
Troisième réplique E2E
EOF

cat > "$movie/E2E Movie (2024).nfo" <<'EOF'
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<movie>
  <title>E2E Movie</title>
  <year>2024</year>
  <plot>Film de test de la suite E2E Android.</plot>
  <actor>
    <name>Ada Example</name>
    <role>Lead</role>
  </actor>
</movie>
EOF

# NFO locaux : titres stables, sans dépendre des métadonnées internet.
movie_nfo() { # <fichier> <titre> <année>
  printf '<?xml version="1.0" encoding="UTF-8"?>\n<movie><title>%s</title><year>%s</year></movie>\n' "$2" "$3" >"$1"
}
episode_nfo() { # <fichier> <titre> <épisode>
  printf '<?xml version="1.0" encoding="UTF-8"?>\n<episodedetails><title>%s</title><season>1</season><episode>%s</episode></episodedetails>\n' "$2" "$3" >"$1"
}

video "$OUT/movies/Alpha Test (2020)/Alpha Test (2020).mp4" 5 300
movie_nfo "$OUT/movies/Alpha Test (2020)/Alpha Test (2020).nfo" "Alpha Test" 2020
video "$OUT/movies/Zulu Test (2021)/Zulu Test (2021).mp4" 5 350
movie_nfo "$OUT/movies/Zulu Test (2021)/Zulu Test (2021).nfo" "Zulu Test" 2021

# 28 films de remplissage (1 s, un seul fichier copié) : l'index alphabétique
# de la bibliothèque n'apparaît qu'à partir de 30 éléments.
video "$OUT/filler.mp4" 1 200
for i in $(seq -w 1 28); do
  dir="$OUT/movies/Filler $i (2000)"
  mkdir -p "$dir"
  cp "$OUT/filler.mp4" "$dir/Filler $i (2000).mp4"
  movie_nfo "$dir/Filler $i (2000).nfo" "Filler $i" 2000
done
rm "$OUT/filler.mp4"

show="$OUT/shows/E2E Show"
printf '<?xml version="1.0" encoding="UTF-8"?>\n<tvshow><title>E2E Show</title><year>2024</year></tvshow>\n' >"$show/tvshow.nfo"
video "$show/Season 01/E2E Show S01E01.mp4" 45 500
episode_nfo "$show/Season 01/E2E Show S01E01.nfo" "E2E Pilot" 1
video "$show/Season 01/E2E Show S01E02.mp4" 45 550
episode_nfo "$show/Season 01/E2E Show S01E02.nfo" "E2E Second Episode" 2

# Album : trois pistes MP3 taguées, paroles synchronisées pour la première.
album="$OUT/music/E2E Artist/E2E Album"
n=1
for title in "First Track" "Second Track" "Third Track"; do
  "${FF[@]}" -f lavfi -i "sine=frequency=$((300 + n * 100)):duration=90" \
    -c:a libmp3lame -b:a 32k -id3v2_version 3 \
    -metadata title="$title" -metadata artist="E2E Artist" \
    -metadata album_artist="E2E Artist" -metadata album="E2E Album" \
    -metadata track="$n/3" -metadata date=2024 \
    "$album/0$n - $title.mp3"
  n=$((n + 1))
done

# Pochette, comme tout vrai album (offline/06-stalled-artwork en a besoin :
# sans image, aucune requête d'image à bloquer).
"${FF[@]}" -f lavfi -i "color=c=teal:size=300x300" -frames:v 1 "$album/cover.jpg"

cat > "$album/01 - First Track.lrc" <<'EOF'
[ar:E2E Artist]
[ti:First Track]
[00:01.00]E2E lyric line one
[00:04.00]E2E lyric line two
[00:07.00]E2E lyric line three
EOF
