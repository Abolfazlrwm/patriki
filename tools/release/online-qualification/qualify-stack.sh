#!/usr/bin/env bash
# Disposable qualification only. Never upload inbox contents, CA keys or secrets.
set -euo pipefail
mode=${1:-browser}
case "$mode" in
  browser) ;;
  native)
    [[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted && "${RUNNER_OS:-}" == Linux ]]
    test -x "${QA_NATIVE_EXE:?Specify the installed package executable}"
    dpkg-query -S -- "$QA_NATIVE_EXE" >/dev/null
    ;;
  *) echo 'Use browser or native qualification' >&2; exit 2 ;;
esac
trusted_fixture=''
export PATRIKI_SECRETS_DIR="$RUNNER_TEMP/patriki-secrets" QA_BROWSER_HOME="$RUNNER_TEMP/patriki-qa-browser"
export QA_HTTPS_PORT=14443 QA_IMAP_PORT=14993 PATRIKI_ORIGIN=https://127.0.0.1:14443
mkdir -m 700 "$PATRIKI_SECRETS_DIR"
for key in db_owner db_api redis_password jwt_key; do openssl rand -hex 32 > "$PATRIKI_SECRETS_DIR/$key"; done
compose=(docker compose -f infrastructure/docker/compose.online.yml -f tools/release/online-qualification/compose.qualification.yml -p patriki-ci-online)
cleanup() {
  local result=$?
  trap - EXIT
  if (( result != 0 )); then
    # Counts only: never read message bodies/tokens or dump raw service logs.
    set +e
    printf 'MTA queue entries: '; "${compose[@]}" exec -T mail postqueue -j | wc -l
    "${compose[@]}" logs --no-color mail | awk '/status=sent/{sent++} /status=deferred/{deferred++} /status=bounced/{bounced++} /SASL.*authentication failed/{auth++} END{printf "MTA sent=%d deferred=%d bounced=%d auth_failures=%d\n",sent,deferred,bounced,auth}'
    "${compose[@]}" logs --no-color api | awk '/Recovery handoff failed/{failed++} END{printf "API failed handoffs=%d\n",failed}'
    "${compose[@]}" exec -T postgres psql -XAtq -U patriki_owner -d patriki -c "SELECT 'credential rows / pending proofs / verified: ' || count(*) || '/' || count(verification_hash) || '/' || count(email_verified_at) FROM email_credentials"
  fi
  if [[ -n "$trusted_fixture" ]]; then
    sudo rm -- "$trusted_fixture"
    sudo update-ca-certificates --fresh >/dev/null
  fi
  "${compose[@]}" down --volumes
  rm -rf "$PATRIKI_SECRETS_DIR" "$QA_BROWSER_HOME"
  exit "$result"
}
trap cleanup EXIT
bash tools/release/online-qualification/prepare-tls.sh
export NODE_EXTRA_CA_CERTS="$PATRIKI_SECRETS_DIR/ca.crt"
"${compose[@]}" up --build -d
curl --cacert "$NODE_EXTRA_CA_CERTS" --retry 8 --retry-all-errors --retry-max-time 50 --max-time 5 -fsS "$PATRIKI_ORIGIN/api/health/ready" | jq -e '.status=="ready"'
curl --cacert "$NODE_EXTRA_CA_CERTS" -fsS "$PATRIKI_ORIGIN/api/games" | jq -e '.games | length == 17'
curl --cacert "$NODE_EXTRA_CA_CERTS" -fsS "$PATRIKI_ORIGIN/" | grep -q 'id="root"'
for user in alice bob; do
  "${compose[@]}" exec -T "inbox-$user" python3 /qualification/read-mailbox.py "$user" --probe | grep -qx OK
done
# Isolate transport configuration from app issuance. This message contains no code
# and cannot verify an account. The later UI test still needs two real delivered proofs.
printf 'From: sender@patriki-qa.test\nTo: alice@patriki-qa.test\nSubject: Patriki transport readiness\n\nNon-secret transport check.\n' | "${compose[@]}" exec -T api /usr/bin/msmtp -i -t
"${compose[@]}" exec -T inbox-alice python3 /qualification/read-mailbox.py alice --transport | grep -qx OK
echo 'PASS production container SMTP/TLS handoff -> delivered message in authenticated IMAPS inbox (not account verification).'
if [[ "$mode" == native ]]; then
  # This CA's private key has already been destroyed. Trust only on this disposable
  # hosted Linux job, remove on exit, and keep TLS checking enabled in the real shell.
  ca_path="/usr/local/share/ca-certificates/patriki-job-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}.crt"
  test ! -e "$ca_path" && test ! -e "$PATRIKI_SECRETS_DIR/ca.key"
  sudo install -m 0644 "$PATRIKI_SECRETS_DIR/ca.crt" "$ca_path"
  trusted_fixture=$ca_path
  sudo update-ca-certificates >/dev/null
  /usr/bin/python3 tools/release/online-qualification/native-pair.py
  mapfile -t rooms < "$PATRIKI_SECRETS_DIR/qualified-native-rooms"
  test "${#rooms[@]}" = 2 && test "${rooms[0]}" != "${rooms[1]}"
  for room in "${rooms[@]}"; do
    "${compose[@]}" exec -T postgres psql -XqAt -v ON_ERROR_STOP=1 -v room="$room" -U patriki_owner -d patriki <<'SQL' | grep -qx t
WITH matches AS (SELECT id FROM game_sessions WHERE room_id=:'room'::uuid)
SELECT (SELECT count(*) FROM rooms WHERE id=:'room'::uuid AND game_id='connect-four' AND visibility='public')=1
  AND (SELECT count(*) FROM matches)=1
  AND (SELECT count(*) FROM match_results WHERE session_id IN (SELECT id FROM matches) AND verified_by='server' AND NOT rated AND move_count=7)=1
  AND (SELECT count(*) FROM game_actions WHERE session_id IN (SELECT id FROM matches))=7
  AND (SELECT count(DISTINCT action_id) FROM game_actions WHERE session_id IN (SELECT id FROM matches))=7
  AND (SELECT count(*) FROM rating_history)=0
  AND (SELECT count(*) FROM email_credentials WHERE email_verified_at IS NOT NULL)=2;
SQL
  done
  echo 'PASS installed Linux pair: two different public games, both rendered boards at every move, same-seat recovery in game two, fourteen unique moves, two server results and no rating writes.'
else
pnpm --filter @patriki/web exec playwright test --config playwright.qualification.config.ts
mapfile -t ids < "$PATRIKI_SECRETS_DIR/qualified-sessions"
test "${#ids[@]}" = 2 && test "${ids[0]}" != "${ids[1]}"
"${compose[@]}" exec -T postgres psql -XqAt -v ON_ERROR_STOP=1 -v public_id="${ids[0]}" -v ranked_id="${ids[1]}" -U patriki_owner -d patriki <<'SQL' | grep -qx t
SELECT
  (SELECT count(*) FROM match_results WHERE session_id = :'public_id'::uuid AND NOT rated AND verified_by='server' AND move_count=7)=1
  AND (SELECT count(*) FROM match_results WHERE session_id = :'ranked_id'::uuid AND rated AND verified_by='server' AND move_count=7)=1
  AND (SELECT count(*) FROM game_actions WHERE session_id IN (:'public_id'::uuid,:'ranked_id'::uuid))=14
  AND (SELECT count(DISTINCT (session_id,action_id)) FROM game_actions WHERE session_id IN (:'public_id'::uuid,:'ranked_id'::uuid))=14
  AND (SELECT count(*) FROM rating_history WHERE session_id=:'public_id'::uuid)=0
  AND (SELECT count(*) FROM rating_history WHERE session_id=:'ranked_id'::uuid AND rating_after>1500)=1
  AND (SELECT count(*) FROM rating_history WHERE session_id=:'ranked_id'::uuid AND rating_after<1500)=1
  AND (SELECT count(*) FROM rating_history)=2
  AND (SELECT count(*) FROM email_credentials WHERE email_verified_at IS NOT NULL)=2;
SQL
echo 'PASS database: 2 verified mailbox owners, 2 single server results, 14 unique actions, 0 public rating writes and 2 ranked rating writes.'
fi
"${compose[@]}" exec -T postgres psql -U patriki_owner -d patriki -Atc "SELECT NOT (rolsuper OR rolcreatedb OR rolcreaterole) FROM pg_roles WHERE rolname='patriki_api'" | grep -qx t
"${compose[@]}" exec -T postgres psql -U patriki_owner -d patriki -Atc "SELECT NOT has_table_privilege('patriki_api','_prisma_migrations','UPDATE') AND NOT has_table_privilege('patriki_api','match_results','DELETE') AND has_table_privilege('patriki_api','match_results','INSERT')" | grep -qx t
"${compose[@]}" exec -T postgres psql -U patriki_owner -d patriki -v ON_ERROR_STOP=1 <<'SQL'
WITH player AS (
  INSERT INTO users(kind,updated_at) VALUES ('guest',now()) RETURNING id
) INSERT INTO user_profiles(user_id,display_name,updated_at)
  SELECT id,'restore-proof',now() FROM player;
SQL
dump="$RUNNER_TEMP/patriki-ci-restore.dump"
"${compose[@]}" exec -T postgres pg_dump -Fc -U patriki_owner patriki > "$dump"
"${compose[@]}" exec -T postgres createdb -U patriki_owner patriki_restore_test
"${compose[@]}" exec -T postgres pg_restore --exit-on-error --no-owner -U patriki_owner -d patriki_restore_test < "$dump"
for db in patriki patriki_restore_test; do
  "${compose[@]}" exec -T postgres psql -U patriki_owner -d "$db" -Atc "SELECT user_id, display_name FROM user_profiles WHERE display_name='restore-proof'; SELECT count(*) FROM games WHERE enabled; SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL" > "$RUNNER_TEMP/$db-proof"
done
cmp "$RUNNER_TEMP/patriki-proof" "$RUNNER_TEMP/patriki_restore_test-proof"
rm -- "$dump"
