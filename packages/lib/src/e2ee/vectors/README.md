# End-to-end encryption test vectors

Shared vectors between the web's encryption code (`packages/lib/src/e2ee`, ts-mls and @noble) and the server's Go client (`pkg/e2ee`), so that both clients prove they read what the other writes.

| File        | Made by                                                    | Checked by               |
|-------------|------------------------------------------------------------|--------------------------|
| `web.json`  | `pnpm --filter @busypeople/lib e2ee-vectors` (this folder) | the web, and the server  |
| `go.json`   | the server's `pkg/e2ee` (`go test -run TestGoVectors -args -update-vectors` there), copied from its `pkg/e2ee/testdata/go.json` by hand | the web, and the server  |

`vectors.test.ts` checks both: `web.json` must still open with the code as it is (no drift), and `go.json`, once it is here, must open too. Each repository keeps a copy of the other's file (the server's copy of `web.json` is `pkg/e2ee/testdata/web.json`); copy it again when the other side regenerates it.

Regenerate `web.json` when the encryption code changes, or when the format does. Every run makes new random keys, so the file always changes: commit it only for a reason.

## Format 1

```json
{
  "format": 1,
  "generator": "web@v1.9.0",
  "suite": "MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519",
  "vectors": [{ "kind": "…", "name": "…", "…": "…" }]
}
```

- `format`: 1. A reader refuses another value.
- `generator`: `web@<version>` or `server@<version>` (`dev` outside a release).
- `suite`: every MLS group of the file uses it.
- `vectors`: every kind below at least once. `name` is unique in the file, `<kind>/<what>`, so a failure names its vector.
- Bytes are base64url without padding. Note that the REST API carries the same bytes as standard, padded base64. Ids are UUID strings, numbers are JSON numbers.
- Each vector carries the inputs its check needs: the random keys and nonces used to make it don't matter.

The types are in `format.ts`, the checks in `check.ts`.

## Kinds

### `credential`

A device's MLS credential, signed by its user's signing key.

| Field                | What                                                    |
|----------------------|---------------------------------------------------------|
| `user_id`            | The user                                                |
| `signing_key`        | The user's signing public key (Ed25519)                 |
| `signing_key_secret` | Its secret key, the 32-byte seed                        |
| `device_key`         | The device's MLS signature public key (Ed25519)         |
| `credential`         | `BP-MLS-1` (ASCII, 8 bytes), the user id (16 bytes), the device key (32 bytes) |
| `signature`          | Ed25519 signature of `credential` by the signing key    |

Check: `credential` is built from `user_id` and `device_key` exactly; it reads back to them; `signing_key` is the public key of `signing_key_secret`; `signature` verifies. Another user id must not be trusted.

### `key_package`

A one-time key package, as a device uploads it.

| Field               | What                                                 |
|---------------------|------------------------------------------------------|
| `user_id`           | The device's user                                    |
| `device_key`        | The device's MLS signature public key                |
| `device_key_secret` | Its secret key, the 32-byte seed                     |
| `key_package`       | The MLS message, `mls_key_package` wire format       |

Check: the leaf's credential is a basic credential holding the `credential` layout above, for `user_id` and `device_key`, and its signature key is `device_key`. Then a group made by the checker adds it in a commit.

### `welcome` and `commit`

A device joins a chat's group from a welcome, then applies `commits` in order: the group it ends in. `welcome` vectors have no commits; `commit` vectors have the commits made after the welcome, the last one being the one under test (`commit/add`: a device added; `commit/remove`: a device removed).

| Field                 | What                                                          |
|-----------------------|---------------------------------------------------------------|
| `key_package`         | The joining device's key package (MLS message)                |
| `private_key_package` | Its private part: `init_private_key` (go-mls `InitKey`), `hpke_private_key` (`EncryptionKey`), `signature_private_key` (`SignatureKey`) |
| `welcome`             | The welcome (MLS message, `mls_welcome`); its ratchet tree is in its extension |
| `commits`             | The commits to apply after joining, in order (MLS messages, private or public) |
| `group_id`            | The group id: the chat id's 16 bytes                          |
| `epoch`               | The group's epoch at the end                                  |
| `members`             | The devices at the end, in leaf order: `leaf`, `user_id`, `device_key` |
| `read_key`            | The read key at the end                                       |

The read key is the MLS exporter of the epoch: label `busypeople chat read key`, context the group id, 32 bytes.

Check: join, apply the commits, then the group id, epoch, members and read key are the ones given.

### `sealed_message`

A private chat message, as the server stores it.

| Field               | What                                                         |
|---------------------|--------------------------------------------------------------|
| `chat_id`           | Bound: the chat                                              |
| `message_id`        | Bound: the message                                           |
| `epoch`             | Bound: the group's epoch (its generation is not bound)       |
| `read_key`          | The epoch's read key                                         |
| `sender_user_id`    | The sender (checked against the epoch's members, not bound)  |
| `sender_device_key` | The sending device's MLS signature public key                |
| `content`           | The content, as its JSON (`body`, `files`…)                  |
| `sealed`            | The sealed message                                           |

Layout of `sealed`: version `0x01`, nonce (12 bytes), then AES-256-GCM of the payload with `read_key`, its associated data being `BP-MSG-1` (ASCII), the chat id (16 bytes), the message id (16 bytes) and the epoch (8 bytes, big-endian). The payload is the device key (32 bytes), its Ed25519 signature (64 bytes) of the associated data followed by the content's UTF-8 JSON, then that JSON.

Check: it opens to `content` (compared as JSON values, keys in any order), signed by a member's device. With another message id, chat id or epoch, it must not open.

### `sealed_file`

A file of a private chat, encrypted with its own key.

| Field       | What                                                      |
|-------------|-----------------------------------------------------------|
| `file_key`  | The file's key (AES-256-GCM, 32 bytes)                    |
| `plaintext` | The file                                                  |
| `sealed`    | The nonce (12 bytes), then the ciphertext and its tag     |

Check: decrypting `sealed` gives `plaintext`.

### `backup_chunk`

A chunk of the key backup, and the backup key wrapped with the recovery key and with the master password.

| Field                    | What                                                     |
|--------------------------|----------------------------------------------------------|
| `backup_key`             | The backup key (AES-256-GCM, 32 bytes)                   |
| `chunk`                  | The sealed chunk: nonce (12 bytes), ciphertext and tag   |
| `entries`                | The JSON sealed in the chunk, bytes as `{"$b": "<standard base64>"}`: an identity entry `{"t": "identity", "secretKey", "version"}` and a chat's read keys `{"t": "epochs", "chat", "epochs": {"<epoch key>": {"key", "members": [{"deviceKey", "userId"}]}}}`; epoch keys are `"<epoch>"` in a group's first generation, `"<generation>:<epoch>"` after |
| `recovery_key`           | The recovery key (32 bytes)                              |
| `recovery_text`          | As the user keeps it: Crockford's base32, groups of 4 joined by `-` |
| `backup_key_by_recovery` | The backup key sealed with the recovery key (same layout as a chunk) |
| `password`               | The master password                                      |
| `argon2id`               | Its settings: `memory_kib`, `iterations`, `parallelism`, `salt` (low cost here) |
| `password_params`        | The settings as the server stores them: the UTF-8 JSON `{"m", "p", "salt", "t"}`, the salt in standard base64 |
| `password_key`           | argon2id (version 0x13, no secret, no associated data) of the password's UTF-8 bytes, 32 bytes |
| `backup_key_by_password` | The backup key sealed with `password_key`               |

Check: the recovery text reads back to the recovery key; both wraps open to the backup key; `password_params` holds the `argon2id` settings; the derivation gives `password_key`; the chunk opens to `entries` (compared as JSON values).

### `link_payload`

A device link: the code a new device shows, and what an existing one seals to it.

| Field             | What                                                     |
|-------------------|----------------------------------------------------------|
| `link_id`         | The link                                                 |
| `link_key`        | The link's X25519 public key                             |
| `link_key_secret` | Its secret key                                           |
| `code`            | The code shown: base64url without padding of the link id (16 bytes) and the link key (32 bytes) |
| `fingerprint`     | 12 digits, without the spaces the apps show: the first 6 bytes of SHA-256 of the link key, as a big-endian number, modulo 10¹², padded with zeros |
| `payload`         | What is sent (the user's signing secret key)             |
| `sealed`          | Version `0x01`, the sender's ephemeral X25519 key (32 bytes), nonce (12 bytes), then AES-256-GCM of the payload with the HKDF-SHA256 of the shared secret, salt the sender's key then the link key, info `busypeople e2ee device link v1`, 32 bytes |

Check: the code reads back to the link id and key; the fingerprint matches; `sealed` opens to `payload` with the link's secret key.

### `safety_code`

The safety code two users compare (the server's `SafetyCode` is the reference).

| Field             | What                                  |
|-------------------|---------------------------------------|
| `user_a`, `key_a` | A user and their signing public key   |
| `user_b`, `key_b` | The other                             |
| `code`            | 60 digits                             |

Check: computing it gives `code`, whichever order the users are given in.
