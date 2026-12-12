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
WRITTEN_ENV=()    # KEYs written to ENV_FILE this run
WRITTEN_SECRET=() # secret NAMEs set this run
SKIPPED=()        # things we couldn't do (e.g. gh missing)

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
    [[ "$value" == *[\\\$\"]* ]] && return 1   # escapes, $ or ": can't decode safely; ask again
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

REPO="/Users/gerardogalan/Code/mail"
CONVEX_DEPLOYMENT_NAME="precise-owl-491"
CONVEX_SITE="https://precise-owl-491.convex.site"
CONVEX_CLI="convex@1.51.1"
STAGING_URL="https://staging.mail.gggfox.com"
WEBHOOK_URL="${CONVEX_SITE}/resend/webhook"
DOMAIN="gggfox.com"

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

TOTAL_STAGES=9

banner "Mail on staging: receive and send with your own domain"

stage "Check the tools and the Convex login"
say "This wizard changes the Convex environment of ONE deployment: $CONVEX_DEPLOYMENT_NAME (staging)."
say "It prints names only. It never prints a value."
for tool in npx dig curl; do
  if command -v "$tool" >/dev/null 2>&1; then printf '  %s✓%s %s found\n' "$GREEN" "$RESET" "$tool"; else warn "$tool is missing"; fi
done
if env_names >/dev/null 2>&1; then
  say "Convex login works. Names in the staging environment:"
  env_names | sed 's/^/    /'
else
  warn "Convex says no. YOU DO THIS: run  cd $REPO && npx $CONVEX_CLI login  then run this wizard again."
  exit 1
fi
pause "Press Enter to go on."

stage "DNS check (read only, no change)"
say "The records of $DOMAIN must already exist. The wizard only reads them."
printf '\n  MX of %s (want: 10 receive.forge.rmta.net.):\n    %s\n' "$DOMAIN" "$(dig +short MX "$DOMAIN" | tr '\n' ' ')"
printf '  SPF of send.%s (want: v=spf1 ...):\n    %s\n' "$DOMAIN" "$(dig +short TXT "send.$DOMAIN" | tr '\n' ' ')"
printf '  DKIM resend._domainkey.%s (want: p=...):\n    %s...\n' "$DOMAIN" "$(dig +short TXT "resend._domainkey.$DOMAIN" | cut -c1-40)"
printf '  DMARC _dmarc.%s (want: v=DMARC1 ...):\n    %s\n' "$DOMAIN" "$(dig +short TXT "_dmarc.$DOMAIN" | tr '\n' ' ')"
printf '  A of staging.mail.%s:\n    %s\n\n' "$DOMAIN" "$(dig +short A "staging.mail.$DOMAIN" | tr '\n' ' ')"
if ! dig +short MX "$DOMAIN" | grep -q 'receive.forge.rmta.net'; then
  warn "The MX record is not the Resend host. Do NOT change an MX record before you check which mail works on $DOMAIN."
  confirm "Go on anyway?" || exit 1
fi
note "If a record is missing: AN AGENT CAN DO THIS FOR YOU in your signed-in Chrome (Playwriter, after your OK)."
note "It only ADDS a new record at Hostinger. It never edits or deletes a record. It never changes nameservers."
note "On 2026-12-12 all records were present. Nothing to add."
pause "Press Enter to go on."

stage "Resend: sign in and check the domain"
say "YOU DO THIS. Only you sign in. Nobody else does the sign-in or the 2FA."
open_url "https://resend.com/domains"
step "Sign in to Resend. Use 2FA if Resend asks."
step "Open the domain $DOMAIN."
step "Check that Sending AND Receiving both show Verified."
step "If one shows Pending or Failed, push Verify and wait."
confirm "Both are Verified?" || { warn "Stop here. Fix the domain, then run the wizard again."; exit 1; }

stage "Resend API key into staging"
say "YOU DO THIS: only you can create the key."
open_url "https://resend.com/api-keys"
step "Push Create API Key. Name: mail-staging."
step "Permission: Full access (the app reads received mail and sends mail)."
step "Domain: $DOMAIN. Push Add. Copy the key (starts with re_)."
say "The next prompt is hidden. Paste the key and push Enter."
if has_name RESEND_API_KEY; then
  warn "RESEND_API_KEY is already set. Only go on if you want to replace it."
  if confirm "Replace it?"; then retry pipe_secret RESEND_API_KEY "re_" "Paste the Resend API key:"; fi
else
  retry pipe_secret RESEND_API_KEY "re_" "Paste the Resend API key:"
fi

stage "Other names the app needs (names only)"
say "The app reads these names in the Convex environment of staging."
show_names APP_ENV SITE_URL ALLOWED_EMAIL MAIL_FROM GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET BETTER_AUTH_SECRET
if ! has_name APP_ENV; then
  printf '%s' "staging" | convex_env set APP_ENV >/dev/null && say "set APP_ENV (staging)"
fi
if ! has_name SITE_URL; then
  printf '%s' "$STAGING_URL" | convex_env set SITE_URL >/dev/null && say "set SITE_URL ($STAGING_URL)"
fi
if ! has_name MAIL_FROM; then
  say "MAIL_FROM is the address that sends mail. It must be on $DOMAIN."
  retry pipe_plain MAIL_FROM "Type the sender address on $DOMAIN:"
fi
has_name ALLOWED_EMAIL || warn "ALLOWED_EMAIL is missing. Sign-in fails without it."
pause "Press Enter to go on."

stage "Resend webhook for staging"
say "AN AGENT CAN DO THIS FOR YOU in your signed-in Chrome (Playwriter), after your OK. Or do it yourself:"
open_url "https://resend.com/webhooks"
step "Push Add Webhook."
step "Endpoint URL: $WEBHOOK_URL"
step "Events: email.received, email.sent, email.delivered, email.bounced, email.complained, email.failed."
step "Push Add. Open the new webhook. Copy the Signing Secret (starts with whsec_)."
note "The agent never copies the signing secret. YOU paste it in the next stage."
code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 -X POST -H 'content-type: application/json' --data '{}' "$WEBHOOK_URL" || true)
say "Check: a POST without signature gives HTTP $code (500, 503 or 401 are expected)."
if [[ "$code" == "404" || "$code" == "000" ]]; then warn "The URL does not answer as the webhook. Stop and tell the agent."; exit 1; fi
pause "Press Enter when the webhook exists and you have the whsec_ value copied."

stage "Webhook signing secret into staging"
retry pipe_secret RESEND_WEBHOOK_SECRET "whsec_" "Paste the signing secret:"
echo
show_names RESEND_API_KEY RESEND_WEBHOOK_SECRET MAIL_FROM
pause "Press Enter to turn on receiving."

stage "Turn on receiving (flag mail.ingest) and test it"
say "This sets FLAG_SET_MAIL_INGEST=true on staging only. The kill switch is FLAG_KILL_MAIL_INGEST=1."
confirm "Turn receiving on?" || exit 1
printf '%s' "true" | convex_env set FLAG_SET_MAIL_INGEST >/dev/null
show_names FLAG_SET_MAIL_INGEST
code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 -X POST -H 'content-type: application/json' --data '{}' "$WEBHOOK_URL" || true)
say "Unsigned POST now gives HTTP $code (want 401)."
[[ "$code" == "401" ]] || warn "Not 401. Check the secret and the flag before you go on."
say "TEST 1: YOU DO THIS."
step "From your Gmail, send a mail to your address on $DOMAIN. Subject: test receive."
open_url "$STAGING_URL"
step "Sign in with Google. The mail must show in the inbox within a minute."
note "If not: Resend dashboard, Webhooks, your endpoint, Logs. Look at the HTTP status of each call."
confirm "You see the mail in the staging inbox?" || { warn "Stop. Do not turn on sending. Give the Resend log status to the agent."; exit 1; }

stage "Turn on sending (flag mail.send) and test it"
say "This sets FLAG_SET_MAIL_SEND=true on staging only. The kill switch is FLAG_KILL_MAIL_SEND=1."
has_name MAIL_FROM || { warn "MAIL_FROM is not set. Sending stays refused."; exit 1; }
confirm "Turn sending on?" || exit 1
printf '%s' "true" | convex_env set FLAG_SET_MAIL_SEND >/dev/null
show_names FLAG_SET_MAIL_SEND
say "TEST 2: YOU DO THIS."
step "In the staging app, reply to the test mail (or compose a new mail) to your Gmail."
step "Check that the status shows sent, then delivered."
step "In Gmail open the mail, then More, Show original. Check SPF, DKIM and DMARC all say PASS."
confirm "The mail arrived in Gmail and all three say PASS?" || warn "Not done. Send the Show original header lines (no secrets in them) to the agent."
pause "Press Enter for the final check."
_clear
show_names RESEND_API_KEY RESEND_WEBHOOK_SECRET MAIL_FROM FLAG_SET_MAIL_INGEST FLAG_SET_MAIL_SEND
say "Optional, YOU decide: DMARC is p=none with no rua address. To get reports, add rua=mailto:<address on $DOMAIN>. This EDITS an existing record, so an agent does not do it."
say "Next: comment on issues #18 and #23 that each step is done."
pause "Press Enter to finish."

finish
}

run_wizard "$@"; exit
