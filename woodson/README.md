# Woodson Smashers Draft

Choose [Gen 9 Champions] NatDex Woodson Smashers Draft when challenging a player. Both teams bring six Pokémon at level 100. The battle timer is disabled. The validator uses Champions moves for available species and the simulator's National Dex fallback for species missing from Champions.

## Edit league rules

Run the following commands from the woodson directory with Node 24 on Linux. Generate a fresh editor before each round of changes.

```sh
node preview.mts --offline > woodson.html
```

Open the file in a browser. Search for a Pokémon, move, item or ability and select a row to toggle its league ban. Choose Download proposal. The file replaces all five lists. Check the diff against the current rules before publishing. The operator can also run `node preview.mts` and open http://127.0.0.1:4387/. Refreshing discards unsaved edits.

The offline editor has no publishing route. Only a trusted operator with access to this directory should run the publisher.

```sh
node publish.mts < proposed.json
```

The publisher checks each name against a fixed catalog and rejects extra fields, conflicting entries and raw league exports. It stores the previous rules under history before replacing live/rules.json. The validator reads a snapshot when it starts validating a team. The update does not change battles in progress.

To restore the previous revision, replace REVISION with the hash the publisher printed.

```sh
node publish.mts < history/REVISION.json
```

## Verify the format

Run `npm ci` and `node build` in the repository root. From woodson, run `node --test rules.test.mts validation.test.mts` with the original rules. After updating the simulator, review the output of `node choices.mts` and `node dex.mts` against the checked-in catalogs.

## Deploy

Save the dedicated connector token in tunnel.token in the repository root with mode 0600. Run `TUNNEL_UID=$(id -u) docker compose up -d --build` from the repository root. The game server has an internal network and a read-only mount for live rules. Caddy forwards requests for wsmashers.liambsullivan.com to the server. Set the Cloudflare published application to HTTP with proxy:8080 as the origin. The game uses the upstream Showdown client redirect. Keep the editor and the publisher private.

## Admin access

Visit https://wsmashers.liambsullivan.com/admin/ to sign in. The editor uses one-hour sessions. Publishing requires a matching revision. If another operator publishes first, refresh and review the changes again.

Run `npm ci` in woodson before running `node --test admin.test.mts`. The service reads two independently salted bcrypt hashes at startup. To provision them, use `umask 077` and run `node hash.mts USER_FILE PASSWORD_FILE > ../admin.hashes` with two one-use input files. Delete the inputs immediately and keep the hashes out of Git and the build context. The editor keeps the last 32 revisions in its history volume.
