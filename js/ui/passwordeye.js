import { COPY } from './copy.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const EYE_PATH = 'M1.5 9C3.6 5.2 6.1 3.5 9 3.5S14.4 5.2 16.5 9C14.4 12.8 11.9 14.5 9 14.5S3.6 12.8 1.5 9Z'; // open eye outline, 18 unit box
const SLASH_PATH = 'M3 15.5L15 2.5'; // stroke through the eye while shown

function eyeIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 18 18');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('aria-hidden', 'true');
  const shape = (d, className) => {
    const path = document.createElementNS(SVG_NS, d === null ? 'circle' : 'path');
    if (d === null) {
      path.setAttribute('cx', '9');
      path.setAttribute('cy', '9');
      path.setAttribute('r', '2.4');
    } else path.setAttribute('d', d);
    path.setAttribute('class', className);
    svg.append(path);
  };
  shape(EYE_PATH, 'eye-outline');
  shape(null, 'eye-pupil');
  shape(SLASH_PATH, 'eye-slash');
  return svg;
}

// A password input with a show or hide button inside its right edge
export function withEye(input) {
  const wrap = document.createElement('span');
  wrap.className = 'password-wrap';
  const eye = document.createElement('button');
  eye.type = 'button';
  eye.className = 'password-eye';
  const set = (shown) => {
    input.type = shown ? 'text' : 'password';
    eye.setAttribute('aria-pressed', String(shown));
    eye.setAttribute('aria-label', shown ? COPY.passwordHide : COPY.passwordShow);
    eye.title = shown ? COPY.passwordHide : COPY.passwordShow;
  };
  eye.append(eyeIcon());
  // The caret stays where it was while typing
  eye.addEventListener('pointerdown', (event) => event.preventDefault());
  eye.addEventListener('click', (event) => {
    event.preventDefault();
    set(input.type === 'password');
    if (document.activeElement !== input) input.focus();
  });
  set(false);
  wrap.append(input, eye);
  return wrap;
}
