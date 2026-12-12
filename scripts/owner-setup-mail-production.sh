#!/usr/bin/env bash

set -euo pipefail

if [[ -t 1 ]] && command -v tput >/dev/null 2>&1 && [[ "$(tput colors 2>/dev/null || echo 0)" -ge 8 ]]; then
  BOLD=$(tput bold); DIM=$(tput dim); RESET=$(tput sgr0)
  BLUE=$(tput setaf 4); GREEN=$(tput setaf 2); YELLOW=$(tput setaf 3)
else
  BOLD=""; DIM=""; RESET=""; BLUE=""; GREEN=""; YELLOW=""
fi

TOTAL_STAGES=0

_STAGE_INDEX=0
ENV_FILE="${ENV_FILE:-.env}"
WRITTEN_ENV=()
WRITTEN_SECRET=()
SKIPPED=()

_clear() {
  [[ -t 1 ]] || return 0
  if command -v tput >/dev/null 2>&1 && tput clear 2>/dev/null; then return 0; fi
  printf '\033[2J\033[3J\033[H'
}

banner() {
  _clear
  printf '\n%s%s  %s%s\n' "$BOLD" "$BLUE" "$1" "$RESET"
  printf '%s  %s stages%s\n\n' "$DIM" "$TOTAL_STAGES" "$RESET"
  printf '%s  You drive the browser; this wizard tells you exactly what to do and\n' "$DIM"
  printf '  captures the values you copy back. Stop any time with Ctrl-C and re-run\n'
  printf '  later, since it remembers values already saved.%s\n' "$RESET"
  pause "Ready to start?"
}

stage() {
  _clear
  _STAGE_INDEX=$((_STAGE_INDEX + 1))
  printf '\n%s%s▸ Stage %s/%s · %s%s\n' \
    "$BOLD" "$BLUE" "$_STAGE_INDEX" "$TOTAL_STAGES" "$1" "$RESET"
}

say()  { printf '  %s\n' "$1"; }
step() { printf '  %s•%s %s\n' "$BLUE" "$RESET" "$1"; }
note() { printf '  %s%s%s\n' "$DIM" "$1" "$RESET"; }
warn() { printf '  %s⚠ %s%s\n' "$YELLOW" "$1" "$RESET"; }

open_url() {
  local url="$1"
  printf '  %s↗ opening%s %s\n' "$GREEN" "$RESET" "$url"
  { if   command -v wslview     >/dev/null 2>&1; then wslview "$url"
    elif command -v explorer.exe >/dev/null 2>&1; then explorer.exe "$url"
    elif command -v xdg-open    >/dev/null 2>&1; then xdg-open "$url"
    elif command -v open        >/dev/null 2>&1; then open "$url"
    else false; fi
  } >/dev/null 2>&1 || warn "couldn't open a browser, so visit it manually: $url"
}

pause() {
  printf '  %s%s%s ' "$DIM" "${1:-Press Enter to continue}" "$RESET"
  read -r _ || true
}

confirm() {
  local reply=""
  printf '  %s? %s [y/N] ' "$YELLOW" "$1"
  read -r reply || true
  [[ "$reply" =~ ^[Yy] ]]
}

_existing() {
  [[ -f "$ENV_FILE" ]] || return 1
  local line value sq="'\\''"; line=$(grep -E "^${1}=" "$ENV_FILE" | tail -n1) || return 1
  value="${line#*=}"
  if [[ "$value" == \'*\' ]]; then value="${value:1:${#value}-2}"; value="${value//"$sq"/\'}"
  elif [[ "$value" == \"*\" ]]; then
    value="${value:1:${#value}-2}"
    [[ "$value" == *[\\\$\"]* ]] && return 1
  fi
  printf '%s' "$value"
}

ask() {
  local key="$1" prompt="$2" current input s=$'\001' e=$'\002' p rc=0
  current=$(_existing "$key" || true)
  p="  $s$BOLD$e$prompt$s$RESET$e "
  [[ -n "$current" ]] && p+="$s$DIM$e[Enter keeps current]$s$RESET$e "
  read -e -r -p "$p" input || rc=1
  if (( rc )) && [[ -z "$input" ]]; then return 1; fi
  [[ -z "$input" && -n "$current" ]] && input="$current"
  printf -v "$key" '%s' "$input"
}

ask_secret() {
  local key="$1" prompt="$2" current input rc=0
  current=$(_existing "$key" || true)
  if [[ -n "$current" ]]; then
    printf '  %s%s%s %s[Enter keeps current]%s ' "$BOLD" "$prompt" "$RESET" "$DIM" "$RESET"
  else
    printf '  %s%s%s ' "$BOLD" "$prompt" "$RESET"
  fi
  read -rs input || rc=1
  printf '\n'
  if (( rc )) && [[ -z "$input" ]]; then return 1; fi
  [[ -z "$input" && -n "$current" ]] && input="$current"
  printf -v "$key" '%s' "$input"
}

write_env() {
  local key="$1" value="$2" tmp sq="'\\''"
  [[ -e "$ENV_FILE" ]] || (umask 077 && : > "$ENV_FILE")
  tmp=$(mktemp)
  grep -vE "^${key}=" "$ENV_FILE" > "$tmp" || true
  printf "%s='%s'\n" "$key" "${value//\'/$sq}" >> "$tmp"
  cat "$tmp" > "$ENV_FILE"
  rm -f "$tmp"
  printf -v "$key" '%s' "$value"
  WRITTEN_ENV+=("$key")
  printf '  %s✓ wrote%s %s → %s\n' "$GREEN" "$RESET" "$key" "$ENV_FILE"
}

set_env_var() {
  local name="$1" value="$2"
  if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
    if gh variable set "$name" --env production --body "$value" >/dev/null 2>&1; then
      printf '  %s✓ set%s variable %s in the GitHub Environment production\n' "$GREEN" "$RESET" "$name"
      return
    fi
  fi
  SKIPPED+=("GitHub variable $name in the Environment production (run: gh variable set $name --env production --body <value>)")
  warn "skipped variable $name, gh not ready; set it later"
}

set_secret() {
  local name="$1" value="$2"
  if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
    if printf '%s' "$value" | gh secret set "$name" >/dev/null 2>&1; then
      WRITTEN_SECRET+=("$name")
      printf '  %s✓ set%s GitHub secret %s\n' "$GREEN" "$RESET" "$name"
      return
    fi
  fi
  SKIPPED+=("GitHub secret $name (set it manually: gh secret set $name)")
  warn "skipped GitHub secret $name: gh not ready; set it later"
}

set_var() {
  local name="$1" value="$2"
  if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
    if gh variable set "$name" --body "$value" >/dev/null 2>&1; then
      printf '  %s✓ set%s GitHub variable %s\n' "$GREEN" "$RESET" "$name"
      return
    fi
  fi
  SKIPPED+=("GitHub variable $name")
  warn "skipped GitHub variable $name, gh not ready; set it later"
}

finish() {
  _clear
  printf '\n%s%s  ✓ Setup complete%s\n' "$BOLD" "$GREEN" "$RESET"
  (( ${#WRITTEN_ENV[@]} ))    && note "wrote ${#WRITTEN_ENV[@]} value(s) to $ENV_FILE: ${WRITTEN_ENV[*]}"
  (( ${#WRITTEN_SECRET[@]} )) && note "set ${#WRITTEN_SECRET[@]} GitHub secret(s): ${WRITTEN_SECRET[*]}"
  if (( ${#SKIPPED[@]} )); then
    printf '\n'; warn "still to do by hand:"
    for s in "${SKIPPED[@]}"; do note "  - $s"; done
  fi
  printf '\n'
}

run_wizard() {

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROD_URL="https://mail.gggfox.com"
STAGING_URL="https://staging.mail.gggfox.com"
DOMAIN="gggfox.com"
CONVEX_CLI="convex@1.51.1"
PROD_CI_FILE="secrets/prod.ci.enc.yaml"
CONVEX_DEPLOYMENT_NAME=""
CONVEX_SITE=""
WEBHOOK_URL=""

cd "$REPO"

convex_env() { npx -y "$CONVEX_CLI" env "$@" --deployment "$CONVEX_DEPLOYMENT_NAME"; }

env_names() { convex_env list --names-only 2>/dev/null | sed 's/=.*//' | sort; }

has_name() { env_names | grep -qx "$1"; }

show_names() {
  local name
  for name in "$@"; do
    if has_name "$name"; then printf '  %s✓%s %s is set\n' "$GREEN" "$RESET" "$name"
    else printf '  %s✗%s %s is NOT set\n' "$YELLOW" "$RESET" "$name"; fi
  done
}

retry() {
  local try
  for try in 1 2 3; do "$@" && return 0; done
  warn "three tries failed, stop"
  exit 1
}

pipe_secret() {
  local name="$1" prefix="$2" prompt="$3" value=""
  ask_secret value "$prompt" || return 1
  if [[ -z "$value" ]]; then warn "empty value, nothing set"; return 1; fi
  if [[ "$value" != "$prefix"* ]]; then
    warn "the value does not start with $prefix, nothing set"
    return 1
  fi
  printf '  length: %s, prefix: %s\n' "${#value}" "$prefix"
  printf '%s' "$value" | convex_env set "$name" >/dev/null
  value=""
  if has_name "$name"; then printf '  %s✓ set%s %s in %s\n' "$GREEN" "$RESET" "$name" "$CONVEX_DEPLOYMENT_NAME"
  else warn "$name is not in the list of names, check the Convex login"; return 1; fi
}

pipe_plain() {
  local name="$1" prompt="$2" value=""
  ask value "$prompt" || return 1
  if [[ -z "$value" ]]; then warn "empty value, nothing set"; return 1; fi
  printf '  length: %s\n' "${#value}"
  printf '%s' "$value" | convex_env set "$name" >/dev/null
  value=""
  has_name "$name" && printf '  %s✓ set%s %s\n' "$GREEN" "$RESET" "$name"
}

pipe_sops() {
  local name="$1" prefix="$2" prompt="$3" value=""
  ask_secret value "$prompt" || return 1
  if [[ -z "$value" ]]; then warn "empty value, nothing set"; return 1; fi
  if [[ -n "$prefix" && "$value" != "$prefix"* ]]; then
    warn "the value does not start with $prefix, nothing set"
    return 1
  fi
  printf '  length: %s\n' "${#value}"
  printf '%s' "$value" \
    | node -e 'process.stdin.on("data",(d)=>process.stdout.write(JSON.stringify(String(d))))' \
    | sops set --value-stdin "$PROD_CI_FILE" "[\"$name\"]"
  value=""
  printf '  %s✓ wrote%s %s in %s (ciphertext)\n' "$GREEN" "$RESET" "$name" "$PROD_CI_FILE"
}

health_sha() { curl -s --max-time 15 "$1/healthz" | sed -n 's/.*"sha" *: *"\([0-9a-f]*\)".*/\1/p'; }

TOTAL_STAGES=11

banner "Mail on production: first release to mail.gggfox.com"

stage "Check the tools, the logins and the rules"
say "This wizard changes ONE Convex deployment: the production one. It asks for its name in stage 3."
say "It prints names only. It never prints a value. It does not change staging."
say "Do these first: issue #19 (Google client), #20 (DNS A record), #22 (GitHub Environment production)."
for tool in npx dig curl gh sops node openssl; do
  if command -v "$tool" >/dev/null 2>&1; then printf '  %s✓%s %s found\n' "$GREEN" "$RESET" "$tool"; else warn "$tool is missing"; fi
done
if gh auth status >/dev/null 2>&1; then printf '  %s✓%s gh is signed in\n' "$GREEN" "$RESET"; else warn "gh is not signed in. YOU DO THIS: gh auth login"; fi
confirm "Did you finish #19, #20 and #22?" || { warn "Stop here. Finish them, then run this wizard again."; exit 1; }
pause "Press Enter to go on."

stage "Read-only checks: staging, DNS, GitHub Environment"
say "The wizard only reads here. It changes nothing."
printf '\n  Staging serves sha: %s\n' "$(health_sha "$STAGING_URL")"
printf '  A of mail.%s:\n    %s\n' "$DOMAIN" "$(dig +short A "mail.$DOMAIN" | tr '\n' ' ')"
printf '  MX of %s (want: receive.forge.rmta.net.):\n    %s\n' "$DOMAIN" "$(dig +short MX "$DOMAIN" | tr '\n' ' ')"
printf '  SPF, DKIM and DMARC:\n    %s\n    %s...\n    %s\n\n' \
  "$(dig +short TXT "send.$DOMAIN" | tr '\n' ' ')" \
  "$(dig +short TXT "resend._domainkey.$DOMAIN" | cut -c1-40)" \
  "$(dig +short TXT "_dmarc.$DOMAIN" | tr '\n' ' ')"
if [[ -z "$(dig +short A "mail.$DOMAIN")" ]]; then
  warn "mail.$DOMAIN has no A record. Finish issue #20 first."
  confirm "Go on anyway?" || exit 1
fi
if gh auth status >/dev/null 2>&1; then
  say "Variables of the GitHub Environment production (names only):"
  gh variable list --env production 2>/dev/null | cut -f1 | sed 's/^/    /' || true
fi
pause "Press Enter to go on."

stage "Production Convex deployment"
say "YOU DO THIS: the deployment is the production type in the project gggfox-mail."
open_url "https://dashboard.convex.dev"
step "Open the project gggfox-mail. Open the deployment of the type Production."
step "If the project has none, make it. Staging is another deployment in the same project."
step "Copy its name (words and a number, for example happy-animal-123)."
retry ask CONVEX_PROD_DEPLOYMENT "Type the production deployment name:"
CONVEX_DEPLOYMENT_NAME="$CONVEX_PROD_DEPLOYMENT"
if [[ ! "$CONVEX_DEPLOYMENT_NAME" =~ ^[a-z0-9-]+$ ]]; then warn "The name has wrong characters."; exit 1; fi
write_env CONVEX_PROD_DEPLOYMENT "$CONVEX_DEPLOYMENT_NAME"
CONVEX_SITE="https://${CONVEX_DEPLOYMENT_NAME}.convex.site"
WEBHOOK_URL="${CONVEX_SITE}/resend/webhook"
if env_names >/dev/null 2>&1; then
  say "Convex login works. Names in the production environment:"
  env_names | sed 's/^/    /'
else
  warn "Convex says no. YOU DO THIS: run  cd $REPO && npx $CONVEX_CLI login  then run this wizard again."
  exit 1
fi
note "Write this name in docs/runbooks/production-release.md when you merge the next pull request."
pause "Press Enter to go on."

stage "Plain names for the production environment"
say "These are not secrets. The app reads them in the Convex environment of production."
show_names APP_ENV SITE_URL ALLOWED_EMAIL MAIL_FROM GOOGLE_CLIENT_ID
if ! has_name APP_ENV; then
  printf '%s' "production" | convex_env set APP_ENV >/dev/null && say "set APP_ENV (production)"
fi
if ! has_name SITE_URL; then
  printf '%s' "$PROD_URL" | convex_env set SITE_URL >/dev/null && say "set SITE_URL ($PROD_URL)"
fi
has_name ALLOWED_EMAIL || { say "ALLOWED_EMAIL is the one account that may sign in."; retry pipe_plain ALLOWED_EMAIL "Type the allowed address:"; }
has_name MAIL_FROM || { say "MAIL_FROM is the sender address. It must be on $DOMAIN."; retry pipe_plain MAIL_FROM "Type the sender address on $DOMAIN:"; }
has_name GOOGLE_CLIENT_ID || { say "The client ID is in the Google Cloud console (issue #19)."; retry pipe_plain GOOGLE_CLIENT_ID "Paste the Google client ID:"; }
pause "Press Enter to go on."

stage "Google client secret and Better Auth secret"
say "YOU DO THIS: only you copy the Google secret."
if has_name GOOGLE_CLIENT_SECRET; then
  note "GOOGLE_CLIENT_SECRET is already set."
else
  open_url "https://console.cloud.google.com/apis/credentials"
  step "Open the OAuth client of issue #19. Check the redirect URI: ${PROD_URL}/api/auth/callback/google"
  step "Copy the client secret (starts with GOCSPX-)."
  retry pipe_secret GOOGLE_CLIENT_SECRET "GOCSPX-" "Paste the Google client secret:"
fi
if has_name BETTER_AUTH_SECRET; then
  note "BETTER_AUTH_SECRET is already set."
else
  say "The wizard makes a random key and sends it to Convex. You never see it."
  openssl rand -base64 48 | tr -d '\n' | convex_env set BETTER_AUTH_SECRET >/dev/null
  show_names BETTER_AUTH_SECRET
fi
pause "Press Enter to go on."

stage "Resend: domain, API key and webhook for production"
say "YOU DO THIS. Only you sign in. Nobody else does the sign-in or the 2FA."
open_url "https://resend.com/domains"
step "Open the domain $DOMAIN. Sending AND Receiving must show Verified."
confirm "Both are Verified?" || { warn "Stop here. Fix the domain, then run the wizard again."; exit 1; }
open_url "https://resend.com/api-keys"
step "Push Create API Key. Name: mail-production. Permission: Full access. Domain: $DOMAIN."
step "Copy the key (starts with re_). Do not reuse the staging key."
if has_name RESEND_API_KEY; then
  warn "RESEND_API_KEY is already set. Only go on if you want to replace it."
  if confirm "Replace it?"; then retry pipe_secret RESEND_API_KEY "re_" "Paste the Resend API key:"; fi
else
  retry pipe_secret RESEND_API_KEY "re_" "Paste the Resend API key:"
fi
open_url "https://resend.com/webhooks"
step "Push Add Webhook. Endpoint URL: $WEBHOOK_URL"
step "Events: email.received, email.sent, email.delivered, email.bounced, email.complained, email.failed."
step "Push Add. Open the new webhook. Copy the Signing Secret (starts with whsec_)."
note "The staging webhook stays as it is. Production gets its own webhook and its own secret."
pause "Press Enter when you have the whsec_ value copied."
retry pipe_secret RESEND_WEBHOOK_SECRET "whsec_" "Paste the signing secret:"
show_names RESEND_API_KEY RESEND_WEBHOOK_SECRET GOOGLE_CLIENT_SECRET BETTER_AUTH_SECRET

stage "GitHub Environment production: variables"
say "These two variables are public URLs. The wizard sets them with gh. Only the Environment production gets them."
confirm "Set VITE_CONVEX_URL and VITE_CONVEX_SITE_URL now?" && {
  set_env_var VITE_CONVEX_URL "https://${CONVEX_DEPLOYMENT_NAME}.convex.cloud"
  set_env_var VITE_CONVEX_SITE_URL "$CONVEX_SITE"
}
say "YOU CHECK in GitHub: Settings, Environments, production. The branch rule must be main only."
open_url "https://github.com/Garzafox/mail/settings/environments"
pause "Press Enter to go on."

stage "Deploy key into the SOPS file"
say "The deploy key lets CI deploy the Convex functions. It goes into $PROD_CI_FILE as ciphertext."
say "This changes a file in the repository. You commit it in a pull request with the label owner-merge."
open_url "https://dashboard.convex.dev"
step "Open the production deployment. Open Settings, then Deploy keys. Make a key. Copy it (starts with prod:)."
if confirm "Write CONVEX_DEPLOY_KEY into $PROD_CI_FILE now?"; then
  retry pipe_sops CONVEX_DEPLOY_KEY "prod:" "Paste the deploy key:"
fi
say "DOKPLOY_API_KEY and DOKPLOY_APP_ID: set them the same way if the file still has PLACEHOLDER."
note "See docs/runbooks/rollback.md, Owner setup, Production, steps 2 to 5."
if confirm "Write DOKPLOY_API_KEY now?"; then retry pipe_sops DOKPLOY_API_KEY "" "Paste the Dokploy API key:"; fi
if confirm "Write DOKPLOY_APP_ID now?"; then retry pipe_sops DOKPLOY_APP_ID "" "Paste the Dokploy application ID:"; fi
SKIPPED+=("Commit $PROD_CI_FILE in a pull request with the label owner-merge, then merge it")
pause "Press Enter to go on."

stage "First release: Promote to production"
say "The wizard does not start the release. YOU start it, after the pull request with the SOPS file is merged."
step "Run: cd $REPO && gh workflow run promote-production.yml --ref main"
step "Or open GitHub, Actions, Promote to production, Run workflow."
step "Wait until the run is green. The health gate must pass."
step "After the first image exists, set the package mail to public (see docs/runbooks/production-release.md)."
pause "Press Enter when the run is green."
printf '  Production serves sha: %s\n' "$(health_sha "$PROD_URL")"
printf '  Staging serves sha:    %s\n' "$(health_sha "$STAGING_URL")"
confirm "Do both show the same sha?" || { warn "Stop. Read the failed run and docs/runbooks/rollback.md."; exit 1; }

stage "Turn on receiving (flag mail.ingest) and test it"
say "This sets FLAG_SET_MAIL_INGEST=true on production only. The kill switch is FLAG_KILL_MAIL_INGEST=1."
confirm "Turn receiving on?" || exit 1
printf '%s' "true" | convex_env set FLAG_SET_MAIL_INGEST >/dev/null
show_names FLAG_SET_MAIL_INGEST
code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 -X POST -H 'content-type: application/json' --data '{}' "$WEBHOOK_URL" || true)
say "Unsigned POST gives HTTP $code (want 401)."
[[ "$code" == "401" ]] || warn "Not 401. Check the secret and the flag before you go on."
say "TEST 1: YOU DO THIS."
step "From your Gmail, send a mail to your address on $DOMAIN. Subject: production receive."
open_url "$PROD_URL"
step "Sign in with Google. The mail must show in the inbox within a minute."
note "If not: Resend dashboard, Webhooks, your production endpoint, Logs."
confirm "You see the mail in the production inbox?" || { warn "Stop. Do not turn on sending. Use the kill switch if needed."; exit 1; }

stage "Turn on sending (flag mail.send) and test it"
say "This sets FLAG_SET_MAIL_SEND=true on production only. The kill switch is FLAG_KILL_MAIL_SEND=1."
has_name MAIL_FROM || { warn "MAIL_FROM is not set. Sending stays refused."; exit 1; }
confirm "Turn sending on?" || exit 1
printf '%s' "true" | convex_env set FLAG_SET_MAIL_SEND >/dev/null
show_names FLAG_SET_MAIL_SEND
say "TEST 2: YOU DO THIS."
step "In the production app, reply to the test mail to your Gmail."
step "Check that the status shows sent, then delivered."
step "In Gmail open the mail, then More, Show original. SPF, DKIM and DMARC must all say PASS."
confirm "The mail arrived and all three say PASS?" || warn "Not done. Read docs/runbooks/production-release.md, Kill switches."
_clear
show_names APP_ENV SITE_URL ALLOWED_EMAIL MAIL_FROM GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET BETTER_AUTH_SECRET RESEND_API_KEY RESEND_WEBHOOK_SECRET FLAG_SET_MAIL_INGEST FLAG_SET_MAIL_SEND
say "Next: tell the agent the production deployment name, so it records it in the runbook. Close the open owner issues."
pause "Press Enter to finish."

finish
}

run_wizard "$@"; exit
