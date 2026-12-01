# References

One line per source or library, with its license.

## Libraries (vendored in `vendor/`)

- three.js 0.185.1, rendering and OrbitControls, MIT. https://github.com/mrdoob/three.js (0.185.1 is the newest release that ships minified builds. `OrbitControls.js` has one edit: its import points at `./three.module.min.js`.)
- Rapier 3D compat build 0.21.0, rigid body physics, Apache-2.0. https://github.com/dimforge/rapier.js
- manifold-3d 3.5.5, manifold booleans for printable solids, Apache-2.0. https://github.com/elalish/manifold

## Server tools (dev dependency in `server/`, never loaded by the site)

- Wrangler 4.169.1, Cloudflare Workers and D1 command line tool and local runtime (workerd), MIT OR Apache-2.0. https://github.com/cloudflare/workers-sdk

## Fonts (in `fonts/`, license files beside them)

- Big Shoulders Display, wordmark and headings, SIL Open Font License 1.1. https://github.com/xotypeco/big_shoulders
- IBM Plex Sans, interface text, SIL Open Font License 1.1. https://github.com/IBM/plex
- IBM Plex Mono, numbers and drawing labels, SIL Open Font License 1.1. https://github.com/IBM/plex

## Icon

- Brick emoji (1F9F1) from Twemoji, graphics licensed CC-BY 4.0. https://github.com/jdecked/twemoji

## Methods

- Block stacking (book stacking) overhang, (1/2)(1 + 1/2 + ... + 1/n) block lengths, used as the textbook answer for the stability tests. Paterson and Zwick, "Overhang", American Mathematical Monthly 116 (2009), section 1 covers the classic harmonic stack.
- Rigid block equilibrium with compression-only contacts, solved as a linear program. Livesley, "Limit analysis of structures formed from rigid blocks", International Journal for Numerical Methods in Engineering 12 (1978).
- Binary STL layout (80 byte header, triangle count, 50 bytes per triangle, little endian). 3D Systems, "StereoLithography Interface Specification" (1989).
- Zip container with stored (uncompressed) entries. PKWARE, "APPNOTE.TXT, .ZIP File Format Specification", sections 4.3.7, 4.3.12 and 4.3.16.
- CRC-32 for zip entries, checked against the standard value 0xCBF43926 for "123456789". Williams, "A Painless Guide to CRC Error Detection Algorithms" (1993).
- Simplex method, phase one feasibility with Bland's rule against cycling. Chvatal, "Linear Programming" (1983), chapters 2 and 3.
- Catenary through two points with a given cable length (sinh relation and low point offset). Irvine, "Cable Structures" (1981), chapter 1.
- Signature lettering: the Hershey fonts (Script simplex `scripts`, Cursive `cursive`, Simplex Roman `futural`) by Dr. A. V. Hershey, U. S. National Bureau of Standards, in the James Hurt (Cognition, Inc.) format, from https://github.com/kamalmostafa/hershey-fonts. License: free for any use if the acknowledgement travels with the data and the data is not put in the NTIS format; the notice is in `vendor/hershey/NOTICE.txt` and at the top of each font file.
- PBKDF2 password stretching. Moriarty, Kaliski and Rusch, RFC 8018, "PKCS #5: Password-Based Cryptography Specification Version 2.1" (2017), section 5.2. Test vectors for PBKDF2-HMAC-SHA256 from Percival and Josefsson, RFC 7914, "The scrypt Password-Based Key Derivation Function" (2016), section 11.
- HMAC for the server pepper. Krawczyk, Bellare and Canetti, RFC 2104, "HMAC: Keyed-Hashing for Message Authentication" (1997).
- SHA-256 test value for "abc". NIST FIPS 180-2, "Secure Hash Standard" (2002), appendix B.1.
- Workers limits (10 ms CPU per request on the free plan) and D1 limits. Cloudflare developer docs, "Limits", https://developers.cloudflare.com/workers/platform/limits/ and https://developers.cloudflare.com/d1/platform/limits/
- Never reused row ids. SQLite documentation, "SQLite Autoincrement", https://www.sqlite.org/autoinc.html
