// Pause de SECONDS secondes (Maestro n'a pas de commande d'attente simple).
const end = Date.now() + Number(typeof SECONDS === 'undefined' ? 3 : SECONDS) * 1000;
while (Date.now() < end) { /* attente active */ }
