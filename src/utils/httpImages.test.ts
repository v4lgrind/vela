import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { relayHttpImages } from './httpImages';

const PROXY = `${location.origin}/_capacitor_http_interceptor_?u=`;
const POSTER = 'http://192.168.0.20:8096/Items/1/Images/Primary?maxWidth=240&tag=a';

describe('relayHttpImages', () => {
  let stop: () => void;
  let img: HTMLImageElement;
  const onError = vi.fn();

  beforeEach(() => {
    onError.mockClear();
    stop = relayHttpImages();
    img = document.body.appendChild(document.createElement('img'));
    img.addEventListener('error', onError);
  });
  afterEach(() => {
    stop();
    img.remove();
  });

  it('loads a refused http image through the native relay, without telling the component', () => {
    img.src = POSTER;
    img.dispatchEvent(new Event('error'));
    expect(img.src).toBe(PROXY + encodeURIComponent(POSTER));
    expect(onError).not.toHaveBeenCalled();
  });

  it('lets the component know when the relay fails too', () => {
    img.src = POSTER;
    img.dispatchEvent(new Event('error'));
    const relayed = img.src;
    img.dispatchEvent(new Event('error'));
    expect(img.src).toBe(relayed);
    expect(onError).toHaveBeenCalledOnce();
  });

  it('leaves https images alone', () => {
    img.src = 'https://jf.example/poster.jpg';
    img.dispatchEvent(new Event('error'));
    expect(img.src).toBe('https://jf.example/poster.jpg');
    expect(onError).toHaveBeenCalledOnce();
  });
});
