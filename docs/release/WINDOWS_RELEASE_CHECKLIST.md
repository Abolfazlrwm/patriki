# Windows promotion checklist

**Internal build gates:** review a clean tree and pinned dependencies; run server/engine/browser gates with real test services; build the default bundle without `account-lab`; compare package, Rust, About and installer versions; verify installer signature state and SHA-256; test an installed copy from outside its source tree, reinstall and uninstall. Keep results and limitations in [RELEASE_EVIDENCE.md](RELEASE_EVIDENCE.md).

**Before external distribution:** qualify supported stock OS versions, repair/missing runtime, standard-user enterprise restrictions, real version-to-version upgrades, independent binary/dependency review, screen-reader and scaling checks; approve signing or an explicit unsigned distribution policy. Confirm privacy text and that installed menus still match the published feature matrix. Never ship the loopback lab binary.

**Before any public account service:** resolve Q-08, Q-11, Q-13, Q-14, ownership and email delivery; prove secure TLS endpoint binding, live revocation, restore, sender operation and abuse control. Review Q-16 and resource limits. Keep default registration off until approval. Do not create release tags, upload artifacts or push without authorization.
