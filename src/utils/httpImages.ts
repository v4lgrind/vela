/**
 * Android's WebView refuses `http://` images from an IP address on our https page, even with
 * allowMixedContent (measured on WebView 143; fetch is allowed). Capacitor's own native relay loads them.
 * Returns a function that stops listening.
 */
export function relayHttpImages(): () => void {
  const relay = (event: Event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.src.startsWith('http://') || img.src.startsWith(location.origin)) return;
    // Not a failure yet for the component showing the image.
    event.stopImmediatePropagation();
    img.src = `${location.origin}/_capacitor_http_interceptor_?u=${encodeURIComponent(img.src)}`;
  };
  // Capture: image errors do not bubble.
  window.addEventListener('error', relay, true);
  return () => window.removeEventListener('error', relay, true);
}
