#!/usr/bin/env bash
# Disposable hosted runner ONLY. A private link with no router, default route or external DNS.
set -euo pipefail
[[ "$RUNNER_ENVIRONMENT" == github-hosted && "$RUNNER_OS" == Linux ]]
bridge=patriki-qa-lan
if ip link show "$bridge" >/dev/null 2>&1; then exit 1; fi
owned=()
cleanup() {
  local result=$?
  trap - EXIT
  set +e
  for ns in "${owned[@]}"; do sudo -n ip netns delete "$ns"; done
  sudo -n ip link delete "$bridge"
  exit "$result"
}
sudo -n ip link add "$bridge" type bridge mcast_snooping 0
trap cleanup EXIT
sudo -n ip link set "$bridge" up
for i in 0 1 2 3; do
  ns="patriki-ci-$i"
  sudo -n ip netns add "$ns"
  owned+=("$ns")
  sudo -n ip link add "qa-lan$i" type veth peer name "lan$i" netns "$ns"
  sudo -n ip link set "qa-lan$i" master "$bridge"
  sudo -n ip link set "qa-lan$i" up
  sudo -n ip -n "$ns" addr add "192.168.83.$((10 + i))/24" dev "lan$i"
  sudo -n ip -n "$ns" link set "lan$i" up
  sudo -n ip -n "$ns" link set lo up
  test -z "$(sudo -n ip -n "$ns" route show default)"
done
PATRIKI_LAN_NAMESPACES=1 PATRIKI_LAN_HOST_IP=192.168.83.10 node tools/release/qualify-lan.mjs
