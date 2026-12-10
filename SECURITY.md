# Security Policy

## Reporting a vulnerability

Please do not open a public issue for a vulnerability.

Use GitHub's private reporting: https://github.com/nirholas/kol-quest/security/advisories/new

You will get an acknowledgement within 3 business days and a status update within 10. Fixes ship in the next release with credit to the reporter unless you prefer otherwise.

## Scope

In scope: this repository's code and its documented configuration. Out of scope: third-party services it talks to, and findings that need a compromised machine or a leaked key.

## Supported versions

The latest release (or the default branch when there are no releases) receives fixes.

<!-- pq-crypto:start -->
## Cryptography and post-quantum readiness

Reviewed 2026-12-10 against NIST FIPS 203 (ML-KEM), FIPS 204 (ML-DSA) and FIPS 205 (SLH-DSA), NIST IR 8547 and NSA CNSA 2.0.

| Area | What this repository uses | Quantum status |
|---|---|---|
| Transport (Node.js) | TLS comes from the OpenSSL bundled with Node. Run it on Node 24 LTS, or Node 22.20 or later. | Node 22.20+ and 24.5+ bundle OpenSSL 3.5, which offers the hybrid X25519MLKEM768 key exchange (X25519 plus ML-KEM-768, FIPS 203) by default. Node 18 and 20 are end of life and bundle OpenSSL 3.0, which cannot negotiate it. |
| Wallet sign-in (Solana) | `site/lib/solana-auth-plugin.ts` verifies Ed25519 wallet signatures with tweetnacl. The server only verifies, the wallet holds the key. The nonce is 16 bytes from `crypto.randomBytes`, single use, and expires after 5 minutes. | Quantum-vulnerable, on the NIST IR 8547 dates for EdDSA. Verification of a third-party wallet signature cannot be given a co-signature; it follows Solana's own protocol migration. |
| Wallet sign-in (EVM) | `site/lib/auth.ts` runs Sign-In with Ethereum (EIP-4361) through better-auth. Nonces come from `crypto.randomBytes(16)` and signatures are verified with ethers (secp256k1 ECDSA recovery). | Quantum-vulnerable, on the IR 8547 dates for ECDSA. It follows Ethereum's account migration. |
| API keys | `site/app/api/keys/route.ts` issues keys of 32 random bytes from `crypto.getRandomValues` and stores only a SHA-256 digest. | Safe. 256-bit random keys and SHA-256 keep their margin against quantum search. |
| Cache keys | `site/lib/cache/keys.ts` derives cache keys from a SHA-256 digest of the request (128 bits kept). It was a 48-bit MD5 prefix before, too short to rule out a deliberate collision between two requests. | Safe. |
| Avatar file names | `site/scripts/download-avatars.js` names a downloaded image by the MD5 of its URL. It is a local file name on the developer's machine, not a security check, and existing downloads depend on the names. | Not a security use. |

Dates that apply: NIST IR 8547 (final, October 2026) deprecates quantum-vulnerable signatures and key establishment (RSA, ECDSA, EdDSA, ECDH) after 2030 and disallows them after 2035, and disallows 112-bit symmetric ciphers in 2030. CNSA 2.0 requires quantum-resistant algorithms in new US National Security System acquisitions from 2027-01-01. AES-256 and SHA-256 or stronger keep their security margin against quantum search.

Report a weakness in this section the same way as any other vulnerability. To re-run the scan: `node scripts/pq-scan.mjs <path-to-this-repo>` from [nirholas/three.ws](https://github.com/nirholas/three.ws).
<!-- pq-crypto:end -->
